// Welds, weathering and contact shading in the tank's own metre coordinates.
// Share one program per surface across the yard, including stock-layer tints.
import * as T from './vendor/three.module.min.js';
import { variation } from './photo-materials.js';

const common = `
  varying vec2 tankLocal;
  varying vec4 tankShape;
  uniform sampler2D tankGrain;

  // Signed distance from a weld. Broaden subpixel beads and preserve their
  // average coverage, fading away their opposite slopes at the same time.
  vec2 tankWeld(float distanceM, float footprint) {
    float width = max(.046, footprint * .73);
    float weight = .046 / width;
    float t = clamp(distanceM / width, -1., 1.);
    return (1. - t*t) * weight * vec2(1., 2.5*t*weight);
  }
`;

const shell = `
  float span = PI2 * tankShape.x;
  float heightM = tankShape.y;
  float yM = tankLocal.y * heightM;
  float fall = heightM - yM;
  float theta = tankLocal.x * PI2;
  vec2 metres = vec2(tankLocal.x * span, yM);
  vec2 pixelM = fwidth(metres);
  // Alternate the vertical joints on successive courses. Coordinates cover
  // the full circle even when a wedge is removed for inspection.
  float cols = max(3., floor(span / 8. + .5));
  float row = yM / 2.4;
  float col = tankLocal.x * cols + floor(row) * .5;
  vec2 dist = (fract(vec2(col, row) + .5) - .5) * vec2(span/cols, 2.4);
  vec2 jointX = tankWeld(dist.x, pixelM.x);
  vec2 jointY = tankWeld(dist.y, pixelM.y);
  // A soft rolled edge on each plate catches the sun beside the bead.
  vec2 ripple = sin(PI2 * vec2(col, row)) * (1. - smoothstep(vec2(.18), vec2(1.4), pixelM));
  vec3 tangent = vec3(cos(theta), 0., -sin(theta));
  vec3 across = vec3(0., 1., 0.);
  vec2 seed = tankShape.zw * .37;
  // Integer turns keep the paint continuous across the cylinder's UV join.
  vec2 grainUv = vec2(tankLocal.x * floor(span / .64 + .5), yM / .64) + seed;
  vec2 stainUv = vec2(tankLocal.x * max(1., floor(span / 15. + .5)), fall / 350.) + seed;
  vec3 marks = texture2D(tankGrain, stainUv).rgb;
  float runoff = smoothstep(.44, .92, marks.r) * (.28 + .72 * marks.b);
  float deposit = (.12 + .25 * runoff) * exp(-fall * (.32 + .6 * marks.g))
                + (.21 + .13 * marks.b) * exp(-yM * 1.75);
  // Match the actual helical stair track, including its bearing and sweep.
  float stairTurn = (theta - tankShape.z - tankShape.w * (1. - tankLocal.y)) / PI2;
  float stairDist = abs(fract(stairTurn + .5) - .5) * span
                  / length(vec2(1., tankShape.x * tankShape.w / heightM));
  float contact = (1. - .64 * exp(-yM * 2.1)) * (1. - .46 * exp(-fall * 3.))
                * (1. - .47 * exp(-stairDist * 3.1));
`;

const roof = `
  float radiusM = tankShape.x;
  float r = max(.0001, length(tankLocal));
  vec2 dir = tankLocal / r;
  vec3 across = vec3(dir.x, 0., dir.y);
  vec3 tangent = vec3(dir.y, 0., -dir.x);
  float pixelM = length(fwidth(tankLocal));
  float panels = max(8., floor(PI2 * radiusM / 3.7 + .5));
  float sector = atan(dir.x, dir.y + .000001) * panels / PI2;
  float ring = (radiusM - r) / 2.4;
  float fan = smoothstep(.32, 1.1, r) * smoothstep(pixelM, pixelM * 2. + .01, PI2 * r / panels);
  vec2 jointX = tankWeld((fract(sector + .5) - .5) * PI2 * r / panels, pixelM) * fan;
  vec2 jointY = tankWeld((.5 - fract(ring + .5)) * 2.4, pixelM);
  vec2 ripple = vec2(sin(sector * PI2) * fan, -sin(ring * PI2))
              * (1. - smoothstep(.22, 1.15, pixelM));
  vec2 grainUv = tankLocal / .64 + tankShape.zw;
  vec3 marks = texture2D(tankGrain, tankLocal / 79. + tankShape.zw).rgb;
  float edge = abs(radiusM - r);
  float deposit = .065 * marks.r + .16 * exp(-edge * 1.35) + .08 * exp(-r);
  float contact = (1. - .46 * exp(-edge * 2.8)) * (1. - .55 * exp(-1.6 * r));
  // Only sloped roofs in the yard have the access walk and vent.
  if (tankShape.w > 0.) {
    vec2 walk = vec2(sin(tankShape.z), cos(tankShape.z));
    float path = clamp(dot(tankLocal, walk), .107 * radiusM, .98 * radiusM);
    vec2 vent = vec2(sin(tankShape.z + .72), cos(tankShape.z + .72)) * radiusM * .74;
    contact *= 1. - .56 * exp(-2. * length(tankLocal - walk * path));
    contact *= 1. - .58 * exp(-2. * max(0., length(tankLocal - vent) - .51));
  }
`;

// tankSpec is radius, height, stair bearing and sweep. Use an instance
// attribute in the yard and one uniform for the independent tank viewer.
export function tankPaint(material, surface, lite, dimensions) {
  const wall = surface === 'shell';
  material.name = 'Painted tank ' + surface;
  material.customProgramCacheKey = () => 'tank-paint-' + surface + (lite ? '-light' : '-full');
  material.onBeforeCompile = shader => {
    shader.uniforms.tankGrain = { value: variation() };
    if (dimensions) shader.uniforms.tankSpec = { value: new T.Vector4(...dimensions) };
    shader.vertexShader = `
      #ifdef USE_INSTANCING
        attribute vec4 tankSpec;
      #else
        uniform vec4 tankSpec;
      #endif
      varying vec4 tankShape;
      varying vec2 tankLocal;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      tankShape = tankSpec;
      tankLocal = ${wall ? 'uv' : 'position.xz'};
      ${wall ? '' : `#ifdef USE_INSTANCING
        tankLocal *= tankSpec.x;
      #endif`}
    `);
    shader.fragmentShader = common + shader.fragmentShader
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        ${wall ? shell : roof}
        float bead = max(jointX.x, jointY.x);
        vec2 slope = vec2(jointX.y, jointY.y) * .17 + ripple * vec2(.014, .023);
        ${lite ? '' : `
          vec3 grain = texture2D(tankGrain, grainUv).rgb - .5;
          slope += grain.rg * .065;
          roughnessFactor += grain.b * .12;
          deposit += .078 * (marks.g - .5) + .05 * grain.b;
        `}
        normal = normalize(normal + mat3(viewMatrix) * (tangent * slope.x + across * slope.y));
        roughnessFactor = clamp(roughnessFactor + .33 * deposit + .12 * bead, .25, .87);
        diffuseColor.rgb *= (1. - vec3(.94, 1., 1.13) * deposit) * (1. - .41 * bead);
      `)
      .replace('#include <aomap_fragment>', `
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse *= contact;
        reflectedLight.indirectSpecular *= contact;
      `);
  };
  return material;
}
