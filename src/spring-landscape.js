import * as THREE from 'three';
import { batch, groveTrees, rockGeometry, viewingStoneGeometry } from './spring-grove-shapes.js';
import { springWater } from './spring-water.js';

export const stone = { x: 1.65, y: .51, z: 1.15 };
const fall = { x: -2.10, z: -3.24 };
const palette = {
  grass: [0x819787, 0x688779, 0x9eaa88, 0x6d896d, 0x53735e],
  moss: [0x728d6c, 0x90a483, 0x677f68, 0xa0ad90],
  rock: [0xa2ada9, 0x7b9292, 0x536e76, 0x879a99],
  flowers: [0x4679bd, 0x85a7de, 0xf2e7ce, 0xeff0de],
};
const poolCenter = { x: -.85, z: .30 };

function shore(angle) {
  return 1 + .09 * Math.cos(angle * 3 + .51) + .07 * Math.sin(angle * 5);
}

function poolDistance(x, z) {
  const u = (x - poolCenter.x) / 4.5;
  const v = (z - poolCenter.z) / 5.5;
  return Math.hypot(u, v) / shore(Math.atan2(v, u));
}

function poolGeometry() {
  const outline = new THREE.Shape();
  for (let i = 0; i < 96; i++) {
    const angle = i * Math.PI / 48;
    const radius = shore(angle);
    const x = poolCenter.x + Math.cos(angle) * 4.5 * radius;
    const z = poolCenter.z + Math.sin(angle) * 5.5 * radius;
    if (i === 0) outline.moveTo(x, -z);
    else outline.lineTo(x, -z);
  }
  const geometry = new THREE.ShapeGeometry(outline);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, .025, 0);
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), pos.getZ(i));
  return geometry;
}

export function createLandscape(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const random = THREE.MathUtils.seededRandom;
  random(60749);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(130, 130), new THREE.MeshLambertMaterial({ color: 0x7c9481 }));
  ground.rotation.x = -Math.PI / 2;
  root.add(ground);

  const material = new THREE.MeshLambertMaterial({ flatShading: true });
  const shape = new THREE.IcosahedronGeometry(1, 1);
  const hills = [
    [-8.5,-10, 5.5, 4.7, 5], [1,-13, 7, 5.7, 5], [9,-10, 6, 5.4, 5],
    [-8,-4, 3.4, 3.1, 3], [7,-4, 4, 3.2, 5],
    [4.55, 2.3, 2.87, .30, 4.4], [4.25, 5.0, 3, .23, 2.8], [3.32, 1.45, 2.05, .43, 1.80], [-5.4, 4, 2, .2, 3],
  ];
  const banks = batch(root, shape, material, palette.grass, hills.map(([x,z,sx,sy,sz], i) => ({
    at: [x, -.05, z], scale: [sx, sy, sz], rotation: [0, i < 5 ? i * .4 : 0, 0], tint: i + 1,
  })));

  const ridge = [
    [-5.6,-4.7,1.85,3.15,1.12], [-4.6,-4.6,1.27,3.83,1.25], [-3.58,-4.45,1.6,4.82,1.3],
    [-2.24,-4.36,1.42,4.22,1.2], [-.92,-4.48,1.41,4.56,1.27], [.35,-4.65,1.35,3.42,1.38],
    [1.51,-4.89,1.49,2.85,1.21], [3.05,-5.22,1.81,2.04,1.37], [-6.8,-5.2,2.13,2.74,1.69],
  ];
  const cliff = batch(root, rockGeometry(true), material, palette.rock, ridge.map(([x,z,sx,sy,sz], i) => ({
    at: [x, -.13, z], scale: [sx, sy, sz], rotation: [0, (random() - .5) * .5, 0], tint: [1,2,1,2,0,1,3,1,2][i],
  })));

  const pebbles = [], greenery = [], stalks = [], flowers = [], centers = [];
  for (let i = 0; i < 43; i++) {
    const angle = i * .94;
    const range = shore(angle) * (.91 + random() * .17);
    const x = poolCenter.x + Math.cos(angle) * 4.5 * range;
    const z = poolCenter.z + Math.sin(angle) * 5.5 * range;
    const size = .10 + random() ** 1.8 * .63;
    pebbles.push({ at: [x, -.05, z], scale: [size * 1.4, size * .61, size], rotation: [0, angle, 0], tint: i });
  }
  root.updateMatrixWorld(true);
  const surfaceProbe = new THREE.Raycaster();
  const probeOrigin = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0);
  const instance = new THREE.Matrix4();
  const normalMatrix = new THREE.Matrix3();
  const normal = new THREE.Vector3();
  for (const [x,z,sx, , sz] of ridge) {
    for (let i = 0; i < 12; i++) {
      const size = .12 + random() * .31;
      surfaceProbe.set(probeOrigin.set(x + (random() - .5) * sx * 1.6, 7, z + (random() - .4) * sz * 1.5), down);
      const hit = surfaceProbe.intersectObject(cliff, false)[0];
      if (!hit || hit.point.y < .24) continue;
      cliff.getMatrixAt(hit.instanceId, instance);
      normal.copy(hit.face.normal).applyNormalMatrix(normalMatrix.getNormalMatrix(instance));
      if (normal.y < .28) continue;
      hit.point.addScaledVector(normal, -.018);
      greenery.push({ at: hit.point.toArray(), scale: [size * 1.60, size * .26, size],
        direction: normal.clone(), tint: i });
    }
  }

  function bankHeight(x, z) {
    const main = ((x - 4.55) / 2.87) ** 2 + ((z - 2.3) / 4.4) ** 2;
    const lap = ((x - 3.32) / 2.05) ** 2 + ((z - 1.45) / 1.8) ** 2;
    return Math.max(0, .30 * Math.sqrt(Math.max(0, 1 - main)) - .055,
      .43 * Math.sqrt(Math.max(0, 1 - lap)) - .06);
  }

  const clumps = [[-4.8,2.8], [3.7,2.2], [3.6,4.2], [-4.7,4.7], [4.7,-1.2], [3.7,-3.8], [-5.1,-1.4], [2.75,4.5]];
  for (let i = 0; i < 570; i++) {
    const nearMoon = i >= 550;
    const [cx,cz] = nearMoon ? [2.74, 1.88] : clumps[i % clumps.length];
    const x = cx + (random() - .5) * (nearMoon ? .69 : 2.9);
    const z = cz + (random() - .5) * (nearMoon ? .52 : 2.4);
    const surface = bankHeight(x, z);
    if ((poolDistance(x,z) < .98 && surface < .05) ||
      Math.hypot((x - stone.x) / 1.28, (z - stone.z) / .93) < 1) continue;
    const height = .10 + random() ** 2 * .42;
    const y = Math.max(.014, surface);
    stalks.push({ at: [x, y + height / 2, z], scale: [.018 + random() * .023, height, .013],
      rotation: [random() * .5, random() * 6, random() * .61 - .3], tint: i });
    if (i % (nearMoon ? 2 : 4) !== 0) continue;
    const size = .027 + random() * .027;
    centers.push({ at: [x, y + height, z], scale: [size * .5, size * .27, size * .5], rotation: [0, 0, 0], tint: i });
    for (let j = 0; j < 5; j++) {
      const angle = j * Math.PI * .4;
      flowers.push({ at: [x + Math.sin(angle) * size, y + height, z + Math.cos(angle) * size],
        scale: [size * .64, size * .27, size], rotation: [.2, angle, .24], tint: Math.floor(i / (nearMoon ? 2 : 4)) % 4 });
    }
  }
  const shoreRocks = batch(root, rockGeometry(), material, palette.rock, pebbles);
  batch(root, shape, material, palette.moss, greenery);
  batch(root, new THREE.ConeGeometry(1, 1, 3), material, palette.grass, stalks);
  batch(root, shape, material, palette.flowers, flowers);
  batch(root, shape, material, [0xd9b376], centers);

  const seat = new THREE.Mesh(viewingStoneGeometry(), new THREE.MeshStandardMaterial({ color: 0xa4a9a4, roughness: .87 }));
  seat.position.set(stone.x, -.015, stone.z);
  seat.scale.set(1.42, stone.y + .015, 1.06);
  seat.rotation.y = -.18;
  root.add(seat);

  const trees = groveTrees(root, random, [
    { x: -5.5, z: -2.8, size: .49 },
    { x: -4.92, z: 1.0, size: .39 },
    { x: -.8, z: -6.75, size: .62 },
    { x: 2.8, z: -5.5, size: .49 },
    { x: 4.82, z: -2.7, size: .51 },
    { x: 6.15, z: -.48, size: .55 },
    { x: 7.8, z: -7.7, size: .49 },
    { x: -7.5, z: -7.1, size: .51 },
  ]);
  root.updateMatrixWorld(true);
  return { water: springWater(root, poolGeometry(), fall), solids: [banks, cliff, shoreRocks, seat, ...trees] };
}
