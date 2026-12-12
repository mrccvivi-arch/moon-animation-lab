import * as THREE from 'three';

const onboardingKey = 'spring-depths-star-onboarding';

const keysFor = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyD: [1, 0], ArrowRight: [1, 0], KeyA: [-1, 0], ArrowLeft: [-1, 0],
};

export function createSpringStar(scene, camera, surface, obstacles, moon) {
  const joystick = document.getElementById('star-joystick');
  const altitude = document.getElementById('star-altitude');
  const speed = document.getElementById('star-speed');
  const heldLift = new Map();
  const upperLimit = 7.5;
  let route;
  const thumb = joystick.firstElementChild;
  const message = document.getElementById('star-hint');
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const keys = new Set();
  const stick = new THREE.Vector2();
  const input = new THREE.Vector2();
  const position = new THREE.Vector3(moon.x + .85, 0, moon.z + 2.25);
  position.y = (surface(position.x, position.z) ?? .025) + .52;
  const velocity = new THREE.Vector3();
  const forward = new THREE.Vector3(), right = new THREE.Vector3();
  const desired = new THREE.Vector3(), candidate = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const hits = [];
  const group = new THREE.Group();
  scene.add(group);
  let pointer;
  let age = 0;
  let nextDust = 0;
  let dustIndex = 0;
  let moved = false;
  let welcomed = false;
  let hintUntil = 0;
  let farHintAt = -Infinity;
  let enabled = false;
  let introduced = false;
  try { introduced = localStorage.getItem(onboardingKey) === 'yes'; } catch { /* Session-only fallback. */ }

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [stop, color] of [
    [0, '#fff8df'], [.24, '#fff0bc'], [.34, '#ffe6a2f5'],
    [.46, '#ffd48282'], [.67, '#ffc26933'], [1, '#ffc26900'],
  ]) glow.addColorStop(stop, color);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, depthWrite: false, toneMapped: false });
  const star = new THREE.Sprite(material);
  star.scale.setScalar(.648);
  group.add(star);
  const dust = Array.from({ length: 12 }, () => {
    const sprite = new THREE.Sprite(material.clone());
    sprite.scale.setScalar(.11);
    sprite.visible = false;
    group.add(sprite);
    return { sprite, born: -Infinity };
  });

  function hint(text, duration) {
    message.textContent = text;
    hintUntil = age + duration;
  }

  function clearInput() {
    keys.clear();
    heldLift.clear();
    route = undefined;
    pointer = undefined;
    stick.set(0, 0);
    thumb.style.translate = '';
  }

  function keyDown(event) {
    if (!enabled || !(event.code in keysFor || ['Space', 'ShiftLeft', 'ShiftRight'].includes(event.code)) || event.metaKey || event.ctrlKey || event.altKey
      || event.target.closest?.('input, select, textarea, button, a, [contenteditable]')) return;
    event.preventDefault();
    keys.add(event.code);
  }
  window.addEventListener('keydown', keyDown, options);
  window.addEventListener('keyup', event => keys.delete(event.code), options);
  window.addEventListener('blur', clearInput, options);

  function steer(event) {
    const rect = joystick.getBoundingClientRect();
    stick.set((event.clientX - rect.left - rect.width / 2) / (rect.width * .31),
      (rect.top + rect.height / 2 - event.clientY) / (rect.height * .31)).clampLength(0, 1);
    thumb.style.translate = `${stick.x * rect.width * .27}px ${-stick.y * rect.height * .27}px`;
  }
  joystick.addEventListener('pointerdown', event => {
    if (!enabled || pointer !== undefined || event.button !== 0) return;
    event.preventDefault();
    pointer = event.pointerId;
    joystick.setPointerCapture(pointer);
    steer(event);
  }, options);
  joystick.addEventListener('pointermove', event => {
    if (event.pointerId === pointer) steer(event);
  }, options);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    joystick.addEventListener(type, event => {
      if (event.pointerId !== pointer) return;
      pointer = undefined;
      stick.set(0, 0);
      thumb.style.translate = '';
    }, options);
  }

  for (const button of altitude.querySelectorAll('button')) {
    button.addEventListener('pointerdown', event => {
      if (!enabled || event.button !== 0) return;
      event.preventDefault();
      heldLift.set(event.pointerId, Number(button.dataset.lift));
      button.setPointerCapture(event.pointerId);
    }, options);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, event => heldLift.delete(event.pointerId), options);
    }
  }

  function active(value) {
    if (value !== enabled) {
      enabled = value;
      clearInput();
      velocity.set(0, 0, 0);
      group.visible = value;
      joystick.hidden = altitude.hidden = !value;
      message.classList.toggle('visible', value && age < hintUntil);
    }
  }

  function near() {
    return Math.hypot(position.x - moon.x, position.z - moon.z) <= 1.86 && Math.abs(position.y - moon.y - .65) <= 1.65;
  }

  const floorAt = (x, z) => (surface(x, z) ?? .025) + .21;

  function tryMove(x, y, z) {
    if (((x + 1.7) / 13.4) ** 2 + ((z - .15) / 11.7) ** 2 > 1) return false;
    if (y < moon.y + 1.64 && Math.hypot(x - moon.x, z - moon.z) < .63) return false;
    candidate.set(x, y, z);
    direction.subVectors(candidate, position);
    const distance = direction.length();
    if (distance < 1e-5) return false;
    ray.set(position, direction.divideScalar(distance));
    ray.far = distance + .15;
    hits.length = 0;
    if (ray.intersectObjects(obstacles, false, hits).length) return false;
    position.copy(candidate);
    return true;
  }

  function guideTo(destination, arrived) {
    clearInput();
    velocity.set(0, 0, 0);
    const end = destination.clone();
    end.y = Math.max(end.y, floorAt(end.x, end.z) + .25);
    const cruise = Math.max(6.7, position.y, end.y);
    route = { legs: [position.clone().setY(cruise), end.clone().setY(cruise), end], arrived };
  }

  function followRoute(dt) {
    const target = route.legs[0];
    direction.subVectors(target, position);
    const distance = direction.length();
    position.addScaledVector(direction, distance > 0 ? Math.min(1, dt * 9 / distance) : 0);
    if (distance <= dt * 9) {
      route.legs.shift();
      if (!route.legs.length) {
        const { arrived } = route;
        route = undefined;
        arrived();
      }
    }
    return distance > 0;
  }

  function update(dt, available, onApproach) {
    active(available);
    if (!enabled) return;
    const previousAge = age;
    age += dt;
    if (!introduced && previousAge === 0) hint('你化作了一颗小星星。', 2.65);
    else if (!introduced && previousAge < 3 && age >= 3 && !welcomed) hint('去月的身边看看吧。', 4);
    input.copy(stick);
    for (const code of keys) {
      const [x, y] = keysFor[code] ?? [0, 0];
      input.x += x;
      input.y += y;
    }
    input.clampLength(0, 1).multiplyScalar(input.length() ** .5);
    let up = keys.has('Space');
    let down = keys.has('ShiftLeft') || keys.has('ShiftRight');
    for (const value of heldLift.values()) {
      up ||= value === 1;
      down ||= value === -1;
    }
    const lift = Number(up) - Number(down);
    if (lift || input.lengthSq()) route = undefined;
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    right.set(-forward.z, 0, forward.x);
    desired.copy(forward).multiplyScalar(input.y * speed.valueAsNumber).addScaledVector(right, input.x * speed.valueAsNumber);
    velocity.lerp(desired, 1 - Math.exp(-dt * (input.lengthSq() ? 13 : 25)));
    if (!input.lengthSq() && velocity.lengthSq() < .009) velocity.set(0, 0, 0);
    const x = position.x + velocity.x * dt, z = position.z + velocity.z * dt;
    const vertical = lift ? THREE.MathUtils.clamp(position.y + lift * dt * 3.35, floorAt(position.x, position.z), upperLimit) : position.y;
    const step = (nextX, nextZ) => {
      if (nextX === position.x && nextZ === position.z) return false;
      const floor = floorAt(nextX, nextZ);
      if (floor > vertical + .11) return false;
      return tryMove(nextX, Math.max(vertical, floor), nextZ);
    };
    const advanced = route ? followRoute(dt)
      : step(x, z) || step(x, position.z) || step(position.x, z) || tryMove(position.x, vertical, position.z);
    moved ||= advanced;
    if (!advanced && velocity.lengthSq() > .08) velocity.multiplyScalar(.75);
    star.position.copy(position);
    star.position.y += Math.sin(age * 2.45) * (reduced.matches ? .014 : .035);

    if (!welcomed && moved && near()) {
      welcomed = true;
      introduced = true;
      try { localStorage.setItem(onboardingKey, 'yes'); } catch { /* Session-only fallback. */ }
      if (age > 2.65 || message.textContent !== '你化作了一颗小星星。') hintUntil = 0;
      onApproach();
    }
    message.classList.toggle('visible', age < hintUntil);
    if (advanced && (velocity.lengthSq() > .75 || lift || route) && age >= nextDust && !reduced.matches) {
      const speck = dust[dustIndex++ % dust.length];
      speck.born = age;
      speck.sprite.position.copy(star.position).addScaledVector(velocity, -.07);
      speck.sprite.position.y -= lift * .14;
      speck.sprite.position.x += (Math.random() - .5) * .085;
      speck.sprite.position.y += (Math.random() - .5) * .075;
      nextDust = age + .044;
    }
    for (const { sprite, born } of dust) {
      const life = 1 - (age - born) / .32;
      sprite.visible = life > 0;
      if (sprite.visible) {
        sprite.position.y += dt * .13;
        sprite.material.opacity = life * .68;
        sprite.scale.setScalar(.13 * life + .035);
      }
    }
  }

  function hintNear() {
    if (age - farHintAt < 2.4) return;
    farHintAt = age;
    hint('再靠近月一点。', 2.4);
  }

  group.visible = false;
  return { position, near, update, hintNear, clearInput, guideTo, dispose: () => controller.abort() };
}
