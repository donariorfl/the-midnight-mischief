import { useFrame } from '@react-three/fiber'
import { BlendFunction, Effect } from 'postprocessing'
import { useEffect, useMemo } from 'react'
import { Uniform, Vector2, Vector3 } from 'three'
import { live } from './ritualState'

/*
 * The landing's look: the valley dark and almost without colour (saturation -81%, black at 50%, as in the
 * Figma frame). After Enter the colour comes back from the globe's place outward, as if the light it gives
 * were what wakes the valley. The edge of that spreading is soft and slightly uneven, never a clean ring.
 *
 * It sits after tone mapping, so it grades what the visitor would otherwise see; at reveal = 1 it returns
 * the picture untouched.
 */
const fragmentShader = /* glsl */ `
  uniform vec2 orbCenter;
  uniform float reveal;
  uniform float seconds;

  const float SATURATION = 0.19;
  // The surfaces are unlit on the landing, so the grade lifts what is left to the Figma frame's level.
  const float BRIGHTNESS = 1.45;
  // How far past the farthest corner the front has to travel, and how soft its edge is, in picture heights.
  const float REACH = 2.0;
  const float EDGE = 0.7;

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    if (reveal >= 1.0) {
      outputColor = inputColor;
      return;
    }
    vec2 aspect = vec2(resolution.x / resolution.y, 1.0);
    vec2 p = (uv - orbCenter) * aspect;
    float angle = atan(p.y, p.x);
    // An uneven, slowly moving edge: two low harmonics so the front is never a perfect circle.
    float d = length(p) + 0.05 * sin(angle * 3.0 + seconds * 0.6) + 0.03 * sin(angle * 5.0 - seconds * 0.45 + 1.7);
    float front = reveal * (REACH + EDGE);
    // 1 where the valley is still dark, 0 where the colour has come back.
    float dark = smoothstep(front - EDGE, front, d);

    vec3 shown = pow(max(inputColor.rgb, vec3(0.0)), vec3(1.0 / 2.2));
    float luma = dot(shown, vec3(0.2126, 0.7152, 0.0722));
    vec3 lifted = mix(vec3(luma), shown, SATURATION) * BRIGHTNESS;
    // Soft shoulder, so lifting the dark snow does not blow the lighthouse and the moon out to white.
    vec3 graded = lifted / (1.0 + lifted * 0.75);
    vec3 result = mix(shown, graded, dark);
    // A faint warmth riding the front, strongest mid-way: the light arriving.
    float rim = exp(-pow((d - (front - EDGE * 0.5)) / (EDGE * 0.35), 2.0)) * sin(3.14159265 * reveal);
    result += vec3(0.07, 0.04, 0.012) * rim;
    outputColor = vec4(pow(max(result, vec3(0.0)), vec3(2.2)), inputColor.a);
  }
`

class GradeEffect extends Effect {
  constructor() {
    super('GradeEffect', fragmentShader, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([
        ['orbCenter', new Uniform(new Vector2(0.5, 0.4))],
        ['reveal', new Uniform(0)],
        ['seconds', new Uniform(0)],
      ]),
    })
  }
}

export function Nada() {
  const effect = useMemo(() => new GradeEffect(), [])
  useEffect(() => () => effect.dispose(), [effect])
  const centre = useMemo(() => new Vector3(), [])

  useFrame((state) => {
    state.camera.updateMatrixWorld()
    centre.copy(live.orb).project(state.camera)
    ;(effect.uniforms.get('orbCenter')!.value as Vector2).set((centre.x + 1) / 2, (centre.y + 1) / 2)
    effect.uniforms.get('reveal')!.value = live.reveal
    effect.uniforms.get('seconds')!.value = state.clock.elapsedTime
  })

  return <primitive object={effect} />
}
