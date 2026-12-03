import { DoubleSide, Texture } from 'three'
import { expect, test } from 'vitest'
import { groundMaterial, type Maps, snowyMaterial } from './materials'

const set = { color: new Texture(), normal: new Texture(), rough: new Texture() }
const maps: Maps = { kerikil: set, dinding0: set, dinding1: set, atap: set }

// Half-buried rocks leak a bright line past their foot if only back faces cast shadows.
test('everything that casts shadows casts them with both faces', () => {
  expect(groundMaterial(maps, new Texture(), new Texture(), { value: null as never }).shadowSide).toBe(DoubleSide)
  expect(snowyMaterial(maps, {}, { from: 0.4, to: 0.9 }).shadowSide).toBe(DoubleSide)
})

const compile = (material: ReturnType<typeof snowyMaterial>) => {
  const shader = {
    uniforms: {},
    vertexShader: '#include <common>\n#include <fog_vertex>',
    fragmentShader: '#include <common>\n#include <lights_fragment_begin>\n#include <fog_fragment>',
  }
  material.onBeforeCompile(shader as never, null as never)
  return shader.fragmentShader
}
// The cursor lantern is the only point light in the scene.
const POINT_LIGHT_LOOP = '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )'

test('houses ignore the cursor lantern', () => {
  const shader = compile(snowyMaterial(maps, {}, { from: 0.4, to: 0.9, lantern: false }))
  expect(shader).not.toContain('#include <lights_fragment_begin>')
  expect(shader).not.toContain(POINT_LIGHT_LOOP)
  // Moonlight and its shadows must survive.
  expect(shader).toContain('NUM_DIR_LIGHTS')
})
test('rocks still catch the cursor lantern', () => {
  expect(compile(snowyMaterial(maps, {}, { from: 0.4, to: 0.9 }))).toContain('#include <lights_fragment_begin>')
})
