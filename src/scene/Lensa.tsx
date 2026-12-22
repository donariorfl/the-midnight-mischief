import { useFrame } from '@react-three/fiber'
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing'
import { useEffect, useMemo } from 'react'
import { Uniform, Vector2, Vector3 } from 'three'
import { dazeAmount } from '../lib/burst'
import { GATHER } from '../lib/motion'
import { live, ORB_RADIUS } from './ritualState'

/*
 * Everything only a full-screen pass can do: the glass of the globe (bending what is behind it and
 * magnifying what is inside), the dreaming while it is held, and the release: a flash that blinds,
 * then a daze while sight and head come back.
 */
const fragmentShader = /* glsl */ `
  uniform vec2 orbCenter;
  uniform float orbRadius;
  uniform float glass;
  uniform float hover;
  uniform float dream;
  uniform float seconds;
  // Seconds from the moment the globe starts to melt; below -GATHER means nothing is happening.
  uniform float burst;
  uniform float daze;
  // The dive toward the drawn house, 0..1: the picture blurs and softens the way it does after the release.
  uniform float dive;

  float lensHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec2 aspect = vec2(resolution.x / resolution.y, 1.0);
    vec2 at = uv;
    // The air itself starts to swim.
    vec2 away = uv - 0.5;
    at += dream * 0.0032 * vec2(sin(uv.y * 17.0 + seconds * 1.7), cos(uv.x * 13.0 + seconds * 1.4)) * smoothstep(0.05, 0.5, length(away * aspect));

    // Dazed: the ground will not hold still.
    at += daze * 0.007 * vec2(sin(uv.y * 7.0 + seconds * 2.6) + 0.5 * sin(uv.y * 19.0 - seconds * 3.7), cos(uv.x * 6.0 + seconds * 2.1));

    vec2 q = (at - orbCenter) * aspect / max(orbRadius, 1e-4);
    float r = length(q);
    bool inGlass = glass > 0.01 && r < 1.0;

    vec3 color;
    if (inGlass) {
      // Magnified in the middle, the world folded back in at the rim.
      float bent = r * (0.85 + 0.13 * r * r) + 0.34 * pow(r, 9.0);
      vec2 dir = q / max(r, 1e-4);
      float spread = 0.022 * pow(r, 5.0);
      for (int c = 0; c < 3; c++) {
        float k = mix(r, bent * (1.0 + spread * float(c - 1)), glass);
        vec2 from = orbCenter + dir * k * orbRadius / aspect;
        color[c] = texture2D(inputBuffer, from)[c];
      }
    } else {
      vec2 split = away * length(away) * 0.016 * dream;
      color = vec3(
        texture2D(inputBuffer, at + split).r,
        texture2D(inputBuffer, at).g,
        texture2D(inputBuffer, at - split).b
      );
    }

    if (daze > 0.003) {
      float t = max(burst, 0.0);
      vec2 fromMiddle = at - 0.5;
      // Seeing double: two copies circling each other, slowly finding their way back together.
      vec2 split = vec2((0.55 + 0.45 * cos(t * 2.3)) * 0.036, sin(t * 1.7) * 0.012) * daze;
      vec3 doubled = (texture2D(inputBuffer, at + split).rgb + texture2D(inputBuffer, at - split).rgb) * 0.5;
      color = mix(color, doubled, min(1.0, daze * 0.85));
      // Out of focus, and lurching toward and away.
      float lurch = 1.0 - daze * 0.045 * (0.5 + 0.5 * sin(t * 3.4));
      vec3 soft = vec3(0.0);
      for (int i = 0; i < 18; i++) {
        float a = float(i) * 2.39996;
        float d = sqrt((float(i) + 0.5) / 18.0) * 0.011 * daze;
        vec2 eye = mod(float(i), 2.0) < 0.5 ? split : -split;
        soft += texture2D(inputBuffer, 0.5 + fromMiddle * lurch + eye + vec2(cos(a), sin(a)) * d / aspect).rgb;
      }
      soft /= 18.0;
      color = mix(color, soft, daze * 0.6);
      // Light bleeds: a glow over everything, with the colours pulled apart.
      color += soft * soft * daze * 0.55;
      color.r = mix(color.r, texture2D(inputBuffer, 0.5 + fromMiddle * (1.0 - 0.035 * daze)).r, daze * 0.45);
      color.b = mix(color.b, texture2D(inputBuffer, 0.5 + fromMiddle * (1.0 + 0.035 * daze)).b, daze * 0.45);
      // Colour drains toward rose and violet.
      float grey = dot(color, vec3(0.3, 0.55, 0.15));
      color = mix(color, mix(vec3(grey), color, 0.45) * vec3(1.14, 0.92, 1.16), daze * 0.8);
      // Tunnel vision that beats like a pulse.
      float beat = pow(max(0.0, sin(t * 6.6)), 10.0) + 0.6 * pow(max(0.0, sin(t * 6.6 - 1.1)), 10.0);
      float edge = smoothstep(0.16, 0.82, length(fromMiddle * vec2(1.15, 1.0)));
      color *= 1.0 - edge * daze * (0.5 + 0.22 * beat);
      // Soft spots swimming before the eyes.
      for (int layer = 0; layer < 2; layer++) {
        float scale = 4.0 + float(layer) * 3.5;
        vec2 p = uv * aspect * scale + vec2(sin(t * 0.9 + float(layer) * 2.0) * 0.45, t * (0.16 + float(layer) * 0.1));
        vec2 cell = floor(p);
        float h = lensHash(cell + float(layer) * 29.0);
        if (h > 0.74) {
          vec2 centre = cell + 0.25 + 0.5 * vec2(lensHash(cell + 2.2), lensHash(cell + 8.8));
          float d = length(p - centre);
          float spot = smoothstep(0.3, 0.2, d) * 0.5 + smoothstep(0.06, 0.0, abs(d - 0.25)) * 0.5;
          color += mix(vec3(1.0, 0.72, 0.66), vec3(0.72, 0.66, 1.0), lensHash(cell + 4.0)) * spot * daze * 0.11;
        }
      }
    }

    if (dream > 0.003) {
      // Soft diffusion, as through a misted lens.
      vec3 blur = vec3(0.0);
      for (int i = 0; i < 16; i++) {
        float a = float(i) * 2.39996;
        float d = sqrt((float(i) + 0.5) / 16.0) * 0.028;
        blur += texture2D(inputBuffer, at + vec2(cos(a), sin(a)) * d / aspect).rgb;
      }
      blur /= 16.0;
      float keep = inGlass ? 0.12 : 1.0;
      vec3 bloomed = color + blur * (1.0 - clamp(color, 0.0, 1.0));
      color = mix(color, bloomed, 0.32 * dream * keep);
      float edge = smoothstep(0.18, 0.85, length(away * vec2(1.1, 1.0)));
      color = mix(color, blur, edge * dream * 0.75 * keep);
      // Rose and violet creep in.
      color *= mix(vec3(1.0), vec3(1.04, 0.88, 1.1), dream);
      color += vec3(0.032, 0.006, 0.062) * dream * (0.25 + edge) * (inGlass ? 0.3 : 1.0);
      // Slow motes of light drifting up.
      for (int layer = 0; layer < 2; layer++) {
        float scale = 7.0 + float(layer) * 6.0;
        vec2 p = uv * aspect * scale + vec2(sin(seconds * 0.4 + float(layer)) * 0.5, -seconds * (0.35 + float(layer) * 0.2));
        vec2 cell = floor(p);
        float h = lensHash(cell + float(layer) * 17.0);
        if (h > 0.72) {
          vec2 centre = cell + 0.25 + 0.5 * vec2(lensHash(cell + 3.1), lensHash(cell + 7.7));
          float mote = smoothstep(0.22, 0.0, length(p - centre));
          float pulse = 0.5 + 0.5 * sin(seconds * 3.0 + h * 40.0);
          color += mix(vec3(1.0, 0.72, 0.55), vec3(0.8, 0.65, 1.0), lensHash(cell + 11.0)) * mote * pulse * dream * 0.5;
        }
      }
    }

    // What the glass shows on its own surface.
    if (glass > 0.01 && r < 1.04) {
      vec3 n = vec3(q, sqrt(max(0.0, 1.0 - r * r)));
      float inside = 1.0 - smoothstep(0.995, 1.01, r);
      float fresnel = pow(1.0 - n.z, 2.2);
      // A dark line just inside the edge, then a thin bright rim: how thick glass reads.
      color *= 1.0 - 0.42 * exp(-pow((r - 0.93) * 24.0, 2.0)) * inside * glass;
      vec3 sheen = mix(vec3(0.2, 0.28, 0.55), vec3(0.62, 0.74, 1.0), smoothstep(-0.7, 0.8, q.y));
      color += sheen * fresnel * (0.42 + hover * 0.2) * inside * glass;
      color += vec3(0.85, 0.92, 1.0) * exp(-pow((r - 0.985) * 70.0, 2.0)) * (0.55 + hover * 0.35) * glass;
      // A window-shaped highlight, curved with the glass, and its faint twin below.
      vec2 w = q - vec2(-0.43, 0.5);
      w = mat2(0.76, 0.65, -0.65, 0.76) * w;
      w.y += w.x * w.x * 0.8;
      float pane = (1.0 - smoothstep(0.18, 0.27, abs(w.x))) * (1.0 - smoothstep(0.035, 0.085, abs(w.y)));
      float second = (1.0 - smoothstep(0.1, 0.17, abs(w.x - 0.02))) * (1.0 - smoothstep(0.01, 0.035, abs(w.y + 0.14)));
      float dot_ = exp(-dot(q - vec2(-0.64, 0.2), q - vec2(-0.64, 0.2)) * 900.0);
      float low = exp(-pow((r - 0.86) * 18.0, 2.0)) * smoothstep(0.1, 0.75, dot(normalize(q + 1e-4), vec2(0.6, -0.8)));
      color += (vec3(1.0) * (pane * 0.5 + second * 0.3 + dot_ * 1.6) + vec3(1.0, 0.76, 0.5) * low * 0.55) * glass * inside;
    }

    if (burst > -GATHER) {
      // Flash: light pours out of the globe and blinds for a moment, then the eyes slowly recover.
      vec2 p = (uv - orbCenter) * aspect;
      float reach = length(p);
      float t = burst;

      // A breath of dark around a swelling point of light.
      float inhale = smoothstep(-GATHER, -0.1, t) * (1.0 - smoothstep(-0.02, 0.1, t));
      color *= 1.0 - inhale * 0.3 * smoothstep(0.08, 0.7, reach);
      color += vec3(1.0, 0.86, 0.62) * exp(-reach * reach * 70.0) * inhale * 1.4;

      // Same curve as flashAmount() in lib/burst.ts; the light also travels outward.
      float rise = smoothstep(-0.04, 0.14, t);
      float amount = rise * exp(-max(t - 0.16, 0.0) * (1.35 + reach * 1.6));
      amount *= 1.0 - smoothstep(max(t, 0.0) * 9.0 + 0.1, max(t, 0.0) * 9.0 + 0.7, reach);

      if (amount > 0.002) {
        // Everything blooms before it washes out.
        vec3 blur = vec3(0.0);
        for (int i = 0; i < 20; i++) {
          float a = float(i) * 2.39996;
          float d = sqrt((float(i) + 0.5) / 20.0) * (0.015 + 0.05 * amount);
          blur += texture2D(inputBuffer, at + vec2(cos(a), sin(a)) * d / aspect).rgb;
        }
        blur /= 20.0;
        color = mix(color, blur * 1.06 + 0.015, min(1.0, amount * 1.2));
        // Blinding, but the valley stays a faint shape behind it: dazzle, not a white card.
        float dazzle = amount * (0.45 + 0.55 * exp(-reach * reach * 2.2));
        color = mix(color, vec3(1.15, 1.06, 0.92), min(0.5, dazzle * 0.55));
      }

      // The source stays glaring a little longer than the rest.
      color += vec3(1.0, 0.9, 0.72) * (exp(-reach * reach * 110.0) * 1.4 + exp(-reach * reach * 9.0) * 0.28) * rise * exp(-max(t, 0.0) * 1.5);

      // Afterimage: the shape burnt into the eye, drifting and fading.
      float after = smoothstep(0.3, 0.8, t) * (1.0 - smoothstep(1.1, 2.9, t));
      vec2 drift = p - vec2(sin(t * 1.3) * 0.015, -max(t, 0.0) * 0.014);
      float spot = exp(-dot(drift, drift) * 70.0);
      float rim = exp(-pow((length(drift) - 0.17) / 0.05, 2.0));
      color = mix(color, color * vec3(0.6, 0.5, 0.95), spot * after * 0.75);
      color += vec3(0.02, 0.13, 0.08) * rim * after;
    }
    if (dive > 0.003) {
      float k = dive * dive * (3.0 - 2.0 * dive);
      vec3 soft = vec3(0.0);
      for (int i = 0; i < 18; i++) {
        float a = float(i) * 2.39996;
        float d = sqrt((float(i) + 0.5) / 18.0) * (0.004 + 0.034 * k);
        soft += texture2D(inputBuffer, uv + vec2(cos(a), sin(a)) * d / aspect).rgb;
      }
      soft /= 18.0;
      vec2 fromMid = uv - 0.5;
      vec3 split = vec3(
        texture2D(inputBuffer, 0.5 + fromMid * (1.0 - 0.012 * k)).r,
        soft.g,
        texture2D(inputBuffer, 0.5 + fromMid * (1.0 + 0.012 * k)).b
      );
      color = mix(color, mix(soft, split, 0.5), min(1.0, k * 1.15));
      color *= 1.0 - 0.35 * smoothstep(0.3, 1.0, dive);
    }
    outputColor = vec4(color, inputColor.a);
  }
`

class LensEffect extends Effect {
  constructor() {
    super('LensEffect', fragmentShader, {
      attributes: EffectAttribute.CONVOLUTION,
      blendFunction: BlendFunction.NORMAL,
      defines: new Map([['GATHER', GATHER.toFixed(3)]]),
      uniforms: new Map<string, Uniform>([
        ['orbCenter', new Uniform(new Vector2())],
        ['orbRadius', new Uniform(0)],
        ['glass', new Uniform(1)],
        ['hover', new Uniform(0)],
        ['dream', new Uniform(0)],
        ['seconds', new Uniform(0)],
        ['burst', new Uniform(-10)],
        ['daze', new Uniform(0)],
        ['dive', new Uniform(0)],
      ]),
    })
  }
}

export function Lensa() {
  const effect = useMemo(() => new LensEffect(), [])
  useEffect(() => () => effect.dispose(), [effect])
  const scratch = useMemo(() => ({ centre: new Vector3(), edge: new Vector3() }), [])

  useFrame((state) => {
    const set = (name: string) => effect.uniforms.get(name)!
    const camera = state.camera
    camera.updateMatrixWorld()
    scratch.centre.copy(live.orb).project(camera)
    // A point one radius to the camera's right gives the size on screen.
    scratch.edge.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(ORB_RADIUS).add(live.orb).project(camera)
    set('orbCenter').value.set((scratch.centre.x + 1) / 2, (scratch.centre.y + 1) / 2)
    const full = (Math.abs(scratch.edge.x - scratch.centre.x) / 2) * (state.size.width / state.size.height)
    set('orbRadius').value = full * live.motion.size
    set('glass').value = live.motion.solid * live.orbShow
    set('dream').value = live.calm ? 0 : live.motion.dream
    set('seconds').value = state.clock.elapsedTime
    set('burst').value = live.calm ? -10 : burstTime()
    set('daze').value = live.calm ? 0 : dazeAmount(burstTime())
    // The same soft blur and dimming as the dive, used the other way: the picture arrives out of it.
    const arrive = 1 - live.arrive
    set('dive').value = Math.max(live.dive, 0.8 * arrive * arrive)
  })

  return <primitive object={effect} />
}

/** Seconds from the start of the melt, or -10 when nothing is happening. */
function burstTime(): number {
  return live.motion.release < 0 ? -10 : live.motion.release - GATHER
}
