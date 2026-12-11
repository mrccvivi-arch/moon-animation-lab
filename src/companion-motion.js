import * as THREE from 'three';

const ease = THREE.MathUtils.smoothstep;
const hold = (time, rise, rest, end) => ease(time, 0, rise) * (1 - ease(time, rest, end));
const flutter = (time, delay) => {
  const t = time - delay;
  if (t <= 0 || t >= 1.18) return 0;
  return Math.sin(t * 11) * hold(t, 0.16, 0.28, 1.18);
};
const wait = (low, high) => THREE.MathUtils.lerp(low, high, Math.random());

export function createCompanionMotion() {
  const pose = { roll: 0, pitch: 0, left: 0, right: 0 };
  let now = 0;
  let active = 'idle';
  let started = 0;
  let side = 1;
  let touchedAt = -Infinity;
  let nextAuto = wait(12, 20);
  let nextTip = wait(4, 9);
  let tipAt = -Infinity;
  let tipSide = 1;

  function play(mode, direction = 1) {
    active = mode;
    started = now;
    side = direction;
    nextAuto = now + wait(12, 20);
  }

  function touch(part, direction) {
    if (now - touchedAt < 2.5) return false;
    touchedAt = now;
    play(part, direction);
    return true;
  }

  function update(dt, automatic) {
    now += dt;
    if (active === 'idle' && automatic && now >= nextAuto) play(Math.random() < 0.6 ? 'curious' : 'happy', Math.random() < 0.5 ? -1 : 1);
    if (now >= nextTip) {
      tipAt = now;
      tipSide = Math.random() < 0.5 ? -1 : 1;
      nextTip = now + wait(5, 11);
    }

    const age = now - started;
    let roll = 0, pitch = 0, left = 0, right = 0;
    if (active === 'idle') {
      const tip = 0.19 * flutter(now - tipAt, 0);
      if (tipSide > 0) left = tip;
      else right = tip;
    } else if (active === 'curious' || active === 'head') {
      const head = active === 'head';
      const tilt = hold(age, 0.48, 0.87, 1.95);
      roll = side * tilt * (head ? -0.043 : -0.063);
      const ear = head ? 0.21 * flutter(age, 0.14) : -0.36 * hold(age - 0.09, 0.41, 0.83, 1.72);
      if (side > 0) left = ear;
      else right = ear;
    } else if (active === 'happy') {
      pitch = -0.045 * hold(age, 0.36, 0.68, 1.48);
      left = 0.42 * flutter(age, 0.12);
      right = 0.38 * flutter(age, 0.34);
    } else if (active === 'left' || active === 'right') {
      if (active === 'left') left = 0.48 * flutter(age, 0.03);
      else right = 0.48 * flutter(age, 0.03);
    }

    pose.roll = THREE.MathUtils.damp(pose.roll, roll, 9, dt);
    pose.pitch = THREE.MathUtils.damp(pose.pitch, pitch, 9, dt);
    pose.left = left;
    pose.right = right;
    if (active !== 'idle' && active !== 'breeze' && age >= 2.05) play('idle');
    return active;
  }

  return { play, touch, update, pose };
}

export function bindCompanionTouch(canvas, camera, model, mesh, touch) {
  const ray = new THREE.Raycaster();
  const cursor = new THREE.Vector2();
  const pointers = new Set();
  let tap;
  canvas.addEventListener('pointerdown', event => {
    pointers.add(event.pointerId);
    tap = pointers.size === 1 && event.button === 0 ?
      { id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now() } : undefined;
  });
  canvas.addEventListener('pointermove', event => {
    if (tap?.id === event.pointerId && Math.hypot(tap.x - event.clientX, tap.y - event.clientY) > 7) tap = undefined;
  });
  canvas.addEventListener('pointerup', event => {
    const isTap = tap?.id === event.pointerId && performance.now() - tap.time < 430;
    tap = undefined;
    pointers.delete(event.pointerId);
    if (!isTap) return;
    const rect = canvas.getBoundingClientRect();
    cursor.set(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height);
    ray.setFromCamera(cursor, camera);
    const hit = ray.intersectObject(mesh, false)[0];
    if (!hit) return;
    const { x, y, z } = model.worldToLocal(hit.point);
    // Use the actual hit, with a small neutral band at the overlapping ear roots.
    if (y > 0.44) touch(y > 0.48 || x > -0.016 ? 'left' : 'right', Math.sign(x - 0.063) || 1);
    else if (y > 0.29 && x < -0.076 && z < 0.09) touch('right', -1);
    else if (y > 0.22) touch('head', Math.sign(x - 0.063) || 1);
  });
  for (const type of ['pointercancel', 'lostpointercapture']) canvas.addEventListener(type, event => {
    pointers.delete(event.pointerId);
    if (tap?.id === event.pointerId) tap = undefined;
  });
}
