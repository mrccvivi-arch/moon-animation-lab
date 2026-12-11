import './style.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createMotion, inspectRig } from './rig.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const stage = $('#stage');
const status = $('#status');
const controls = $('#controls');
const params = {};
const sliders = $$('.sliders input');
const modeButtons = $$('[data-mode]');
const earButtons = $$('[data-ear]');
const viewButtons = $$('[data-view]');
let ear = 'both';
let testing = true;
let paused = false;

function select(buttons, active) {
  for (const button of buttons) button.setAttribute('aria-pressed', String(button === active));
}

function readSliders() {
  for (const input of sliders) {
    params[input.id] = input.valueAsNumber;
    const output = document.querySelector('output[for="' + input.id + '"]');
    output.value = input.id === 'speed' ? params.speed.toFixed(2) + '×' : Math.round(input.valueAsNumber * 100) + '%';
  }
}

for (const input of sliders) input.addEventListener('input', readSliders);
$('#defaults').addEventListener('click', () => {
  for (const input of sliders) input.value = input.defaultValue;
  readSliders();
});
readSliders();

function makeContactShadow() {
  const buffer = document.createElement('canvas');
  buffer.width = buffer.height = 128;
  const context = buffer.getContext('2d');
  const tone = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  tone.addColorStop(0, '#4b3552aa');
  tone.addColorStop(0.40, '#4b35525c');
  tone.addColorStop(1, '#4b355200');
  context.fillStyle = tone;
  context.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(buffer);
  map.colorSpace = THREE.SRGBColorSpace;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.57, 0.41),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0.77 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.0002;
  return shadow;
}

async function start() {
  const scene = new THREE.Scene();
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.setAttribute('aria-label', '月的三维模型，可用方向键旋转');
  renderer.domElement.tabIndex = 0;
  stage.append(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    status.hidden = false;
    status.textContent = '3D 图形已暂停，正在等待浏览器恢复…';
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => { status.hidden = true; });

  const camera = new THREE.PerspectiveCamera(33, 1, 0.025, 12);
  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enablePan = false;
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.10;
  orbit.minPolarAngle = 0.36;
  orbit.maxPolarAngle = Math.PI / 2 + 0.028;
  orbit.maxDistance = 4.2;
  orbit.minDistance = 0.58;
  orbit.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
  // OrbitControls uses arrows for panning, so provide keyboard orbit with the same motion as dragging.
  renderer.domElement.addEventListener('keydown', event => {
    const shift = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, 0.10], ArrowDown: [0, -0.10] }[event.key];
    if (!shift) return;
    event.preventDefault();
    const offset = camera.position.clone().sub(orbit.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta += shift[0];
    spherical.phi = THREE.MathUtils.clamp(spherical.phi + shift[1], orbit.minPolarAngle, orbit.maxPolarAngle);
    camera.position.copy(orbit.target).add(offset.setFromSpherical(spherical));
    orbit.update();
    select(viewButtons);
  });

  scene.add(new THREE.HemisphereLight(0xfff6f1, 0xe5d4d1, 2.12));
  const key = new THREE.DirectionalLight(0xffeddf, 1.62);
  key.position.set(-2, 3, 4);
  const rim = new THREE.DirectionalLight(0xf3e6ff, 0.72);
  rim.position.set(2.2, 2.4, -3);
  const fill = new THREE.DirectionalLight(0xfff4e7, 0.23);
  fill.position.set(1, 0.1, 3);
  scene.add(key, rim, fill);

  const platform = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.414, 0.026, 72),
    new THREE.MeshStandardMaterial({ color: 0xd4c5df, roughness: 0.98 }));
  platform.position.y = -0.013;
  scene.add(platform, makeContactShadow());

  function resize() {
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);
  resize();

  const encodedModel = document.querySelector('script[data-moon-glb]')?.textContent.trim();
  const url = encodedModel ? 'data:model/gltf-binary;base64,' + encodedModel
    : import.meta.env.BASE_URL + 'assets/moon_smart_rig.glb';
  const gltf = await new GLTFLoader().loadAsync(url);
  const model = gltf.scene;
  const rig = inspectRig(model, $('#rig-report'));
  const lift = new THREE.Group();
  const center = rig.box.getCenter(new THREE.Vector3());
  lift.position.set(-center.x, -rig.box.min.y, -center.z);
  lift.add(model);
  scene.add(lift);
  lift.updateMatrixWorld(true);
  const motion = createMotion(rig, lift);

  const skeleton = new THREE.SkeletonHelper(model);
  skeleton.material.depthTest = false;
  skeleton.material.transparent = true;
  skeleton.material.opacity = 0.86;
  skeleton.renderOrder = 4;
  skeleton.visible = false;
  scene.add(skeleton);

  $('#rig-summary').textContent = rig.bones.length + ' 根骨骼 · 原始贴图';
  $('#rig-details').hidden = false;

  function setView(view) {
    orbit.target.set(0, 0.286, 0);
    const distance = Math.max(1.48, 1.34 / camera.aspect);
    const azimuth = { side: Math.PI / 2, back: Math.PI }[view] ?? 0;
    camera.position.set(Math.sin(azimuth) * distance, 0.286 + distance * 0.13, Math.cos(azimuth) * distance);
    orbit.update();
    select(viewButtons, viewButtons.find(button => button.dataset.view === (view === 'reset' ? 'front' : view)));
  }

  setView('front');
  for (const button of viewButtons) button.addEventListener('click', () => setView(button.dataset.view));
  orbit.addEventListener('start', () => select(viewButtons));

  for (const button of modeButtons) button.addEventListener('click', () => {
    const { mode } = button.dataset;
    motion.switchMode(mode);
    select(modeButtons, button);
    $('#ear-picker').hidden = mode !== 'ears';
    $('#gust').hidden = mode !== 'wind';
    if (mode === 'ears') {
      testing = true;
      $('#ear-toggle').textContent = '停止测试';
    }
  });
  for (const button of earButtons) button.addEventListener('click', () => {
    ear = button.dataset.ear;
    testing = true;
    $('#ear-toggle').textContent = '停止测试';
    select(earButtons, button);
  });
  $('#ear-toggle').addEventListener('click', event => {
    testing = !testing;
    event.currentTarget.textContent = testing ? '停止测试' : '开始测试';
  });
  $('#gust').addEventListener('click', () => motion.switchMode('wind'));
  $('#bones').addEventListener('click', event => {
    skeleton.visible = !skeleton.visible;
    event.currentTarget.setAttribute('aria-pressed', String(skeleton.visible));
    event.currentTarget.lastChild.textContent = skeleton.visible ? ' 隐藏骨骼' : ' 显示骨骼';
  });
  $('#pause').addEventListener('click', event => {
    paused = !paused;
    event.currentTarget.querySelector('span').textContent = paused ? '继续' : '暂停';
    event.currentTarget.firstChild.textContent = paused ? '▷ ' : 'Ⅱ ';
  });
  $('#bones').disabled = false;
  controls.disabled = false;
  status.hidden = true;

  let previous;
  let frameId;
  function frame(timestamp) {
    const dt = previous === undefined ? 0 : Math.min((timestamp - previous) / 1000, 0.042);
    previous = timestamp;
    if (!paused && motion.update(dt, params, ear, testing)) {
      select(modeButtons, modeButtons.find(button => button.dataset.mode === 'idle'));
    }
    orbit.update(dt);
    renderer.render(scene, camera);
    frameId = requestAnimationFrame(frame);
  }
  let active = true;
  function resume() {
    cancelAnimationFrame(frameId);
    previous = undefined;
    if (active && !document.hidden) frameId = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('pagehide', () => { active = false; resume(); });
  window.addEventListener('pageshow', () => { active = true; resume(); });
  resume();
}

start().catch(error => {
  console.error(error);
  status.hidden = false;
  status.textContent = '无法加载 3D 预览。请确认浏览器支持 WebGL 2，并通过 HTTP 服务打开项目。';
});
