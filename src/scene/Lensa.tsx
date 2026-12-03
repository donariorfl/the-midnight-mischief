import { useFrame } from '@react-three/fiber'
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing'
import { useEffect, useMemo } from 'react'
import { MathUtils, Uniform, Vector2, Vector3 } from 'three'
import { ECHO_LIFE, ECHOES } from '../lib/echo'
import { echoChoice } from '../lib/echoStyles'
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
  uniform int echoStyle;
  uniform float fullRadius;
  uniform float echoAt[ECHO_COUNT];
  uniform float echoStrength[ECHO_COUNT];

  float lensHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec2 aspect = vec2(resolution.x / resolution.y, 1.0);
    vec2 at = uv;
    // The air itself starts to swim.
    vec2 away = uv - 0.5;
    at += dream * 0.0032 * vec2(sin(uv.y * 17.0 + seconds * 1.7), cos(uv.x * 13.0 + seconds * 1.4)) * smoothstep(0.05, 0.5, length(away * aspect));

    // Echoes of the globe, ringing outward. Which look they take is echoStyle (lib/echoStyles.ts).
    vec3 shellColor = vec3(0.0);
    float ghostLine = 0.0;
    float glint = 0.0;
    float ghosting = 0.0;
    vec3 tintShade = vec3(1.0);
    if (wave >= 0.0) {
      vec2 fromOrb = (uv - orbCenter) * aspect;
      float reach = length(fromOrb);
      vec2 outward = fromOrb / max(reach, 1e-5);
      float angle = atan(outward.y, outward.x);
      for (int i = 0; i < ECHO_COUNT; i++) {
        float age = wave - echoAt[i];
        if (age < 0.0 || age > ECHO_LIFE) continue;
        float fade = echoStrength[i] * pow(1.0 - age / ECHO_LIFE, 1.6);
        // Same curve as echoRadius() in lib/echo.ts.
        float radius = fullRadius * (1.0 + 7.0 * (1.0 - exp(-age * 1.9)));
        float x = reach / radius;
        float thick = 0.1 + age * 0.04;
        ghosting += fade * exp(-age * 2.4);

        if (echoStyle == 0) {
          // Bubbles: wobbling glass shells that catch light unevenly and split it into colour.
          x *= 1.0 + (0.022 * sin(angle * 3.0 + float(i) * 2.1 + age * 7.0) + 0.012 * sin(angle * 7.0 - age * 11.0)) * (0.4 + age);
          float band = exp(-pow((x - 1.0) / thick, 2.0));
          at -= outward / aspect * band * fade * 0.06;
          float lit = 0.22 + 0.9 * pow(max(dot(outward, vec2(-0.62, 0.78)), 0.0), 2.0) + 0.45 * pow(max(dot(outward, vec2(0.66, -0.75)), 0.0), 4.0);
          float face = (1.0 - step(1.0, x)) * pow(x, 5.0) * 0.12;
          for (int c = 0; c < 3; c++) {
            float edge = exp(-pow((x - 1.0 - (float(c) - 1.0) * 0.022) / (thick * 0.2), 2.0));
            shellColor[c] += (edge * lit + band * 0.1 * lit + face) * fade;
          }
          ghostLine += exp(-pow((x - 1.0 + thick * 0.6) / (thick * 0.4), 2.0)) * fade * lit;
          glint += band * fade;
        } else if (echoStyle == 1) {
          // Pure: one fine white line and its fainter inner twin.
          float line = exp(-pow((x - 1.0) / 0.014, 2.0)) + 0.4 * exp(-pow((x - 0.9) / 0.009, 2.0));
          float halo = exp(-pow((x - 1.0) / 0.09, 2.0));
          at -= outward / aspect * halo * fade * 0.018;
          shellColor += vec3(line * 1.25 + halo * 0.14) * fade;
        } else if (echoStyle == 2) {
          // Ripple: nothing is drawn; a train of wavelets bends and shades what is there.
          float envelope = exp(-pow((x - 1.0) / 0.24, 2.0));
          float phase = (x - 1.0) * 34.0 - age * 3.0;
          at -= outward / aspect * sin(phase) * envelope * fade * 0.062;
          // Only a whisper of shading: the bending of the view does the work.
          float slope = cos(phase) * envelope * fade * dot(outward, vec2(-0.6, 0.8));
          shellColor += vec3(pow(max(slope, 0.0), 2.0)) * 0.22;
          ghostLine += max(-slope, 0.0) * 0.14;
        } else if (echoStyle == 4) {
          // Aurora: broad soft light, warm turning violet and blue, with glitter riding the front.
          x *= 1.0 + 0.05 * sin(angle * 4.0 + float(i) * 1.7 - age * 3.0);
          float broad = exp(-pow((x - 1.0) / 0.2, 2.0));
          at -= outward / aspect * broad * fade * 0.02;
          vec3 tint = mix(vec3(1.0, 0.36, 0.12), vec3(0.32, 0.18, 1.0), float(i) / float(ECHO_COUNT - 1));
          tint = mix(tint, vec3(0.04, 1.0, 0.6), 0.6 * (0.5 + 0.5 * sin(angle * 2.0 + age * 2.0 + float(i))));
          // Coloured in front, dimmed beneath, so the hue survives over white snow.
          shellColor += tint * broad * fade * 0.56;
          tintShade = mix(tintShade, tint, broad * fade * 0.55);
          vec2 cell = floor(vec2(angle * 46.0, (x - 1.0) * 26.0) + float(i) * 31.0);
          float spark = step(0.93, lensHash(cell)) * smoothstep(0.55, 0.0, length(fract(vec2(angle * 46.0, (x - 1.0) * 26.0)) - 0.5));
          shellColor += vec3(1.0, 0.92, 0.75) * spark * exp(-pow((x - 1.0) / 0.12, 2.0)) * fade * 2.2;
        }
      }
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
      vec2 split = away * length(away) * 0.016 * dream + normalize(away + 1e-5) * glint * 0.011;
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
      if (echoStyle == 0 && ghosting > 0.01) {
        // The whole picture doubles outward from where it was, like a sound repeating.
        float amount = min(ghosting, 1.2);
        vec3 near1 = texture2D(inputBuffer, orbCenter + (at - orbCenter) / (1.0 + amount * 0.06)).rgb;
        vec3 near2 = texture2D(inputBuffer, orbCenter + (at - orbCenter) / (1.0 + amount * 0.14)).rgb;
        color = mix(color, (color + near1 + near2) / 3.0, min(1.0, amount));
      }
      if (echoStyle == 3) {
        // Afterimage: every echo throws another copy of the view outward, each its own colour.
        for (int i = 0; i < ECHO_COUNT; i++) {
          float age = wave - echoAt[i];
          if (age < 0.0 || age > ECHO_LIFE) continue;
          float fade = echoStrength[i] * pow(1.0 - age / ECHO_LIFE, 1.5);
          float grow = 1.0 + 0.55 * (1.0 - exp(-age * 2.2));
          vec3 copy = texture2D(inputBuffer, orbCenter + (at - orbCenter) / grow).rgb;
          vec3 tint = mod(float(i), 2.0) < 0.5 ? vec3(1.15, 0.88, 1.05) : vec3(0.85, 0.98, 1.25);
          color = mix(color, max(color, copy * tint * 1.12), min(0.8, fade * 0.85));
        }
      }
      // The night drops darker for a beat, so the echoes glow against it.
      float dip = smoothstep(0.0, 0.1, wave) * (1.0 - smoothstep(0.9, 2.2, wave));
      color *= 1.0 - (echoStyle == 3 ? 0.25 : 0.45) * dip * (1.0 - smoothstep(0.7, 1.6, dot(color, vec3(0.33))));
      color *= 1.0 - min(0.35, ghostLine * 0.3);
      color *= mix(vec3(1.0), tintShade * 1.15, 0.7);
      color += vec3(0.78, 0.86, 1.0) * shellColor * 0.62 + vec3(1.0, 0.82, 0.66) * glint * 0.04;
      color += vec3(1.0, 0.92, 0.82) * exp(-wave * 18.0) * 0.1;
    }
    outputColor = vec4(color, inputColor.a);
  }
`

class LensEffect extends Effect {
  constructor() {
    super('LensEffect', fragmentShader, {
      attributes: EffectAttribute.CONVOLUTION,
      blendFunction: BlendFunction.NORMAL,
      defines: new Map([
        ['ECHO_COUNT', String(ECHOES.length)],
        ['ECHO_LIFE', ECHO_LIFE.toFixed(2)],
      ]),
      uniforms: new Map<string, Uniform>([
        ['echoAt', new Uniform(ECHOES.map((echo) => echo.at))],
        ['echoStrength', new Uniform(ECHOES.map((echo) => echo.strength))],
        ['orbCenter', new Uniform(new Vector2())],
        ['orbRadius', new Uniform(0)],
        ['glass', new Uniform(1)],
        ['hover', new Uniform(0)],
        ['dream', new Uniform(0)],
        ['seconds', new Uniform(0)],
        ['wave', new Uniform(-1)],
        ['echoStyle', new Uniform(0)],
        ['fullRadius', new Uniform(0)],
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
    scratch.edge.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(ORB_RADIUS).add(live.orb).project(camera)
    set('orbCenter').value.set((scratch.centre.x + 1) / 2, (scratch.centre.y + 1) / 2)
    // Full size for the echoes, which outlive the globe; the glass itself follows its current size.
    const full = (Math.abs(scratch.edge.x - scratch.centre.x) / 2) * (state.size.width / state.size.height)
    set('fullRadius').value = full
    set('orbRadius').value = full * live.orbSize
    set('glass').value = Math.min(1, live.orbSize)

    const { phase, charge } = live.ritual
    const wanted = live.calm ? 0 : phase === 'rolling' ? 0.35 + charge * 0.65 : phase === 'stopping' ? charge * Math.exp(-live.ritual.since * 4) : 0
    set('dream').value = MathUtils.damp(set('dream').value, wanted, phase === 'stopping' ? 12 : 4, Math.min(dt, 0.05))
    set('seconds').value = state.clock.elapsedTime
    set('echoStyle').value = echoChoice.style
    set('wave').value = phase === 'stopping' && !live.calm ? live.ritual.since : -1
  })

  return <primitive object={effect} />
}
