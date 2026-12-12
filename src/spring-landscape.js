import * as THREE from 'three';
import { batch, groveTrees, rockGeometry, viewingStoneGeometry } from './spring-grove-shapes.js';
import { springWater } from './spring-water.js';

export const stone = { x: 1.65, y: .51, z: 1.15 };
const fall = { x: -3.60, z: -8.61, height: 3.53 };
const palette = {
  grass: [0x729f91, 0x689688, 0x8eb0a0, 0x658c7d, 0x7aa69b],
  leaves: [0x6384b5, 0x7f9ac2, 0x96afd3, 0x5974a1],
  rock: [0xbab9ae, 0x929fae, 0x718298, 0xd5cbbb],
  flowers: [0x3f69ab, 0x5684c4, 0x8eaee0, 0xf2ebdd, 0xdcb982, 0xc497a5],
};
const pool = { x: -2.65, z: -2.48, rx: 7.3, rz: 8.9 };

function shore(angle) {
  return 1 + .09 * Math.cos(angle * 3 + .51) + .07 * Math.sin(angle * 5);
}

function poolDistance(x, z) {
  const u = (x - pool.x) / pool.rx;
  const v = (z - pool.z) / pool.rz;
  return Math.hypot(u, v) / shore(Math.atan2(v, u));
}

function poolGeometry() {
  const outline = new THREE.Shape();
  for (let i = 0; i < 96; i++) {
    const angle = i * Math.PI / 48;
    const radius = shore(angle);
    const x = pool.x + Math.cos(angle) * pool.rx * radius;
    const z = pool.z + Math.sin(angle) * pool.rz * radius;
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

  const groundGeometry = new THREE.PlaneGeometry(130, 130, 52, 52);
  groundGeometry.rotateX(-Math.PI / 2);
  const surface = groundGeometry.attributes.position;
  const groundColors = new Float32Array(surface.count * 3);
  const shade = new THREE.Color();
  const groundDeep = new THREE.Color(0x568b81);
  const groundLight = new THREE.Color(0x88b0a0);
  for (let i = 0; i < surface.count; i++) {
    const x = surface.getX(i);
    const z = surface.getZ(i);
    const variation = .60 + .22 * Math.sin(x * .36 + z * .20) * Math.cos(z * .45 - x * .18);
    shade.copy(groundDeep).lerp(groundLight, variation).toArray(groundColors, i * 3);
  }
  groundGeometry.setAttribute('color', new THREE.BufferAttribute(groundColors, 3));
  root.add(new THREE.Mesh(groundGeometry, new THREE.MeshLambertMaterial({ vertexColors: true })));

  const material = new THREE.MeshLambertMaterial({ flatShading: true });
  const shape = new THREE.IcosahedronGeometry(1, 1);
  const hills = [
    [-11.5,-8.0, 4.8, .83, 5.2], [-10.0,2.9, 3.5, .55, 3.8], [-5.8,7.7, 4.0, .35, 3.7],
    [7.65,-5.9, 5.6, .91, 6.5], [9.5,3.6, 5.8, .66, 4.5],
    [4.55, 2.3, 2.87, .30, 4.4], [4.25, 5.0, 3, .23, 2.8], [3.32, 1.45, 2.05, .43, 1.80],
  ];
  const banks = batch(root, shape, material, palette.grass, hills.map(([x,z,sx,sy,sz], i) => ({
    at: [x, -.05, z], scale: [sx, sy, sz], rotation: [0, i < 5 ? i * .4 : 0, 0], tint: i + 1,
  })));

  // The low silhouettes continue behind the original viewing arc.
  const horizon = [
    [-29,-8,13,5.7,9], [-22,-17,9,4.1,9], [-16,-25,14,7.2,11], [-5,-32,13,6.4,10],
    [9,-32,14,7.7,12], [20,-24,12,7.1,11], [28,-16,13,6.5,9], [31,-4,12,5.6,8],
    [33,9,12,4.0,12], [-31,8,12,4.1,10],
    [-16,-13,7,1.7,5], [-6,-17,9,1.9,4], [8,-16,10,2.5,5], [15,-9,6,1.2,4],
    [-26,23,13,5.5,11], [-14,31,15,6.2,9], [2,34,13,5.3,10], [18,29,13,6.1,10], [28,21,12,4.8,11],
    [-16,16,8,2.0,6], [-7,20,8,2.5,6], [5,22,9,1.7,6], [15,16,7,2.1,7],
  ];
  const distantHills = batch(root, shape, material, [0x7da9a1, 0x95b3cf, 0x96b9ac, 0xbeb6a0, 0x83a9bc, 0x86aeaa], horizon.map(([x,z,sx,sy,sz], i) => ({
    at: [x, -.42, z], scale: [sx, sy, sz], rotation: [0, i * .67, 0], tint: i,
  })));
  const surfaceProbe = new THREE.Raycaster();
  const probeOrigin = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0);
  const distantCrowns = [], distantTrunks = [];
  const distantSurfaces = [banks, distantHills];
  root.updateMatrixWorld(true);
  for (let i = 0; i < 42; i++) {
    const angle = i < 26 ? -.54 + i * .144 : 3.26 + (i - 26) * .153;
    const distance = 16.8 + (i % 4) * 1.75;
    const x = Math.cos(angle) * distance;
    const z = -Math.sin(angle) * distance - 3.3;
    surfaceProbe.set(probeOrigin.set(x, 9, z), down);
    const groundY = surfaceProbe.intersectObjects(distantSurfaces, false)[0]?.point.y ?? 0;
    const height = 1.17 + (i % 5) * .28;
    distantTrunks.push({ at: [x, groundY + height * .42, z],
      scale: [.095, height, .095], rotation: [0, angle, 0], tint: i });
    for (let j = 0; j < 3; j++) {
      distantCrowns.push({ at: [x + (j - 1) * .48, groundY + height * (1.05 + .21 * (j === 1)), z + .18 * j],
        scale: [.61, height * .35, .59], rotation: [0, angle, (j - 1) * -.27], tint: i === 5 || i === 17 || i === 32 || i === 36 ? 4 + j % 2 : (i + j) % 4 });
    }
  }
  const distantBranches = batch(root, new THREE.CylinderGeometry(.53, 1, 1, 5), material, [0x827e8f], distantTrunks);
  const distantGrove = batch(root, shape, material, [0x4f70a4, 0x6487ba, 0x7599c9, 0x819fca, 0xd79f82, 0xe4b795], distantCrowns);

  const ridge = [
    [-7.1,-10.60,1.38,1.36,1.18], [-5.89,-9.95,1.20,2.55,1.17], [-4.78,-9.68,1.37,3.57,1.38],
    [-3.61,-9.57,1.29,3.68,1.51], [-2.53,-9.92,1.36,3.32,1.26], [-1.38,-10.03,1.48,2.26,1.16],
    [-.25,-10.67,1.43,1.31,1.17],
  ];
  const cliff = batch(root, rockGeometry(true), material, palette.rock, ridge.map(([x,z,sx,sy,sz], i) => ({
    at: [x, -.13, z], scale: [sx, sy, sz], rotation: [0, (random() - .5) * .5, 0], tint: [3,1,0,2,1,0,3][i],
  })));

  const pebbles = [], greenery = [], stalks = [], flowers = [], centers = [];
  for (let i = 0; i < 43; i++) {
    const angle = i * .94;
    const range = shore(angle) * (.91 + random() * .17);
    const x = pool.x + Math.cos(angle) * pool.rx * range;
    const z = pool.z + Math.sin(angle) * pool.rz * range;
    const size = .10 + random() ** 1.8 * .63;
    pebbles.push({ at: [x, -.05, z], scale: [size * 1.4, size * .61, size], rotation: [0, angle, 0], tint: i });
  }
  root.updateMatrixWorld(true);
  const instance = new THREE.Matrix4();
  const normalMatrix = new THREE.Matrix3();
  const normal = new THREE.Vector3();
  for (const [x,z,sx, , sz] of ridge) {
    for (let i = 0; i < 5; i++) {
      const size = .085 + random() * .19;
      surfaceProbe.set(probeOrigin.set(x + (random() - .5) * sx * 1.6, 7, z + (random() - .4) * sz * 1.5), down);
      const hit = surfaceProbe.intersectObject(cliff, false)[0];
      if (!hit || hit.point.y < .24) continue;
      cliff.getMatrixAt(hit.instanceId, instance);
      normal.copy(hit.face.normal).applyNormalMatrix(normalMatrix.getNormalMatrix(instance));
      if (normal.y < .28) continue;
      hit.point.addScaledVector(normal, -.018);
      greenery.push({ at: hit.point.toArray(), scale: [size * .78, size * .22, size * 1.16],
        direction: normal.clone(), tint: i });
    }
  }

  function bankHeight(x, z) {
    const main = ((x - 4.55) / 2.87) ** 2 + ((z - 2.3) / 4.4) ** 2;
    const lap = ((x - 3.32) / 2.05) ** 2 + ((z - 1.45) / 1.8) ** 2;
    return Math.max(0, .30 * Math.sqrt(Math.max(0, 1 - main)) - .055,
      .43 * Math.sqrt(Math.max(0, 1 - lap)) - .06);
  }

  const clumps = [[-8.9,1.8], [3.7,2.2], [3.6,4.2], [-7.7,4.7], [4.8,-1.2], [4.9,-4.8], [-9.6,-3.4], [2.75,4.5]];
  for (let i = 0; i < 570; i++) {
    const nearMoon = i >= 550;
    const [cx,cz] = nearMoon ? [2.74, 1.88] : clumps[i % clumps.length];
    const x = cx + (random() - .5) * (nearMoon ? .69 : 2.9);
    const z = cz + (random() - .5) * (nearMoon ? .52 : 2.4);
    const groundY = bankHeight(x, z);
    if ((poolDistance(x,z) < .98 && groundY < .05) ||
      Math.hypot((x - stone.x) / 1.28, (z - stone.z) / .93) < 1) continue;
    const height = .07 + random() ** 2 * .27;
    const y = Math.max(.014, groundY);
    stalks.push({ at: [x, y + height / 2, z], scale: [.016 + random() * .018, height * .57, .012],
      rotation: [random() * .5, random() * 6, random() * .61 - .3], tint: i });
    if (i % (nearMoon ? 2 : 4) !== 0) continue;
    const size = .033 + random() * .039;
    centers.push({ at: [x, y + height, z], scale: [size * .5, size * .27, size * .5], rotation: [0, 0, 0], tint: i });
    for (let j = 0; j < 5; j++) {
      const angle = j * Math.PI * .4;
      flowers.push({ at: [x + Math.sin(angle) * size, y + height, z + Math.cos(angle) * size],
        scale: [size * .64, size * .27, size], rotation: [.2, angle, .24], tint: Math.floor(i / (nearMoon ? 2 : 4)) % 4 });
    }
  }
  const flowerPatches = [[2.77,1.75], [2.26,2.27], [3.15,3.48], [3.44,4.58], [4.35,.62], [-8.33,4.24]];
  for (const [patch, [cx, cz]] of flowerPatches.entries()) {
    for (let i = 0; i < 12; i++) {
      const angle = i * 2.399;
      const radius = .085 + random() * .45;
      const x = cx + Math.cos(angle) * radius;
      const z = cz + Math.sin(angle) * radius;
      const groundY = bankHeight(x, z);
      if ((poolDistance(x,z) < 1 && groundY < .055) ||
        Math.hypot((x - stone.x) / 1.35, (z - stone.z) / .98) < 1) continue;
      const height = .11 + random() * .19;
      const y = Math.max(.012, groundY) + height;
      const size = .041 + random() * .05;
      const flowerTint = i === 9 && patch % 2 === 0 ? 5 : i % 6 === 2 ? 4 : i % 3 === 0 ? 3 : (patch + i) % 3;
      stalks.push({ at: [x, y - height * .5, z], scale: [.008, height * .59, .007],
        rotation: [0, angle, 0], tint: i });
      centers.push({ at: [x, y, z], scale: [size * .48, size * .30, size * .48], rotation: [0, 0, 0], tint: i });
      for (let j = 0; j < 5; j++) {
        const ray = angle + j * Math.PI * .4;
        flowers.push({ at: [x + Math.sin(ray) * size, y, z + Math.cos(ray) * size],
          scale: [size * .65, size * .30, size], rotation: [.28, ray, .18], tint: flowerTint });
      }
      if (i % 4 === 0) {
        greenery.push({ at: [x, y - height * .72, z], scale: [size * 1.05, size * .26, size * 2.38],
          rotation: [-.38, angle, .14], tint: i + patch });
      }
    }
  }

  const shoreRocks = batch(root, rockGeometry(), material, palette.rock, pebbles);
  batch(root, shape, material, palette.leaves, greenery);
  batch(root, shape, material, palette.leaves, stalks);
  batch(root, shape, material, palette.flowers, flowers);
  batch(root, shape, material, [0xdcb26e], centers);

  const seat = new THREE.Mesh(viewingStoneGeometry(), new THREE.MeshStandardMaterial({ color: 0xbab8ad, roughness: .87 }));
  seat.position.set(stone.x, -.015, stone.z);
  seat.scale.set(1.42, stone.y + .015, 1.06);
  seat.rotation.y = -.18;
  root.add(seat);

  const trees = groveTrees(root, random, [
    { x: -8.9, z: -5.6, size: .48, warm: 11 },
    { x: -15.8, z: 1.3, size: .47 },
    { x: -8.6, z: -16.5, size: .45 },
    { x: .2, z: -17.7, size: .39 },
    { x: 4.8, z: -7.0, size: .51, warm: 7 },
    { x: 6.85, z: -2.3, size: .50 },
    { x: 10.7, z: -8.2, size: .47 },
    { x: 5, z: -17.6, size: .43 },
  ]);
  root.updateMatrixWorld(true);
  function gardenHeight(x, z) {
    surfaceProbe.set(probeOrigin.set(x, 7, z), down);
    const y = Math.max(0, surfaceProbe.intersectObjects([banks, cliff], false)[0]?.point.y ?? 0);
    return y < .03 && poolDistance(x, z) < 1 ? null : y + .009;
  }

  // Small groups frame the apparition shore, leaving its standing spot open.
  const flowersOnBank = [], stemsOnBank = [], hearts = [];
  for (const [cx, cz] of [[-11.94,1.64],[-10.37,2.85],[-11.90,3.20],[-10.02,3.36]]) {
    for (let i = 0; i < 9; i++) {
      const x = cx + (random() - .5) * .76, z = cz + (random() - .5) * .55;
      const ground = gardenHeight(x,z);
      if (ground === null) continue;
      const length = .13 + random() * .24;
      const bud = .025 + random() * .025;
      stemsOnBank.push({ at:[x,ground + length * .52,z], scale:[.012,length * .55,.012], rotation:[0,0,0], tint:i });
      hearts.push({ at:[x,ground + length,z], scale:[bud * .38,bud * .38,bud * .38], rotation:[0,0,0], tint:i });
      for (let k = 0; k < 5; k++) {
        const angle = k * Math.PI * .4;
        flowersOnBank.push({ at:[x + Math.sin(angle) * bud,ground + length,z + Math.cos(angle) * bud],
          scale:[bud * .61,bud * .35,bud], rotation:[.14,angle,0], tint:i % 4 });
      }
    }
  }
  batch(root, shape, material, [0x628e7e,0x82a48d], stemsOnBank);
  batch(root, shape, material, [0x7ca6dc,0xfff1d3,0xabbfe5,0xefd799], flowersOnBank);
  batch(root, shape, material, [0xd9ad69,0xf0d997], hearts);

  const canopyWind = { value: new THREE.Vector2() };
  trees[1].material.onBeforeCompile = shader => {
    shader.uniforms.canopyWind = canopyWind;
    shader.vertexShader = 'uniform vec2 canopyWind;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 center = instanceMatrix[3].xyz;
      transformed.x += sin(canopyWind.x * (.61 + fract(center.x * .79) * .26) + center.z * .59)
        * canopyWind.y * .062;
    `);
  };

  // Sample the bank slope so the three soft stamps follow the grass surface.
  const shadeMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying vec2 p; void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `varying vec2 p; void main(){
      vec2 q=p-.5; float canopy=1.0-smoothstep(.05,.49,length(q));
      float gaps=.73+.14*cos(q.x*24.0+q.y*8.0)+.13*sin(q.y*21.0-q.x*9.0);
      gl_FragColor=vec4(.20,.34,.28,canopy*gaps*.16);
    }`,
  });
  for (const [cx, cz, width, length] of [[-11.5,-3.8,4,2.5],[6.8,-2.2,3.8,2.5],[3.8,-5.0,3.6,2.8]]) {
    const shade = new THREE.PlaneGeometry(width,length,8,7).rotateX(-Math.PI/2);
    const positions = shade.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const x = cx + positions.getX(i), z = cz + positions.getZ(i);
      positions.setXYZ(i,x,(gardenHeight(x,z) ?? -.12) + .012,z);
    }
    shade.computeBoundingSphere();
    root.add(new THREE.Mesh(shade, shadeMaterial));
  }
  return {
    gardenHeight,
    starObstacles: [cliff, shoreRocks, seat, ...trees],
    sway(time, wind, gust) { canopyWind.value.set(time, wind ? .22 + gust * .78 : 0); },
    water: springWater(root, poolGeometry(), fall, pool),
    waterfall: new THREE.Vector3(fall.x, fall.height * .5, fall.z),
    solids: [banks, cliff, shoreRocks, seat, distantHills, distantBranches, distantGrove, ...trees],
  };
}
