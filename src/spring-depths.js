import './spring-depths.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createMotion, inspectRig } from './rig.js';
import { createCompanionMotion } from './companion-motion.js';
import { createGroundShadow } from './meadow.js';
import { createLandscape, stone } from './spring-landscape.js';
import { createSpringParticles } from './spring-particles.js';

const byId = id => document.getElementById(id);
const stage = byId('stage');
const status = byId('status');
const panel = byId('test-panel');
const toggle = byId('panel-toggle');
const breeze = byId('breeze');
const petals = byId('petals');
const gold = byId('gold');
const micro = byId('motion');
const reset = byId('reset');
toggle.addEventListener('click', () => {
  panel.hidden = !panel.hidden;
  toggle.setAttribute('aria-expanded', String(!panel.hidden));
  toggle.textContent = panel.hidden ? '测试面板' : '隐藏面板';
});
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  breeze.checked = false;
  micro.checked = false;
}

function dispose(root) {
  const resources = new Set();
  root.traverse(object => {
    if (object.isInstancedMesh) resources.add(object);
    if (object.geometry) resources.add(object.geometry);
    if (object.skeleton) resources.add(object.skeleton);
    for (const material of [object.material].flat().filter(Boolean)) {
      resources.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
    }
  });
  for (const resource of resources) resource.dispose();
}

async function start() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd8e9f3);
  scene.fog = new THREE.FogExp2(0xd5e5ed, .048);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.45));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.setAttribute('aria-label', '瀑布旁的三维观景场景');
  stage.append(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 90);
  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enablePan = false;
  orbit.enableDamping = true;
  orbit.minDistance = 6.55;
  orbit.maxDistance = 10.35;
  orbit.minAzimuthAngle = -.18;
  orbit.maxAzimuthAngle = .43;
  orbit.minPolarAngle = 1.24;
  orbit.maxPolarAngle = 1.57;
  orbit.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;

  const sky = new THREE.HemisphereLight(0xfffaf4, 0xd5dcd4, 1.85);
  const sun = new THREE.DirectionalLight(0xffeed9, 1.8);
  sun.position.set(-3, 7, 4);
  const fill = new THREE.DirectionalLight(0xfffbf4, .55);
  fill.position.set(4, 1.6, 5);
  const rim = new THREE.DirectionalLight(0xe6f1ff, .8);
  rim.position.set(1, 6, -3);
  scene.add(sky, sun, fill, rim);

  const water = createLandscape(scene);
  const particles = createSpringParticles(scene);
  const actor = new THREE.Group();
  actor.position.set(stone.x, stone.y + .008, stone.z);
  actor.rotation.y = -.53;
  scene.add(actor);
  const shadow = createGroundShadow();
  actor.add(shadow);

  function resize() {
    const width = Math.max(stage.clientWidth, 1);
    const height = Math.max(stage.clientHeight, 1);
    camera.aspect = width / height;
    // Keep both banks in frame on narrow screens, including after rotating an iPad.
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(17)) * Math.max(1, .99 / camera.aspect)));
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    particles.resize(renderer.domElement.height);
  }
  function resetView() {
    orbit.reset();
    orbit.target.set(-.05, 1.79, -.47);
    camera.position.set(.66, 2.84, 8.59);
    orbit.update();
    orbit.saveState();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  reset.addEventListener('click', resetView);
  resize();
  resetView();

  let destroyed = false;
  let frameId = 0;
  let previous;
  let time = 0;
  let lost = false;
  let moon;
  function stop() {
    cancelAnimationFrame(frameId);
    frameId = 0;
    previous = undefined;
  }
  function resume() {
    if (!lost && !destroyed && !document.hidden && !frameId) frameId = requestAnimationFrame(frame);
  }
  function frame(timestamp) {
    frameId = 0;
    const dt = previous === undefined ? 0 : Math.min((timestamp - previous) / 1000, .05);
    previous = timestamp;
    time += dt;
    const gust = particles.update(time, breeze.checked, petals.checked, gold.checked);
    water(time, gust);
    moon?.(dt, gust);
    orbit.update(dt);
    renderer.render(scene, camera);
    resume();
  }
  function contextLost(event) {
    event.preventDefault();
    lost = true;
    stop();
    status.hidden = false;
    status.textContent = '画面暂时中断，正在等待恢复…';
  }
  function contextRestored() {
    lost = false;
    status.hidden = Boolean(moon);
    resume();
  }
  function visibility() {
    if (document.hidden) stop();
    else resume();
  }
  function exit(event) {
    stop();
    if (event.persisted) return;
    destroyed = true;
    observer.disconnect();
    reset.removeEventListener('click', resetView);
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pageshow', resume);
    window.removeEventListener('pagehide', exit);
    renderer.domElement.removeEventListener('webglcontextlost', contextLost);
    renderer.domElement.removeEventListener('webglcontextrestored', contextRestored);
    orbit.dispose();
    dispose(scene);
    renderer.dispose();
    renderer.domElement.remove();
  }
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', exit);
  window.addEventListener('pageshow', resume);
  renderer.domElement.addEventListener('webglcontextlost', contextLost);
  renderer.domElement.addEventListener('webglcontextrestored', contextRestored);

  try {
    const { scene: model } = await new GLTFLoader().loadAsync(new URL('../assets/moon_smart_rig.glb', document.baseURI).href);
    if (destroyed) {
      dispose(model);
      return;
    }
    const rig = inspectRig(model, document.createElement('div'));
    const center = rig.box.getCenter(new THREE.Vector3());
    const lift = new THREE.Group();
    lift.position.set(-center.x, -rig.box.min.y, -center.z);
    lift.add(model);
    actor.scale.setScalar(1.50 / (rig.box.max.y - rig.box.min.y));
    // Keep the shared foot correction in local rig coordinates.
    lift.updateMatrixWorld(true);
    const motion = createMotion(rig, lift);
    const companion = createCompanionMotion();
    const params = { speed: .60, amplitude: .36, softness: .84, wind: 0 };
    const travel = { portrait: companion.pose, gait: 0, pace: 0, force: 0, turn: 0, height: 0, cycle: 0, wind: 0 };
    let age = 0;
    let nextLook = 9;
    let direction = 1;
    moon = (dt, gust) => {
      if (!micro.checked) return;
      age += dt;
      if (age > nextLook) {
        companion.play('head', direction);
        direction *= -1;
        nextLook = age + 13 + Math.random() * 8;
      }
      companion.update(dt, false);
      travel.wind = gust * .13;
      actor.remove(lift);
      motion.update(dt, params, 'both', false, travel);
      actor.add(lift);
    };
    actor.add(lift);
    status.hidden = !lost;
  } catch (error) {
    status.hidden = false;
    status.textContent = '月的模型加载失败，请重新载入页面。';
    console.error(error);
  }
  resume();
}

start().catch(error => {
  status.textContent = '无法启动三维场景，请确认浏览器可使用 WebGL 2 后重试。';
  console.error(error);
});
