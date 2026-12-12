import * as THREE from 'three';

const files = import.meta.glob('./spring-apparitions/*.{png,webp}', {
  eager: true, query: '?url', import: 'default',
});
const poses = ['a', 'b'];
// The lowest opaque pixels of the supplied, uncropped PNGs locate the shoes.
const shoe = { a: [.578, .997], b: [.617, .992] };
const labels = { a: '月的幻影，舒展姿态', b: '月的幻影，持花姿态' };
const rise = THREE.MathUtils.smoothstep;
const bounded = THREE.MathUtils.clamp;

async function loadPortrait(pose, art) {
  const name = './spring-apparitions/' + pose;
  const src = files[name + '.webp'] ?? files[name + '.png'];
  if (!src) return { error: '待提供原图' };
  try {
    const image = new Image();
    image.src = src;
    await image.decode();
    // Check the decoded alpha rather than assuming a PNG/WebP is transparent.
    const sample = document.createElement('canvas');
    sample.width = sample.height = 160;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, 160, 160);
    const data = ctx.getImageData(0, 0, 160, 160).data;
    let transparent = 0, opaque = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 10) transparent++;
      if (data[i] > 220) opaque++;
    }
    if (transparent < 320 || opaque < 320) return { error: '透明背景未通过检查' };
    image.className = 'apparition-portrait';
    image.alt = labels[pose];
    image.dataset.pose = pose;
    image.draggable = false;
    image.setAttribute('aria-hidden', 'true');
    art.append(image);
    return { image };
  } catch {
    return { error: '图片无法读取' };
  }
}

function createFlower(root) {
  const pose = new THREE.Object3D();
  const petals = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 11, 8),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), 7);
  const colors = [0xf5f6ef, 0xaac6ee, 0xdceafa];
  for (let i = 0; i < 7; i++) {
    const angle = i * Math.PI * 2 / 7;
    pose.position.set(Math.sin(angle) * .148, .66, Math.cos(angle) * .148);
    pose.rotation.set(-.25 * Math.cos(angle), angle, .20 * Math.sin(angle));
    pose.scale.set(.118, .046, .185);
    pose.updateMatrix();
    petals.setMatrixAt(i, pose.matrix);
    petals.setColorAt(i, new THREE.Color(colors[i % colors.length]));
  }
  root.add(petals);
  const center = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshLambertMaterial({ color: 0xe7ca88 }));
  center.position.y = .68;
  center.scale.set(.115, .064, .115);
  root.add(center);
  const stem = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0,0,0), new THREE.Vector3(-.11,.34,0), new THREE.Vector3(0,.66,0)), 9,.028,6),
  new THREE.MeshLambertMaterial({ color: 0x69988c }));
  root.add(stem);
}

function createAtmosphere(root) {
  const light = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), new THREE.ShaderMaterial({
    uniforms: { strength: { value: 0 } },
    vertexShader: `
      varying vec2 glowUV;
      void main() {
        glowUV = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 glowUV;
      uniform float strength;
      void main() {
        float d = length(glowUV - .5) * 2.0;
        gl_FragColor = vec4(.97,.81,.51,(1.0 - smoothstep(.0,1.0,d)) * strength);
      }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  }));
  light.rotation.x = -Math.PI / 2;
  light.position.y = .018;
  root.add(light);

  const pollen = new THREE.BufferGeometry();
  const n = 19;
  const coords = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const opacity = new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
  pollen.setAttribute('position', coords);
  pollen.setAttribute('opacity', opacity);
  const sparks = new THREE.Points(pollen, new THREE.ShaderMaterial({
    vertexShader: `
      attribute float opacity;
      varying float alpha;
      void main() {
        alpha = opacity;
        vec4 positionView = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * positionView;
        gl_PointSize = clamp(21.0 / -positionView.z, 1.0, 5.5);
      }`,
    fragmentShader: `
      varying float alpha;
      void main() {
        float edge = 1.0 - smoothstep(.10,.5,length(gl_PointCoord-.5));
        gl_FragColor = vec4(1.0,.83,.51,edge * alpha);
      }`,
    transparent: true, depthWrite: false,
  }));
  sparks.frustumCulled = false;
  root.add(sparks);

  const geometry = new THREE.CircleGeometry(1, 6);
  const petals = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial({
    side: THREE.DoubleSide, color: 0xffffff,
  }), 11);
  petals.frustumCulled = false;
  petals.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(petals);
  const pose = new THREE.Object3D();
  for (let i = 0; i < petals.count; i++) petals.setColorAt(i, new THREE.Color(i % 3 ? 0xc5d9f3 : 0xfff5df));

  return function update(time, age, dream, gust, amount, calm, count) {
    light.visible = dream > .01;
    light.material.uniforms.strength.value = dream * amount * .073;
    for (let i = 0; i < n; i++) {
      const t = time * (.19 + i % 4 * .039) * (calm ? .55 : 1) + i * 2.399;
      const r = (.30 + i * .055) * (.34 + .66 * dream);
      coords.setXYZ(i, Math.sin(t) * r + gust * .19, .26 + (i % 6) * (.075 + dream * .25) +
        .12 * Math.sin(t * .67), Math.cos(t) * r);
      const pulse = .52 + .28 * Math.sin(t * 1.21);
      opacity.setX(i, pulse * (i < 5 ? amount * .52 : amount * dream));
    }
    coords.needsUpdate = opacity.needsUpdate = true;

    petals.count = Math.min(11, Math.round(count * .25));
    petals.visible = dream > .02 && petals.count > 0;
    if (!petals.visible) return;
    for (let i = 0; i < petals.count; i++) {
      const t = (age * (.085 + i % 3 * .019) * (calm ? .53 : 1) + i * .217) % 1;
      const angle = i * 2.399 + age * .39;
      pose.position.set(Math.cos(angle) * (.23 + t * .76) + (.4 + gust * .34) * t,
        .19 + t * (1.08 + i % 4 * .22), Math.sin(angle) * (.15 + t * .75) + Math.sin(t * Math.PI) * .22);
      pose.rotation.set(angle * .7, angle, t * 5.0);
      const size = dream * (.04 + i % 4 * .011) * rise(t, 0, .13) * (1 - rise(t, .74, 1));
      pose.scale.set(size, size * 1.4, size);
      pose.updateMatrix();
      petals.setMatrixAt(i, pose.matrix);
    }
    petals.instanceMatrix.needsUpdate = true;
  };
}

export function createSpringApparition(scene, canvas, camera, view, solids, moonBounds, groundHeight) {
  const byId = id => document.getElementById(id);
  const layer = byId('apparition');
  const art = byId('apparition-art');
  const info = byId('apparition-status');
  const auto = byId('apparition-auto');
  const interval = byId('apparition-interval');
  const shadowStrength = byId('apparition-shadow-strength');
  const shadow = document.createElement('span');
  shadow.className = 'apparition-contact';
  art.append(shadow);
  const motes = Array.from({ length: 6 }, (_, i) => {
    const el = document.createElement('span');
    el.className = 'apparition-mote' + (i < 2 ? ' petal' : '');
    art.append(el);
    return el;
  });
  const butterfly = document.createElement('span');
  butterfly.className = 'apparition-butterfly';
  art.append(butterfly);
  const closeTest = byId('apparition-close-test');
  const buttons = { a: byId('apparition-a'), b: byId('apparition-b') };
  const size = byId('apparition-size');
  const offsetX = byId('apparition-x');
  const offsetY = byId('apparition-y');
  const glow = byId('apparition-glow');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const controller = new AbortController();
  const listen = { signal: controller.signal };
  const root = new THREE.Group();
  root.name = 'Blue-white flower on the far bank';
  const x = -11.27, z = 2.32;
  root.position.set(x, groundHeight(x,z) ?? .3, z);
  root.visible = false;
  scene.add(root);
  createFlower(root);
  const atmosphere = createAtmosphere(root);
  const hitCenter = new THREE.Sphere(root.position.clone().add(new THREE.Vector3(0,.56,0)), .39);
  const feet = root.position.clone().add(new THREE.Vector3(0,.02,0));
  const portraitHeight = 3.65;
  const worldPortrait = new THREE.Group();
  worldPortrait.name = 'Moon portrait on the far bank';
  worldPortrait.position.copy(feet);
  worldPortrait.position.x += .66;
  worldPortrait.position.y = (groundHeight(worldPortrait.position.x, z) ?? feet.y) + .035;
  scene.add(worldPortrait);
  const worldPoses = {};
  const dreamCamera = camera.clone();
  const viewingEye = new THREE.Vector3(-8.20, 3.45, 11.80);
  const viewingTarget = new THREE.Vector3(-8.60, 1.69, 1.70);
  const cameraVector = viewingEye.clone().sub(viewingTarget);
  const viewOffset = new THREE.Spherical();
  const from = new THREE.Vector3(), to = new THREE.Vector3();
  const savedTarget = new THREE.Vector3(), look = new THREE.Vector3(), fromLook = new THREE.Vector3(), toLook = new THREE.Vector3();
  const vector = new THREE.Vector3(), ndc = new THREE.Vector3(), ray = new THREE.Raycaster(), contact = new THREE.Vector3();
  const loaded = {};
  let mode = 'idle', selected, lastPose;
  let length = 0, elapsed = 0, age = 0, dream = 0;
  let route;
  let yaw = 0, lift = 0, aimYaw = 0, aimLift = 0;
  let tap;
  const pointers = new Set();

  const ready = Promise.all(poses.map(key => loadPortrait(key, art))).then(results => {
    if (controller.signal.aborted) return;
    for (const [i, key] of poses.entries()) {
      loaded[key] = results[i].image;
      buttons[key].disabled = !loaded[key];
      const image = loaded[key];
      if (!image) continue;
      const texture = new THREE.Texture(image);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;
      const width = portraitHeight * image.naturalWidth / image.naturalHeight;
      const geometry = new THREE.PlaneGeometry(width, portraitHeight);
      geometry.translate(width * (.5 - shoe[key][0]), portraitHeight * (shoe[key][1] - .5), 0);
      const portrait = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
        map: texture, transparent: true, alphaTest: .055, depthWrite: false,
        toneMapped: false,
      }));
      portrait.visible = false;
      worldPoses[key] = portrait;
      worldPortrait.add(portrait);
    }
    root.visible = poses.some(key => Boolean(loaded[key]));
    info.textContent = results.every(result => result.image)
      ? '轻触对岸蓝白花，再点可切换姿态。'
      : results.map((result,i) => poses[i].toUpperCase() + ' ' + (result.error ?? '已载入')).join(' · ');
    return root.visible;
  });

  function blocked(start, end) {
    vector.subVectors(end,start);
    ray.far = vector.length();
    ray.set(start, vector.normalize());
    if (ray.intersectObjects(solids, false).length) return true;
    return !moonBounds.isEmpty() && ray.ray.intersectBox(moonBounds, contact) &&
      start.distanceTo(contact) < ray.far;
  }

  function transition(next, position, target) {
    mode = next;
    elapsed = 0;
    from.copy(dreamCamera.position);
    to.copy(position);
    fromLook.copy(look);
    toLook.copy(target);
    route = blocked(from, to) ? [from.clone().setY(Math.max(7.3, from.y + .8)),
      to.clone().setY(Math.max(7.3, to.y + .8))] : undefined;
    length = reduced ? .16 : route ? 2.9 : next === 'return' ? 1.16 : 1.65;
  }

  function display(key) {
    for (const pose of poses) {
      if (!loaded[pose]) continue;
      const shown = key === pose;
      loaded[pose].classList.toggle('visible', shown);
      loaded[pose].setAttribute('aria-hidden', String(!shown));
    }
  }

  function open(key) {
    if (!loaded[key]) return;
    if (mode === 'idle') {
      savedTarget.copy(view.suspend());
      dreamCamera.copy(camera, false);
      look.copy(savedTarget);
      yaw = lift = aimYaw = aimLift = 0;
    }
    art.classList.toggle('switching', mode === 'shown' && selected !== key);
    selected = lastPose = key;
    age = 0;
    layer.hidden = false;
    closeTest.disabled = false;
    if (mode === 'shown') display(selected);
    else if (mode !== 'enter') transition('enter', viewingEye, viewingTarget);
  }

  function close() {
    if (mode === 'idle' || mode === 'return') return;
    art.classList.remove('switching');
    selected = undefined;
    display();
    closeTest.disabled = true;
    transition('return', camera.position, savedTarget);
  }

  for (const key of poses) buttons[key].addEventListener('click', () => open(key), listen);
  for (const button of [closeTest, byId('apparition-close')]) button.addEventListener('click', close, listen);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); }, listen);

  canvas.addEventListener('pointerdown', event => {
    pointers.add(event.pointerId);
    tap = pointers.size === 1 && event.button === 0 ?
      { id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now(), dragged: false,
        yaw: aimYaw, lift: aimLift } : undefined;
    if (tap && mode === 'shown') canvas.setPointerCapture(event.pointerId);
  }, listen);
  canvas.addEventListener('pointermove', event => {
    if (tap?.id !== event.pointerId) return;
    const dx = event.clientX - tap.x, dy = event.clientY - tap.y;
    tap.dragged ||= Math.hypot(dx,dy) > 7;
    if (tap.dragged && mode === 'shown') {
      aimYaw = bounded(tap.yaw - dx * .0015, -.16, .16);
      aimLift = bounded(tap.lift - dy * .0013, -.13, .13);
    }
  }, listen);
  canvas.addEventListener('pointerup', event => {
    pointers.delete(event.pointerId);
    const valid = tap?.id === event.pointerId && !tap.dragged && performance.now() - tap.time < 650 &&
      Math.hypot(tap.x - event.clientX, tap.y - event.clientY) <= 7;
    tap = undefined;
    if (!root.visible || !valid || (mode !== 'idle' && mode !== 'shown')) return;
    const rect = canvas.getBoundingClientRect();
    ray.far = Infinity;
    ray.setFromCamera({ x: 2 * (event.clientX - rect.left) / rect.width - 1,
      y: 1 - 2 * (event.clientY - rect.top) / rect.height }, mode === 'idle' ? camera : dreamCamera);
    if (!ray.ray.intersectSphere(hitCenter, contact)) return;
    const distance = ray.ray.origin.distanceTo(contact);
    ray.far = distance;
    if (ray.intersectObjects(solids, false).length) return;
    const next = mode === 'idle' || lastPose === 'b' ? 'a' : 'b';
    open(loaded[next] ? next : lastPose ?? 'b');
  }, listen);
  for (const type of ['pointercancel', 'lostpointercapture']) canvas.addEventListener(type, event => {
    pointers.delete(event.pointerId);
    if (tap?.id === event.pointerId) tap = undefined;
  }, listen);

  function update(dt, time, gust, count) {
    age += dt;
    dream = THREE.MathUtils.damp(dream, mode === 'idle' || mode === 'return' ? 0 : 1, 3.4, dt);
    if (root.visible) atmosphere(time, age, dream, gust, glow.valueAsNumber / 100, selected === 'b', count);
    const worldPose = lastPose ?? (loaded.a ? 'a' : 'b');
    for (const key of poses) {
      if (worldPoses[key]) worldPoses[key].visible = mode === 'idle' && worldPose === key;
    }
    if (mode === 'idle') {
      worldPortrait.rotation.y = Math.atan2(camera.position.x - worldPortrait.position.x,
        camera.position.z - worldPortrait.position.z);
      return camera;
    }
    if (mode === 'shown' && auto.checked && loaded.a && loaded.b && age >= interval.valueAsNumber) {
      open(selected === 'a' ? 'b' : 'a');
    }
    if (dreamCamera.aspect !== camera.aspect || dreamCamera.fov !== camera.fov) {
      dreamCamera.aspect = camera.aspect;
      dreamCamera.fov = camera.fov;
      dreamCamera.updateProjectionMatrix();
    }

    if (mode === 'enter' || mode === 'return') {
      elapsed += dt;
      const progress = rise(elapsed / length, 0, 1);
      if (route && !reduced) {
        const leg = Math.min(progress * 3, 3);
        const [highFrom, highTo] = route;
        if (leg <= 1) dreamCamera.position.lerpVectors(from, highFrom, leg);
        else if (leg <= 2) dreamCamera.position.lerpVectors(highFrom, highTo, leg - 1);
        else dreamCamera.position.lerpVectors(highTo, to, leg - 2);
      } else dreamCamera.position.lerpVectors(from, to, progress);
      look.lerpVectors(fromLook, toLook, progress);
      if (mode === 'enter' && progress > .64) display(selected);
      if (progress === 1) {
        if (mode === 'return') {
          mode = 'idle';
          layer.hidden = true;
          view.resume();
          return camera;
        }
        mode = 'shown';
      }
    } else {
      yaw = THREE.MathUtils.damp(yaw, aimYaw, 5, dt);
      lift = THREE.MathUtils.damp(lift, aimLift, 5, dt);
      viewOffset.setFromVector3(cameraVector);
      viewOffset.theta += yaw;
      viewOffset.phi += lift;
      dreamCamera.position.setFromSpherical(viewOffset).add(viewingTarget);
      look.copy(viewingTarget);
    }
    dreamCamera.lookAt(look);
    dreamCamera.updateMatrixWorld();
    ndc.copy(feet).project(dreamCamera);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const x = bounded(.5 + ndc.x * .5 + offsetX.valueAsNumber / 100, .18, .86) * w;
    const y = (1 - bounded(.5 + ndc.y * .5 + offsetY.valueAsNumber / 100, .09, .36)) * h;
    const desiredHeight = size.valueAsNumber / 100 * h;
    let height = desiredHeight;
    let width = height / 1.55;
    for (const key of poses) {
      const image = loaded[key];
      if (!image) continue;
      const ratio = image.naturalWidth / image.naturalHeight;
      const fittedHeight = Math.min(desiredHeight, w * .49 / ratio, (y - 12) / shoe[key][1],
        (x - 10) / (ratio * shoe[key][0]), (w - x - 10) / (ratio * (1 - shoe[key][0])));
      const fittedWidth = fittedHeight * ratio;
      const left = x - fittedWidth * shoe[key][0];
      image.style.cssText = `left:${left}px;top:${y - fittedHeight * shoe[key][1]}px;width:${fittedWidth}px;height:${fittedHeight}px`;
      if (selected === key) { height = fittedHeight; width = fittedWidth; }
    }
    shadow.style.cssText = `--contact-x:${x}px;--contact-y:${y}px;--contact-width:${width * .35}px;--contact-height:${height * .054}px;--contact-opacity:${dream * shadowStrength.valueAsNumber / 100}`;
    const calm = selected === 'b';
    const light = glow.valueAsNumber / 100;
    for (const [i, mote] of motes.entries()) {
      const t = (age * (calm ? .066 : .118) + i * .193) % 1;
      const visible = rise(t, 0, .22) * (1 - rise(t,.68,1)) * dream;
      // The leading two petals pass at hand height. The others stay away from the face.
      const dx = i < 2 ? (.20 + .44 * t) : (.13 + i * .067) * (i % 2 ? -1 : 1) + .09 * Math.sin(age * .37 + i);
      mote.style.cssText = `left:${x + dx * width}px;top:${y - height * (i < 2 ? .59 + .06 * Math.sin(t * Math.PI) : .22 + i * .064)}px;opacity:${reduced || !selected ? 0 : visible * (i < 2 ? Math.min(1,count / 20) : light)};rotate:${t * 115}deg`;
    }
    const flight = (age + 7) % 17;
    const flutter = calm && !reduced ? rise(flight, 0, 1.1) * (1 - rise(flight, 3.5, 5.8)) * dream : 0;
    butterfly.style.cssText = `left:${x + width * (.35 + flight * .09)}px;top:${y - height * (.46 + .06 * Math.sin(flight * 1.2))}px;opacity:${flutter}`;
    return dreamCamera;
  }

  return { update, close, ready, portraitPosition: worldPortrait.position, active: () => mode !== 'idle', dispose: () => controller.abort() };
}
