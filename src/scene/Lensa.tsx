import { useFrame } from '@react-three/fiber'
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing'
import { useEffect, useMemo } from 'react'
import { MathUtils, Uniform, Vector2, Vector3 } from 'three'
import { live, ORB_RADIUS } from './ritualState'

/*
 * Two things only a full-screen pass can do: the glass of the globe (bending what is behind it and
 * magnifying what is inside), and the dreaming that takes over while it is held.
 */
const fragmentShader = /* glsl */ `
  uniform vec2 orbCenter;
  uniform float orbRadius;
  uniform float glass;
  uniform float hover;
  uniform float dream;
  uniform float seconds;
  uniform float wave;

  float lensHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec2 aspect = vec2(resolution.x / resolution.y, 1.0);
    vec2 at = uv;
    // The air itself starts to swim.
    vec2 away = uv - 0.5;
    at += dream * 0.0032 * vec2(sin(uv.y * 17.0 + seconds * 1.7), cos(uv.x * 13.0 + seconds * 1.4)) * smoothstep(0.05, 0.5, length(away * aspect));

    // The shockwave: a ring of bent air racing outward from where the globe was.
    float shock = 0.0;
    if (wave >= 0.0 && wave < 1.1) {
      vec2 fromBurst = (uv - orbCenter) * aspect;
      float reach = length(fromBurst);
      float front = 1.35 * (1.0 - exp(-wave * 2.6));
      shock = exp(-pow((reach - front) * 17.0, 2.0)) * (1.0 - wave / 1.1);
      at -= normalize(fromBurst + 1e-5) * shock * 0.055 / aspect;
    }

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
      vec2 split = away * length(away) * 0.016 * dream + normalize(away + 1e-5) * shock * 0.012;
      color = vec3(
        texture2D(inputBuffer, at + split).r,
        texture2D(inputBuffer, at).g,
        texture2D(inputBuffer, at - split).b
      );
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
    // The bright edge of the shock, and the blink of the break itself.
    if (wave >= 0.0) {
      // After the blink the night drops darker for a beat, so the flying glass burns against it.
      float dip = smoothstep(0.05, 0.2, wave) * (1.0 - smoothstep(0.7, 1.7, wave));
      color *= 1.0 - 0.45 * dip * (1.0 - smoothstep(0.7, 1.6, dot(color, vec3(0.33))));
      color += vec3(1.0, 0.9, 0.74) * exp(-wave * 16.0) * 0.22;
    }
    color += vec3(1.0, 0.86, 0.68) * shock * 0.2;
    outputColor = vec4(color, inputColor.a);
  }
`

class LensEffect extends Effect {
  constructor() {
    super('LensEffect', fragmentShader, {
      attributes: EffectAttribute.CONVOLUTION,
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([
        ['orbCenter', new Uniform(new Vector2())],
        ['orbRadius', new Uniform(0)],
        ['glass', new Uniform(1)],
        ['hover', new Uniform(0)],
        ['dream', new Uniform(0)],
        ['seconds', new Uniform(0)],
        ['wave', new Uniform(-1)],
      ]),
    })
  }
}

export function Lensa() {
  const effect = useMemo(() => new LensEffect(), [])
  useEffect(() => () => effect.dispose(), [effect])
  const scratch = useMemo(() => ({ centre: new Vector3(), edge: new Vector3() }), [])

  useFrame((state, dt) => {
    const set = (name: string) => effect.uniforms.get(name)!
    const camera = state.camera
    camera.updateMatrixWorld()
    scratch.centre.copy(live.orb).project(camera)
    // A point one radius to the camera's right gives the size on screen.
    scratch.edge.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(ORB_RADIUS * live.orbSize).add(live.orb).project(camera)
    set('orbCenter').value.set((scratch.centre.x + 1) / 2, (scratch.centre.y + 1) / 2)
    set('orbRadius').value = (Math.abs(scratch.edge.x - scratch.centre.x) / 2) * (state.size.width / state.size.height)
    set('glass').value = Math.min(1, live.orbSize)

    const { phase, charge } = live.ritual
    const wanted = live.calm ? 0 : phase === 'rolling' ? 0.35 + charge * 0.65 : phase === 'stopping' ? charge * Math.exp(-live.ritual.since * 4) : 0
    set('dream').value = MathUtils.damp(set('dream').value, wanted, phase === 'stopping' ? 12 : 4, Math.min(dt, 0.05))
    set('seconds').value = state.clock.elapsedTime
    set('wave').value = phase === 'stopping' && !live.calm ? live.ritual.since : -1
  })

  return <primitive object={effect} />
}
