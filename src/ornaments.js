import * as THREE from 'three';

function crescentTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff5ce';
  ctx.beginPath();
  ctx.moveTo(94, 21);
  ctx.bezierCurveTo(28, 4, 13, 70, 41, 97);
  ctx.bezierCurveTo(63, 119, 99, 105, 105, 79);
  ctx.bezierCurveTo(85, 93, 60, 87, 53, 69);
  ctx.bezierCurveTo(44, 45, 63, 22, 94, 21);
  ctx.closePath();
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function blossom() {
  const group = new THREE.Group();
  const surface = new THREE.MeshStandardMaterial({ color: 0xf3afc3, roughness: 0.92 });
  const geometry = new THREE.SphereGeometry(1, 12, 8);
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 2 / 5 + 0.2;
    const petal = new THREE.Mesh(geometry, surface);
    petal.position.set(-Math.sin(angle) * 0.0073, Math.cos(angle) * 0.0073, 0.0018);
    petal.scale.set(0.0046, 0.0071, 0.00155);
    petal.rotation.set(0.18, 0, angle, 'ZXY');
    group.add(petal);
  }
  const core = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xffe2aa, roughness: 0.95 }));
  core.position.z = 0.0034;
  core.scale.set(0.0033, 0.0033, 0.00135);
  group.add(core);
  return group;
}

export function createOrnaments(scene, model, rig) {
  const { mesh } = rig.feet[0];
  const ray = new THREE.Raycaster();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const cross = new THREE.Vector3();
  const front = new THREE.Vector3(0, 0, 1);

  // The points are calibrated in the GLB's bind coordinates. Retain the hit
  // triangle and barycentric coordinates so decoration follows its actual skin.
  function trace(x, y) {
    ray.set(model.localToWorld(new THREE.Vector3(x, y, 0.8)), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObject(mesh, false)[0];
    if (!hit) throw new Error('Decoration point missed the GLB surface');
    return { face: hit.face, weights: hit.barycoord.clone() };
  }

  function pose(sample, offset) {
    const { face, weights } = sample;
    mesh.getVertexPosition(face.a, a).applyMatrix4(mesh.matrixWorld);
    mesh.getVertexPosition(face.b, b).applyMatrix4(mesh.matrixWorld);
    mesh.getVertexPosition(face.c, c).applyMatrix4(mesh.matrixWorld);
    point.copy(a).multiplyScalar(weights.x).addScaledVector(b, weights.y).addScaledVector(c, weights.z);
    normal.subVectors(b, a).cross(cross.subVectors(c, a)).normalize();
    if (normal.z < 0) normal.negate();
    point.addScaledVector(normal, offset);
  }

  const width = 0.062;
  const height = 0.070;
  const resolution = 12;
  const geometry = new THREE.PlaneGeometry(width, height, resolution, resolution);
  const positions = geometry.attributes.position;
  const surfacePoints = Array.from({ length: positions.count }, (_, i) =>
    trace(0.063 + positions.getX(i), 0.385 + positions.getY(i)));
  const ink = crescentTexture();
  const material = new THREE.MeshStandardMaterial({
    map: ink, emissiveMap: ink, emissive: 0xffe9ba, roughness: 1, metalness: 0,
    transparent: true, alphaTest: 0.035, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  });
  const mark = new THREE.Mesh(geometry, material);
  mark.frustumCulled = false;
  mark.renderOrder = 2;
  scene.add(mark);

  const sampleFlower = (x, y) => Array.from({ length: 9 }, (_, i) => trace(x, y + (i - 4) * 0.001));
  const flowers = [
    { key: 'left', samples: sampleFlower(0.101, 0.452), bone: rig.groups.leftEar[0], object: blossom() },
    { key: 'right', samples: sampleFlower(-0.048, 0.428), bone: rig.groups.rightEar[0], object: blossom() },
  ];
  const rotation = new THREE.Quaternion();
  for (const { samples, bone, object } of flowers) {
    pose(samples[4], 0);
    object.quaternion.setFromUnitVectors(front, normal);
    object.quaternion.premultiply(bone.getWorldQuaternion(rotation).invert());
    bone.add(object);
  }

  return function update(state) {
    mark.visible = state.mark !== 'none';
    if (mark.visible) {
      const span = 0.005 * state.size;
      ink.repeat.set(width / span, height / span);
      ink.offset.set((1 - ink.repeat.x) / 2 - state['mark-x'] * 0.001 / span,
        (1 - ink.repeat.y) / 2 - state['mark-y'] * 0.001 / span);
      material.emissiveIntensity = state.mark === 'glow' ?
        (state.light === 'night' ? 0.64 : 0.045) * state.glow / 100 : 0;
      for (let i = 0; i < surfacePoints.length; i++) {
        pose(surfacePoints[i], 0.00072);
        positions.setXYZ(i, point.x, point.y, point.z);
      }
      positions.needsUpdate = true;
      geometry.computeVertexNormals();
    }
    for (const { key, samples, bone, object } of flowers) {
      object.visible = state.flower === key;
      if (object.visible) {
        const scale = state['flower-size'] / 100;
        object.scale.setScalar(scale);
        pose(samples[state['flower-y'] + 4], 0.00115 * scale);
        object.quaternion.setFromUnitVectors(front, normal);
        object.quaternion.premultiply(bone.getWorldQuaternion(rotation).invert());
        object.position.copy(bone.worldToLocal(point));
      }
    }
  };
}
