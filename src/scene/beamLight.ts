/**
 * Everything the lighthouse light needs, shared by the air (Sorot), solid surfaces and snowflakes,
 * so all three agree on where the light is and what stands in its way.
 */
import { DepthTexture, Matrix4, NearestFilter, UnsignedIntType, Vector3, WebGLRenderTarget } from 'three'
import { defaults } from '../lib/tuning'

export const OCCLUDER_LAYER = 1
const SIZE = 512

function occluderTarget() {
  const target = new WebGLRenderTarget(SIZE, SIZE)
  target.depthTexture = new DepthTexture(SIZE, SIZE, UnsignedIntType)
  target.depthTexture.minFilter = target.depthTexture.magFilter = NearestFilter
  return target
}

export const occluders = [occluderTarget(), occluderTarget()]

export const beamUniforms = {
  beamOrigin: { value: new Vector3(0, 100, 0) },
  beamAxisA: { value: new Vector3(1, 0, 0) },
  beamAxisB: { value: new Vector3(-1, 0, 0) },
  beamMatrixA: { value: new Matrix4() },
  beamMatrixB: { value: new Matrix4() },
  beamMapA: { value: occluders[0].depthTexture! },
  beamMapB: { value: occluders[1].depthTexture! },
  // Filled from the tuning sliders every frame; the numbers live in src/lib/tuning.ts.
  tuneTerang: { value: 0 },
  tuneLebar: { value: 0 },
  tunePanjang: { value: 0 },
  tunePudar: { value: 0 },
  tunePangkal: { value: 0 },
  tuneInti: { value: 0 },
  tuneSelubung: { value: 0 },
  tuneKabut: { value: 0 },
  tuneAngin: { value: 0 },
  tuneHangat: { value: 0 },
  tuneDepan: { value: 0 },
  tuneLampu: { value: 0 },
  tuneMekar: { value: 0 },
  tuneSelaput: { value: 0 },
  tunePermukaan: { value: 0 },
  tuneSebar: { value: 0 },
  tuneButiran: { value: 0 },
}

/** Copies the slider values into the shader uniforms. */
export function syncTuning(values: Record<string, number>) {
  const uniforms = beamUniforms as unknown as Record<string, { value: number } | undefined>
  for (const [key, value] of Object.entries(values)) {
    const uniform = uniforms[`tune${key[0].toUpperCase()}${key.slice(1)}`]
    if (uniform) uniform.value = value
  }
}

syncTuning(defaults())

/** 1 where the lamp can see the point, 0 where something solid is in the way. */
export const beamCommon = /* glsl */ `
  uniform vec3 beamOrigin;
  uniform vec3 beamAxisA;
  uniform vec3 beamAxisB;
  uniform mat4 beamMatrixA;
  uniform mat4 beamMatrixB;
  uniform sampler2D beamMapA;
  uniform sampler2D beamMapB;
  uniform float tuneTerang, tuneLebar, tunePanjang, tunePudar, tunePangkal, tuneInti, tuneSelubung;
  uniform float tuneKabut, tuneAngin, tuneHangat, tuneDepan, tuneLampu, tuneMekar, tuneSelaput;
  uniform float tunePermukaan, tuneSebar, tuneButiran;

  float beamClear(vec3 p, mat4 matrix, sampler2D map) {
    vec4 c = matrix * vec4(p, 1.0);
    if (c.w <= 0.0) return 1.0;
    vec3 n = c.xyz / c.w * 0.5 + 0.5;
    if (n.x < 0.0 || n.x > 1.0 || n.y < 0.0 || n.y > 1.0) return 1.0;
    return n.z - 0.0007 <= texture2D(map, n.xy).r ? 1.0 : 0.0;
  }

  // How much of one beam reaches a point, ignoring which way a surface faces.
  float beamReach(vec3 p, vec3 axis, mat4 matrix, sampler2D map, float tightness) {
    vec3 v = p - beamOrigin;
    float along = dot(v, axis);
    if (along <= 1.6) return 0.0;
    float off = length(v - axis * along) / along / tightness;
    if (off > 2.5) return 0.0;
    float spread = 1.0 / (1.0 + along * 0.035 + along * along * 0.0012);
    return exp(-off * off) * spread * beamClear(p, matrix, map);
  }
`

/** Light falling on a surface with world normal n. */
export const beamSurface = /* glsl */ `
  float beamOnSurface(vec3 p, vec3 n) {
    float light = beamReach(p, beamAxisA, beamMatrixA, beamMapA, tuneSebar)
      + beamReach(p, beamAxisB, beamMatrixB, beamMapB, tuneSebar);
    if (light <= 0.0) return 0.0;
    float facing = dot(n, normalize(beamOrigin - p));
    return light * clamp(facing * 0.85 + 0.15, 0.0, 1.0);
  }
`
