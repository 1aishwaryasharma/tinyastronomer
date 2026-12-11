// The model compresses both orbits. Use a single apparent solar radius for
// the shadow cones and the corresponding magnified views of the sky.
export const SUN_SLOPE = 0.069;
export const ECLIPSE_SECONDS = 22;

export function eclipseAngle(solar, progress) {
  const t = 2 * progress - 1;
  // Linger near the short solar totality. The timeline represents a
  // sequence of events, not equal intervals of astronomical time.
  return (solar ? Math.PI : 0) + (solar ? 0.413 * t * (0.18 + 0.82 * t * t) : 0.39 * t);
}

export function eclipseStage(solar, offset, distance, radius, observer) {
  if (solar && observer === 'earth') {
    const spread = (distance - 1) * SUN_SLOPE;
    if (offset <= radius - spread) return 'Totality';
    return offset < radius + spread ? 'Partial' : 'Clear';
  }
  const spread = distance * SUN_SLOPE;
  if (solar) {
    if (offset <= 1 + radius - spread) return 'Umbra';
    return offset < 1 + radius + spread ? 'Penumbra' : 'Clear';
  }
  if (observer === 'moon') {
    if (offset <= 1 - spread) return 'Totality';
    return offset < 1 + spread ? 'Partial' : 'Clear';
  }
  if (offset + radius <= 1 - spread) return 'Totality';
  if (offset < 1 - spread + radius) return 'Partial';
  return offset < 1 + spread + radius ? 'Penumbral' : 'Clear';
}

// Shadow cross sections are evaluated per surface point. The umbra tapers
// with distance, while the penumbra grows by the same amount.
export function applyShadow(material, sunDir, blocker, radius, lunar = false) {
  const prepare = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    prepare.call(this, shader, renderer);
    shader.uniforms.eclipseSun = sunDir;
    shader.uniforms.blocker = { value: blocker };
    shader.fragmentShader = `
      uniform vec3 eclipseSun;
      uniform vec3 blocker;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 point = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz;
      vec3 delta = blocker - point;
      float along = dot(delta, eclipseSun);
      if (along > 0.0) {
        float offset = length(delta - along * eclipseSun);
        float spread = max(0.0001, along * ${SUN_SLOPE});
        float light = smoothstep(${radius.toFixed(5)} - spread, ${radius.toFixed(5)} + spread, offset);
        ${lunar ? `
          float facing = max(0.0, dot(normal, mat3(viewMatrix) * eclipseSun));
          vec3 copper = mix(vec3(0.33, 0.072, 0.027), vec3(0.96, 0.31, 0.096),
            smoothstep(0.0, 0.88, offset));
          vec3 refracted = diffuseColor.rgb * copper * sqrt(facing);
          outgoingLight = mix(refracted, outgoingLight, light);
        ` : `
          if (dot(normal, mat3(viewMatrix) * eclipseSun) > 0.0) {
            outgoingLight *= 0.015 + 0.985 * light * light;
          }
        `}
      }
      #include <opaque_fragment>
    `);
  };
}
