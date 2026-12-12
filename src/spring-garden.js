import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { batch } from './spring-grove-shapes.js';

function painted(geometry, hex, parts) {
  const mesh = geometry.index ? geometry.toNonIndexed() : geometry;
  if (mesh !== geometry) geometry.dispose();
  mesh.deleteAttribute('uv');
  const color = new THREE.Color(hex);
  const paint = new Float32Array(mesh.attributes.position.count * 3);
  for (let i = 0; i < paint.length; i += 3) color.toArray(paint, i);
  mesh.setAttribute('color', new THREE.BufferAttribute(paint, 3));
  parts.push(mesh);
}

function finish(parts) {
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}

const vec = ([x, y, z]) => new THREE.Vector3(x, y, z);
function tube(parts, points, thickness, color, segments = 9) {
  const curve = new THREE.CatmullRomCurve3(points.map(vec));
  painted(new THREE.TubeGeometry(curve, segments, thickness, 5), color, parts);
}

function oval(parts, center, size, color, yaw = 0) {
  const shape = new THREE.SphereGeometry(1, 10, 7);
  shape.scale(...size).rotateZ(yaw).translate(...center);
  painted(shape, color, parts);
}

function heartLeaf() {
  const parts = [];
  const outline = new THREE.Shape();
  outline.moveTo(0, .31);
  outline.bezierCurveTo(-.19, .61, -.53, .56, -.57, .26);
  outline.bezierCurveTo(-.65, -.15, -.23, -.47, 0, -.71);
  outline.bezierCurveTo(.24, -.52, .61, -.12, .55, .24);
  outline.bezierCurveTo(.50, .57, .17, .56, 0, .31);
  const edge = outline.getSpacedPoints(44).slice(0, -1);
  const bend = (x, y) => .12 + .26 * y ** 2 + .34 * x ** 2 + .16 * x;
  const joint = (x, y, depth = 0) => [x, 1.16 + y, bend(x, y) + depth];
  const positions = [];
  const indices = [];
  const rings = 6;
  positions.push(...joint(0, 0));
  for (let ring = 1; ring <= rings; ring++) {
    for (let i = 0; i < edge.length; i++) {
      const { x, y } = edge[i];
      positions.push(...joint(x * ring / rings, y * ring / rings));
      const start = 1 + (ring - 1) * edge.length;
      const a = start + i;
      const b = start + (i + 1) % edge.length;
      if (ring === 1) indices.push(0, a, b);
      else indices.push(a - edge.length, a, b, a - edge.length, b, b - edge.length);
    }
  }
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  blade.setIndex(indices);
  blade.computeVertexNormals();
  painted(blade, 0x779bd1, parts);
  const face = parts[0];
  const vertex = face.attributes.position;
  const color = face.attributes.color;
  const ink = new THREE.Color(0x557fb7);
  const light = new THREE.Color(0x89aadf);
  const tone = new THREE.Color();
  for (let i = 0; i < vertex.count; i++) {
    const x = vertex.getX(i);
    const y = vertex.getY(i) - 1.16;
    const shade = .27 + .65 * Math.max(0, 1 - Math.abs(x + .09) * 1.3 - Math.abs(y) * .73);
    tone.copy(ink).lerp(light, shade);
    color.setXYZ(i, tone.r, tone.g, tone.b);
  }
  tube(parts, [[.18, -.035, -.12], [.12, .55, -.08], [-.05, 1.07, -.02], joint(0, .22, -.041)], .029, 0x527d78);
  const lines = [
    [[0,.28], [0,.05], [-.008,-.32], [0,-.65]],
    [[0,.11], [-.21,.27], [-.49,.34]],
    [[0,.10], [.22,.24], [.44,.35]],
    [[0,-.03], [-.19,.02], [-.53,.04]],
    [[0,-.04], [.23,.00], [.49,.10]],
    [[0,-.22], [-.19,-.19], [-.40,-.21]],
    [[0,-.21], [.18,-.17], [.38,-.18]],
    [[0,-.34], [-.10,-.38], [-.21,-.43]],
    [[0,-.35], [.10,-.37], [.22,-.42]],
  ];
  for (const [i, line] of lines.entries()) {
    const path = new THREE.CatmullRomCurve3(line.map(([x,y]) => vec([x,y,0])));
    const points = path.getPoints(12).map(({x,y}) => joint(x,y,.009));
    tube(parts, points, i === 0 ? .010 : .0055, i === 0 ? 0xefe1bd : 0xd5dfeb, 12);
  }
  return finish(parts);
}

function coralBloom() {
  const parts = [];
  const top = new THREE.Euler(-.79, -.09, .10);
  const head = new THREE.Vector3(.10, .73, .07);
  const place = (x,y,z) => new THREE.Vector3(x,y,z).applyEuler(top).add(head);
  tube(parts, [[-.08,-.045,0], [-.14,.30,.03], [.01,.55,.015], head.toArray()], .025, 0x597f71);
  oval(parts, [-.16,.27,.10], [.18,.055,.074], 0x719d8f, -.42);
  for (let i = 0; i < 7; i++) {
    const angle = i * Math.PI * 2 / 7;
    const petal = new THREE.SphereGeometry(1, 10, 7);
    petal.scale(.145, .263 + .02 * Math.sin(i * 2), .060);
    petal.rotateX(.21).translate(0,.249,-.015).rotateZ(angle);
    petal.rotateX(top.x).rotateY(top.y).rotateZ(top.z).translate(...head.toArray());
    painted(petal, i % 3 === 0 ? 0xe6a08e : 0xd77e78, parts);
  }
  for (let i = 0; i < 7; i++) {
    const angle = i * Math.PI * 2 / 7;
    const center = place(Math.sin(angle) * .121, Math.cos(angle) * .121, .054);
    oval(parts, center.toArray(), [.072,.058,.054], i % 2 ? 0xefbb91 : 0xe6a080);
  }
  oval(parts, place(0,0,.086).toArray(), [.112,.083,.086], 0xc69050);
  for (let i = 0; i < 9; i++) {
    const angle = i * Math.PI * 2 / 9;
    oval(parts, place(.082 * Math.cos(angle), .082 * Math.sin(angle), .124).toArray(),
      [.022,.022,.021], 0xefd08b);
  }
  return finish(parts);
}

function mushroom() {
  const parts = [];
  oval(parts, [0,.15,0], [.055,.18,.052], 0xe6d7b6, -.05);
  const cap = new THREE.LatheGeometry([
    [0,.257], [.095,.248], [.172,.254], [.186,.275], [.169,.311],
    [.13,.359], [.072,.391], [0,.404],
  ].map(([r,y]) => new THREE.Vector2(r,y)), 14);
  painted(cap, 0xf0d6aa, parts);
  return finish(parts);
}

function curledFern() {
  const parts = [];
  for (let frond = 0; frond < 3; frond++) {
    const mirror = frond === 1 ? -1 : 1;
    const size = [.96,.74,.55][frond];
    const z = [0,.10,-.14][frond];
    const points = [[0,-.04,0], [.09,.23,z], [.29,.61,z]];
    for (let i = 0; i <= 11; i++) {
      const t = i / 11;
      const angle = .97 + t * 5.65;
      const radius = .22 * (1 - t * .80);
      points.push([.17 + Math.sin(angle) * radius, .63 + Math.cos(angle) * radius, z + t * .04]);
    }
    const path = points.map(([x,y,zz]) => [x * mirror * size, y * size, zz]);
    tube(parts, path, .022 * size, 0x537e74, 19);
    for (let i = 1; i < 5; i++) {
      const y = .08 + i * .108;
      const x = y * .44;
      oval(parts, [(x + .038) * mirror * size, y * size, z],
        [.133 * size, .044 * size, .045 * size], i % 2 ? 0x75a694 : 0x83b6a0, mirror * .48);
    }
  }
  return finish(parts);
}

export function createSpringGarden(scene, heightAt) {
  const root = new THREE.Group();
  root.name = 'Spring garden';
  scene.add(root);
  const wind = { value: new THREE.Vector2() };

  function planting(geometry, colors, layout, sway) {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    if (sway) {
      material.onBeforeCompile = shader => {
        shader.uniforms.gardenWind = wind;
        shader.vertexShader = 'uniform vec2 gardenWind;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          vec2 rootXZ = instanceMatrix[3].xz;
          float phase = dot(rootXZ, vec2(.69, 1.37));
          float flex = max(0.0, position.y);
          float breeze = sin(abs(gardenWind.x) * 1.14 + phase) * step(0.0, gardenWind.x) * .23 + gardenWind.y * .88;
          float bend = flex * flex * breeze * ${sway.toFixed(3)};
          transformed.x += normalize(instanceMatrix[0].xyz).x * bend;
          transformed.z += normalize(instanceMatrix[2].xyz).x * bend;
        `);
      };
      material.customProgramCacheKey = () => 'spring-plant-' + sway;
    }
    const parts = [];
    for (const [x, z, size, yaw, tint] of layout) {
      const y = heightAt(x,z);
      if (y === null) continue;
      parts.push({ at: [x,y,z], scale: [size,size,size], rotation: [0,yaw,0], tint });
    }
    batch(root, geometry, material, colors, parts);
  }

  planting(heartLeaf(), [0xffffff, 0xb2cbf5, 0xc8e2ff], [
    [3.16,-.19,1.10,-.23,0], [4.04,-.85,.94,.37,1],
    [4.90,-4.71,1.20,.19,2], [5.25,-4.33,.82,-.44,0], [-8.84,-7.53,1.18,.38,0],
    [-7.86,-9.64,.88,.18,1], [-.54,-10.42,.74,.63,2], [-9.8,.99,1.04,.24,2],
    [-8.87,3.16,.86,-.28,1], [-5.19,6.53,.80,2.7,0], [2.46,6.42,1.08,-2.45,1],
    [6.23,3.88,.93,-1.2,0],
  ], .095);
  planting(coralBloom(), [0xffffff, 0xffe4bd, 0xffd4a9], [
    [3.00,1.92,1.08,-.17,0], [2.85,2.70,.84,.25,2], [3.93,1.57,.88,-.42,1],
    [4.09,3.52,1.18,.21,1], [4.63,3.88,.73,-.34,0], [4.44,-1.12,1.04,.33,0],
    [4.71,-1.49,.68,-.65,1], [5.43,-5.29,.88,.27,1], [-8.67,-8.69,.95,.4,0],
    [-8.85,-8.03,.70,-.17,2], [-9.34,-.74,.96,.2,1], [-8.81,3.56,1.17,-.43,0],
    [-8.32,3.71,.73,.59,2], [-5.56,6.78,.88,2.78,0], [-6.14,7.02,1.16,2.97,1],
    [1.83,6.78,1.02,2.53,0], [1.44,6.93,.78,-2.25,1], [6.75,4.28,.90,-1.39,0],
  ], .16);
  const mushrooms = [];
  for (const [x,z,yaw] of [[2.87,1.43,.3],[2.59,2.32,.7],[4.23,3.47,.1],[-8.72,3.30,1.2],
    [-8.31,-8.98,.2],[4.75,-4.73,.25],[2.28,6.54,1.3],[-6.25,6.80,1.6]]) {
    for (let i = 0; i < 4; i++) {
      const angle = yaw + i * 2.399;
      const radius = .12 + i * .081;
      mushrooms.push([x + Math.sin(angle) * radius, z + Math.cos(angle) * radius,
        [1.07,.68,.55,.84][i], angle, i]);
    }
  }
  planting(mushroom(), [0xffffff, 0xffecd1, 0xf9e0b2, 0xffe3ca], mushrooms, 0);
  planting(curledFern(), [0xffffff, 0xc4e2d8, 0xebf3dc], [
    [2.89,1.82,.79,.33,0], [3.65,2.68,1.02,-.59,1], [3.30,4.36,.96,.17,0], [4.72,.67,.79,1.14,2],
    [4.99,-5.14,1.06,.31,0], [-9.03,-8.23,.88,.62,2], [-8.65,3.26,.85,-.41,1],
    [-5.49,6.73,1.14,2.55,0], [2.58,6.78,.94,2.92,1], [6.70,4.19,1.10,-1.03,0],
  ], .20);

  return {
    update(time, gust, shown, breeze) {
      root.visible = shown;
      wind.value.set(breeze ? time : -1, gust);
    },
  };
}
