import { useTexture } from '@react-three/drei'
import { useMemo } from 'react'
import {
  Color,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  Vector3,
  type WebGLProgramParametersWithUniforms,
} from 'three'

export const moonDirection = { value: new Vector3(-0.3, 0.02, -0.95).normalize() }

const SURFACES = ['salju', 'kerikil', 'dinding0', 'dinding1', 'atap'] as const
type Surface = (typeof SURFACES)[number]
export type Maps = Record<Surface, { color: Texture; normal: Texture; rough: Texture }>

const urls = SURFACES.flatMap((name) => [
  `/tex/${name}_color.webp`,
  `/tex/${name}_normal.webp`,
  `/tex/${name}_rough.jpg`,
])

export function useMaps(): Maps {
  const textures = useTexture(urls)
  return useMemo(() => {
    textures.forEach((texture, i) => {
      texture.wrapS = texture.wrapT = RepeatWrapping
      texture.colorSpace = i % 3 === 0 ? SRGBColorSpace : NoColorSpace
      texture.anisotropy = 8
      texture.needsUpdate = true
    })
    return Object.fromEntries(
      SURFACES.map((name, i) => [name, { color: textures[i * 3], normal: textures[i * 3 + 1], rough: textures[i * 3 + 2] }]),
    ) as Maps
  }, [textures])
}

const common = /* glsl */ `
  varying vec3 vWorld;
  uniform vec3 moonDirection;
  uniform sampler2D snowColorMap;
  uniform sampler2D snowNormalMap;
  float hash31(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x), mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x), mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  // Two scales of the same scan, so the tiling never shows.
  vec3 snowAlbedo(vec2 p) {
    float fine = texture2D(snowColorMap, p * 0.42).g;
    float broad = texture2D(snowColorMap, p * 0.093 + 0.37).g;
    return mix(vec3(0.42, 0.50, 0.66), vec3(0.86, 0.90, 0.98), smoothstep(0.35, 0.95, fine * 0.65 + broad * 0.45));
  }
  // Perturbs a world normal with the snow scan, projected from above.
  vec3 snowNormal(vec3 n, vec2 p) {
    vec2 a = texture2D(snowNormalMap, p * 0.42).xy * 2.0 - 1.0;
    vec2 b = texture2D(snowNormalMap, p * 0.11 + 0.37).xy * 2.0 - 1.0;
    vec2 t = a * 1.15 + b * 0.8;
    return normalize(n + vec3(t.x, 0.0, -t.y));
  }
`

// Haze that lights up toward the moon.
const haze = /* glsl */ `
  float hazeAmount = smoothstep(fogNear, fogFar, vFogDepth);
  float towardMoon = pow(max(dot(normalize(vWorld - cameraPosition), moonDirection), 0.0), 8.0);
  vec3 scatter = vec3(0.05, 0.095, 0.2) * towardMoon;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + scatter, hazeAmount);
  gl_FragColor.rgb += scatter * smoothstep(8.0, 30.0, vFogDepth) * 0.5;
`

function patch(shader: WebGLProgramParametersWithUniforms, snow: Maps['salju']) {
  shader.uniforms.moonDirection = moonDirection
  shader.uniforms.snowColorMap = { value: snow.color }
  shader.uniforms.snowNormalMap = { value: snow.normal }
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
    .replace(
      '#include <fog_vertex>',
      `#include <fog_vertex>
      vec4 worldPosition_ = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        worldPosition_ = instanceMatrix * worldPosition_;
      #endif
      vWorld = (modelMatrix * worldPosition_).xyz;`,
    )
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${common}`)
    .replace('#include <fog_fragment>', haze)
}

/** Snow over scanned gravel, with stones poking through in wind-scoured patches. */
export function groundMaterial(maps: Maps, contact: Texture) {
  const material = new MeshStandardMaterial()
  material.onBeforeCompile = (shader) => {
    patch(shader, maps.salju)
    shader.uniforms.contactMap = { value: contact }
    shader.uniforms.gravelColorMap = { value: maps.kerikil.color }
    shader.uniforms.gravelNormalMap = { value: maps.kerikil.normal }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D contactMap;\nuniform sampler2D gravelColorMap;\nuniform sampler2D gravelNormalMap;')
      .replace(
        '#include <normal_fragment_maps>',
        `vec2 ground = vWorld.xz;
        vec3 gravel = texture2D(gravelColorMap, ground * 0.33).rgb;
        float stones = dot(gravel, vec3(0.3, 0.6, 0.1));
        float patches = noise3(vWorld * 0.55) * 0.75 + noise3(vWorld * 2.3) * 0.25;
        float clear = smoothstep(3.5, 9.0, length(ground));
        float exposed = smoothstep(0.66, 0.8, patches + (stones - 0.12) * 1.8) * mix(0.1, 0.85, clear);
        diffuseColor.rgb = mix(snowAlbedo(ground), vec3(stones) * vec3(0.5, 0.6, 0.85), exposed);
        roughnessFactor = mix(0.55, 0.92, exposed);
        {
          vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
          vec3 snowy = snowNormal(worldNormal, ground);
          vec2 g = texture2D(gravelNormalMap, ground * 0.33).xy * 2.0 - 1.0;
          vec3 rocky = normalize(worldNormal + vec3(g.x, 0.0, -g.y) * 1.3);
          normal = normalize((viewMatrix * vec4(mix(snowy, rocky, exposed), 0.0)).xyz);
        }`,
      )
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
        // Painted once instead of ambient occlusion every frame.
        float occlusion = texture2D(contactMap, vec2(vWorld.x, vWorld.z) / 40.0 + 0.5).r;
        reflectedLight.indirectDiffuse *= occlusion;
        reflectedLight.directDiffuse *= mix(1.0, occlusion, 0.55);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float glint = step(0.994, hash31(floor(vWorld * 42.0))) * (1.0 - smoothstep(8.0, 20.0, length(vViewPosition)));
        totalEmissiveRadiance += vec3(0.12, 0.17, 0.3) * glint * (1.0 - exposed);`,
      )
  }
  return material
}

type Snowfall = {
  /** Upward-facing amount at which snow starts and is complete. */
  from: number
  to: number
  /** Instanced rocks also get a drift piled against their base. */
  drift?: boolean
}

/** A scanned or tiled surface with snow settled on it: on top, in crevices, and drifted at the foot. */
export function snowyMaterial(maps: Maps, parameters: MeshStandardMaterialParameters, fall: Snowfall) {
  const material = new MeshStandardMaterial(parameters)
  material.onBeforeCompile = (shader) => {
    patch(shader, maps.salju)
    if (fall.drift) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float groundHeight;\nvarying float vGroundHeight;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\nvGroundHeight = groundHeight;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGroundHeight;')
    }
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      {
        vec3 surface = inverseTransformDirection(normal, viewMatrix);
        vec3 shape = inverseTransformDirection(normalize(vNormal), viewMatrix);
        float crevice = 0.22 - dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
        float ragged = (noise3(vWorld * 4.0) - 0.5) * 0.45 + (noise3(vWorld * 17.0) - 0.5) * 0.25;
        float settle = shape.y * 0.65 + surface.y * 0.35 + ragged + crevice * 0.55;
        float snow = smoothstep(${fall.from.toFixed(3)}, ${fall.to.toFixed(3)}, settle);
        ${
          fall.drift
            ? 'snow = max(snow, 1.0 - smoothstep(0.02, 0.13, vWorld.y - vGroundHeight + ragged * 0.3));\n        diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 0.55, vWorld.y - vGroundHeight));'
            : ''
        }
        // Thin snow lets the stone show through at its edge instead of reading as paint.
        diffuseColor.rgb = mix(diffuseColor.rgb, snowAlbedo(vWorld.xz + vWorld.y * 0.3), snow * (0.85 + 0.15 * smoothstep(0.5, 1.0, snow)));
        roughnessFactor = mix(roughnessFactor, 0.55, snow);
        vec3 blanket = snowNormal(normalize(mix(shape, vec3(0.0, 1.0, 0.0), 0.3)), vWorld.xz);
        normal = normalize((viewMatrix * vec4(normalize(mix(surface, blanket, snow * 0.85)), 0.0)).xyz);
      }`,
    )
  }
  material.customProgramCacheKey = () => `snowy-${fall.from}-${fall.to}-${fall.drift}`
  return material
}

export const tint = (hex: string) => new Color(hex)
