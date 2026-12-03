import { Color, MeshStandardMaterial, type Texture, Vector3 } from 'three'

export const moonDirection = { value: new Vector3(-0.3, 0.02, -0.95).normalize() }

const noise = /* glsl */ `
  float grainHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float grainNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(grainHash(i), grainHash(i + vec3(1, 0, 0)), f.x), mix(grainHash(i + vec3(0, 1, 0)), grainHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(grainHash(i + vec3(0, 0, 1)), grainHash(i + vec3(1, 0, 1)), f.x), mix(grainHash(i + vec3(0, 1, 1)), grainHash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
`

/**
 * Baked moonlight (emissive) plus what a bake cannot give: crisp grain up close, relief under the
 * cursor light, tiny glints on snow, and moonlight scattering into the haze.
 */
export function valleyMaterial(baked: Texture | null) {
  const material = new MeshStandardMaterial({
    color: new Color('#aab6cf'),
    emissive: new Color('#6a7b9e'),
    emissiveMap: baked,
    roughness: 0.78,
  })

  material.onBeforeCompile = (shader) => {
    shader.uniforms.moonDirection = moonDirection
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrain;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvGrain = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGrain;\nuniform vec3 moonDirection;\n${noise}`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        float near = 1.0 - smoothstep(9.0, 24.0, length(vViewPosition));
        float grain = grainNoise(vGrain * 7.0) * 0.65 + grainNoise(vGrain * 23.0) * 0.35;
        {
          float h = grain * 0.05 * near;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float snowiness = smoothstep(0.12, 0.45, emissiveColor.g);
        totalEmissiveRadiance *= 1.0 + (grain - 0.5) * 0.55 * near;
        float glint = step(0.993, grainHash(floor(vGrain * 38.0)));
        totalEmissiveRadiance += vec3(0.2, 0.27, 0.45) * glint * snowiness * near;`,
      )
      .replace(
        '#include <fog_fragment>',
        `float haze = smoothstep(fogNear, fogFar, vFogDepth);
        float towardMoon = pow(max(dot(normalize(vGrain - cameraPosition), moonDirection), 0.0), 7.0);
        vec3 scatter = vec3(0.09, 0.15, 0.3) * towardMoon;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + scatter, haze);
        gl_FragColor.rgb += scatter * smoothstep(8.0, 30.0, vFogDepth) * 0.6;`,
      )
  }

  return material
}
