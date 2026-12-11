import './style.css';
import './styling.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createMotion, inspectRig } from './rig.js';
import { createOrnaments } from './ornaments.js';
import { bindCompanionTouch, createCompanionMotion } from './companion-motion.js';

const $ = selector => document.querySelector(selector);
const stage = $('#stage');
const status = $('#status');
const options = [...document.querySelectorAll('[data-group]')];
const defaults = { motion: 'idle', mark: 'none', flower: 'none', light: 'day' };
const state = { ...defaults, size: 10, glow: 42 };
let paused = false;

async function load() {
  const scene = new THREE.Scene();
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.setAttribute('aria-label', '月的三维造型预览');
  stage.append(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.015, 10);
  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enablePan = false;
  orbit.enableDamping = true;
  orbit.minDistance = 0.46;
  orbit.maxDistance = 2.7;
  orbit.minPolarAngle = 0.48;
  orbit.maxPolarAngle = Math.PI / 2 + 0.045;
  orbit.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;

  const ambient = new THREE.HemisphereLight();
  const key = new THREE.DirectionalLight();
  const fill = new THREE.DirectionalLight();
  const rim = new THREE.DirectionalLight();
  key.position.set(-2, 3, 4);
  fill.position.set(1, 0.25, 3);
  rim.position.set(2, 2, -3);
  scene.add(ambient, key, fill, rim);

  function lighting() {
    const night = state.light === 'night';
    stage.classList.toggle('night', night);
    ambient.color.set(night ? 0xc5c9fa : 0xfff6f1);
    ambient.groundColor.set(night ? 0x8883c1 : 0xe5d4d1);
    ambient.intensity = night ? 1.55 : 2.12;
    key.color.set(night ? 0xc4cfff : 0xffeddf);
    key.intensity = night ? 0.88 : 1.55;
    fill.color.set(night ? 0xffe5e4 : 0xfff4e7);
    fill.intensity = night ? 0.69 : 0.33;
    rim.color.set(night ? 0xacbbff : 0xf3e6ff);
    rim.intensity = night ? 0.83 : 0.65;
  }

  const { scene: model } = await new GLTFLoader().loadAsync(new URL('../assets/moon_smart_rig.glb', document.baseURI).href);
  const rig = inspectRig(model, document.createElement('div'));
  const center = rig.box.getCenter(new THREE.Vector3());
  const lift = new THREE.Group();
  lift.position.set(-center.x, -rig.box.min.y, -center.z);
  lift.add(model);
  scene.add(lift);
  lift.updateMatrixWorld(true);
  const ornament = createOrnaments(scene, model, rig);
  const motion = createMotion(rig, lift);
  const params = { speed: 0.67, amplitude: 0.42, softness: 0.83, wind: 0 };
  const companion = createCompanionMotion();
  const travel = { portrait: companion.pose, gait: 0, pace: 0, force: 0, turn: 0, height: 0, cycle: 0, wind: 0 };

  bindCompanionTouch(renderer.domElement, camera, model, rig.feet[0].mesh, (part, side) => {
    if (!paused && companion.touch(part, side)) {
      state.motion = part;
      syncMotion();
    }
  });

  const petalGeometry = new THREE.SphereGeometry(1, 9, 6);
  const petalMaterial = new THREE.MeshStandardMaterial({ color: 0xf0b7cb, roughness: 1 });
  const petals = Array.from({ length: 8 }, () => {
    const petal = new THREE.Mesh(petalGeometry, petalMaterial);
    petal.scale.set(0.010, 0.016, 0.0016);
    petal.visible = false;
    scene.add(petal);
    return petal;
  });

  function setView(angle) {
    orbit.target.set(0.008, 0.365, 0.013);
    const distance = Math.max(0.96, 0.77 / camera.aspect);
    camera.position.copy(orbit.target).add(new THREE.Vector3(Math.sin(angle) * distance, 0.06, Math.cos(angle) * distance));
    orbit.update();
  }
  function resize() {
    camera.aspect = stage.clientWidth / Math.max(stage.clientHeight, 1);
    camera.updateProjectionMatrix();
    renderer.setSize(stage.clientWidth, stage.clientHeight, false);
  }
  new ResizeObserver(resize).observe(stage);
  resize();
  setView(Math.PI / 5);
  $('#front').addEventListener('click', () => setView(0));
  $('#reset').addEventListener('click', () => setView(Math.PI / 5));

  let dirty = true;
  function syncMotion() {
    for (const button of options.filter(button => button.dataset.group === 'motion')) {
      button.setAttribute('aria-pressed', String(state.motion === button.dataset.value));
    }
  }
  function sync() {
    syncMotion();
    for (const button of options.filter(button => button.dataset.group !== 'motion')) {
      button.setAttribute('aria-pressed', String(state[button.dataset.group] === button.dataset.value));
    }
    for (const input of document.querySelectorAll('input[type=range]')) {
      const n = state[input.id] = input.valueAsNumber;
      $('#' + input.id + '-output').value = /-x$|-y$/.test(input.id) ? String(n) : n + '%';
    }
    $('#pause').setAttribute('aria-pressed', String(paused));
    $('#pause').textContent = paused ? '继续动作' : '暂停动作';
    lighting();
    dirty = true;
  }
  for (const button of options) button.addEventListener('click', () => {
    state[button.dataset.group] = button.dataset.value;
    if (button.dataset.group === 'motion') companion.play(state.motion);
    sync();
  });
  $('#styling').addEventListener('input', sync);
  $('#pause').addEventListener('click', () => { paused = !paused; sync(); });
  $('#defaults').addEventListener('click', () => {
    $('#styling').reset();
    Object.assign(state, defaults);
    companion.play('idle');
    paused = false;
    sync();
  });
  sync();
  status.hidden = true;
  $('#choices').disabled = false;

  let frameId;
  let previous;
  let time = 0;
  let active = true;
  let lost = false;
  function frame(timestamp) {
    const dt = previous === undefined ? 0 : Math.min((timestamp - previous) / 1000, 0.04);
    previous = timestamp;
    if (!paused) {
      time += dt;
      const acting = companion.update(dt, $('#automatic').checked);
      if (state.motion !== acting) {
        state.motion = acting;
        syncMotion();
      }
      const wind = $('#breeze').checked || acting === 'breeze';
      travel.wind = THREE.MathUtils.damp(travel.wind, wind ? 0.38 + 0.24 * Math.sin(time * 0.83 + 0.55 * Math.sin(time * 0.37)) : 0, 2.2, dt);
      motion.update(dt, params, 'both', false, travel);
    }
    if (!paused || dirty) {
      ornament(state);
      for (const [i, petal] of petals.entries()) {
        petal.visible = $('#petals').checked;
        if (!petal.visible) continue;
        const phase = (time * (0.051 + i * 0.003) + i * 0.137) % 1;
        const drift = time * 0.45 + i * 1.7;
        petal.position.set((i % 2 ? -1 : 1) * (0.37 + i * 0.023 + 0.042 * Math.sin(drift)),
          0.91 - phase * 1.02, -0.20 - 0.036 * i);
        petal.rotation.set(drift * 0.83, drift * 0.6, 0.65 * Math.sin(drift));
      }
      dirty = false;
    }
    orbit.update(dt);
    renderer.render(scene, camera);
    frameId = requestAnimationFrame(frame);
  }
  function resume() {
    cancelAnimationFrame(frameId);
    previous = undefined;
    if (active && !lost && !document.hidden) frameId = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('pagehide', () => { active = false; resume(); });
  window.addEventListener('pageshow', () => { active = true; resume(); });
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    lost = true;
    status.hidden = false;
    status.textContent = '图形已暂停，正在等待浏览器恢复…';
    resume();
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => { lost = false; status.hidden = true; resume(); });
  resume();
}

load().catch(error => {
  console.error(error);
  status.hidden = false;
  status.textContent = '无法加载造型预览，请使用支持 WebGL 2 的浏览器。';
});
