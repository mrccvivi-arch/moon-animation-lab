import * as THREE from 'three';
import { batch, groveTrees, rockGeometry, viewingStoneGeometry } from './spring-grove-shapes.js';
import { springWater } from './spring-water.js';

export const stone = { x: 1.65, y: .51, z: 1.15 };
const fall = { x: -2.10, z: -3.24 };
const palette = {
  grass: [0x87999c, 0x6f8986, 0xa2ad96, 0x758e7b, 0x58796c],
  rock: [0x959caa, 0x68798d, 0x485c72, 0x8293a2],
  flowers: [0x628ac7, 0xa7bce4, 0xf2e7ce, 0xeff0de],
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

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(130, 130), new THREE.MeshLambertMaterial({ color: 0x82958a }));
  ground.rotation.x = -Math.PI / 2;
  root.add(ground);

  const material = new THREE.MeshLambertMaterial({ flatShading: true });
  const shape = new THREE.IcosahedronGeometry(1, 1);
  const hills = [
    [-8.5,-10, 5.5, 4.7, 5], [1,-13, 7, 5.7, 5], [9,-10, 6, 5.4, 5],
    [-8,-4, 3.4, 3.1, 3], [7,-4, 4, 3.2, 5],
    [4.75, 2.3, 2.68, .29, 4.4], [4.25, 5.0, 3, .23, 2.8], [-5.4, 4, 2, .2, 3],
  ];
  batch(root, shape, material, palette.grass, hills.map(([x,z,sx,sy,sz], i) => ({
    at: [x, -.05, z], scale: [sx, sy, sz], rotation: [0, i * .4, 0], tint: i + 1,
  })));

  const ridge = [
    [-5.6,-4.7,1.85,3.15,1.12], [-4.6,-4.6,1.27,3.83,1.25], [-3.58,-4.45,1.6,4.82,1.3],
    [-2.24,-4.36,1.42,4.22,1.2], [-.92,-4.48,1.41,4.56,1.27], [.35,-4.65,1.35,3.42,1.38],
    [1.51,-4.89,1.49,2.85,1.21], [3.05,-5.22,1.81,2.04,1.37], [-6.8,-5.2,2.13,2.74,1.69],
  ];
  batch(root, rockGeometry(true), material, palette.rock, ridge.map(([x,z,sx,sy,sz], i) => ({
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
  for (const [x,z,sx,sy,sz] of ridge) {
    for (let i = 0; i < 7; i++) {
      const size = .15 + random() * .36;
      greenery.push({ at: [x + (random() - .5) * sx, sy * (.9 + random() * .06), z - sz * .19 + random() * .21],
        scale: [size * 1.8, size * .32, size], rotation: [0, random() * 6, 0], tint: i + 2 });
    }
  }

  const clumps = [[-4.8,2.8], [3.7,2.2], [3.6,4.2], [-4.7,4.7], [4.7,-1.2], [3.7,-3.8], [-5.1,-1.4], [2.75,4.5]];
  for (let i = 0; i < 550; i++) {
    const [cx,cz] = clumps[i % clumps.length];
    const x = cx + (random() - .5) * 2.9;
    const z = cz + (random() - .5) * 2.4;
    const easternBank = ((x - 4.75) / 2.68) ** 2 + ((z - 2.3) / 4.4) ** 2;
    if ((poolDistance(x,z) < .98 && easternBank > .80) || Math.hypot(x - stone.x, z - stone.z) < 1.25) continue;
    const height = .10 + random() ** 2 * .42;
    const y = Math.max(.014, .29 * Math.sqrt(Math.max(0, 1 - easternBank)) - .054);
    stalks.push({ at: [x, y + height / 2, z], scale: [.018 + random() * .023, height, .013],
      rotation: [random() * .5, random() * 6, random() * .61 - .3], tint: i });
    if (i % 4 !== 0) continue;
    const size = .027 + random() * .027;
    centers.push({ at: [x, y + height, z], scale: [size * .5, size * .27, size * .5], rotation: [0, 0, 0], tint: i });
    for (let j = 0; j < 5; j++) {
      const angle = j * Math.PI * .4;
      flowers.push({ at: [x + Math.sin(angle) * size, y + height, z + Math.cos(angle) * size],
        scale: [size * .64, size * .27, size], rotation: [.2, angle, .24], tint: (i / 4) % 4 });
    }
  }
  batch(root, rockGeometry(), material, palette.rock, pebbles);
  batch(root, shape, material, palette.grass, greenery);
  batch(root, new THREE.ConeGeometry(1, 1, 3), material, palette.grass, stalks);
  batch(root, shape, material, palette.flowers, flowers);
  batch(root, shape, material, [0xd9b376], centers);

  const seat = new THREE.Mesh(viewingStoneGeometry(), new THREE.MeshStandardMaterial({ color: 0x9ba2ac, roughness: .87 }));
  seat.position.set(stone.x, -.015, stone.z);
  seat.scale.set(1.42, stone.y + .015, 1.06);
  seat.rotation.y = -.18;
  root.add(seat);

  groveTrees(root, random, [
    { x: -5.5, z: -2.8, size: .49 },
    { x: -4.92, z: 1.0, size: .39 },
    { x: -.8, z: -6.75, size: .62 },
    { x: 2.8, z: -5.5, size: .49 },
    { x: 4.82, z: -2.7, size: .51 },
    { x: 6.15, z: -.48, size: .55 },
    { x: 7.8, z: -7.7, size: .49 },
    { x: -7.5, z: -7.1, size: .51 },
  ]);
  return springWater(root, poolGeometry(), fall);
}
