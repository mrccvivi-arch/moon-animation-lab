import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function createSpringCamera(camera, canvas, solids, moonBounds, onFirstMove) {
  const home = new THREE.Vector3(.54, 2.96, 10.76);
  const focus = new THREE.Vector3(-.18, 2.09, -1.44);
  camera.position.copy(home);

  const orbit = new OrbitControls(camera, canvas);
  orbit.target.copy(focus);
  orbit.cursor.copy(focus);
  orbit.maxTargetRadius = 3.9;
  orbit.enableDamping = true;
  orbit.dampingFactor = .085;
  orbit.rotateSpeed = .69;
  orbit.minDistance = .70;
  orbit.maxDistance = 16;
  orbit.minPolarAngle = .075;
  orbit.maxPolarAngle = 1.80;
  orbit.zoomToCursor = true;
  orbit.touches.ONE = THREE.TOUCH.ROTATE;
  orbit.touches.TWO = THREE.TOUCH.DOLLY_PAN;
  orbit.update();
  orbit.saveState();

  const previous = home.clone();
  const followAnchor = new THREE.Vector3();
  const shift = new THREE.Vector3();
  const proposed = new THREE.Vector3();
  const delta = new THREE.Vector3();
  const contact = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const hits = [];
  const floor = .16;
  const clearance = .135;
  let gesture = false;
  let locator;
  orbit.addEventListener('start', () => {
    gesture = true;
    locator = undefined;
  });

  function update(dt, starPosition) {
    if (starPosition) {
      shift.subVectors(starPosition, followAnchor).multiplyScalar(1 - Math.exp(-dt * 10));
      followAnchor.add(shift);
      camera.position.add(shift);
      orbit.target.add(shift);
      orbit.cursor.copy(followAnchor);
    }
    if (locator) {
      locator.elapsed += dt;
      const t = Math.min(1, locator.elapsed / locator.duration);
      const ease = t * t * (3 - 2 * t);
      camera.position.lerpVectors(locator.from, locator.eye, ease);
      camera.position.y += locator.arc * 4 * ease * (1 - ease);
      orbit.target.lerpVectors(locator.look, locator.target, ease);
      orbit.cursor.copy(starPosition ?? orbit.target);
      if (t === 1) locator = undefined;
    }
    orbit.update(dt);
    proposed.copy(camera.position);
    proposed.y = Math.max(floor, proposed.y);
    delta.subVectors(proposed, previous);
    const distance = delta.length();
    if (distance > 1e-5) {
      // Sweep the actual camera travel so a large pinch cannot jump through a surface.
      ray.set(previous, delta.multiplyScalar(1 / distance));
      ray.far = distance + clearance;
      hits.length = 0;
      ray.intersectObjects(solids, false, hits);
      let impact = hits.length ? hits[0].distance : Infinity;
      if (!moonBounds.isEmpty() && ray.ray.intersectBox(moonBounds, contact)) {
        impact = Math.min(impact, contact.distanceTo(previous));
      }
      previous.addScaledVector(ray.ray.direction, Math.min(distance, Math.max(0, impact - clearance)));
    }
    camera.position.copy(previous);
    camera.lookAt(orbit.target);

    if (gesture && (previous.distanceToSquared(home) > .0004 || orbit.target.distanceToSquared(focus) > .0004)) {
      onFirstMove();
      gesture = false;
    }
  }

  function reset() {
    locator = undefined;
    // Flush pending drag damping before restoring the saved view.
    orbit.enableDamping = false;
    orbit.update();
    orbit.cursor.copy(focus);
    orbit.reset();
    orbit.enableDamping = true;
    previous.copy(home);
    gesture = false;
  }

  function startFollowing(position) {
    locator = undefined;
    orbit.enableDamping = false;
    orbit.update();
    followAnchor.copy(position);
    orbit.cursor.copy(position);
    orbit.target.set(position.x - .33, position.y + .26, position.z - 1.04);
    camera.position.set(position.x + .30, position.y + 2.0, position.z + 3.65);
    orbit.update();
    orbit.enableDamping = true;
    previous.copy(camera.position);
  }

  function locate(target, eye) {
    const distance = camera.position.distanceTo(eye);
    locator = { from: camera.position.clone(), look: orbit.target.clone(), target, eye,
      elapsed: 0, duration: distance > 7 ? 1.75 : .85, arc: distance > 7 ? 4.7 : 0 };
    onFirstMove();
  }

  function suspend() {
    locator = undefined;
    const position = camera.position.clone();
    const target = orbit.target.clone();
    orbit.enableDamping = false;
    orbit.update();
    orbit.target.copy(target);
    camera.position.copy(position);
    camera.lookAt(target);
    orbit.enableDamping = true;
    orbit.enabled = false;
    previous.copy(position);
    return target;
  }

  return {
    update, reset, suspend, locate, startFollowing,
    resume() { orbit.enabled = true; },
    dispose: () => orbit.dispose(),
  };
}
