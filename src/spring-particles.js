import * as THREE from 'three';

export function createSpringParticles(scene) {
  let seed = 14573;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const shape = new THREE.Shape();
  shape.moveTo(0, -.72);
  shape.quadraticCurveTo(-.64, -.25, -.47, .37);
  shape.quadraticCurveTo(-.34, .71, .04, .53);
  shape.quadraticCurveTo(.45, .76, .50, .29);
  shape.quadraticCurveTo(.51, -.22, 0, -.72);
  const geometry = new THREE.ShapeGeometry(shape, 6);
  const petal = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial({
    side: THREE.DoubleSide, emissive: 0x6889c3, emissiveIntensity: .18,
  }), 49);
  const colors = [0xaac3ed, 0x6890cc, 0xbad1ee, 0xf2ebdd, 0x385f9d, 0x82a5dc, 0xe5a097, 0x91b4e1];
  for (let i = 0; i < 49; i++) petal.setColorAt(i, new THREE.Color(colors[i % colors.length]));
  petal.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  petal.frustumCulled = false;
  scene.add(petal);

  const dustCount = 62;
  const goldGeometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(dustCount * 3), 3);
  const opacity = new THREE.BufferAttribute(new Float32Array(dustCount), 1);
  goldGeometry.setAttribute('position', positions.setUsage(THREE.DynamicDrawUsage));
  goldGeometry.setAttribute('opacity', opacity.setUsage(THREE.DynamicDrawUsage));
  const gold = new THREE.Points(goldGeometry, new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(0xf1c575) }, screenHeight: { value: 1 } },
    vertexShader: `
      attribute float opacity;
      uniform float screenHeight;
      varying float alpha;
      void main() {
        alpha = opacity;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(.070 * screenHeight / -view.z, 2.0, 7.0);
      }`,
    fragmentShader: `
      uniform vec3 tint;
      varying float alpha;
      void main() {
        float r = length(gl_PointCoord - .5);
        gl_FragColor = vec4(tint, alpha * (1.0 - smoothstep(.17, .48, r)));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  }));
  gold.frustumCulled = false;
  scene.add(gold);

  const seedParticle = () => ({
    x: -4.8 + random() * 9.5, z: -4 + random() * 8,
    phase: random(), wobble: random() * 6.28, speed: .077 + random() * .061,
    size: .051 + random() * .082,
  });
  const leaves = Array.from({ length: 49 }, (_, i) => {
    const leaf = seedParticle();
    if (i >= 5 && i < 9) leaf.z = 3.7 + i * .31;
    return leaf;
  });
  const specks = Array.from({ length: dustCount }, (_, i) => {
    const speck = seedParticle();
    if (i < 5) speck.z = 4.2 + i * .48;
    if (i >= 5 && i < 10) {
      speck.x = 1.9 + (i - 7) * .41;
      speck.z = .48 + (i - 5) * .37;
    }
    return speck;
  });
  const pose = new THREE.Object3D();
  const smooth = THREE.MathUtils.smoothstep;

  let windTravel = 0;
  return {
    resize(height) { gold.material.uniforms.screenHeight.value = height; },
    update(time, dt, breeze, petals, dust, count = 49) {
      // Adapt Cloudhaven's gradual rise, hold, and fall to a shorter local gust.
      const age = (time + 2) % 27;
      const gust = breeze ? smooth(age, 5, 9) * (1 - smooth(age, 11, 17)) : 0;
      // Both layers follow the same gust and keep their position when it subsides.
      windTravel += gust * dt * .075;
      petal.count = count;
      petal.visible = petals && count > 0;
      gold.visible = dust;
      if (petal.visible) {
        for (let i = 0; i < count; i++) {
          const leaf = leaves[i];
          const { x, z, phase, wobble, speed, size } = leaf;
          const swing = time * (1.2 + speed) + wobble;
          const progress = (time * speed * .53 + phase) % 1;
          const flight = (phase + time * .032 + windTravel) % 1;
          const drift = (flight - .5) * 4.4;
          const extra = i < 25 ? 1 : smooth(gust, (i - 25) / 27, (i - 25) / 27 + .12);
          if (i < 5) {
            pose.position.set(-2.8 + i * .36 + .57 * Math.sin(time * .16 + wobble),
              .043, -1.6 + i * .72 + .52 * Math.sin(time * .15 + phase * 5));
            pose.rotation.set(-Math.PI / 2, 0, swing * .16);
          } else {
            pose.position.set(x + drift + Math.sin(swing) * .24,
              4.65 * (1 - progress) + .13, z + Math.cos(swing * .59) * .32);
            pose.rotation.set(swing * .7, swing * .57, Math.sin(swing * .78));
          }
          if (i >= 24 && i < 30 && gust > .01) {
            pose.position.set(-10.4 + flight * 14, .65 + Math.sin(flight * Math.PI) * (1 + i * .022) + Math.sin(swing) * .11,
              2.4 - Math.sin(flight * Math.PI) * 3.5 + (i - 26) * .21);
          }
          // Thin the flower rain along the sightline in front of Moon.
          const faceClearance = Math.hypot(pose.position.x - 1.6, (pose.position.y - 1.53) * 1.8);
          const clear = 1 - smooth(pose.position.z, 1.05, 1.5) * (1 - smooth(faceClearance, .42, .85));
          const airborne = smooth(flight, 0, .10) * (1 - smooth(flight, .90, 1));
          const lifetime = i < 5 ? 1 : airborne * smooth(progress, 0, .09) * (1 - smooth(progress, .91, 1));
          pose.scale.setScalar(size * extra * lifetime * clear);
          pose.updateMatrix();
          petal.setMatrixAt(i, pose.matrix);
        }
        petal.instanceMatrix.needsUpdate = true;
      }
      if (dust) {
        for (const [i, speck] of specks.entries()) {
          const { x, z, phase, wobble } = speck;
          const wave = time * .54 + wobble;
          const flight = (phase + time * .027 + windTravel) % 1;
          positions.setXYZ(i, x + (flight - .5) * 4.4 + .28 * Math.sin(wave * .72),
            .36 + phase * 3.2 + .22 * Math.sin(wave), z + .34 * Math.cos(wave * .71));
          const extra = i < 30 ? 1 : smooth(gust, (i - 30) / 35, (i - 30) / 35 + .13);
          const airborne = smooth(flight, 0, .12) * (1 - smooth(flight, .88, 1));
          opacity.setX(i, extra * airborne * (.76 + .15 * Math.sin(wave * .47)));
        }
        positions.needsUpdate = opacity.needsUpdate = true;
      }
      return gust;
    },
  };
}
