import * as THREE from 'three';

// Cloudhaven's spring curtain shader, scaled for the smaller pool and tuned for daylight.
const waterVertex = `
  varying vec2 point;
  #include <fog_pars_vertex>
  void main() {
    point = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    #ifdef USE_INSTANCING
      mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    #endif
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

function waterMaterial(fragment, transparent = false, helpers = "") {
  return new THREE.ShaderMaterial({
    vertexShader: waterVertex,
    fragmentShader: `
      varying vec2 point;
      uniform float time;
      #include <fog_pars_fragment>
      ${helpers}
      void main() {
        ${fragment}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time: { value: 0 }, wind: { value: 0 }, shimmer: { value: 1 } },
    fog: true,
    transparent, side: THREE.DoubleSide, depthWrite: !transparent,
  });
}


export function springWater(root, pool, fall, bounds) {
  const curtain = new THREE.PlaneGeometry(1, 1, 10, 14);
  const points = curtain.attributes.position;
  const uv = curtain.attributes.uv;
  for (let i = 0; i < points.count; i++) {
    const u = uv.getX(i) - .5, v = uv.getY(i);
    const width = (2.16 - .83 * v + .5 * Math.exp(-v * 13)) * 1.3;
    points.setXYZ(i, u * width * .52, v * fall.height,
      .35 + .18 * Math.cos(u * 4.2) - .36 * v ** 7 + .04 * Math.sin(u * 17));
  }
  curtain.computeBoundingSphere();
  const falls = new THREE.Mesh(curtain, waterMaterial(`
    float v = point.y;
    float x = point.x + 0.014 * sin(v * 9.0 + time * 1.3);
    float rim = (noise(vec2(x * 7.0, v * 25.0 + time * 4.2)) - .5) * .06;
    float feather = smoothstep(0.015, 0.22, x + rim) * (1.0 - smoothstep(0.78, 0.985, x + rim));
    float bend = (noise(vec2(x * 5.0, v * 6.0 + time * .37)) - .5) * .055;
    float churn = noise(vec2((x + bend) * 22.0, v * 16.0 + time * 5.7));
    float swell = noise(vec2(x * 8.0 - v * 1.3, v * 6.4 + time * 2.1));
    float whitewater = smoothstep(.17, .9, .62 * churn + .42 * swell
      + .28 * (1.0 - smoothstep(0.0, 0.21, v)));
    vec3 clearWater = vec3(.24, .39, .62);
    vec3 aeratedWater = vec3(.94, .98, 1.0);
    gl_FragColor = vec4(mix(clearWater, aeratedWater, .24 + .69 * whitewater), feather * (.78 + .21 * whitewater));
  `, true, `
    float hash(vec2 grid) {
      vec3 p = fract(vec3(grid.xyx) * .1031);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }
    float noise(vec2 point) {
      vec2 cell = floor(point), f = fract(point);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(cell), hash(cell + vec2(1, 0)), f.x),
                 mix(hash(cell + vec2(0, 1)), hash(cell + vec2(1, 1)), f.x), f.y);
    }
  `));

  falls.position.set(fall.x, .025, fall.z);
  root.add(falls);

  const pond = new THREE.Mesh(pool, waterMaterial(`
    vec2 p = point;
    float drift = sin(p.x * 5.9 + sin(p.y * 2.5 + time * .57))
      * cos(p.y * 6.0 - time * .68 + sin(p.x * 2.8));
    float wash = sin(p.x * 2.0 + p.y * 3.0 + time * .85);
    vec2 impactOffset = p - vec2(${fall.x.toFixed(3)}, ${(fall.z + .43).toFixed(3)});
    float impact = length(impactOffset * vec2(1.0, .82));
    float rings = pow(.5 + .5 * cos(impact * 19.0 - time * 3.9), 11.0)
      * (1.0 - smoothstep(.05, 2.15, impact));
    float foam = (1.0 - smoothstep(.03, .64, impact)) * (.34 + .1 * wash);
    vec2 basin = (p - vec2(${bounds.x}, ${bounds.z})) / vec2(${bounds.rx}, ${bounds.rz});
    float angle = atan(basin.y, basin.x);
    float shore = 1.0 + .09 * cos(angle * 3.0 + .51) + .07 * sin(angle * 5.0);
    float edge = smoothstep(.63, 1.0, length(basin) / shore);
    float breeze = pow(.5 + .5 * sin(p.x * 5.5 + p.y * 3.1 - time * 2.0), 9.0) * wind;
    vec3 water = mix(vec3(.074, .179, .347), vec3(.32, .47, .56), edge);
    float glimmer = smoothstep(-.41, .75, sin(p.x * .81 + p.y * .49)
      * cos(p.y * .83 - p.x * .37 + time * .13));
    float facets = sin(p.x * 8.6 + p.y * 2.5 - time * 1.15 + sin(p.y * 1.7 + time * .18))
      * cos(p.y * 14.3 + sin(p.x * 3.1) + time * .62);
    float silver = pow(max(0.0, drift * .42 + facets * .58), 6.0) * (.053 + .26 * glimmer);
    water += vec3(.82,.91,1.0) * (silver * shimmer + foam + rings * .15 + breeze * .036);
    float sunOffset = (p.x + 3.1 + .27 * p.y) * .67;
    float sunTrack = exp(-sunOffset * sunOffset);
    float flecks = pow(max(0.0, sin(p.x * 10.1 - p.y * 5.7 + time * .47)
      * sin(p.y * 21.0 + sin(p.x * 4.0) - time * .86)), 10.0);
    float patches = sin(p.x * 2.51 + p.y * 1.97 + sin(p.y * 1.7))
      * cos(p.y * 2.08 - p.x * 1.13 + sin(p.x * 1.31));
    float gold = (sunTrack * .86 + .09) * flecks * smoothstep(.02, .79, patches);
    water = mix(water, vec3(.91, .56, .24), gold * .13 * shimmer);
    gl_FragColor = vec4(water + wash * .011, 1.0);
  `, false, 'uniform float wind, shimmer;'));
  root.add(pond);

  const mist = new THREE.Mesh(new THREE.PlaneGeometry(3.45, .73), waterMaterial(`
    vec2 uv = point - vec2(.5,.42);
    float veil = 1.0 - smoothstep(.05,.49,length(uv * vec2(1.0,.92)));
    float movement = .80 + .12 * sin(time * .61 + uv.x * 14.0) + .08 * sin(uv.y * 22.0 - time * .81);
    gl_FragColor = vec4(vec3(.87,.93,.96), veil * movement * .16);
  `, true));
  mist.position.set(fall.x, .31, fall.z + .60);
  root.add(mist);

  return (time, wind, shimmer) => {
    falls.material.uniforms.time.value = time;
    pond.material.uniforms.time.value = time;
    pond.material.uniforms.wind.value = wind;
    pond.material.uniforms.shimmer.value = shimmer;
    mist.material.uniforms.time.value = time;
  };
}
