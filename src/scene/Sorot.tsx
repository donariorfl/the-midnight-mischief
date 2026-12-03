import { useFrame } from '@react-three/fiber'
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing'
import { useEffect, useMemo } from 'react'
import { Matrix4, type PerspectiveCamera, Uniform, Vector2, Vector3 } from 'three'
import { beamFlare } from '../lib/lighthouse'
import { tune } from '../lib/tuning'
import { beamCommon, beamUniforms } from './beamLight'
import { live } from './ritualState'

/*
 * The lighthouse light as light in air: for every pixel, march the part of the view ray that lies
 * inside the cone, stopping at whatever solid thing is there. Plus the glare when it looks at us.
 */
const fragmentShader = /* glsl */ `
  ${beamCommon}
  uniform mat4 beamProjectionInverse;
  uniform mat4 beamCameraWorld;
  uniform vec2 lampOnScreen;
  uniform float lampDistance;
  uniform float flare;
  uniform float seconds;

  const float THROAT = 0.2;

  float hashSorot(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float mist(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hashSorot(i), hashSorot(i + vec3(1, 0, 0)), f.x), mix(hashSorot(i + vec3(0, 1, 0)), hashSorot(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hashSorot(i + vec3(0, 0, 1)), hashSorot(i + vec3(1, 0, 1)), f.x), mix(hashSorot(i + vec3(0, 1, 1)), hashSorot(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }

  // Light gathered along the view ray from one cone of light.
  float shaft(vec3 origin, vec3 ray, float solid, vec3 axis, mat4 matrix, sampler2D map, float jitter) {
    float reach = tunePanjang;
    float back = THROAT / tan(tuneLebar);
    vec3 apex = beamOrigin - axis * back;
    vec3 o = origin - apex;
    float c2 = cos(tuneLebar) * cos(tuneLebar);
    float dv = dot(ray, axis);
    float d0 = dot(o, axis);
    float a = dv * dv - c2;
    float b = 2.0 * (dv * d0 - c2 * dot(ray, o));
    float c = d0 * d0 - c2 * dot(o, o);
    float disc = b * b - 4.0 * a * c;
    if (disc <= 0.0) return 0.0;
    float r1 = (-b - sqrt(disc)) / (2.0 * a);
    float r2 = (-b + sqrt(disc)) / (2.0 * a);
    float lo = min(r1, r2);
    float hi = max(r1, r2);
    float near = 0.0;
    float far = solid;
    if (a < 0.0) { near = max(near, lo); far = min(far, hi); }
    else if (dv > 0.0) { near = max(near, hi); }
    else { far = min(far, lo); }
    // Keep to the stretch between the lamp and the end of the beam.
    if (abs(dv) > 1e-4) {
      float t0 = (back - d0) / dv;
      float t1 = (back + reach - d0) / dv;
      near = max(near, min(t0, t1));
      far = min(far, max(t0, t1));
    }
    if (far <= near) return 0.0;

    float stepLength = (far - near) / float(STEPS);
    float sum = 0.0;
    for (int i = 0; i < STEPS; i++) {
      vec3 p = origin + ray * (near + (float(i) + jitter) * stepLength);
      vec3 fromLamp = p - beamOrigin;
      float along = dot(fromLamp, axis);
      if (along < 0.0 || along > reach) continue;
      float width = THROAT + along * tan(tuneLebar);
      float off = length(fromLamp - axis * along) / width;
      // Hot narrow core inside a soft sleeve.
      float profile = (tuneInti * exp(-off * off * 14.0) + tuneSelubung * exp(-off * off * 2.6)) * (1.0 - smoothstep(0.75, 1.0, off));
      // Bright at the lens, thinning with distance.
      float falloff = pow(THROAT / width, 0.55) * (1.0 + tunePangkal * exp(-along * 0.55)) * (1.0 - smoothstep(reach * tunePudar, reach, along)) * smoothstep(0.0, 0.25, along);
      // Drifting snow dust gives the light something to catch on.
      vec3 drift = p * 1.15 + vec3(-1.0, 0.5, 0.2) * seconds * tuneAngin;
      float dust = max(0.0, 1.02 + tuneKabut * (0.55 * (mist(drift) - 0.5) + 0.25 * (mist(drift * 3.1) - 0.5)));
      // Whatever stands between the lamp and this bit of air leaves it dark.
      // Air right against the lens is out of focus and adds little.
      float lens = smoothstep(1.5, 12.0, near + (float(i) + jitter) * stepLength);
      sum += profile * falloff * dust * stepLength * lens * beamClear(p, matrix, map);
    }
    return sum;
  }

  // Air scatters mostly forward, so a beam coming at the eye is far brighter than one side on.
  float scatter(float c) {
    float g = 0.55;
    return 1.0 - tuneDepan + tuneDepan * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
    vec4 view = beamProjectionInverse * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    view /= view.w;
    vec3 world = (beamCameraWorld * view).xyz;
    vec3 origin = beamCameraWorld[3].xyz;
    vec3 ray = normalize(world - origin);
    float solid = depth >= 0.99999 ? 200.0 : length(world - origin);
    float jitter = fract(sin(dot(uv * resolution + fract(seconds), vec2(12.9898, 78.233))) * 43758.5453);

    // Both beams are the same lamp, so they get exactly the same treatment.
    float a = shaft(origin, ray, solid, beamAxisA, beamMatrixA, beamMapA, jitter) * scatter(dot(beamAxisA, -ray));
    float b = shaft(origin, ray, solid, beamAxisB, beamMatrixB, beamMapB, jitter) * scatter(dot(beamAxisB, -ray));
    vec3 light = mix(vec3(0.86, 0.93, 1.06), vec3(1.14, 0.95, 0.7), tuneHangat) * (a + b) * tuneTerang;
    // Soft shoulder: side beams stay as they are, a beam in our eyes cannot burn the whole picture out.
    light /= 1.0 + max(light - 0.35, 0.0) * 1.5;
    vec3 color = inputColor.rgb + light;

    // Glare: only while the lamp itself is in sight.
    float seen = 0.0;
    if (lampOnScreen.x > -0.2 && lampOnScreen.x < 1.2) {
      float d = readDepth(clamp(lampOnScreen, 0.0, 1.0));
      vec4 at = beamProjectionInverse * vec4(lampOnScreen * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
      seen = d >= 0.99999 || length(at.xyz / at.w) > lampDistance - 1.2 ? 1.0 : 0.15;
    }
    // Glare as an eye sees it: only soft, layered bloom around the lamp and a gentle lift of the air.
    vec2 q = (uv - lampOnScreen) * vec2(resolution.x / resolution.y, 1.0);
    float r2 = dot(q, q);
    float core = exp(-r2 * 2200.0) * (0.25 + 2.2 * flare) * tuneLampu;
    float inner = exp(-r2 * 220.0) * (0.12 + 0.9 * flare) * tuneMekar;
    float outer = exp(-r2 * 22.0) * (0.02 + 0.2 * flare) * tuneMekar;
    float veil = exp(-r2 * 2.2) * flare * 0.04 * tuneSelaput;
    vec3 glare = vec3(1.0, 0.92, 0.76) * (core + inner) + vec3(0.8, 0.86, 1.0) * (outer + veil);
    outputColor = vec4(color + glare * seen, inputColor.a);
  }
`

class BeamEffect extends Effect {
  constructor(steps: number) {
    super('BeamEffect', fragmentShader, {
      attributes: EffectAttribute.DEPTH,
      blendFunction: BlendFunction.NORMAL,
      defines: new Map([['STEPS', String(steps)]]),
      uniforms: new Map<string, Uniform>([
        ['beamProjectionInverse', new Uniform(new Matrix4())],
        ['beamCameraWorld', new Uniform(new Matrix4())],
        // Shared objects, so air, surfaces and snow always agree.
        ...(Object.entries(beamUniforms) as [string, Uniform][]),
        ['lampOnScreen', new Uniform(new Vector2(-9, -9))],
        ['lampDistance', new Uniform(30)],
        ['flare', new Uniform(0)],
        ['seconds', new Uniform(0)],
      ]),
    })
  }
}

export function Sorot({ steps }: { steps: number }) {
  const effect = useMemo(() => new BeamEffect(steps), [steps])
  useEffect(() => () => effect.dispose(), [effect])
  const scratch = useMemo(() => ({ screen: new Vector3(), toCamera: new Vector3() }), [])

  useFrame((state) => {
    const camera = state.camera as PerspectiveCamera
    const set = (name: string) => effect.uniforms.get(name)!
    camera.updateMatrixWorld()
    set('beamProjectionInverse').value.copy(camera.projectionMatrixInverse)
    set('beamCameraWorld').value.copy(camera.matrixWorld)
    const lamp = beamUniforms.beamOrigin.value
    scratch.screen.copy(lamp).project(camera)
    set('lampOnScreen').value.set((scratch.screen.x + 1) / 2, (scratch.screen.y + 1) / 2)
    scratch.toCamera.copy(camera.position).sub(lamp)
    set('lampDistance').value = scratch.toCamera.length()
    const toCamera = scratch.toCamera.setY(0).normalize().toArray()
    // Spinning fast, each pass flashes more gently.
    set('flare').value = (1 - live.ritual.charge * 0.55) * Math.max(
      beamFlare(beamUniforms.beamAxisA.value.toArray(), toCamera, tune.tajam),
      beamFlare(beamUniforms.beamAxisB.value.toArray(), toCamera, tune.tajam),
    )
    set('seconds').value = state.clock.elapsedTime
  })

  return <primitive object={effect} />
}
