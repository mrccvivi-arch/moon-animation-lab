import * as THREE from 'three';

const combinations = {
  original: [],
  mark: ['mark'],
  cape: ['cape'],
  complete: ['cape', 'mark'],
  flower: ['flower'],
  collar: ['collar'],
};

export function bindSpringWardrobe(canvas, camera, mesh, solids, canInteract = () => true, onMoonTap = () => {}) {
  const byId = id => document.getElementById(id);
  const fieldset = byId('wardrobe-test');
  const card = byId('wardrobe');
  const entry = byId('wardrobe-entry');
  const choices = byId('wardrobe-choices');
  const cape = byId('cape');
  const mark = byId('forehead');
  const flower = byId('ear-flower');
  const collar = byId('petal-collar');
  const toggles = { cape, mark, flower, collar };
  const color = byId('cape-color');
  const choiceColor = byId('wardrobe-cape-color');
  const capeSize = byId('cape-size');
  const capeHeight = byId('cape-height');
  const markSize = byId('mark-size');
  const markHeight = byId('mark-height');
  const options = [...card.querySelectorAll('[data-look]')];
  const state = {};
  const controller = new AbortController();
  const listen = { signal: controller.signal };
  const ray = new THREE.Raycaster();
  const cursor = new THREE.Vector2();
  const pointers = new Set();
  let tap;

  function sync() {
    Object.assign(state, {
      cape: cape.checked,
      mark: mark.checked,
      flower: flower.checked,
      collar: collar.checked,
      color: color.value,
      capeSize: capeSize.valueAsNumber,
      capeHeight: capeHeight.valueAsNumber,
      markSize: Number(markSize.value),
      markHeight: Number(markHeight.value),
    });
    choiceColor.value = color.value;
    for (const option of options) {
      const desired = combinations[option.dataset.look];
      const active = Object.keys(toggles).every(key => state[key] === desired.includes(key));
      option.setAttribute('aria-pressed', String(active));
    }
  }

  function close() {
    card.hidden = true;
    choices.hidden = true;
    entry.hidden = false;
    entry.setAttribute('aria-expanded', 'false');
  }

  function offer() {
    card.hidden = false;
  }

  entry.addEventListener('click', () => {
    entry.hidden = true;
    entry.setAttribute('aria-expanded', 'true');
    choices.hidden = false;
    options.find(option => option.getAttribute('aria-pressed') === 'true')?.focus({ preventScroll: true });
  }, listen);
  byId('wardrobe-close').addEventListener('click', close, listen);
  for (const option of options) {
    option.addEventListener('click', () => {
      const desired = combinations[option.dataset.look];
      for (const [key, toggle] of Object.entries(toggles)) toggle.checked = desired.includes(key);
      sync();
    }, listen);
  }
  fieldset.addEventListener('input', event => {
    if (event.target === cape && cape.checked) collar.checked = false;
    if (event.target === collar && collar.checked) cape.checked = false;
    sync();
  }, listen);
  choiceColor.addEventListener('input', () => {
    color.value = choiceColor.value;
    sync();
  }, listen);
  byId('reset-wardrobe').addEventListener('click', () => {
    for (const toggle of Object.values(toggles)) toggle.checked = toggle.defaultChecked;
    for (const slider of [capeSize, capeHeight]) slider.value = slider.defaultValue;
    for (const select of [color, markSize, markHeight]) select.selectedIndex = [...select.options].findIndex(option => option.defaultSelected);
    sync();
  }, listen);
  fieldset.disabled = false;
  sync();

  canvas.tabIndex = 0;
  canvas.setAttribute('aria-keyshortcuts', 'Enter');
  canvas.setAttribute('aria-label', '瀑布旁的三维观景场景，聚焦后可按 Enter 选择月的造型');
  canvas.addEventListener('keydown', event => {
    if (event.key === 'Enter' && canInteract()) {
      offer();
      if (!entry.hidden) entry.focus({ preventScroll: true });
    }
  }, listen);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || card.hidden) return;
    const inside = card.contains(document.activeElement);
    close();
    if (inside) canvas.focus({ preventScroll: true });
  }, listen);

  canvas.addEventListener('pointerdown', event => {
    pointers.add(event.pointerId);
    tap = pointers.size === 1 && event.button === 0 ?
      { id: event.pointerId, x: event.clientX, y: event.clientY, start: performance.now() } : undefined;
  }, listen);
  canvas.addEventListener('pointermove', event => {
    if (tap?.id === event.pointerId && Math.hypot(tap.x - event.clientX, tap.y - event.clientY) > 7) tap = undefined;
  }, listen);
  canvas.addEventListener('pointerup', event => {
    pointers.delete(event.pointerId);
    const hitTap = tap?.id === event.pointerId && performance.now() - tap.start < 650
      && Math.hypot(tap.x - event.clientX, tap.y - event.clientY) <= 7;
    tap = undefined;
    if (!hitTap || !canInteract()) return;
    const rect = canvas.getBoundingClientRect();
    cursor.set(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height);
    ray.setFromCamera(cursor, camera);
    const moon = ray.intersectObject(mesh, false)[0];
    const blockers = solids.flatMap(solid => solid.visible && solid.isGroup ? solid.children : solid.visible ? [solid] : []);
    const blockage = moon && ray.intersectObjects(blockers, false)[0];
    if (moon && (!blockage || moon.distance < blockage.distance)) {
      if (onMoonTap(moon) !== false) offer();
      else close();
    } else close();
  }, listen);
  for (const type of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => {
      pointers.delete(event.pointerId);
      if (tap?.id === event.pointerId) tap = undefined;
    }, listen);
  }

  return { state, dispose: () => controller.abort() };
}
