import './spring-depths.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createSpringApparition } from './spring-apparition.js';
import { createSpringCamera } from './spring-camera.js';
import { createMotion, inspectRig } from './rig.js';
import { createSpringStar } from './spring-star.js';
import { createSpringCompanion } from './spring-companion.js';
import { createGroundShadow } from './meadow.js';
import { createMoonlight } from './spring-moonlight.js';
import { bindSpringWardrobe } from './spring-wardrobe.js';
import { createMoonPlush } from './spring-plush.js';
import { createSpringGarden } from './spring-garden.js';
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
const findMoon = byId('find-moon');
const findApparition = byId('find-apparition');
const starMode = byId('star-mode');
const caption = document.querySelector('.scene-caption');
const hint = byId('camera-hint');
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

function createSpringSky() {
  const geometry = new THREE.SphereGeometry(63, 24, 12);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      zenith: { value: new THREE.Color(0xa6d0ed) },
      horizon: { value: new THREE.Color(0xf7efe2) },
    },
    vertexShader: `
      varying vec3 skyPosition;
      void main() {
        skyPosition = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 zenith, horizon;
      varying vec3 skyPosition;
      void main() {
        vec3 direction = normalize(skyPosition);
        float height = smoothstep(-.055, .31, direction.y);
        vec3 daylight = mix(horizon, zenith, height);
        float warmth = pow(max(0.0, dot(direction, normalize(vec3(-.62, .17, .65)))), 7.0);
        gl_FragColor = vec4(mix(daylight, vec3(1.0, .90, .75), warmth * .28), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(geometry, material);
  dome.renderOrder = -1;
  return dome;
}

async function start() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xe8ece6, .027);
  scene.add(createSpringSky());
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.45));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.setAttribute('aria-label', '瀑布旁的三维观景场景');
  stage.append(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(34, 1, .035, 90);

  const sky = new THREE.HemisphereLight(0xfff7e9, 0xe5dfd0, 1.51);
  const sun = new THREE.DirectionalLight(0xffefda, 2.14);
  sun.position.set(-4, 8, 3);
  const fill = new THREE.DirectionalLight(0xfff5e9, 1.10);
  fill.position.set(1.0, -.55, 4.8);
  const rim = new THREE.DirectionalLight(0xfff4e6, .69);
  rim.position.set(1, 6, -3);
  scene.add(sky, sun, fill, rim);

  const lightControls = byId('lighting-test');
  const sunlight = byId('spring-sun');
  const fogAmount = byId('spring-fog');
  const shimmer = byId('spring-shimmer');
  const petalCount = byId('spring-petal-count');
  byId('reset-lighting').addEventListener('click', () => {
    for (const input of lightControls.querySelectorAll('input')) {
      input.value = input.defaultValue;
      input.checked = input.defaultChecked;
    }
  });

  const { water, solids, gardenHeight, sway, waterfall, starObstacles } = createLandscape(scene);
  const garden = createSpringGarden(scene, gardenHeight);
  const showGarden = byId('garden');
  const particles = createSpringParticles(scene);
  const actor = new THREE.Group();
  actor.position.set(stone.x, stone.y + .008, stone.z);
  actor.rotation.y = -.53;
  scene.add(actor);
  const shadow = createGroundShadow();
  actor.add(shadow);
  const moonBounds = new THREE.Box3();
  const view = createSpringCamera(camera, renderer.domElement, solids, moonBounds, () => {
    hint.classList.add('faded');
  });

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
  const apparition = createSpringApparition(scene, renderer.domElement, camera, view, solids, moonBounds, gardenHeight);
  const star = createSpringStar(scene, camera, gardenHeight, starObstacles, actor.position);
  let exploring = true;
  let queuedView;
  let queuedLocator;
  apparition.ready.then(ready => { findApparition.disabled = !ready; });
  view.startFollowing(star.position);
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  function resetView() {
    if (apparition.active()) apparition.close();
    else if (exploring) view.startFollowing(star.position);
    else view.reset();
  }
  function applyView(mode) {
    exploring = mode === 'explore';
    star.clearInput();
    starMode.textContent = exploring ? '自由观景' : '操控小星星';
    starMode.setAttribute('aria-pressed', String(!exploring));
    if (exploring) view.startFollowing(star.position);
    else {
      view.reset();
      companion?.greet('welcome');
    }
    renderer.domElement.focus({ preventScroll: true });
  }
  function switchView(mode) {
    if (!apparition.active()) applyView(mode);
    else {
      queuedView = mode;
      apparition.close();
    }
  }
  function locateCharacter(human) {
    if (apparition.active()) {
      queuedLocator = human;
      apparition.close();
      return;
    }
    const target = human ? apparition.portraitPosition.clone().add(new THREE.Vector3(0, 1.69, 0))
      : moonBounds.getCenter(new THREE.Vector3());
    const eye = target.clone().add(human ? new THREE.Vector3(1.05, .65, 5.25)
      : new THREE.Vector3(-1.30, .28, 3.3));
    const focusCharacter = () => view.locate(target, eye);
    if (exploring) {
      const destination = target.clone();
      destination.x += human ? 1.25 : -.62;
      destination.y = human ? .85 : 1.04;
      destination.z += human ? 2.55 : 1.38;
      star.guideTo(destination, focusCharacter);
    } else focusCharacter();
    renderer.domElement.focus({ preventScroll: true });
  }
  const showMoon = () => locateCharacter(false);
  const showApparition = () => locateCharacter(true);
  const toggleMode = () => switchView(exploring ? 'observe' : 'explore');
  reset.addEventListener('click', resetView);
  findMoon.addEventListener('click', showMoon);
  findApparition.addEventListener('click', showApparition);
  starMode.addEventListener('click', toggleMode);
  resize();

  let destroyed = false;
  let frameId = 0;
  let previous;
  let time = 0;
  let lost = false;
  let moon;
  let plush;
  let moonlight;
  let wardrobe;
  let companion;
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
    const elapsed = previous === undefined ? 0 : (timestamp - previous) / 1000;
    const dt = Math.min(elapsed, .05);
    previous = timestamp;
    time += dt;
    const count = petals.checked ? petalCount.valueAsNumber : 0;
    sun.intensity = 2.14 * sunlight.valueAsNumber / 100;
    scene.fog.density = .027 * fogAmount.valueAsNumber / 100;
    const gust = particles.update(time, dt, breeze.checked, petals.checked, gold.checked, count);
    water(time, gust, shimmer.valueAsNumber / 100);
    sway(time, breeze.checked, gust);
    garden.update(time, gust, showGarden.checked, breeze.checked);
    if (queuedView && !apparition.active()) {
      applyView(queuedView);
      queuedView = undefined;
    }
    if (queuedLocator !== undefined && !apparition.active()) {
      locateCharacter(queuedLocator);
      queuedLocator = undefined;
    }
    star.update(dt, Boolean(moon) && exploring && !apparition.active(), () => companion.greet('approach'));
    moon?.(dt, gust, elapsed);
    if (wardrobe) moonlight(elapsed, wardrobe.state);
    if (!apparition.active()) view.update(dt, exploring ? star.position : undefined);
    companion?.render(!apparition.active());
    renderer.render(scene, apparition.update(elapsed, time, gust, count));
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
    if (document.hidden) {
      star.clearInput();
      stop();
    }
    else resume();
  }
  function exit(event) {
    stop();
    if (event.persisted) return;
    destroyed = true;
    observer.disconnect();
    reset.removeEventListener('click', resetView);
    findMoon.removeEventListener('click', showMoon);
    findApparition.removeEventListener('click', showApparition);
    starMode.removeEventListener('click', toggleMode);
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pageshow', resume);
    window.removeEventListener('pagehide', exit);
    renderer.domElement.removeEventListener('webglcontextlost', contextLost);
    renderer.domElement.removeEventListener('webglcontextrestored', contextRestored);
    apparition.dispose();
    view.dispose();
    wardrobe?.dispose();
    star.dispose();
    companion?.dispose();
    plush?.dispose();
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
    plush = createMoonPlush(rig.feet[0].mesh);
    const plushTest = byId('plush-test');
    const plushMode = byId('plush-mode');
    const softness = byId('plush-softness');
    const localLight = byId('moon-light');
    const outline = byId('plush-outline');
    function syncPlush() {
      softness.disabled = plushMode.value === 'original';
      outline.disabled = plushMode.value !== 'light';
      plush.update(plushMode.value, softness.valueAsNumber / 100, localLight.valueAsNumber / 100, outline.valueAsNumber / 100);
    }
    plushTest.addEventListener('input', syncPlush);
    byId('reset-plush').addEventListener('click', () => {
      for (const input of [softness, localLight, outline]) input.value = input.defaultValue;
      plushMode.selectedIndex = 1;
      syncPlush();
    });
    plushTest.disabled = false;
    syncPlush();
    const center = rig.box.getCenter(new THREE.Vector3());
    const lift = new THREE.Group();
    lift.position.set(-center.x, -rig.box.min.y, -center.z);
    lift.add(model);
    actor.scale.setScalar(1.50 / (rig.box.max.y - rig.box.min.y));
    // Keep the shared foot correction in local rig coordinates.
    lift.updateMatrixWorld(true);
    moonlight = createMoonlight(model, rig);
    actor.add(lift);
    actor.updateMatrixWorld(true);
    moonBounds.copy(rig.box).translate(lift.position).applyMatrix4(actor.matrixWorld);
    const plants = scene.getObjectByName('Spring garden');
    companion = createSpringCompanion(renderer.domElement, camera, model, rig, moonBounds, waterfall,
      () => exploring && star.near() ? star.position : undefined);
    wardrobe = bindSpringWardrobe(renderer.domElement, camera, rig.feet[0].mesh, [...solids, plants],
      () => !apparition.active(), hit => {
        if (exploring && !star.near()) {
          star.hintNear();
          return false;
        }
        companion.pick(hit);
        return true;
      });
    if (!exploring) companion.greet('welcome');
    const motion = createMotion(rig, lift);
    const params = { speed: .60, amplitude: .36, softness: .84, wind: 0 };
    const travel = { portrait: companion.pose, gait: 0, pace: 0, force: 0, turn: 0, height: 0, cycle: 0, wind: 0 };
    moon = (dt, gust, elapsed) => {
      companion.update(elapsed, dt, !apparition.active());
      if (!micro.checked) return;
      travel.wind = gust * .13;
      actor.remove(lift);
      motion.update(dt, params, 'both', false, travel);
      actor.add(lift);
    };
    findMoon.disabled = false;
    status.hidden = !lost;
    caption.classList.add('ready');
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
