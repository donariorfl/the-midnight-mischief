import { useTexture } from '@react-three/drei'
import { useMemo } from 'react'
import { snowDetail } from '../lib/snowDetail'
import {
  Color,
  ShaderChunk,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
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

const SURFACES = ['kerikil', 'dinding0', 'dinding1', 'atap'] as const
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
  uniform sampler2D snowDetailMap;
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
  // Almost uniform white; only a very broad, faint variation in tone.
  vec3 snowAlbedo(vec2 p) {
    float broad = texture2D(snowDetailMap, p * 0.047 + 0.37).b;
    return mix(vec3(0.66, 0.73, 0.88), vec3(0.80, 0.85, 0.97), smoothstep(0.25, 0.75, broad));
  }
  // Perturbs a world normal, projected from above. The second scale is turned so tiles never line up.
  vec3 snowNormal(vec3 n, vec2 p) {
    vec2 wide = texture2D(snowDetailMap, p * 0.071 + 0.6).xy * 2.0 - 1.0;
    vec2 a = texture2D(snowDetailMap, p.yx * 0.19).yx * 2.0 - 1.0;
    vec2 b = texture2D(snowDetailMap, p * 0.71 + 0.21).xy * 2.0 - 1.0;
    // Mostly broad, soft shapes; the grain only whispers.
    vec2 t = wide * 0.75 + a * 0.55 + b * 0.36;
    return normalize(n + vec3(t.x, 0.0, t.y));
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

let detail: DataTexture | null = null

function snowTexture() {
  if (detail) return detail
  const size = 512
  detail = new DataTexture(snowDetail(size), size, size, RGBAFormat)
  detail.wrapS = detail.wrapT = RepeatWrapping
  detail.magFilter = LinearFilter
  detail.minFilter = LinearMipmapLinearFilter
  detail.generateMipmaps = true
  detail.anisotropy = 8
  detail.needsUpdate = true
  return detail
}

function patch(shader: WebGLProgramParametersWithUniforms) {
  shader.uniforms.moonDirection = moonDirection
  shader.uniforms.snowDetailMap = { value: snowTexture() }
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
export function groundMaterial(maps: Maps, contact: Texture, windowLight: Texture, villageLight: { value: Vector3 }) {
  const material = new MeshStandardMaterial({ shadowSide: DoubleSide })
  material.onBeforeCompile = (shader) => {
    patch(shader)
    shader.uniforms.windowLightMap = { value: windowLight }
    shader.uniforms.villageLight = villageLight
    shader.uniforms.contactMap = { value: contact }
    shader.uniforms.gravelColorMap = { value: maps.kerikil.color }
    shader.uniforms.gravelNormalMap = { value: maps.kerikil.normal }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D windowLightMap;\nuniform vec3 villageLight;\nuniform sampler2D contactMap;\nuniform sampler2D gravelColorMap;\nuniform sampler2D gravelNormalMap;')
      .replace(
        '#include <normal_fragment_maps>',
        `vec2 ground = vWorld.xz;
        vec3 gravel = texture2D(gravelColorMap, ground * 0.33).rgb;
        float stones = dot(gravel, vec3(0.3, 0.6, 0.1));
        float patches = noise3(vWorld * 0.55) * 0.75 + noise3(vWorld * 2.3) * 0.25;
        float clear = smoothstep(3.5, 9.0, length(ground));
        float exposed = smoothstep(0.66, 0.8, patches + (stones - 0.12) * 1.8) * mix(0.0, 0.4, clear);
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
        totalEmissiveRadiance += vec3(0.12, 0.17, 0.3) * glint * (1.0 - exposed);
        float spill = dot(texture2D(windowLightMap, vWorld.xz / 40.0 + 0.5).rgb, villageLight);
        totalEmissiveRadiance += vec3(1.0, 0.46, 0.15) * spill * diffuseColor.rgb;`,
      )
  }
  return material
}

type Snowfall = {
  /** Upward-facing amount at which snow starts and is complete. */
  from: number
  to: number
  /** Rocks also get a drift banked against their base, blending into the snow around them. */
  drift?: { ground: Texture; contact: Texture }
  /** Buildings pick up the glow of their own windows. */
  glow?: { map: Texture; level: { value: Vector3 }; ground: Texture }
  /** Set false to leave the cursor lantern off this surface. */
  lantern?: boolean
  /** Buildings: directional moonlight, cooler stone, thinner haze, lit by the lighthouse beam. */
  moonlit?: boolean
}

/** A scanned or tiled surface with snow settled on it: on top, in crevices, and drifted at the foot. */
// The lantern is the only point light, so skipping that loop is enough to ignore it.
const withoutPointLights = ShaderChunk.lights_fragment_begin.replace(
  '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )',
  '#if 0',
)

/** Where the lighthouse lamp is and where it points, shared with whatever its beam sweeps. */
export const beam = { origin: { value: new Vector3() }, direction: { value: new Vector3(1, 0, 0) } }

// Moonlight and beam on buildings: form comes from which way each face looks.
const buildingLight = /* glsl */ `
  {
    vec3 n = inverseTransformDirection(normal, viewMatrix);
    float dull = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
    // Moonlight drains colour: stone reads blue grey, not terracotta.
    vec3 stone = mix(diffuseColor.rgb, vec3(dull) * vec3(0.85, 0.95, 1.2), 0.7);
    diffuseColor.rgb = stone;
    // The moon sits high on the left: those faces are lit, the rest fall into blue shade.
    float key = smoothstep(0.1, 0.95, dot(n, normalize(vec3(-0.9, 0.4, 0.04))));
    // Snow lying on roofs is already bright, so it takes much less than bare stone.
    totalEmissiveRadiance += stone * vec3(0.3, 0.48, 1.0) * key * mix(1.0, 0.25, smoothstep(0.35, 0.7, dull));
    // A thin silver edge where a surface turns away toward the moon behind.
    float edge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0) * max(-n.x, 0.0);
    totalEmissiveRadiance += vec3(0.16, 0.24, 0.45) * edge;
    // The lighthouse beam, only on faces turned toward the lamp.
    vec3 fromLamp = vWorld - beamOrigin;
    float swept = pow(max(dot(normalize(fromLamp.xz), beamDirection.xz), 0.0), 60.0);
    float faces = max(dot(n, -normalize(fromLamp)), 0.0);
    totalEmissiveRadiance += (stone + 0.02) * vec3(1.0, 0.93, 0.78) * swept * faces * 3.2 / (1.0 + length(fromLamp) * 0.05);
  }
`

export function snowyMaterial(maps: Maps, parameters: MeshStandardMaterialParameters, fall: Snowfall) {
  const material = new MeshStandardMaterial({ ...parameters, shadowSide: DoubleSide })
  material.onBeforeCompile = (shader) => {
    patch(shader)
    if (fall.lantern === false) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', withoutPointLights)
    }
    if (fall.moonlit) {
      shader.uniforms.beamOrigin = beam.origin
      shader.uniforms.beamDirection = beam.direction
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 beamOrigin;\nuniform vec3 beamDirection;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${buildingLight}`)
        // Less haze than the land, so the lit and shaded sides survive the distance.
        .replace('float hazeAmount = smoothstep(fogNear, fogFar, vFogDepth);', 'float hazeAmount = smoothstep(fogNear, fogFar, vFogDepth) * 0.6;')
    }
    if (fall.drift) {
      shader.uniforms.groundMap = { value: fall.drift.ground }
      shader.uniforms.contactMap = { value: fall.drift.contact }
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D groundMap;
        uniform sampler2D contactMap;
        float groundAt(vec2 p) {
          // 161 samples across -20..20; sample texel centres.
          return texture2D(groundMap, ((p + 20.0) / 40.0 * 160.0 + 0.5) / 161.0).r;
        }`,
      )
    }
    if (fall.glow) {
      shader.uniforms.windowLightMap = { value: fall.glow.map }
      shader.uniforms.villageLight = fall.glow.level
      shader.uniforms.footingMap = { value: fall.glow.ground }
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D windowLightMap;\nuniform sampler2D footingMap;\nuniform vec3 villageLight;')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float spill = dot(texture2D(windowLightMap, vWorld.xz / 40.0 + 0.5).rgb, villageLight);
          // Only the foot of a wall catches the light lying on the snow.
          float rise = vWorld.y - texture2D(footingMap, ((vWorld.xz + 20.0) / 40.0 * 160.0 + 0.5) / 161.0).r;
          totalEmissiveRadiance += vec3(1.0, 0.5, 0.18) * spill * diffuseColor.rgb * 2.2 * (1.0 - smoothstep(0.15, 1.2, rise));`,
        )
    }
    const drift = fall.drift
      ? `
        float above = vWorld.y - groundAt(vWorld.xz);
        float bank = 1.0 - smoothstep(0.0, 0.2, above + (noise3(vWorld * 2.2) - 0.5) * 0.18 + ragged * 0.08);
        snow = max(snow, bank);
        // Right at the foot, take on the ground's own slope so there is no crease.
        float e = 0.25;
        vec3 slope = normalize(vec3(
          groundAt(vWorld.xz - vec2(e, 0.0)) - groundAt(vWorld.xz + vec2(e, 0.0)),
          2.0 * e,
          groundAt(vWorld.xz - vec2(0.0, e)) - groundAt(vWorld.xz + vec2(0.0, e))));`
      : 'float bank = 0.0; vec3 slope = vec3(0.0, 1.0, 0.0);'
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      float snowBank = 0.0;
      {
        vec3 surface = inverseTransformDirection(normal, viewMatrix);
        vec3 shape = inverseTransformDirection(normalize(vNormal), viewMatrix);
        float crevice = 0.22 - dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
        float ragged = (noise3(vWorld * 4.0) - 0.5) * 0.45 + (noise3(vWorld * 17.0) - 0.5) * 0.25;
        float settle = shape.y * 0.65 + surface.y * 0.35 + ragged + crevice * 0.55;
        float snow = smoothstep(${fall.from.toFixed(3)}, ${fall.to.toFixed(3)}, settle);
        // A thin frosting reaches further than the solid cover, so there is no hard outline.
        float frost = smoothstep(${(fall.from - 0.45).toFixed(3)}, ${fall.to.toFixed(3)}, settle + (noise3(vWorld * 31.0) - 0.5) * 0.5);
        ${drift}
        snowBank = bank;
        // From three sides, so steep faces do not smear into streaks; flat ones match the ground.
        vec3 w = pow(abs(shape), vec3(4.0));
        w /= w.x + w.y + w.z;
        vec3 white = snowAlbedo(vWorld.zy) * w.x + snowAlbedo(vWorld.xz) * w.y + snowAlbedo(vWorld.xy) * w.z;
        // Grain in the bare stone, where the 1k scan goes soft up close.
        diffuseColor.rgb *= 0.8 + 0.4 * noise3(vWorld * 24.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, white, max(frost * 0.45, snow));
        roughnessFactor = mix(roughnessFactor, 0.55, snow);
        vec3 base = normalize(mix(mix(shape, vec3(0.0, 1.0, 0.0), 0.45), slope, bank));
        vec3 blanket = normalize(mix(base, snowNormal(base, vWorld.xz), w.y));
        normal = normalize((viewMatrix * vec4(normalize(mix(surface, blanket, snow)), 0.0)).xyz);
      }`,
    )
    if (fall.drift) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
        // Banked snow gets the same painted shade as the ground beside it.
        float occlusion = mix(1.0, texture2D(contactMap, vWorld.xz / 40.0 + 0.5).r, snowBank);
        reflectedLight.indirectDiffuse *= occlusion;
        reflectedLight.directDiffuse *= mix(1.0, occlusion, 0.55);`,
      )
    }
  }
  material.customProgramCacheKey = () => `snowy-${fall.from}-${fall.to}-${Boolean(fall.drift)}-${Boolean(fall.glow)}-${fall.lantern}-${fall.moonlit}`
  return material
}

export const tint = (hex: string) => new Color(hex)
