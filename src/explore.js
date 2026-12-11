import './explore.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createMotion, inspectRig } from './rig.js';
import { createGroundShadow, createMeadow } from './meadow.js';

const $ = selector => document.querySelector(selector);
const notice = $('#notice');
const world = $('#world');
const joystick = $('#joystick');
const jumpButton = $('#jump');
const clamp = THREE.MathUtils.clamp;
const ease = THREE.MathUtils.smoothstep;
const damp = THREE.MathUtils.damp;
const TAU = 2 * Math.PI;
const topSpeed = 0.59;

function bindMovement(queueJump) {
  const input = new THREE.Vector2();
  const stick = new THREE.Vector2();
  const keys = new Set();
  const directions = {
    KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
    KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
  };
  let pointer;
  function updateStick(event) {
    const rect = joystick.getBoundingClientRect();
    const radius = rect.width * 0.37;
    stick.set((event.clientX - rect.left - rect.width / 2) / radius,
      -(event.clientY - rect.top - rect.height / 2) / radius).clampLength(0, 1);
    joystick.firstElementChild.style.transform = 'translate(' + stick.x * radius + 'px,' + -stick.y * radius + 'px)';
  }
  function release() {
    pointer = undefined;
    stick.set(0, 0);
    joystick.firstElementChild.style.transform = '';
  }
  joystick.addEventListener('pointerdown', event => {
    if (pointer !== undefined || event.button !== 0) return;
    pointer = event.pointerId;
    joystick.setPointerCapture(pointer);
    updateStick(event);
  });
  joystick.addEventListener('pointermove', event => { if (event.pointerId === pointer) updateStick(event); });
  joystick.addEventListener('lostpointercapture', event => { if (event.pointerId === pointer) release(); });
  jumpButton.addEventListener('click', queueJump);
  window.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.code === 'Space' && !(event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement)) {
      event.preventDefault();
      if (!event.repeat) queueJump();
    }
    if (directions[event.code]) {
      event.preventDefault();
      keys.add(event.code);
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  const clear = () => { keys.clear(); release(); };
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
  return () => {
    input.copy(stick);
    for (const key of keys) {
      input.x += directions[key][0];
      input.y += directions[key][1];
    }
    return input.clampLength(0, 1);
  };
}

function bindTaps(canvas, tap) {
  const pointers = new Set();
  let candidate;
  canvas.addEventListener('pointerdown', event => {
    pointers.add(event.pointerId);
    candidate = pointers.size === 1 && event.button === 0
      ? { id: event.pointerId, x: event.clientX, y: event.clientY, then: performance.now() }
      : undefined;
  });
  canvas.addEventListener('pointermove', event => {
    if (candidate?.id === event.pointerId &&
        Math.hypot(event.clientX - candidate.x, event.clientY - candidate.y) > 7) candidate = undefined;
  });
  canvas.addEventListener('pointerup', event => {
    if (candidate?.id === event.pointerId && performance.now() - candidate.then < 420) tap(event);
    candidate = undefined;
    pointers.delete(event.pointerId);
  });
  for (const type of ['pointercancel', 'lostpointercapture']) canvas.addEventListener(type, event => {
    if (candidate?.id === event.pointerId) candidate = undefined;
    pointers.delete(event.pointerId);
  });
}

async function start() {
  const scene = new THREE.Scene();
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.domElement.setAttribute('aria-label', '拖动调整视角，双指或滚轮缩放');
  world.append(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(51, 1, 0.025, 64);
  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enableDamping = true;
  orbit.enablePan = false;
  orbit.minDistance = 0.92;
  orbit.maxDistance = 5.4;
  orbit.minPolarAngle = 0.52;
  orbit.maxPolarAngle = 1.45;
  orbit.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
  function resize() {
    camera.aspect = world.clientWidth / Math.max(1, world.clientHeight);
    camera.updateProjectionMatrix();
    renderer.setSize(world.clientWidth, world.clientHeight, false);
  }
  new ResizeObserver(resize).observe(world);
  resize();

  const animateMeadow = createMeadow(scene);
  const shadow = createGroundShadow();
  scene.add(shadow);
  const { scene: model } = await new GLTFLoader().loadAsync(new URL('../assets/moon_smart_rig.glb', document.baseURI).href);
  const rig = inspectRig(model, document.createElement('div'));
  const center = rig.box.getCenter(new THREE.Vector3());
  const actor = new THREE.Group();
  const lift = new THREE.Group();
  lift.position.set(-center.x, -rig.box.min.y, -center.z);
  lift.add(model);
  actor.add(lift);
  scene.add(actor);
  actor.updateMatrixWorld(true);
  const motion = createMotion(rig, lift);
  const velocity = new THREE.Vector3();
  const targetVelocity = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const follow = new THREE.Vector3();
  const shift = new THREE.Vector3();
  const params = { speed: 1, softness: 0.65, amplitude: 1, wind: 1 };
  const travel = {
    gait: 0, pace: 0, turn: 0, force: 0, height: 0, air: 0, compression: 0,
    jumpFollow: 0, wind: 0, cycle: 0, touchedEar: '', earPulse: 0,
  };
  let time = 0;
  let jumpAge = 0;
  let verticalSpeed = 0;
  let jumpState = 'ground';
  let windEnabled = true;
  let interactionUntil = 0;
  let earUntil = 0;
  let emotion = false;

  function resetView() {
    orbit.target.copy(actor.position).add(new THREE.Vector3(0, 0.32, 0));
    camera.position.copy(orbit.target).add(new THREE.Vector3(0.52, 0.45, 1.68 / Math.min(1, camera.aspect + 0.4)));
    orbit.update();
  }
  resetView();
  $('#reset').addEventListener('click', resetView);
  $('#wind').addEventListener('click', event => {
    windEnabled = !windEnabled;
    event.currentTarget.setAttribute('aria-pressed', String(windEnabled));
    event.currentTarget.textContent = windEnabled ? '微风 · 开' : '微风 · 关';
  });
  const readInput = bindMovement(() => {
    if (jumpState !== 'ground') return;
    if (emotion) motion.switchMode('idle');
    emotion = false;
    jumpState = 'charge';
    jumpAge = 0;
  });

  const hitZones = [];
  function addZone(bone, part, x, y, z, radius) {
    const point = model.localToWorld(new THREE.Vector3(x, y, z));
    hitZones.push({ bone, point: bone.worldToLocal(point), part, radius });
  }
  const { leftEar, rightEar, head, body } = rig.groups;
  addZone(leftEar[1], 'left', 0.058, 0.511, 0.002, 0.065);
  addZone(leftEar[2], 'left', -0.009, 0.548, 0.004, 0.055);
  addZone(rightEar[1], 'right', -0.102, 0.406, 0.006, 0.066);
  addZone(rightEar[2], 'right', -0.19, 0.332, 0.006, 0.069);
  addZone(head[0], 'curious', 0.062, 0.312, 0.044, 0.134);
  addZone(body[1], 'happy', 0.063, 0.139, 0.023, 0.106);
  const raycaster = new THREE.Raycaster();
  const sphere = new THREE.Sphere();
  const intersection = new THREE.Vector3();
  const pointer = new THREE.Vector2();

  bindTaps(renderer.domElement, event => {
    if (time < interactionUntil || velocity.length() > 0.23 || jumpState !== 'ground') return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height);
    raycaster.setFromCamera(pointer, camera);
    let part;
    let distance = Infinity;
    for (const zone of hitZones) {
      zone.bone.localToWorld(sphere.center.copy(zone.point));
      sphere.radius = zone.radius;
      if (!raycaster.ray.intersectSphere(sphere, intersection)) continue;
      const depth = raycaster.ray.origin.distanceTo(intersection);
      if (depth >= distance) continue;
      distance = depth;
      part = zone.part;
    }
    if (!part) return;
    interactionUntil = time + 0.75;
    if (part === 'left' || part === 'right') {
      travel.touchedEar = part;
      earUntil = time + 0.80;
    } else {
      motion.switchMode(part);
      emotion = true;
    }
  });

  function updateJump(dt) {
    jumpAge += dt;
    travel.compression = 0;
    travel.air = 0;
    travel.jumpFollow = 0;
    if (jumpState === 'charge') {
      travel.compression = 0.82 * ease(jumpAge, 0, 0.12);
      travel.jumpFollow = -0.22 * travel.compression;
      if (jumpAge >= 0.14) {
        jumpState = 'air';
        jumpAge = 0;
        verticalSpeed = 0.90;
      }
    } else if (jumpState === 'air') {
      const height = travel.height + verticalSpeed * dt - 1.95 * dt * dt;
      verticalSpeed -= 3.9 * dt;
      travel.height = Math.max(0, height);
      travel.air = ease(travel.height, 0, 0.065);
      travel.jumpFollow = clamp(verticalSpeed / 0.90, -1, 1) * 0.8;
      if (height <= 0) {
        jumpState = 'land';
        jumpAge = 0;
      }
    } else if (jumpState === 'land') {
      travel.compression = ease(jumpAge, 0, 0.075) * (1 - ease(jumpAge, 0.075, 0.25));
      travel.jumpFollow = -0.8 * (1 - ease(jumpAge, 0, 0.23));
      if (jumpAge >= 0.25) jumpState = 'ground';
    }
  }

  function update(dt) {
    time += dt;
    const axis = readInput();
    const strength = ease(axis.length(), 0.09, 1);
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    right.set(-forward.z, 0, forward.x);
    targetVelocity.copy(forward).multiplyScalar(axis.y).addScaledVector(right, axis.x).normalize().multiplyScalar(strength * topSpeed);
    const distance = actor.position.length();
    if (distance > 10.8) {
      const outward = targetVelocity.dot(actor.position) / distance;
      targetVelocity.addScaledVector(actor.position, -Math.max(0, outward) / distance * ease(distance, 10.8, 11.8));
    }
    const oldSpeed = velocity.length();
    velocity.lerp(targetVelocity, 1 - Math.exp(-dt * (strength ? 6 : 7.5)));
    if (velocity.lengthSq() < 0.000016 && strength === 0) velocity.set(0, 0, 0);
    actor.position.addScaledVector(velocity, dt).clampLength(0, 11.85);
    const speed = velocity.length();
    travel.force = damp(travel.force, clamp((speed - oldSpeed) / dt / 3, -1, 1), 9, dt);
    let turn = 0;
    if (speed > 0.035) {
      const angle = Math.atan2(velocity.x, velocity.z) - actor.rotation.y;
      turn = clamp(Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * 8)), -7 * dt, 7 * dt);
      actor.rotation.y += turn;
    }
    travel.turn = damp(travel.turn, clamp(turn / dt / 5, -1, 1), 11, dt);
    travel.pace = ease(speed, 0.24, topSpeed);
    updateJump(dt);
    travel.gait = damp(travel.gait, ease(speed, 0.012, 0.24) * (1 - travel.air), 11, dt);
    travel.cycle = (travel.cycle + dt * TAU * (1.15 + 2.3 * ease(speed, 0, topSpeed)) * ease(speed, 0.002, 0.085)) % TAU;
    travel.wind = damp(travel.wind, windEnabled ? 0.32 + 0.22 * Math.sin(time * 0.91 + 0.43 * Math.sin(time * 0.37)) : 0, 4, dt);
    const tapAge = 0.80 - (earUntil - time);
    travel.earPulse = time < earUntil ? Math.sin(tapAge * 19) * Math.exp(-tapAge * 4.4) : 0;
    if (emotion && speed > 0.28) {
      motion.switchMode('idle');
      emotion = false;
    }
    actor.updateMatrixWorld(true);
    if (motion.update(dt, params, 'both', false, travel)) emotion = false;
    shadow.position.x = actor.position.x;
    shadow.position.z = actor.position.z;
    shadow.scale.setScalar(1 + travel.height * 2);
    shadow.material.opacity = 0.91 - travel.height * 1.9;
    animateMeadow(time, travel.wind);
    follow.copy(actor.position);
    follow.y = 0.32 + travel.height * 0.34;
    shift.subVectors(follow, orbit.target).multiplyScalar(1 - Math.exp(-dt * 8));
    orbit.target.add(shift);
    camera.position.add(shift);
    orbit.update(dt);
  }

  let frameId;
  let last;
  let active = true;
  let contextLost = false;
  function frame(now) {
    if (last !== undefined) update(Math.max(0.0001, Math.min(0.04, (now - last) / 1000)));
    last = now;
    renderer.render(scene, camera);
    frameId = requestAnimationFrame(frame);
  }
  function resume() {
    cancelAnimationFrame(frameId);
    last = undefined;
    if (active && !document.hidden && !contextLost) frameId = requestAnimationFrame(frame);
  }
  window.addEventListener('pagehide', () => { active = false; resume(); });
  window.addEventListener('pageshow', () => { active = true; resume(); });
  document.addEventListener('visibilitychange', resume);
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    contextLost = true;
    notice.hidden = false;
    notice.textContent = '图形暂时中断，正在等待恢复…';
    resume();
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    notice.hidden = true;
    resume();
  });
  notice.hidden = true;
  joystick.hidden = jumpButton.hidden = false;
  resume();
}

start().catch(error => {
  console.error(error);
  notice.hidden = false;
  notice.textContent = '无法加载探索场景，请使用支持 WebGL 2 的浏览器。';
});
