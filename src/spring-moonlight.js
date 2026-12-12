import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';

const centerX = .062;
const collarY = .219;
const capeColors = { blue: 0x6487b7, mist: 0xa6bbdd, ivory: 0xece2cd };

function crescent() {
  const shape = new THREE.Shape();
  shape.moveTo(.37, .43);
  shape.bezierCurveTo(-.04, .62, -.55, .32, -.48, -.13);
  shape.bezierCurveTo(-.41, -.53, .16, -.66, .43, -.26);
  shape.bezierCurveTo(.12, -.38, -.14, -.21, -.14, .07);
  shape.bezierCurveTo(-.13, .32, .12, .45, .37, .43);
  return shape;
}

function matte(color) {
  return new THREE.MeshStandardMaterial({
    color, roughness: .96, metalness: 0, side: THREE.DoubleSide, forceSinglePass: true,
  });
}

// Project against a local, CPU-only copy of the fitted mesh. Index values
// still refer to the original skinned vertices so the anchors survive motion.
function bindSurface(model, mesh, bottom, top, frontOnly = false) {
  const geometry = new THREE.BufferGeometry();
  const vertex = new THREE.Vector3();
  const transform = model.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
  const count = mesh.geometry.attributes.position.count;
  const coordinates = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    mesh.getVertexPosition(i, vertex).applyMatrix4(transform).toArray(coordinates, i * 3);
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(coordinates, 3));
  const source = mesh.geometry.index;
  const triangles = [];
  for (let i = 0; i < source.count; i += 3) {
    const a = source.getX(i), b = source.getX(i + 1), c = source.getX(i + 2);
    const ys = [coordinates[a * 3 + 1], coordinates[b * 3 + 1], coordinates[c * 3 + 1]];
    if (Math.max(...ys) < bottom || Math.min(...ys) > top) continue;
    if (frontOnly && Math.max(coordinates[a * 3 + 2], coordinates[b * 3 + 2], coordinates[c * 3 + 2]) < .06) continue;
    triangles.push(a, b, c);
  }
  geometry.setIndex(triangles);
  return new THREE.Mesh(geometry, mesh.material);
}

function makeCape(model, mesh) {
  const rows = 12;
  const columns = 64;
  const points = [];
  const colors = [];
  const indices = [];
  const ray = new THREE.Raycaster();
  const binding = bindSurface(model, mesh, .15, .24);
  const outward = new THREE.Vector3();
  const origin = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const tint = new THREE.Color();

  for (let row = 0; row <= rows; row++) {
    const drop = row / rows;
    const opening = THREE.MathUtils.lerp(.10, .69, drop ** 1.12);
    for (let col = 0; col <= columns; col++) {
      const arc = col / columns;
      const angle = opening + arc * (Math.PI * 2 - 2 * opening);
      const front = Math.cos(angle);
      const sides = Math.abs(Math.sin(angle));
      const neck = .228 + .003 * front;
      const back = Math.max(0, -front);
      const hem = .181 - .009 * Math.max(0, front) + .009 * back - .015 * back * sides
        + .0030 * Math.cos(arc * Math.PI * 16);
      const y = THREE.MathUtils.lerp(neck, hem, drop);
      outward.set(Math.sin(angle), 0, front);
      origin.set(centerX + outward.x * .45, y, outward.z * .45);
      direction.copy(outward).negate();
      ray.set(origin, direction);
      const hit = ray.intersectObject(binding, false)[0];
      // Sample the outer shoulder/torso surface and leave room for the existing idle pose.
      const surface = hit ? .45 - hit.distance : .093;
      const fold = (.5 + .5 * Math.cos(arc * Math.PI * 16 + .6 * drop)) * .006 * drop;
      const radius = surface + .0105 + .006 * drop + fold + .003 * sides;
      points.push(new THREE.Vector3(outward.x * radius, y - collarY, outward.z * radius));
      const shade = .93 + .062 * Math.cos(arc * Math.PI * 16 + .6 * drop) * drop;
      tint.setRGB(shade, shade, shade);
      colors.push(tint.r, tint.g, tint.b);
      if (row && col) {
        const i = row * (columns + 1) + col;
        const j = i - columns - 1;
        indices.push(j - 1, j, i, j - 1, i, i - 1);
      }
    }
  }

  binding.geometry.dispose();

  // Blend across the seam between shoulder and arm without pulling the fabric inside the bind surface.
  const smooth = points.map((point, i) => {
    const column = i % (columns + 1);
    if (column === 0 || column === columns) return point;
    const radius = Math.hypot(point.x, point.z);
    const envelope = Math.max(radius,
      .23 * (Math.hypot(points[i - 1].x, points[i - 1].z) + Math.hypot(points[i + 1].x, points[i + 1].z)) + .54 * radius);
    return point.clone().multiply(new THREE.Vector3(envelope / radius, 1, envelope / radius));
  });

  const fabric = new THREE.BufferGeometry();
  fabric.setAttribute('position', new THREE.Float32BufferAttribute(smooth.flatMap(v => v.toArray()), 3));
  fabric.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  fabric.setIndex(indices);
  fabric.computeVertexNormals();

  const trimPoints = [
    ...smooth.slice(0, columns + 1),
    ...Array.from({ length: rows }, (_, j) => smooth[(j + 1) * (columns + 1) + columns]),
    ...smooth.slice(rows * (columns + 1), -1).reverse(),
    ...Array.from({ length: rows }, (_, j) => smooth[(rows - j - 1) * (columns + 1)]),
  ];
  const edge = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trimPoints, false, 'centripetal'), 164, .00165, 5, false);

  const cloth = matte(capeColors.blue);
  cloth.vertexColors = true;
  const cape = new THREE.Group();
  cape.position.set(centerX, collarY, 0);
  cape.name = 'Moonlight cape';
  cape.add(new THREE.Mesh(fabric, cloth));

  const front = smooth[columns + 1];
  const bridge = new THREE.SphereGeometry(1, 14, 8)
    .scale(front.x + .0085, .0062, .0048).translate(0, front.y - .001, front.z + .002);
  const edgeAndBridge = mergeGeometries([edge, bridge]);
  edge.dispose();
  bridge.dispose();
  cape.add(new THREE.Mesh(edgeAndBridge, matte(0xf5eddc)));

  const clasp = new THREE.ExtrudeGeometry(crescent(), {
    depth: .055, bevelEnabled: true, bevelThickness: .037, bevelSize: .024, bevelSegments: 2, steps: 1, curveSegments: 10,
  });
  clasp.scale(.027, .027, .027).translate(0, front.y - .002, front.z + .007);
  cape.add(new THREE.Mesh(clasp, matte(0xcda966)));

  return { cape, cloth };
}

function makeMark(model, mesh) {
  const shape = new THREE.ShapeGeometry(crescent(), 12);
  const flat = new TessellateModifier(.13, 3).modify(shape);
  shape.dispose();
  const shapePoints = flat.attributes.position.clone();
  const material = matte(0xcda86f);
  material.side = THREE.FrontSide;
  material.polygonOffset = true;
  material.polygonOffsetFactor = -1;
  material.polygonOffsetUnits = -1;
  const mark = new THREE.Mesh(flat, material);
  mark.name = 'Forehead crescent';
  mark.renderOrder = 3;
  mark.frustumCulled = false;
  const sampler = new THREE.Raycaster();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const point = new THREE.Vector3(), normal = new THREE.Vector3(), edge = new THREE.Vector3();
  const rayDirection = new THREE.Vector3(0, 0, -1);
  const binding = bindSurface(model, mesh, .35, .43, true);
  const start = new THREE.Vector3();


  // Anchor each corner of the tessellated crescent to its original skin triangle.
  function calibrate(size, vertical) {
    const cached = new Map();
    return Array.from({ length: shapePoints.count }, (_, i) => {
      const x = centerX + shapePoints.getX(i) * size;
      const y = .389 + vertical + shapePoints.getY(i) * size;
      const key = x + ':' + y;
      if (!cached.has(key)) {
        start.set(x, y, .75);
        sampler.set(start, rayDirection);
        const hit = sampler.intersectObject(binding, false)[0];
        cached.set(key, hit && { face: hit.face, weights: hit.barycoord.clone() });
      }
      return cached.get(key);
    });
  }

  function update(samples) {
    if (samples.some(sample => !sample)) return false;
    const positions = flat.attributes.position;
    for (let i = 0; i < samples.length; i++) {
      const { face, weights } = samples[i];
      mesh.getVertexPosition(face.a, a);
      mesh.getVertexPosition(face.b, b);
      mesh.getVertexPosition(face.c, c);
      point.copy(a).multiplyScalar(weights.x).addScaledVector(b, weights.y).addScaledVector(c, weights.z);
      normal.subVectors(b, a).cross(edge.subVectors(c, a)).normalize();
      if (normal.z < 0) normal.negate();
      point.addScaledVector(normal, .0015);
      positions.setXYZ(i, point.x, point.y, point.z);
    }
    positions.needsUpdate = true;
    flat.computeVertexNormals();
    return true;
  }

  // Bake all allowable UI positions against the bind pose. A lookup grid
  // avoids retargeting the print to a different triangle during a head tilt.
  const bound = new Map();
  for (const size of [36, 38, 41, 44, 46]) {
    for (const vertical of [-6,-3,0,3,6]) {
      bound.set(size + ':' + vertical, calibrate(size / 1000, vertical / 1000));
    }
  }
  binding.geometry.dispose();
  return { mark, update: (size, vertical) => update(bound.get(size + ':' + vertical)) };
}

function fade(group, materials, value) {
  group.visible = value > .001;
  for (const material of materials) {
    const moving = value < .999;
    if (material.transparent !== moving) {
      material.transparent = moving;
      material.depthWrite = !moving;
      material.needsUpdate = true;
    }
    material.opacity = value;
  }
}

export function createMoonlight(model, rig) {
  const { mesh } = rig.feet[0];
  const { cape, cloth } = makeCape(model, mesh);
  const { mark, update: updateMark } = makeMark(model, mesh);
  model.add(cape);
  rig.groups.body[1].attach(cape);
  mesh.add(mark);
  const initial = cape.position.clone();
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(rig.restWorld.get(rig.groups.body[1]).clone().invert());
  const capeMaterials = cape.children.map(part => part.material);
  const markMaterials = [mark.material];
  let capeOpacity = 0;
  let markOpacity = 0;

  return function update(dt, state) {
    const blend = (value, target) => {
      const next = THREE.MathUtils.damp(value, +target, 21, dt);
      return Math.abs(next - target) < .012 ? +target : next;
    };
    capeOpacity = blend(capeOpacity, state.cape);
    markOpacity = blend(markOpacity, state.mark);
    fade(cape, capeMaterials, capeOpacity);
    if (cape.visible) {
      cloth.color.setHex(capeColors[state.color]);
      cape.position.copy(initial);
      // Bone local axes can be rotated. Shift along the original model's up direction.
      cape.position.addScaledVector(up, state.capeHeight / 1000);
      cape.scale.setScalar(state.capeSize / 100);
    }
    fade(mark, markMaterials, markOpacity);
    if (mark.visible) mark.visible = updateMark(state.markSize, state.markHeight);
  };
}
