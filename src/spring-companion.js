import * as THREE from 'three';

const lines = {
  welcome: ['你来啦。', '被你发现啦。', '我刚才在看花。', '今天的风很温柔。', '要在这里待一会儿吗？', '这里很适合发呆。'],
  approach: ['你来啦。', '原来是你呀。', '今天也来陪我了吗？', '你身上有一点星光呢。', '要在这里待一会儿吗？'],
  head: ['嗯？', '你的手好暖。', '今天也见面啦。', '再待一会儿吧。'],
  ear: ['你喜欢我的耳朵吗？', '有一点痒。', '我的耳朵听见你啦。', '今天可以摸。'],
  body: ['我在呢。', '你想和我说什么吗？', '我喜欢这里。', '你今天过得怎么样？', '不说话也没关系。', '我们可以一起发呆。'],
  idle: ['你听，瀑布一直在唱歌。', '花好像又开了一些。', '起风了。', '我喜欢这样毫无目的地待着。', '有时我是话痨，有时我很安静。', '还记得我们第一次见面吗？', '不记得也没关系。', '有些日子很平常，后来想起来，却觉得很珍贵。', '花会沿路盛开，你以后的路也是。', '我不知道你在人间过着怎样的生活，但我希望你过得很好。'],
};
const guide = '可以轻轻碰一碰月';
const storageKey = 'spring-depths-touched-moon';
const wait = (min, max) => THREE.MathUtils.lerp(min, max, Math.random());
const choose = values => values[Math.floor(Math.random() * values.length)];
const smooth = THREE.MathUtils.smoothstep;
const idleMoves = ['left', 'right', 'body', 'falls', 'flower', 'player', 'rest'];

export function createSpringCompanion(canvas, camera, model, rig, bounds, waterfall, nearbyStar) {
  const panel = document.getElementById('moon-interaction-test');
  const automatic = document.getElementById('moon-auto-motion');
  const chatter = document.getElementById('moon-auto-speech');
  const bubble = document.getElementById('moon-dialogue');
  const motes = [...document.querySelectorAll('#moon-touch-light i')];
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pose = { yaw: 0, pitch: 0, roll: 0, earDrive };
  const recent = [];
  const head = rig.groups.head[0];
  const mesh = rig.feet[0].mesh;
  const indices = mesh.geometry.attributes.skinIndex;
  const weights = mesh.geometry.attributes.skinWeight;
  const region = mesh.skeleton.bones.map(bone => {
    if (rig.groups.leftEar.includes(bone)) return 0;
    if (rig.groups.rightEar.includes(bone)) return 1;
    return bone === head ? 2 : 3;
  });
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone(), point = a.clone();
  const barycentric = a.clone(), projected = a.clone(), earTip = a.clone();
  const cameraTarget = a.clone(), lookTarget = a.clone();
  let time = 0;
  let action;
  let line;
  let pending;
  let quietUntil = 0;
  let welcomeAt = Infinity;
  let greeting = 'welcome';
  const greeted = new Set();
  let nextMove = wait(8, 20);
  let nextSpeech = wait(35, 75);
  let nextTouch = 0;
  let lightAt = -Infinity;
  let guidePending = false;
  let touched = false;
  const pointers = new Set();
  try { touched = localStorage.getItem(storageKey) === 'yes'; } catch { /* Session-only fallback. */ }

  function activity() {
    nextMove = time + wait(8, 20);
    nextSpeech = time + wait(35, 75);
  }

  function speak(text, kind) {
    line = { kind, until: time + (kind === 'guide' ? 3.3 : Math.max(2.5, 1.65 + text.length * .13)) };
    bubble.textContent = text;
  }

  function say(kind) {
    const text = choose(lines[kind].filter(value => !recent.includes(value)));
    recent.push(text);
    if (recent.length > 3) recent.shift();
    speak(text, kind);
  }

  function face(target) {
    lookTarget.copy(target);
    model.worldToLocal(lookTarget);
    return THREE.MathUtils.clamp(Math.atan2(lookTarget.x, lookTarget.z), -.13, .13);
  }

  function play(kind) {
    const target = kind === 'falls' ? waterfall
      : kind === 'approach' || kind === 'star' ? nearbyStar()
        : kind === 'player' || kind === 'welcome' ? nearbyStar() ?? camera.position : undefined;
    const yaw = target ? face(target) : 0;
    action = { kind, since: time, yaw, side: Math.random() < .5 ? -1 : 1 };
  }

  function greet(kind) {
    if (greeted.has(kind) || (kind === 'welcome' && greeted.has('approach'))) return;
    greeted.add(kind);
    greeting = kind;
    play(kind);
    welcomeAt = time + (kind === 'approach' ? .72 : 1.55);
  }

  function touch(kind, test = false) {
    if (!test) {
      touched = true;
      guidePending = false;
      if (line?.kind === 'guide') {
        line = undefined;
        quietUntil = time + .4;
      }
      try { localStorage.setItem(storageKey, 'yes'); } catch { /* Session-only fallback. */ }
    }
    if (time < nextTouch) return;
    nextTouch = time + 2.25;
    activity();
    play(kind);
    if (kind === 'head') lightAt = time;
    if (test || kind !== 'head' || Math.random() < .58) {
      pending = { kind: kind === 'left' || kind === 'right' ? 'ear' : kind, until: Math.max(time + 3, (line?.until ?? time) + 1) };
      if (!line && time >= quietUntil && welcomeAt === Infinity) {
        say(pending.kind);
        pending = undefined;
      }
    }
  }

  function pick(hit) {
    const { face: triangle } = hit;
    point.copy(hit.point);
    mesh.worldToLocal(point);
    mesh.getVertexPosition(triangle.a, a);
    mesh.getVertexPosition(triangle.b, b);
    mesh.getVertexPosition(triangle.c, c);
    if (!THREE.Triangle.getBarycoord(point, a, b, c, barycentric)) return touch('body');
    const totals = [0, 0, 0, 0];
    for (const [corner, vertex] of [triangle.a, triangle.b, triangle.c].entries()) {
      for (let slot = 0; slot < 4; slot++) {
        totals[region[indices.getComponent(vertex, slot)]] += weights.getComponent(vertex, slot) * barycentric.getComponent(corner);
      }
    }
    const ear = Math.max(totals[0], totals[1]);
    touch(ear > .46 ? (totals[0] > totals[1] ? 'left' : 'right') : totals[2] > .44 ? 'head' : 'body');
  }

  panel.addEventListener('click', event => {
    const kind = event.target.dataset.moonAction;
    if (!kind) return;
    if (kind === 'welcome') {
      play(kind);
      greeting = 'welcome';
      welcomeAt = time + 1.55;
      pending = undefined;
    } else touch(kind, true);
  }, options);
  panel.addEventListener('change', activity, options);
  canvas.addEventListener('pointerdown', event => {
    pointers.add(event.pointerId);
    activity();
  }, options);
  for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(eventName, event => {
      pointers.delete(event.pointerId);
      activity();
    }, options);
  }
  canvas.addEventListener('wheel', activity, { ...options, passive: true });
  panel.disabled = false;

  function update(elapsed, dt, available) {
    if (!available) {
      bubble.classList.remove('visible');
      motes.forEach(mote => { mote.style.opacity = 0; });
      return;
    }
    time += Math.min(elapsed, 1);
    if (line && time >= line.until) {
      if (line.kind === 'welcome' || line.kind === 'approach') guidePending = !touched;
      line = undefined;
      quietUntil = time + .42;
    }
    if (welcomeAt <= time && !line && time >= quietUntil) {
      welcomeAt = Infinity;
      say(greeting);
    }
    if (pending && pending.until < time) pending = undefined;
    if (!line && time >= quietUntil && welcomeAt === Infinity) {
      if (pending) {
        say(pending.kind);
        pending = undefined;
      } else if (guidePending) {
        speak(guide, 'guide');
        guidePending = false;
      } else if (!pointers.size && chatter.checked && nextSpeech <= time) {
        say('idle');
        nextSpeech = time + wait(35, 75);
      }
    }
    if (action && time - action.since >= 2.65) action = undefined;
    if (!action && !pointers.size && automatic.checked && nextMove <= time) {
      play(choose(nearbyStar() ? [...idleMoves, 'star', 'star'] : idleMoves));
      nextMove = time + wait(8, 20);
    }

    const { kind, since, yaw, side } = action ?? {};
    const age = time - (since ?? time);
    const envelope = smooth(age, 0, .54) * (1 - smooth(age, 1.3, 2.43));
    const amount = reduced.matches ? .52 : 1;
    pose.yaw = THREE.MathUtils.damp(pose.yaw, (yaw ?? 0) * envelope * amount, 10, dt);
    pose.pitch = THREE.MathUtils.damp(pose.pitch, (kind === 'head' ? .065 : kind === 'flower' ? .075 : 0) * envelope * amount, 10, dt);
    pose.roll = THREE.MathUtils.damp(pose.roll, (kind === 'body' ? side * .058 : 0) * envelope * amount, 10, dt);
  }

  function earDrive(ear, joint) {
    const kind = action?.kind;
    const active = ear === 0 ? kind === 'left' || kind === 'welcome' || kind === 'approach' : kind === 'right';
    if (!active) return 0;
    const age = time - action.since - joint * .055;
    const flutter = Math.sin(11 * Math.max(0, age - .12)) * smooth(age, .12, .31) * (1 - smooth(age, .39, 1.06));
    return (reduced.matches ? .48 : .91) * flutter;
  }

  function render(available) {
    if (!available || (!line && time - lightAt > 1.1)) {
      bubble.classList.remove('visible');
      motes.forEach(mote => { mote.style.opacity = 0; });
      return;
    }
    head.getWorldPosition(point);
    point.y += .32;
    projected.copy(point).project(camera);
    camera.getWorldDirection(cameraTarget);
    const onScreen = projected.z < 1 && cameraTarget.dot(point.sub(camera.position)) > 0
      && Math.abs(projected.x) < 1.05 && Math.abs(projected.y) < 1.12;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const x = (projected.x + 1) * .5 * w, y = (1 - projected.y) * .5 * h;
    if (line && onScreen) {
      let left = Infinity, right = -Infinity, top = Infinity;
      for (const bx of [bounds.min.x, bounds.max.x]) {
        for (const by of [bounds.min.y, bounds.max.y]) {
          for (const bz of [bounds.min.z, bounds.max.z]) {
            earTip.set(bx, by, bz).project(camera);
            left = Math.min(left, (earTip.x + 1) * .5 * w);
            right = Math.max(right, (earTip.x + 1) * .5 * w);
            top = Math.min(top, (1 - earTip.y) * .5 * h);
          }
        }
      }
      const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
      const sideY = THREE.MathUtils.clamp(y, 80, h - bh - 20);
      if (right + bw + 26 <= w) bubble.style.translate = `${right + 12}px ${sideY}px`;
      else if (left >= bw + 26) bubble.style.translate = `${left - bw - 12}px ${sideY}px`;
      else bubble.style.translate = `${THREE.MathUtils.clamp(x - bw / 2, 12, w - bw - 12)}px ${Math.max(65, top - bh - 12)}px`;
      bubble.classList.toggle('visible', right + bw + 26 <= w || left >= bw + 26 || top >= bh + 76);
    } else bubble.classList.remove('visible');
    const age = time - lightAt;
    motes.forEach((mote, i) => {
      const elapsed = Math.max(0, age - i * .04);
      mote.style.opacity = onScreen && age < 1.1 ? .84 * smooth(elapsed, 0, .18) * (1 - smooth(age, .45, 1.1)) : 0;
      if (age < 1.1) mote.style.translate = `${x + (i - 2.5) * (5 + elapsed * 9)}px ${y - elapsed * (17 + (i % 3) * 10)}px`;
    });
  }

  return { update, render, pick, pose, greet, dispose: () => controller.abort() };
}
