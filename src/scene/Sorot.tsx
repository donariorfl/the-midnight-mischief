import { useFrame } from '@react-three/fiber'
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing'
import { useEffect, useMemo } from 'react'
import { Matrix4, type PerspectiveCamera, Uniform, Vector2, Vector3 } from 'three'
import { beamFlare } from '../lib/lighthouse'
import { beam } from './materials'

/*
 * The lighthouse light as light in air: for every pixel, march the part of the view ray that lies
 * inside the cone, stopping at whatever solid thing is there. Plus the glare when it looks at us.
 */
const fragmentShader = /* glsl */ `
  uniform mat4 beamProjectionInverse;
  uniform mat4 beamCameraWorld;
  uniform vec3 lampPosition;
  uniform vec3 lampDirection;
  uniform vec2 lampOnScreen;
  uniform float lampDistance;
  uniform float flare;
  uniform float seconds;

  const float HALF_ANGLE = 0.055;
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
  float shaft(vec3 origin, vec3 ray, float solid, vec3 axis, float reach, float jitter) {
    float back = THROAT / tan(HALF_ANGLE);
    vec3 apex = lampPosition - axis * back;
    vec3 o = origin - apex;
    float c2 = cos(HALF_ANGLE) * cos(HALF_ANGLE);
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
      vec3 fromLamp = p - lampPosition;
      float along = dot(fromLamp, axis);
      if (along < 0.0 || along > reach) continue;
      float width = THROAT + along * tan(HALF_ANGLE);
      float off = length(fromLamp - axis * along) / width;
      // Hot narrow core inside a soft sleeve.
      float profile = (1.6 * exp(-off * off * 14.0) + 0.4 * exp(-off * off * 2.6)) * (1.0 - smoothstep(0.75, 1.0, off));
      // Bright at the lens, thinning with distance.
      float falloff = pow(THROAT / width, 0.55) * (1.0 + 2.2 * exp(-along * 0.55)) * (1.0 - smoothstep(reach * 0.35, reach, along)) * smoothstep(0.0, 0.25, along);
      // Drifting snow dust gives the light something to catch on.
      vec3 drift = p * 1.15 + vec3(-seconds * 0.7, seconds * 0.35, seconds * 0.15);
      float dust = 0.62 + 0.55 * mist(drift) + 0.25 * mist(drift * 3.1);
      sum += profile * falloff * dust * stepLength;
    }
    return sum;
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
    vec4 view = beamProjectionInverse * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    view /= view.w;
    vec3 world = (beamCameraWorld * view).xyz;
    vec3 origin = beamCameraWorld[3].xyz;
    vec3 ray = normalize(world - origin);
    float solid = depth >= 0.99999 ? 200.0 : length(world - origin);
    float jitter = fract(sin(dot(uv * resolution + fract(seconds), vec2(12.9898, 78.233))) * 43758.5453);

    // Air scatters mostly forward, so a beam coming at the eye is far brighter than one side on.
    float g = 0.5;
    float forward = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * dot(lampDirection, -ray), 1.5);
    float backward = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * dot(-lampDirection, -ray), 1.5);

    float main_ = shaft(origin, ray, solid, lampDirection, 30.0, jitter);
    float rear = shaft(origin, ray, solid, -lampDirection, 12.0, jitter);
    vec3 light = vec3(0.86, 0.93, 1.06) * (main_ * (0.6 + 0.4 * forward) * 1.35 + rear * (0.6 + 0.4 * backward) * 0.45);
    vec3 color = inputColor.rgb + light / (1.0 + light * 0.35);

    // Glare: only while the lamp itself is in sight.
    float seen = 0.0;
    if (lampOnScreen.x > -0.2 && lampOnScreen.x < 1.2) {
      float d = readDepth(clamp(lampOnScreen, 0.0, 1.0));
      vec4 at = beamProjectionInverse * vec4(lampOnScreen * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
      seen = d >= 0.99999 || length(at.xyz / at.w) > lampDistance - 1.2 ? 1.0 : 0.15;
    }
    vec2 q = (uv - lampOnScreen) * vec2(resolution.x / resolution.y, 1.0);
    float r = length(q);
    float angle = atan(q.y, q.x);
    float core = 0.0006 / (r * r + 0.00045);
    float halo = exp(-r * 8.5) * 0.45;
    float streak = exp(-abs(q.y) * 340.0) * exp(-abs(q.x) * 3.2);
    float rays = pow(abs(sin(angle * 3.0 + 0.35)), 60.0) * exp(-r * 9.0) + pow(abs(sin(angle * 7.0 - 0.8)), 90.0) * exp(-r * 14.0) * 0.6;
    float ring = smoothstep(0.018, 0.0, abs(r - 0.17)) * 0.1;
    vec3 glare = vec3(1.0, 0.9, 0.72) * (core * (0.12 + flare) + halo * (0.1 + flare * 0.9) + rays * flare * 0.45)
      + vec3(0.65, 0.8, 1.0) * (streak * (0.05 + flare * 1.1) + ring * flare);
    // A faint veil over everything, the way a lens washes out when a lamp looks into it.
    glare += vec3(0.11, 0.1, 0.085) * flare * exp(-r * 2.6);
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
        ['lampPosition', new Uniform(new Vector3())],
        ['lampDirection', new Uniform(new Vector3(1, 0, 0))],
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
    set('lampPosition').value.copy(beam.origin.value)
    set('lampDirection').value.copy(beam.direction.value).setY(-0.025).normalize()
    scratch.screen.copy(beam.origin.value).project(camera)
    set('lampOnScreen').value.set((scratch.screen.x + 1) / 2, (scratch.screen.y + 1) / 2)
    scratch.toCamera.copy(camera.position).sub(beam.origin.value)
    set('lampDistance').value = scratch.toCamera.length()
    set('flare').value = beamFlare(beam.direction.value.toArray(), scratch.toCamera.setY(0).toArray())
    set('seconds').value = state.clock.elapsedTime
  })

  return <primitive object={effect} />
}
