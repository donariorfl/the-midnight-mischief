import { beforeEach, expect, test } from 'vitest'
import { getStage, readDebug, stageEvents } from './stage'

beforeEach(() => stageEvents.leaveChimney())

test('the debug entry reads scene, house, gift, noise and the panel switch', () => {
  expect(readDebug('?scene=2&house=4&gift=2&noise=0.6&debug=1')).toMatchObject({
    scene2: true,
    house: 4,
    gift: 2,
    noise: 0.6,
    panel: true,
  })
  expect(readDebug('')).toMatchObject({ scene2: false, house: null, gift: null, panel: false, dive: true })
  expect(readDebug('?dive=0').dive).toBe(false)
  expect(readDebug('?nodive=1').dive).toBe(true)
  expect(readDebug('?house=abc').house).toBeNull()
})
test('the stage moves valley, diving, chimney and back, and only dives from the valley', () => {
  expect(getStage().stage).toBe('valley')
  stageEvents.startDive(3, { x: 10, y: 20 })
  expect(getStage()).toMatchObject({ stage: 'diving', house: 3, diveCenter: { x: 10, y: 20 } })
  stageEvents.startDive(5, { x: 0, y: 0 })
  expect(getStage().house).toBe(3)
  stageEvents.setDive(0.5)
  expect(getStage().dive).toBe(0.5)
  stageEvents.enterChimney()
  expect(getStage()).toMatchObject({ stage: 'chimney', house: 3, dive: 1 })
  stageEvents.leaveChimney()
  expect(getStage()).toMatchObject({ stage: 'valley', house: -1, dive: 0 })
})
