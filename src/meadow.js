import * as THREE from 'three';

export function createMeadow(scene) {
  scene.background = new THREE.Color(0xc7e8f7);
  scene.fog = new THREE.FogExp2(0xd4edf3, 0.082);
  scene.add(new THREE.HemisphereLight(0xfffaf0, 0xe2edb5, 2.12));
  const sun = new THREE.DirectionalLight(0xffebc9, 1.8);
  sun.position.set(-4, 7, 3);
  const rim = new THREE.DirectionalLight(0xfff7dd, 0.55);
  rim.position.set(2, 3, -4);
  scene.add(sun, rim);

  let seed = 1157;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const ground = new THREE.PlaneGeometry(54, 54, 88, 88);
  ground.rotateX(-Math.PI / 2);
  const positions = ground.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const light = new THREE.Color(0xc6df92);
  const dark = new THREE.Color(0x8fbd79);
  const tint = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const distance = Math.hypot(x, z);
    const hill = THREE.MathUtils.smoothstep(distance, 12.2, 22);
    positions.setY(i, hill * (0.8 + 0.78 * Math.sin(x * 0.51 + z * 0.23) ** 2 + 0.85 * Math.cos(z * 0.53) ** 2));
    const patch = 0.46 + 0.18 * Math.sin(x * 0.84 + z * 0.34)
      + 0.17 * Math.cos(z * 1.14) + 0.12 * rand();
    tint.copy(light).lerp(dark, patch).toArray(colors, i * 3);
  }
  ground.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  ground.computeVertexNormals();
  scene.add(new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));

  const clock = { value: 0 };
  const breeze = { value: 0 };
  function vegetation(color) {
    const material = new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide });
    material.onBeforeCompile = shader => {
      shader.uniforms.meadowTime = clock;
      shader.uniforms.meadowWind = breeze;
      shader.vertexShader = 'uniform float meadowTime; uniform float meadowWind;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vec3 plant = instanceMatrix[3].xyz;\n float sway = sin(meadowTime * 1.85 + plant.x * 1.45 + plant.z * .92);\n transformed.x += meadowWind * sway * position.y * .38;\n transformed.z += meadowWind * sway * position.y * .16;'
      );
    };
    return material;
  }
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.012, 0, 0, 0.012, 0, 0, 0.034, 0.075, 0,
    0, 0, -0.013, 0, 0, 0.013, -0.013, 0.09, 0.022,
  ], 3));
  blade.computeVertexNormals();
  const grass = new THREE.InstancedMesh(blade, vegetation(0xa4c786), 3100);
  const stem = new THREE.CylinderGeometry(0.005, 0.007, 0.103, 5);
  stem.translate(0, 0.052, 0);
  const petal = new THREE.SphereGeometry(0.026, 7, 4);
  petal.scale(1, 0.24, 0.96);
  petal.translate(0, 0.11, 0);
  const flowerCenter = new THREE.SphereGeometry(0.015, 7, 4);
  flowerCenter.scale(1, 0.38, 1);
  flowerCenter.translate(0, 0.116, 0);
  const flowerCount = 100;
  const stalks = new THREE.InstancedMesh(stem, vegetation(0x7faa64), flowerCount);
  const blossoms = new THREE.InstancedMesh(petal, vegetation(0xffffff), flowerCount * 5);
  const centers = new THREE.InstancedMesh(flowerCenter, vegetation(0xeab748), flowerCount);
  const dummy = new THREE.Object3D();
  function place(mesh, i, x, z, scale, yaw) {
    dummy.position.set(x, 0.003, z);
    dummy.scale.setScalar(scale);
    dummy.rotation.y = yaw;
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  for (let i = 0; i < grass.count; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * 12.1;
    place(grass, i, Math.cos(a) * r, Math.sin(a) * r, 0.48 + 0.65 * rand(), rand() * 6.28);
    grass.setColorAt(i, tint.set(0xd7ecc0).lerp(dark, rand() * 0.40));
  }
  for (let i = 0; i < flowerCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = 0.65 + Math.sqrt(rand()) * 10;
    const x = Math.cos(a) * r + (rand() - 0.5) * 0.7;
    const z = Math.sin(a) * r + (rand() - 0.5) * 0.7;
    const scale = 0.65 + rand() * 0.6;
    place(stalks, i, x, z, scale, 0);
    place(centers, i, x, z, scale, 0);
    const color = i % 3 === 0 ? 0xffed9d : 0xfff9e7;
    for (let k = 0; k < 5; k++) {
      const turn = k * 2 * Math.PI / 5;
      place(blossoms, i * 5 + k, x + 0.026 * scale * Math.cos(turn), z + 0.026 * scale * Math.sin(turn), scale, 0);
      blossoms.setColorAt(i * 5 + k, tint.set(color));
    }
  }
  scene.add(grass, stalks, blossoms, centers);

  const cloudGeometry = new THREE.SphereGeometry(1, 12, 8);
  const cloudMaterial = new THREE.MeshBasicMaterial({ color: 0xfffcf5, fog: false });
  const clouds = Array.from({ length: 5 }, (_, index) => {
    const cloud = new THREE.Group();
    const azimuth = index * 2 * Math.PI / 5 + 0.4;
    cloud.position.set(16 * Math.cos(azimuth), 2.65 + rand() * 0.85, 16 * Math.sin(azimuth));
    cloud.rotation.y = azimuth + Math.PI / 2;
    for (let lobe = -1; lobe <= 1; lobe++) {
      const puff = new THREE.Mesh(cloudGeometry, cloudMaterial);
      puff.position.set(lobe * 0.88, -Math.abs(lobe) * 0.11, lobe * 0.14);
      puff.scale.set(0.95, lobe === 0 ? 0.44 : 0.30, 0.55);
      cloud.add(puff);
    }
    scene.add(cloud);
    return cloud;
  });
  return (time, wind) => {
    clock.value = time;
    breeze.value = wind;
    for (let i = 0; i < clouds.length; i++) clouds[i].position.x = 16 * Math.cos(i * 2 * Math.PI / 5 + 0.4) + Math.sin(time * 0.016 + i) * 2;
  };
}

export function createGroundShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  const fade = context.createRadialGradient(32, 32, 2, 32, 32, 31);
  fade.addColorStop(0, 'rgba(46, 68, 38, 0.48)');
  fade.addColorStop(0.4, 'rgba(46, 68, 38, 0.27)');
  fade.addColorStop(1, 'rgba(46, 68, 38, 0)');
  context.fillStyle = fade;
  context.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.51),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005;
  return shadow;
}
