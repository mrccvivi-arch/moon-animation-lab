import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Tree branching and viewing stone geometry adapted from Cloudhaven src/spring-grove.js.
const canopyColors = [0x274576, 0x345689, 0x486faf, 0x527cb8, 0x668bc5, 0x89a8d6, 0xdab57e, 0xc9877d, 0xe0a694, 0xe8b593, 0xe8c9ab, 0xd6a07a, 0xeac3a2, 0xe9d3ac];
const CHERRY_TRUNK_RADIUS = .32;
const CHERRY_FORK_HEIGHT = 6.05;
const up = new THREE.Vector3(0, 1, 0);
const pose = new THREE.Object3D();
const instanceColor = new THREE.Color();

export function batch(root, geometry, material, colors, parts) {
  const mesh = new THREE.InstancedMesh(geometry, material, parts.length);
  parts.forEach(({ at, scale, rotation, direction, tint }, i) => {
    pose.position.fromArray(at);
    pose.scale.fromArray(scale);
    if (direction) pose.quaternion.setFromUnitVectors(up, direction);
    else pose.rotation.set(...rotation);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
    mesh.setColorAt(i, instanceColor.setHex(colors[tint % colors.length]));
  });
  root.add(mesh);
  return mesh;
}

export function groveTrees(root, random, trees) {
  const branches = [], blossoms = [], accents = [];
  const barkColors = [0x737280, 0x837e8b, 0x8e8995];
  const curvedBranch = (from, bend, to, width, tipWidth, tint, segments = 4) => {
    const curve = new THREE.QuadraticBezierCurve3(from, bend, to);
    const sides = 6;
    const tube = new THREE.TubeGeometry(curve, segments, 1, sides);
    const vertices = tube.attributes.position;
    const colors = new Float32Array(vertices.count * 3);
    const color = instanceColor.setHex(barkColors[tint % barkColors.length]);
    for (let row = 0; row <= segments; row++) {
      const progress = row / segments;
      const center = curve.getPointAt(progress);
      const radius = THREE.MathUtils.lerp(width, tipWidth, progress ** .85);
      for (let side = 0; side <= sides; side++) {
        const index = row * (sides + 1) + side;
        vertices.setXYZ(index, center.x + (vertices.getX(index) - center.x) * radius,
          center.y + (vertices.getY(index) - center.y) * radius,
          center.z + (vertices.getZ(index) - center.z) * radius);
        color.toArray(colors, index * 3);
      }
    }
    tube.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    branches.push(tube);
    return curve;
  };
  const crown = (at, width, tint, spread, warm) => {
    const count = 8;
    for (let i = 0; i < count; i++) {
      const angle = i * 2.4 + random() * .8;
      const radius = i === 0 ? 0 : width * (.28 + random() * .56);
      const size = width * (i === 0 ? .72 : .36 + random() * .23);
      const center = [at.x + Math.cos(angle) * radius * spread * 1.05,
        at.y + width * (random() * .62 - .28), at.z + Math.sin(angle) * radius * 1.04];
      blossoms.push({ at: center,
        scale: [size * (i % 3 === 0 ? 1.27 : 1.10), size * (.53 + random() * .22), size * (i % 2 === 0 ? 1.03 : .87)],
        rotation: [random() * .24, angle, random() * .4], tint: warm ? warm + (i + tint) % (warm === 7 ? 4 : 3) : (tint + i) % 6 });
      if ((i + tint) % 4 === 0) {
        const dot = size * .066;
        accents.push({ at: [center[0] + size * .63, center[1] + size * .28, center[2] + size * .61],
          scale: [dot, dot * .65, dot], rotation: [0, angle, 0], tint: 6 });
      }
      for (let j = 0; j < 3; j++) {
        const tip = angle + j * 1.46;
        const fleck = size * (.25 + .045 * j);
        accents.push({ at: [center[0] + Math.cos(tip) * size * .89, center[1] + size * (.28 - j * .20),
          center[2] + Math.sin(tip) * size * .73], scale: [fleck * 1.24, fleck * .66, fleck],
          rotation: [.12 + j * .1, tip, .24], tint: warm ? warm + (i + j) % (warm === 7 ? 4 : 3) : j === 0 ? 4 + (i % 3 === 0 ? 1 : 0) : (tint + i + j) % 5 });
      }
    }
  };
  for (const [i, { x, z, size, overhang, warm }] of trees.entries()) {
    const y = 0;
    const angle = overhang ?? random() * 6.28;
    const heading = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const base = new THREE.Vector3(x, y - .18, z);
    const kink = base.clone().addScaledVector(heading, .29);
    kink.y += size * (2.7 + random() * .5);
    const fork = kink.clone().addScaledVector(heading, .53);
    fork.y = y + size * CHERRY_FORK_HEIGHT;
    if (overhang !== undefined) {
      fork.addScaledVector(heading, .65);
      kink.addScaledVector(heading, -.58);
      fork.y -= .55;
    }
    const trunk = curvedBranch(base, kink, fork, size * CHERRY_TRUNK_RADIUS, size * .115, i, 7);
    for (let j = 0; j < 5; j++) {
      const reaching = overhang !== undefined && j === 0;
      const azimuth = angle + j * 1.24 + (random() - .5) * .85;
      const span = reaching ? 3.45 + random() * .4 : size * (1.73 + random() * 2.08);
      const rise = reaching ? .77 : size * (.85 + random() * 2.2);
      const origin = trunk.getPoint(.71 + random() * .28);
      const tip = origin.clone().add(new THREE.Vector3(Math.cos(azimuth) * span, rise, Math.sin(azimuth) * span));
      const elbow = origin.clone().lerp(tip, .56);
      elbow.y += size * (.2 + random() * .85);
      elbow.x += Math.sin(azimuth) * (random() - .35) * size;
      elbow.z -= Math.cos(azimuth) * (random() - .35) * size;
      const limb = curvedBranch(origin, elbow, tip, size * .145, size * .027, i, 5);
      crown(tip, reaching ? 1.58 : size * (.9 + random() * .55), i + j + 1, reaching ? 1.37 : 1.12, warm);
      const twig = limb.getPoint(.56);
      const shoot = twig.clone().add(new THREE.Vector3(Math.cos(azimuth + .9) * size * 1.18,
        size * (1.0 + random()), Math.sin(azimuth + .9) * size * 1.18));
      if (j % 2 === 0) {
        const bend = twig.clone().lerp(shoot, .55).addScaledVector(heading, .19);
        curvedBranch(twig, bend, shoot, size * .058, size * .012, i + 2, 3);
        crown(shoot, size * .74, i + j + 2, 1, warm);
      }
    }
    const leader = fork.clone().add(new THREE.Vector3(-heading.x * .36, size * (3.3 + random() * .9), -heading.z * .36));
    curvedBranch(fork, fork.clone().lerp(leader, .47).addScaledVector(heading, .4), leader, size * .116, size * .021, i + 1, 5);
    crown(leader, size * 1.27, i + 3, 1, warm);
  }
  const bark = new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xffffff });
  const branchGeometry = mergeGeometries(branches);
  for (const branch of branches) branch.dispose();
  const trunkMesh = new THREE.Mesh(branchGeometry, bark);
  root.add(trunkMesh);
  const petals = new THREE.MeshLambertMaterial({ emissive: 0x446694, emissiveIntensity: .075 });
  const blossomGeometry = new THREE.SphereGeometry(1, 8, 5);
  const canopyMesh = batch(root, blossomGeometry, petals, canopyColors, [...blossoms, ...accents]);
  canopyMesh.name = "Spring cherry canopy";
  return [trunkMesh, canopyMesh];
}



export function rockGeometry(ridge = false) {
  const vertices = [], indices = [];
  const outline = [[-.88, -.38], [-.45, -.88], [.44, -.92], [.93, -.43],
    [.82, .51], [.34, .87], [-.53, .83], [-.97, .3]];
  const strata = ridge
    ? [[-.06, .91, 0], [.17, 1.05, .1], [.37, .93, .12], [.53, 1.02, .09],
      [.72, .85, .12], [.86, .91, .10], [1, .61, .045]]
    : [[0, .69, 0], [.21, 1, .1], [.78, .91, .15], [1, .69, .025]];
  for (const [y, scale, slope] of strata) {
    outline.forEach(([x, z], i) => {
      const shift = ridge ? Math.sin(y * 7) * .13 : 0;
      vertices.push(x * scale + shift, y + Math.sin(i * 2.3) * slope, z * scale);
    });
  }
  for (let layer = 0; layer < strata.length - 1; layer++) {
    for (let i = 0; i < 8; i++) {
      const a = layer * 8 + i, b = layer * 8 + (i + 1) % 8;
      indices.push(a, a + 8, b, b, a + 8, b + 8);
    }
  }
  const cap = (strata.length - 1) * 8;
  for (let i = cap + 1; i < cap + 7; i++) indices.push(cap, i + 1, i);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function viewingStoneGeometry() {
  const outline = [1, .91, 1.05, .96, 1.01, .91, .98, 1.04, .92, 1.02, .95, .92];
  const rings = [[0, .7], [.23, .93], [.56, 1], [.82, .88], [1, .67]];
  const vertices = [], indices = [];
  for (const [y, width] of rings) {
    for (const [i, edge] of outline.entries()) {
      const angle = i * Math.PI * 2 / outline.length;
      const radius = width * edge;
      vertices.push(Math.cos(angle) * radius + y * .025,
        y + Math.sin(i * 1.71) * (y === 1 ? .023 : .04), Math.sin(angle) * radius);
    }
  }
  const sides = outline.length;
  for (let ring = 1; ring < rings.length; ring++) {
    for (let i = 0; i < sides; i++) {
      const a = (ring - 1) * sides + i, b = (ring - 1) * sides + (i + 1) % sides;
      indices.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  const cap = (rings.length - 1) * sides;
  const center = vertices.length / 3;
  vertices.push(.02, 1.005, 0);
  for (let i = 0; i < sides; i++) indices.push(center, cap + (i + 1) % sides, cap + i);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
