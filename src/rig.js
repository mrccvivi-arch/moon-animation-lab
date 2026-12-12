import * as THREE from 'three';

export const chains = {
  head: ['010'],
  body: ['000', '001'],
  leftEar: ['019', '018', '017'],
  rightEar: ['022', '021', '020'],
  leftArm: ['016', '015', '014'],
  rightArm: ['013', '012', '011'],
  leftLeg: ['007', '006', '005'],
  rightLeg: ['004', '003', '002'],
  tail: ['009', '008'],
};

const turnAxes = {
  pitch: new THREE.Vector3(1, 0, 0),
  yaw: new THREE.Vector3(0, 1, 0),
  roll: new THREE.Vector3(0, 0, 1),
};

function capture(bone) {
  return { position: bone.position.clone(), quaternion: bone.quaternion.clone(), scale: bone.scale.clone() };
}

export function inspectRig(model, report) {
  const meshes = [];
  model.updateMatrixWorld(true);
  model.traverse(node => { if (node.isSkinnedMesh) meshes.push(node); });
  const bones = [...new Set(meshes.flatMap(mesh => mesh.skeleton.bones))];
  const byName = new Map(bones.map(bone => [bone.name, bone]));
  const rest = new Map(bones.map(bone => [bone, capture(bone)]));
  const groups = Object.fromEntries(Object.entries(chains).map(([name, ids]) => [
    name, ids.map(id => {
      const bone = byName.get('Bone_' + id);
      if (!bone) throw new Error('缺少骨骼 Bone_' + id);
      return bone;
    }),
  ]));
  const lines = [];
  const format = vector => vector.toArray().map(value => value.toFixed(3)).join(', ');
  const restWorld = new Map();
  model.traverse(bone => {
    if (!rest.has(bone)) return;
    const quaternion = bone.getWorldQuaternion(new THREE.Quaternion());
    restWorld.set(bone, quaternion);
    const { position, quaternion: local, scale } = rest.get(bone);
    lines.push(bone.name + ' ← ' + bone.parent.name
      + '\n  P [' + format(position) + '] Q [' + format(local) + '] S [' + format(scale) + ']'
      + '\n  局部轴 X/Y/Z 在模型坐标中\n  '
      + Object.values(turnAxes).map(axis => '[' + format(axis.clone().applyQuaternion(quaternion)) + ']').join(' '));
  });

  const feet = [];
  let total = 0;
  let deviation = 0;
  const vertex = new THREE.Vector3();
  const box = new THREE.Box3();
  for (const mesh of meshes) {
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    if (!skinIndex || !skinWeight) throw new Error('模型缺少蒙皮属性');
    total += position.count;
    const samples = [];
    for (let i = 0; i < position.count; i++) {
      mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
      box.expandByPoint(vertex);
      if (vertex.y < 0.055) samples.push(i);
      const sum = skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i);
      deviation = Math.max(deviation, Math.abs(1 - sum));
    }
    feet.push({ mesh, samples });
  }
  const info = document.createElement('p');
  info.textContent = meshes.length + ' 个 SkinnedMesh · ' + bones.length + ' 根骨骼 · '
    + total.toLocaleString('zh-CN') + ' 个顶点。权重和最大偏差 ' + deviation.toExponential(2) + '。';
  const tree = document.createElement('pre');
  tree.textContent = lines.join('\n\n');
  report.replaceChildren(info, tree);
  return { bones, rest, groups, restWorld, feet, box };
}

const ease = THREE.MathUtils.smoothstep;
const envelope = (t, start, rise, fall, end) => ease(t, start, rise) * (1 - ease(t, fall, end));

function hop(t, start, duration, height) {
  const flight = THREE.MathUtils.clamp((t - start) / duration, 0, 1);
  const air = 4 * flight * (1 - flight);
  const landing = start + duration;
  const cushion = envelope(t, landing, landing + 0.07, landing + 0.09, landing + 0.24);
  return {
    air,
    height: height * air,
    compression: envelope(t, start - 0.20, start - 0.06, start - 0.04, start) + 0.7 * cushion,
    follow: envelope(t, start - 0.025, start + 0.085, start + 0.10, start + 0.24) - 0.8 * cushion,
  };
}

export function createMotion(rig, lift) {
  const { bones, rest, groups, restWorld, feet } = rig;
  const delta = new THREE.Quaternion();
  const axis = new THREE.Vector3();
  const vertex = new THREE.Vector3();
  const springs = [groups.leftEar, groups.rightEar].map(chain => chain.map(bone => {
    const inverse = restWorld.get(bone).clone().invert();
    // The GLB's child joints lie along local +Y. Project two bend axes
    // across that shaft to avoid twisting the imported curved silhouette.
    const bend = reference => {
      const direction = reference.clone().applyQuaternion(inverse);
      direction.y = 0;
      return direction.normalize();
    };
    return { bone, across: bend(turnAxes.roll), depth: bend(turnAxes.pitch), angle: 0, velocity: 0, depthAngle: 0 };
  }));

  let from = new Map(bones.map(bone => [bone, capture(bone)]));
  let blendTime = 0;
  let time = 0;
  let phaseTime = 0;
  let mode = 'idle';
  const originalLift = lift.position.y;
  const inverseRestWorld = new Map([...restWorld].map(([bone, q]) => [bone, q.clone().invert()]));
  let liftFrom = originalLift;
  let previousTravelLift = 0;

  function rotate(bone, direction, angle) {
    axis.copy(direction).applyQuaternion(inverseRestWorld.get(bone));
    bone.quaternion.multiply(delta.setFromAxisAngle(axis, angle));
  }

  function switchMode(next) {
    from = new Map(bones.map(bone => [bone, capture(bone)]));
    liftFrom = lift.position.y - previousTravelLift;
    blendTime = 0;
    phaseTime = 0;
    mode = next;
  }

  function update(dt, params, ear, testing, travel) {
    const step = dt * params.speed;
    time += step;
    phaseTime += step;
    blendTime += dt;
    const alpha = THREE.MathUtils.smoothstep(blendTime, 0, 0.42);
    for (const [bone, pose] of rest) {
      bone.position.copy(pose.position);
      bone.quaternion.copy(pose.quaternion);
      bone.scale.copy(pose.scale);
    }

    const portrait = travel?.portrait;
    const running = mode === 'run';
    const gait = travel?.gait ?? 0;
    const pace = travel?.pace ?? 0;
    const turn = travel?.turn ?? 0;
    const force = travel?.force ?? 0;
    const relaxed = mode === 'relaxed';
    const curious = mode === 'curious' ? envelope(phaseTime, 0.12, 0.85, 1.47, 2.25) : 0;
    const hops = mode === 'happy' ? [hop(phaseTime, 0.42, 0.34, 0.032), hop(phaseTime, 1.04, 0.39, 0.039)] : [];
    const air = (travel?.air ?? 0) + hops.reduce((sum, jump) => sum + jump.air, 0);
    const compression = (travel?.compression ?? 0) + hops.reduce((sum, jump) => sum + jump.compression, 0);
    const jumpFollow = (travel?.jumpFollow ?? 0) + hops.reduce((sum, jump) => sum + jump.follow, 0);
    const cycle = travel?.cycle ?? phaseTime * Math.PI * 2 * 2.55;
    const gust = mode === 'wind'
      ? THREE.MathUtils.smoothstep(phaseTime, 0, 0.7) * (1 - THREE.MathUtils.smoothstep(phaseTime, 3.0, 5.6)) * params.wind
      : travel?.wind ?? 0;

    // Reference axes use the GLB's +Z face and +Y up, then convert each
    // rotation into that joint's own bind-pose coordinate system.
    const breath = Math.sin(time * (relaxed ? 1.15 : 1.65));
    const upAtHips = axis.copy(turnAxes.yaw).applyQuaternion(inverseRestWorld.get(groups.body[0]));
    groups.body[1].position.addScaledVector(upAtHips, 0.0009 * breath - 0.0032 * compression);
    rotate(groups.body[1], turnAxes.pitch, 0.007 * breath + 0.055 * curious + 0.04 * compression);
    if (!portrait) rotate(groups.head[0], turnAxes.yaw, running ? 0.008 * Math.sin(cycle) : (relaxed ? 0.008 : 0.028) * Math.sin(time * 0.72) ** 5);
    if (!portrait) rotate(groups.head[0], turnAxes.pitch, running ? -0.011 * Math.cos(2 * cycle) : -0.004 * Math.sin(time * 1.65));

    if (portrait) {
      rotate(groups.head[0], turnAxes.yaw, portrait.yaw ?? 0);
      rotate(groups.head[0], turnAxes.roll, portrait.roll);
      rotate(groups.head[0], turnAxes.pitch, portrait.pitch);
    }
    if (travel && !portrait) {
      rotate(groups.body[1], turnAxes.roll, 0.023 * gait * Math.sin(cycle) - 0.040 * turn);
      rotate(groups.body[1], turnAxes.pitch, 0.055 * pace - 0.022 * force);
      rotate(groups.head[0], turnAxes.pitch, -0.025 * pace - 0.015 * force);
    }
    rotate(groups.head[0], turnAxes.roll, -0.09 * curious + (relaxed ? 0.024 : 0));
    rotate(groups.head[0], turnAxes.pitch, -0.038 * curious + (relaxed ? 0.022 : 0));

    for (const [index, side] of ['left', 'right'].entries()) {
      const sideSign = index === 0 ? 1 : -1;
      const arm = groups[side + 'Arm'];
      const leg = groups[side + 'Leg'];
      rotate(arm[0], turnAxes.roll, sideSign * (-0.075 + 0.082 * air));
      rotate(arm[1], turnAxes.roll, -sideSign * (relaxed ? 0.16 : 0.13));
      if (air > 0 || compression > 0) {
        rotate(leg[0], turnAxes.pitch, -0.08 * air);
        rotate(leg[1], turnAxes.pitch, 0.16 * air + 0.04 * compression);
        rotate(leg[2], turnAxes.pitch, -0.065 * air);
        leg[0].position.addScaledVector(axis.copy(turnAxes.yaw).applyQuaternion(inverseRestWorld.get(groups.body[0])), 0.003 * air);
      }
      if (running || gait > 0) {
        const weight = travel ? gait * (0.58 + 0.42 * pace) : 1;
        const stride = cycle + index * Math.PI;
        const swing = Math.sin(stride) * weight;
        const raise = Math.max(0, Math.cos(stride)) * weight;
        rotate(arm[0], turnAxes.pitch, 0.042 * swing);
        rotate(leg[0], turnAxes.pitch, -0.143 * swing);
        rotate(leg[1], turnAxes.pitch, 0.11 * raise);
        rotate(leg[2], turnAxes.pitch, 0.095 * swing - 0.065 * raise);
        const parentInverse = inverseRestWorld.get(groups.body[0]);
        leg[0].position.addScaledVector(axis.copy(turnAxes.yaw).applyQuaternion(parentInverse), 0.005 * raise);
        // During support, the foot travels back as the actor advances.
        if (travel) leg[0].position.addScaledVector(axis.set(0, 0, 1).applyQuaternion(parentInverse), 0.009 * swing);
      }

      const isTested = mode === 'ears' && testing && (ear === side || ear === 'both');
      const flex = index === 0 ? [0.010, 0.108, 0.125] : [0.006, 0.102, 0.134];
      springs[index].forEach((spring, joint) => {
        const delay = joint * (0.06 + params.softness * 0.13);
        const t = time - delay;
        let drive = mode === 'wind' ? 0 : 0.09 * Math.sin(t * (index === 0 ? 1.43 : 1.04) + 0.7 * Math.sin(t * 0.49 + index));
        if (portrait) drive = (portrait.earDrive?.(index, joint) ?? (index === 0 ? portrait.left : portrait.right)) * (joint === 0 ? 0.12 : joint === 1 ? 0.49 : 1);
        if (relaxed) drive = -0.12 + (joint === 2 ? 0.12 * Math.sin(t * 7) * Math.max(0, Math.sin(t * 0.47 + index)) ** 18 : 0);
        if (isTested) {
          const pulse = (phaseTime - delay) * (index === 0 ? 2.48 : 1.96);
          drive += 0.65 * Math.sin(pulse + 0.58 * Math.sin(pulse * 0.43 + index)) + 0.16 * Math.sin(pulse * 1.63);
        }
        if (running) drive += 0.28 * Math.sin(2 * cycle - 0.33 * joint + index * 0.42);
        if (mode === 'curious') {
          const response = phaseTime - delay - index * 0.23;
          drive += 0.57 * envelope(response, 0.08, 0.49, 0.77, 1.57);
        }
        drive += 0.80 * jumpFollow;
        drive += (portrait ? gust * (joint === 0 ? 0.14 : 0.70) : gust) * (0.42 + 0.32 * Math.sin((phaseTime - delay) * (index === 0 ? 4.3 : 3.45) + index * 0.7)
          + 0.16 * Math.sin((phaseTime - delay) * 7.7 - index * 1.2));
        if (travel) {
          const touch = travel.touchedEar === side ? travel.earPulse : 0;
          drive += gait * 0.23 * Math.sin(2 * cycle - joint * 0.55 + index * 0.70)
            + sideSign * turn * (0.37 + 0.075 * index) + 0.38 * touch;
        }
        const goal = drive * flex[joint] * params.amplitude;
        const depth = travel ? 0.48 * spring.angle + spring.depthAngle : 0.48 * spring.angle;
        if (travel) {
          const target = flex[joint] * (0.42 * force - 0.26 * pace + 0.65 * jumpFollow);
          spring.depthAngle += (target - spring.depthAngle) * (1 - Math.exp(-dt * (15 - 4 * joint)));
        }
        const frequency = (joint === 0 ? 21 : joint === 1 ? 16 : 12) - 5 * params.softness;
        const damping = joint === 0 ? 1 : 0.87 - 0.27 * params.softness - 0.09 * (joint - 1);
        // Small substeps keep the lightweight spring stable at slow frame rates.
        const count = Math.max(1, Math.ceil(step * 150));
        const slice = step / count;
        for (let i = 0; i < count; i++) {
          spring.velocity += ((goal - spring.angle) * frequency ** 2
            - 2 * frequency * damping * spring.velocity) * slice;
          spring.angle += spring.velocity * slice;
        }
        const limit = flex[joint];
        const bend = travel ? THREE.MathUtils.clamp(spring.angle, -limit, limit) : spring.angle;
        spring.bone.quaternion.multiply(delta.setFromAxisAngle(spring.across, sideSign * bend));
        spring.bone.quaternion.multiply(delta.setFromAxisAngle(spring.depth,
          travel ? THREE.MathUtils.clamp(depth, -limit * 0.75, limit * 0.75) : depth));
      });
    }

    const tailPulse = 0.045 * gait * Math.sin(2 * cycle - 0.55) + 0.036 * jumpFollow + 0.033 * Math.sin(time * 1.5) ** 5 + gust * 0.10 * Math.sin(phaseTime * 4.5);
    if (!portrait) rotate(groups.tail[0], running ? turnAxes.pitch : turnAxes.yaw,
      running ? 0.085 * Math.sin(2 * cycle - 0.55) : tailPulse);
    if (!portrait) rotate(groups.tail[1], turnAxes.yaw, 0.55 * tailPulse);

    for (const [bone, pose] of from) {
      bone.position.lerp(pose.position, 1 - alpha);
      bone.quaternion.slerp(pose.quaternion, 1 - alpha);
      bone.scale.lerp(pose.scale, 1 - alpha);
    }

    // Check the actual deformed sole vertices. The floor correction acts on
    // the display group, preserving the GLB bind pose and the model proportions.
    lift.position.y = originalLift;
    lift.updateMatrixWorld(true);
    let lowest = Infinity;
    for (const { mesh, samples } of feet) {
      for (const i of samples) {
        mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
        lowest = Math.min(lowest, vertex.y);
      }
    }
    const bounce = running ? 0.010 * Math.sin(cycle) ** 2 : hops.reduce((sum, jump) => sum + jump.height, 0);
    const travelLift = travel ? travel.height + 0.011 * gait * pace * Math.sin(cycle) ** 2 : 0;
    const target = Math.max(0, -lowest) + bounce;
    lift.position.y += Math.max(THREE.MathUtils.lerp(liftFrom - originalLift, target, alpha), -lowest);
    lift.position.y += travelLift;
    previousTravelLift = travelLift;
    lift.updateMatrixWorld(true);
    if ((mode === 'curious' && phaseTime >= 2.55) || (mode === 'happy' && phaseTime >= 1.79)) {
      switchMode('idle');
      return true;
    }
    return false;
  }
  return { switchMode, update };
}
