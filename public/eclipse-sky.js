import * as THREE from 'three';
import { SUN_SLOPE } from './eclipse.js?v=20261211-1';

// In a surface view the sky sits behind the real Moon or replaces the
// distant Sun. Use projection offsets so wallpaper captures centre it too.
export function createEclipseSky() {
  const uniforms = {
    viewScale: { value: 1 },
    lunar: { value: false },
    onEarth: { value: false },
    disk: { value: new THREE.Vector3() }
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms,
    depthWrite: false,
    vertexShader: `
      varying vec2 skyUV;
      varying vec2 ndc;
      void main() {
        gl_Position = vec4(position.xy, 0.99999, 1.0);
        ndc = position.xy;
        float aspect = projectionMatrix[1][1] / projectionMatrix[0][0];
        skyUV = (ndc + projectionMatrix[2].xy) * vec2(aspect, 1.0) / min(1.0, aspect);
      }
    `,
    fragmentShader: `
      varying vec2 skyUV;
      varying vec2 ndc;
      uniform float viewScale;
      uniform bool lunar;
      uniform bool onEarth;
      uniform vec3 disk;

      float hash(vec2 p) {
        vec3 p3 = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
                   mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
      }
      float ridge(float x) {
        return 0.13 * noise(vec2(x * 2.5, 2.0)) + 0.065 * noise(vec2(x * 8.0, 1.0))
             + 0.025 * noise(vec2(x * 26.0, 6.0)) + 0.009 * noise(vec2(x * 95.0, 4.0));
      }
      vec3 atmosphere(float daylight) {
        float h = ndc.y + 0.61;
        vec3 night = mix(vec3(0.002,0.006,0.019), vec3(0.025,0.078,0.14), exp(-3.8 * abs(h)));
        vec3 blue = mix(vec3(0.007,0.033,0.092), vec3(0.19,0.38,0.58), exp(-1.6 * abs(h)));
        vec3 sky = mix(night, blue, daylight);
        float band = exp(-9.5 * abs(h - 0.028));
        sky += vec3(0.79,0.24,0.048) * band * (lunar ? 0.045 : 1.0 - daylight * 0.83);
        if (h < 0.24) {
          float x = skyUV.x;
          float far = smoothstep(-0.002, 0.002, ridge(x) - 0.113 - h);
          float near = smoothstep(-0.002, 0.002, ridge(1.6 * x + 4.0) - 0.196 - h);
          sky = mix(sky, vec3(0.009,0.018,0.03) * (0.45 + daylight * 2.0), far);
          sky = mix(sky, vec3(0.001,0.002,0.006), near);
        }
        return sky * (1.0 - 0.79 * smoothstep(0.42, 0.93, ndc.y));
      }
      vec3 streamers(vec2 p, float r) {
        vec2 n = p / max(0.001, r);
        float d = max(0.0, r - 1.0);
        vec2 ray = n * (1.0 + 0.05 * d) + vec2(0.07 * d * n.y, 0.0);
        float plume = noise(ray * 6.0) * 0.6 + noise(ray * 22.0) * 0.27 + noise(ray * 95.0) * 0.13;
        float power = (0.35 + n.x * n.x + plume) * plume;
        float inner = exp(-d * 10.0) + 0.25 * exp(-d * 3.0);
        float outer = power * power * exp(-d * max(1.25, 3.7 - 1.52 * power));
        return vec3(0.7,0.84,1.0) * (inner + 0.44 * outer);
      }
      void main() {
        vec2 p = skyUV / (viewScale * (lunar ? 0.099 : 0.26));
        float r = length(p);
        float limb = length(p - disk.xy) - disk.z;
        float gap = length(disk.xy) + 1.0 - disk.z;
        float total = 1.0 - smoothstep(0.0, 0.16, gap);
        float daylight = lunar ? 0.0 : smoothstep(0.0, 1.85, gap);
        vec3 color = onEarth ? atmosphere(daylight) : vec3(0.001,0.002,0.005);
        vec2 stars = skyUV * 48.0;
        float seed = hash(floor(stars));
        float sparkle = 1.0 - smoothstep(0.0, 0.085, length(fract(stars) - 0.5));
        if (seed > 0.973 && (!onEarth || ndc.y > -0.55)) {
          color += sparkle * (seed - 0.973) * (onEarth ? 3.0 : 13.0) * (1.0 - daylight);
        }
        if (!lunar || !onEarth) {
          float aa = max(fwidth(r), 0.0001);
          float visible = smoothstep(-aa, aa, limb);
          float sun = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
          float edge = abs(limb);
          vec3 eclipse = total > 0.0 ? streamers(p, r) * total : vec3(0.0);
          eclipse += vec3(0.40, 0.22, 0.078) * exp(-max(0.0,r-1.0)*4.1) * (1.0-total);
          eclipse += vec3(4.0, 2.5, 0.92) * sun * (1.0 - 0.32 * pow(min(1.0, r), 5.0));
          color += visible * eclipse * (onEarth ? smoothstep(-0.52, -0.36, ndc.y) : 1.0);
          if (lunar) {
            // Sunlight through the atmosphere rims the dark Earth.
            color += vec3(1.0, 0.18, 0.025) * (1.3 * exp(-edge * 15.0) + 0.13 * exp(-edge * 2.3)) * total;
          } else {
            color += total * vec3(1.0,0.32,0.12) * 0.65 * exp(-edge * 82.0);
          }
          color = mix(color, vec3(0.0006,0.0012,0.003), (1.0-visible) * (onEarth ? 1.0 - smoothstep(0.0, 2.0, gap) : 1.0));
        }
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = -1;
  function update(solar, onEarth, moon, moonRadius, viewScale) {
    uniforms.viewScale.value = viewScale;
    uniforms.lunar.value = !solar;
    uniforms.onEarth.value = onEarth;
    const distance = solar ? -moon.x - 1 : moon.x;
    const sign = solar ? 1 : -1;
    uniforms.disk.value.set(-sign * moon.z, sign * moon.y, solar ? moonRadius : 1)
      .multiplyScalar(1 / (distance * SUN_SLOPE));
  }
  return { mesh, update };
}
