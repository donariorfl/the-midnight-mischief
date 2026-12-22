import { expect, test } from 'vitest'
import { tune } from './tuning'

test('ships the setting the owner approved', () => {
  expect(tune).toEqual(
    JSON.parse(
      '{"terang":0.25,"lebar":0.095,"panjang":46,"pudar":0,"pangkal":6,"inti":1.5,"selubung":0.45,"kabut":0.9,"angin":2.7,"hangat":0.5,"putaran":11,"miring":0,"tajam":8,"depan":0.14,"lampu":3,"mekar":1.2,"selaput":3.1,"permukaan":12,"sebar":0.15,"butiran":2.4}',
    ),
  )
})
