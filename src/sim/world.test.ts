import { describe, expect, it } from 'vitest'
import { FIXED_DT, presets, weatherAt } from './presets'
import { population, shelters } from './town'
import { GENERATORS, initialWorld, metrics, step } from './world'

function run(presetIndex: number, seconds: number) {
  const { params, response } = presets[presetIndex]
  let world = initialWorld(params, response)
  for (let tick = 0; tick < seconds / FIXED_DT; tick++) world = step(world, params, FIXED_DT)
  return world
}

describe('fixed-step storm simulation', () => {
  it('advances every preset for ten minutes with finite values and conserved population', () => {
    for (const [index] of presets.entries()) {
      const world = run(index, 600)
      expect(world.time).toBe(600)
      const numbers = [
        ...Object.values(metrics(world)),
        ...world.homes.flatMap((home) => [home.temperature, home.exposure, home.occupants, home.evacuationCredit]),
        ...world.stations.flatMap((station) => [station.load, station.overload]),
        ...world.roads.map((road) => road.snow),
      ]
      expect(numbers.every(Number.isFinite)).toBe(true)
      expect(world.homes.map((home) => home.occupants).reduce((a, b) => a + b, metrics(world).evacuated))
        .toBe(population)
      expect(world.shelters.every(({ occupants }, i) => occupants <= shelters[i].capacity)).toBe(true)
      expect(world.roads.every(({ snow }) => snow >= 0 && snow <= 100)).toBe(true)
      expect(world.generatorSites.length).toBeLessThanOrEqual(GENERATORS)
    }
  })

  it('replays exactly and leaves the previous state untouched', () => {
    const { params, response } = presets[2]
    const before = run(2, 24)
    const snapshot = structuredClone(before)
    expect(step(before, params, FIXED_DT)).toEqual(step(snapshot, params, FIXED_DT))
    expect(before).toEqual(snapshot)
    expect(run(2, 36)).toEqual(run(2, 36))
    expect(initialWorld(params, response).time).toBe(0)
  })

  it('keeps steady snowfall at 95% warm homes or higher with zero crises', () => {
    const result = metrics(run(0, 90))
    expect(result.warm).toBeGreaterThanOrEqual(95)
    expect(result.crises).toBe(0)
  })

  it('spreads an untreated blackout from the first trip to most of town', () => {
    expect(run(1, 9.75).stations[0].failedAt).toBeNull()
    const firstTrip = run(1, 10)
    expect(firstTrip.stations[0].failedAt).toBe(10)
    const end = run(1, 75)
    expect(end.stations.filter(({ failedAt }) => failedAt !== null).length).toBeGreaterThan(1)
    expect(end.homes.filter(({ power }) => power === 'off').length / end.homes.length).toBeGreaterThanOrEqual(0.7)
    const frozen = (world: ReturnType<typeof run>) => world.homes.filter(
      ({ power, temperature }) => power === 'off' && temperature <= 0,
    ).length / world.homes.length
    expect(frozen(run(1, 60))).toBeLessThan(0.7)
    expect(frozen(end)).toBeGreaterThanOrEqual(0.7)
    expect(metrics(end).warm).toBeLessThanOrEqual(30)
    expect(metrics(end).open).toBeLessThan(50)
    expect(metrics(end).crises).toBeGreaterThan(50)
  })

  it('recovers safety above 80% with the same storm and first failure', () => {
    expect(presets[1].params).toBe(presets[2].params)
    expect(weatherAt(60, presets[1].params)).toEqual(weatherAt(60, presets[2].params))
    expect(run(2, 10).stations[0].failedAt).toBe(run(1, 10).stations[0].failedAt)
    const dip = metrics(run(2, 60))
    const recovered = metrics(run(2, 90))
    expect(recovered.safety).toBeGreaterThanOrEqual(80)
    expect(recovered.safety).toBeGreaterThan(dip.safety)
    expect(recovered.evacuated).toBeGreaterThan(0)
    expect(recovered.crises).toBeLessThan(metrics(run(1, 90)).crises)
  })

  it('requires passable roads for generators and evacuation', () => {
    const { params } = presets[0]
    const nearby = initialWorld(params, { plows: 'off', shelters: true, generators: 'off' })
    const home = 13 // One block from West Library
    nearby.feeders[home] = 0
    nearby.homes[home].temperature = 7
    nearby.homes[home].evacuationCredit = 1
    const isolated = {
      ...nearby,
      roads: nearby.roads.map((road) => ({ ...road, snow: 100 })),
    }
    expect(metrics(step(nearby, params, FIXED_DT)).evacuated).toBe(1)
    expect(metrics(step(isolated, params, FIXED_DT)).evacuated).toBe(0)

    nearby.response.generators = 'districts'
    expect(step(nearby, params, FIXED_DT).homes[home].power).toBe('generator')
    expect(step(isolated, params, FIXED_DT).homes[home].power).toBe('off')
  })
})
