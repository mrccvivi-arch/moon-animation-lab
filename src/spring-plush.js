import * as THREE from 'three';

// The supplied GLB bakes both eyes (including highlights), muzzle and coat into one atlas.
const coatMask = `
  varying vec3 moonRestPosition;
  varying vec3 moonRestNormal;

  float protectedPatch(vec2 uv, vec2 center, vec2 radius) {
    return 1.0 - smoothstep(.94, 1.24, length((uv - center) / radius));
  }

  float moonCoat(vec2 uv, vec3 albedo) {
    float eye = max(protectedPatch(uv, vec2(.4021, .1146), vec2(.024, .023)),
      protectedPatch(uv, vec2(.2625, .2437), vec2(.023, .021)));
    eye = max(eye, protectedPatch(uv, vec2(.981, .951), vec2(.044, .047)));

    // Muzzle details occupy separate islands. Protect them in bind space as well.
    vec3 p = moonRestPosition;
    float muzzle = (1.0 - smoothstep(.020, .041, abs(p.x - .062)))
      * smoothstep(.145, .163, p.z) * smoothstep(.271, .284, p.y)
      * (1.0 - smoothstep(.316, .332, p.y));
    muzzle = max(muzzle, protectedPatch(uv, vec2(.340, .071), vec2(.013, .014)));
    muzzle = max(muzzle, protectedPatch(uv, vec2(.285, .175), vec2(.015, .014)));
    muzzle = max(muzzle, protectedPatch(uv, vec2(.619, .865), vec2(.013, .015)));
    float dark = smoothstep(.21, .50, dot(albedo, vec3(.2126, .7152, .0722)));
    float ear = smoothstep(.397, .445, p.y);
    float earExterior = (1.0 - smoothstep(-.20, .15, normalize(moonRestNormal).z))
      * smoothstep(.006, .058, albedo.g - albedo.b);
    return (1.0 - max(eye, muzzle)) * dark * mix(1.0, earExterior, ear);
  }
`;

function addCoatCoordinates(shader) {
  shader.vertexShader = `
    varying vec3 moonRestPosition;
    varying vec3 moonRestNormal;
  ` + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    moonRestPosition = position;
    moonRestNormal = normal;
  `);
}

function decorate(material, strength, fill, plush, length) {
  material.onBeforeCompile = shader => {
    shader.uniforms.moonPlushStrength = strength;
    shader.uniforms.moonSoftFill = fill;
    addCoatCoordinates(shader);
    if (length) {
      shader.uniforms.moonPileLength = length;
      shader.vertexShader = 'uniform float moonPileLength;\n' + shader.vertexShader
        .replace('#include <skinning_vertex>', `
          #include <skinning_vertex>
          float tail = (1.0 - smoothstep(-.15, -.10, moonRestPosition.z))
            * smoothstep(.075, .15, moonRestPosition.y) * (1.0 - smoothstep(.23, .32, moonRestPosition.y));
          float feet = smoothstep(.027, .105, moonRestPosition.y);
          float ear = smoothstep(.40, .48, moonRestPosition.y);
          float pile = mix(.50, 1.0, feet) * mix(1.0, .72, ear) + tail * .34;
          transformed += normalize(objectNormal) * moonPileLength * pile;
        `);
    }
    shader.fragmentShader = coatMask + `
      uniform float moonPlushStrength, moonSoftFill;
    ` + shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      float coat = moonCoat(vMapUv, diffuseColor.rgb);
      float textile = coat * moonPlushStrength;
      ${plush ? 'roughnessFactor = mix(roughnessFactor, .94, textile * .82);' : ''}
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      ${plush ? 'normal = normalize(mix(normal, nonPerturbedNormal, textile * .22));' : ''}
      ${length ? `
        // Use one depth-tested, opaque cutout pass. The pattern is attached in bind space.
        vec3 fibers = moonRestPosition * vec3(940.0, 640.0, 940.0);
        vec3 filament = floor(fibers);
        filament = fract(filament * vec3(.1031, .1030, .0973));
        filament += dot(filament, filament.yzx + 33.33);
        float distribution = fract((filament.x + filament.y) * filament.z);
        float grazing = 1.0 - smoothstep(.16, .44, abs(dot(normalize(vViewPosition), nonPerturbedNormal)));
        float footprint = max(length(dFdx(fibers)), length(dFdy(fibers)));
        float detail = 1.0 - smoothstep(1.1, 2.8, footprint);
        if (distribution >= coat * grazing * detail * .72) discard;
      ` : ''}
    `).replace('#include <lights_physical_fragment>', `
      #include <lights_physical_fragment>
      ${plush ? 'material.sheenColor *= textile;' : ''}
    `).replace('#include <opaque_fragment>', `
      vec3 restNormal = normalize(moonRestNormal);
      float bounced = max(0.0, dot(restNormal, normalize(vec3(-.14, -.81, .58))));
      outgoingLight += diffuseColor.rgb * vec3(1.0, .92, .82) * (.58 * moonSoftFill * coat * bounced);
      #include <opaque_fragment>
    `);
  };
  material.customProgramCacheKey = () => length ? 'spring-moon-pile' : plush ? 'spring-moon-sheen' : 'spring-moon-standard';
}

export function createMoonPlush(mesh) {
  const original = mesh.material;
  if (!original.isMeshStandardMaterial || !original.map) throw new Error('月的柔绒材质需要原版底色贴图');

  const strength = { value: 0 };
  const fill = { value: 0 };
  decorate(original, strength, fill, false);

  const plush = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(plush, original);
  plush.defines.PHYSICAL = '';
  plush.sheen = .88;
  plush.sheenColor.set(0xffead0);
  plush.sheenRoughness = .89;
  decorate(plush, strength, fill, true);

  const length = { value: 0 };
  const pileMaterial = plush.clone();
  pileMaterial.side = THREE.FrontSide;
  decorate(pileMaterial, strength, fill, true, length);
  const pile = new THREE.SkinnedMesh(mesh.geometry, pileMaterial);
  pile.bind(mesh.skeleton, mesh.bindMatrix);
  pile.renderOrder = 1;
  pile.frustumCulled = false;
  pile.visible = false;
  mesh.add(pile);

  return {
    update(mode, softness, light, outline) {
      mesh.material = mode === 'original' ? original : plush;
      strength.value = softness;
      fill.value = light;
      length.value = outline * .0042;
      pile.visible = mode === 'light' && outline > 0;
    },
    dispose() {
      mesh.material = original;
      pile.removeFromParent();
      pileMaterial.dispose();
      plush.dispose();
    },
  };
}
