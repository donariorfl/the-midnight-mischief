import { useFrame } from '@react-three/fiber'
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing'
import { useEffect, useMemo } from 'react'
import { Uniform, Vector2, Vector3 } from 'three'
import { GATHER } from '../lib/motion'
import { releaseChoice } from '../lib/releaseLook'
import { live, ORB_RADIUS } from './ritualState'

/*
 * Everything only a full-screen pass can do: the glass of the globe (bending what is behind it and
 * magnifying what is inside), the dreaming while it is held, and the release: a breath in, a lens
 * star, a jump to speed and the twinkles it leaves behind.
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
  uniform int look;

  float lensHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  // One depth layer of speed lines: hair-thin, sharp at the head, dissolving behind.
  float speedLines(float turn, float reach, float lanes, float travel, float len, float seed, float width) {
    float a = turn * lanes;
    float lane = floor(a);
    float pick = lensHash(vec2(lane, seed));
    if (pick < 0.62) return 0.0;
    float shift = lensHash(vec2(lane, seed + 7.0));
    // Distance from the line in screen heights, so it stays equally fine near and far.
    float across = abs(fract(a) - 0.5 - (shift - 0.5) * 0.6) * (6.2831853 / lanes) * reach;
    float line = smoothstep(width / resolution.y * 2.0, 0.0, across);
    float u = fract(reach * (0.75 + pick * 0.5) - travel * (0.7 + shift * 0.8) - pick * 9.0);
    float tail = smoothstep(1.0 - len, 1.0, u);
    return line * tail * tail * smoothstep(0.06, 0.4, reach);
  }

  // A four pointed glint with a hot centre.
  float glintShape(vec2 q, float size) {
    q /= size;
    float arms = exp(-abs(q.y) * 22.0) * exp(-abs(q.x) * 3.4) + exp(-abs(q.x) * 22.0) * exp(-abs(q.y) * 3.4);
    return arms + exp(-dot(q, q) * 26.0) * 1.4;
  }

  vec3 twinkles(vec2 p, float reach, float t, float scale, float size, float fall, float seed) {
    vec2 grid = (p + vec2(sin(t * 0.7 + seed) * 0.012, t * fall)) * scale;
    vec2 cell = floor(grid);
    float pick = lensHash(cell + seed);
    if (pick < 0.86) return vec3(0.0);
    vec2 centre = vec2(lensHash(cell + seed + 1.3), lensHash(cell + seed + 4.1));
    vec2 q = (fract(grid) - 0.25 - centre * 0.5) / scale;
    float beat = pow(0.5 + 0.5 * sin(t * (5.0 + pick * 9.0) + pick * 80.0), 3.0);
    // Born from the middle outward, each dying at its own moment.
    float born = smoothstep(0.0, 0.22, t - reach * 0.45) * (1.0 - smoothstep(1.1 + pick, 2.0 + pick, t));
    vec3 tint = mix(vec3(1.0, 0.82, 0.5), vec3(0.75, 0.86, 1.0), step(0.93, pick));
    return tint * glintShape(q, size * (0.6 + centre.x * 0.8)) * beat * born;
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec2 aspect = vec2(resolution.x / resolution.y, 1.0);
    vec2 at = uv;
    // The air itself starts to swim.
    vec2 away = uv - 0.5;
    at += dream * 0.0032 * vec2(sin(uv.y * 17.0 + seconds * 1.7), cos(uv.x * 13.0 + seconds * 1.4)) * smoothstep(0.05, 0.5, length(away * aspect));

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

    if (burst > -GATHER && look == 1) {
      // Flash: light pours out of the globe and blinds for a moment, then the eyes slowly recover.
      vec2 p = (uv - orbCenter) * aspect;
      float reach = length(p);
      float t = burst;

      // A breath of dark around a swelling point of light.
      float inhale = smoothstep(-GATHER, -0.1, t) * (1.0 - smoothstep(-0.02, 0.1, t));
      color *= 1.0 - inhale * 0.3 * smoothstep(0.08, 0.7, reach);
      color += vec3(1.0, 0.86, 0.62) * exp(-reach * reach * 70.0) * inhale * 1.4;

      // Same curve as flashAmount() in lib/releaseLook.ts; the light also travels outward.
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
    } else if (burst > -GATHER) {
      vec2 p = (uv - orbCenter) * aspect;
      float reach = length(p);
      float turn = atan(p.y, p.x) / 6.2831853 + 0.5;
      float t = burst;

      // Breath in: the view and fine threads of light are drawn toward the globe.
      float inhale = smoothstep(-GATHER, -0.12, t) * (1.0 - smoothstep(-0.04, 0.1, t));
      // Jump: fast out, long settle.
      float jump = smoothstep(0.0, 0.2, t) * (1.0 - smoothstep(0.3, 1.55, t));

      float smear = jump * 0.24 * smoothstep(0.02, 0.45, reach) - inhale * 0.05 * smoothstep(0.1, 0.6, reach);
      if (abs(smear) > 0.001) {
        // Jittered so the streaks stay smooth instead of showing steps, split for a lens-like fringe.
        float jitter = lensHash(uv * resolution);
        vec3 sum = vec3(0.0);
        for (int i = 0; i < 24; i++) {
          float k = (float(i) + jitter) / 24.0;
          vec2 dir = at - orbCenter;
          sum.r += texture2D(inputBuffer, orbCenter + dir * (1.0 - smear * k * 1.08)).r;
          sum.g += texture2D(inputBuffer, orbCenter + dir * (1.0 - smear * k)).g;
          sum.b += texture2D(inputBuffer, orbCenter + dir * (1.0 - smear * k * 0.92)).b;
        }
        color = mix(color, sum / 24.0, smoothstep(0.001, 0.05, abs(smear)));
      }

      // The night deepens so the light has something to burn against.
      float dip = smoothstep(-0.2, 0.3, t) * (1.0 - smoothstep(0.9, 2.4, t));
      color *= 1.0 - 0.34 * dip * (1.0 - smoothstep(0.75, 1.7, dot(color, vec3(0.33))));
      color = mix(color, color * vec3(0.86, 0.92, 1.14), dip * 0.6);

      // Threads rushing inward.
      float inward = speedLines(turn, reach, 150.0, -(t + GATHER) * 2.6, 0.4, 61.0, 0.8);
      color += vec3(1.0, 0.9, 0.7) * inward * inhale * 0.9;

      // Three depths of speed lines. Distance travelled only ever grows, slowing as it goes.
      float travel = 2.4 * (1.0 - exp(-max(t, 0.0) * 2.3));
      float far_ = speedLines(turn, reach, 260.0, travel * 0.6, 0.22, 11.0, 0.55);
      float mid = speedLines(turn, reach, 150.0, travel, 0.32, 23.0, 0.9);
      float near_ = speedLines(turn, reach, 64.0, travel * 1.5, 0.45, 37.0, 1.7);
      color += (vec3(0.55, 0.7, 1.0) * far_ * 0.6 + vec3(0.9, 0.95, 1.0) * mid * 1.1 + vec3(1.0, 0.86, 0.62) * near_ * 1.5) * jump;

      // The star: layered core, anamorphic streak with a colour fringe, fine uneven rays, faint halo.
      float ignite = smoothstep(-0.03, 0.07, t) * exp(-max(t, 0.0) * 2.4);
      if (ignite > 0.002) {
        float grow = 1.0 - exp(-max(t, 0.0) * 9.0);
        float spin = max(t, 0.0) * 0.18;
        vec2 s = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * p;
        float r2 = reach * reach;
        float core = exp(-r2 * 1400.0) * 2.6 + exp(-r2 * 150.0) * 0.8 + exp(-r2 * 14.0) * 0.22;
        vec3 wide;
        for (int c = 0; c < 3; c++) {
          float lift = (float(c) - 1.0) * 0.0022;
          wide[c] = exp(-abs(p.y + lift) * 300.0) * exp(-abs(p.x) * (2.0 - float(c) * 0.25) / (0.25 + grow));
        }
        float tall = exp(-abs(s.x) * 340.0) * exp(-abs(s.y) * 6.5 / (0.2 + grow));
        float level = exp(-abs(s.y) * 340.0) * exp(-abs(s.x) * 6.5 / (0.2 + grow));
        vec2 d = mat2(0.7071, 0.7071, -0.7071, 0.7071) * s;
        float cross_ = exp(-abs(d.y) * 420.0) * exp(-abs(d.x) * 13.0) + exp(-abs(d.x) * 420.0) * exp(-abs(d.y) * 13.0);
        float a = (atan(s.y, s.x) / 6.2831853 + 0.5) * 90.0;
        float uneven = mix(lensHash(vec2(floor(a), 5.0)), lensHash(vec2(mod(floor(a) + 1.0, 90.0), 5.0)), smoothstep(0.0, 1.0, fract(a)));
        float rays = pow(uneven, 7.0) * exp(-reach * 9.0 / (0.3 + grow));
        float ring = exp(-pow((reach - 0.1 - grow * 0.09 - t * 0.04) * 150.0, 2.0));
        vec3 spectrum = 0.55 + 0.45 * cos(6.2831853 * (turn + vec3(0.0, 0.33, 0.66)));
        color += (vec3(1.0, 0.95, 0.84) * (core + tall * 0.8 + level * 0.8 + cross_ * 0.45 + rays * 0.7)
          + vec3(0.62, 0.76, 1.0) * wide * 1.5 + spectrum * ring * 0.22) * ignite;
      }

      // What is left: glints at three depths, drifting down.
      if (t > 0.0) {
        vec2 sky = uv * aspect;
        color += twinkles(sky, reach, t, 7.0, 0.019, 0.045, 3.0) * 1.5;
        color += twinkles(sky, reach, t, 12.0, 0.011, 0.03, 19.0) * 1.1;
        color += twinkles(sky, reach, t, 21.0, 0.006, 0.018, 41.0) * 0.9;
      }

      color += vec3(1.0, 0.93, 0.82) * smoothstep(-0.02, 0.08, t) * exp(-max(t, 0.0) * 9.0) * 0.14;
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
        ['look', new Uniform(0)],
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
    set('glass').value = live.motion.solid
    set('dream').value = live.calm ? 0 : live.motion.dream
    set('seconds').value = state.clock.elapsedTime
    set('burst').value = live.calm ? -10 : burstTime()
    set('look').value = releaseChoice.look
  })

  return <primitive object={effect} />
}

/** Seconds from the start of the melt, or -10 when nothing is happening. */
function burstTime(): number {
  return live.motion.release < 0 ? -10 : live.motion.release - GATHER
}
