import { useThree } from '@react-three/fiber'
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing'
import { useEffect, useMemo } from 'react'
import { Uniform } from 'three'
import { BLUR_FULL, BLUR_NONE } from '../lib/focus'

// Widest blur as a share of the picture height, so it looks the same on any screen.
const MAX_RADIUS = 0.012

const fragmentShader = /* glsl */ `
  uniform float blurFull;
  uniform float blurNone;
  uniform float maxRadius;

  // Same curve as nearBlur() in lib/focus.ts.
  float blurAt(float depth) {
    float distance = -getViewZ(depth);
    return clamp((blurNone - distance) / (blurNone - blurFull), 0.0, 1.0);
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
    float own = blurAt(depth);
    float radius = maxRadius * resolution.y;
    // Is anything soft close by? Looking at two rings is far cheaper than blurring every pixel.
    float around = 0.0;
    for (int i = 0; i < 8; i++) {
      float angle = float(i) * 0.7853982;
      float reach = mod(float(i), 2.0) < 0.5 ? 1.0 : 0.5;
      around += blurAt(readDepth(uv + vec2(cos(angle), sin(angle)) * reach * radius * texelSize));
    }
    around /= 8.0;
    if (own <= 0.0 && around <= 0.0) {
      outputColor = inputColor;
      return;
    }
    // Soften pixels just outside a near silhouette too, or the outline shows as a thin line.
    own = max(own, min(1.0, around * 1.6));
    float turn = fract(sin(dot(uv * resolution, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853;
    vec3 sum = inputColor.rgb;
    float weight = 1.0;
    const int TAPS = 18;
    for (int i = 0; i < TAPS; i++) {
      float reach = sqrt((float(i) + 0.5) / float(TAPS));
      float angle = float(i) * 2.39996323 + turn;
      vec2 at = uv + vec2(cos(angle), sin(angle)) * reach * radius * texelSize;
      // A neighbour counts if its own blur spreads this far, or if this pixel is that soft itself.
      // The first lets a near rock melt over the sharp ground behind its edge.
      float w = smoothstep(reach - 0.15, reach + 0.15, max(own, blurAt(readDepth(at))));
      sum += texture2D(inputBuffer, at).rgb * w;
      weight += w;
    }
    outputColor = vec4(sum / weight, inputColor.a);
  }
`

class NearFocusEffect extends Effect {
  constructor() {
    super('NearFocusEffect', fragmentShader, {
      attributes: EffectAttribute.CONVOLUTION | EffectAttribute.DEPTH,
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map([
        ['blurFull', new Uniform(BLUR_FULL)],
        ['blurNone', new Uniform(BLUR_NONE)],
        ['maxRadius', new Uniform(MAX_RADIUS)],
      ]),
    })
  }
}

/** Lens-like softness for whatever sits close to the camera. */
export function Fokus() {
  const camera = useThree((state) => state.camera)
  const effect = useMemo(() => new NearFocusEffect(), [camera])
  useEffect(() => () => effect.dispose(), [effect])
  return <primitive object={effect} />
}
