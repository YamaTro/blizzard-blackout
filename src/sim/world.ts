import { type Params, type Response, weatherAt } from './presets'
import { CLOSURE, routesFrom } from './routing'
import { blocks, depotNode, households, population, roads, shelters, stations, ties } from './town'

const WARM = 16
const DANGER = 10
export const GENERATORS = 6
export const PLOW_SPEED = 66
const STATION_CAPACITY = 9.6
const TRIP_OVERLOAD = 56

interface Home {
  temperature: number
  exposure: number
  occupants: number
  evacuationCredit: number
  power: 'grid' | 'generator' | 'off'
}

interface Shelter {
  occupants: number
  heated: boolean
}

interface Plow {
  node: number
  edge: number
  progress: number
}

export interface WorldState {
  time: number
  seed: number
  response: Response
  homes: Home[]
  roads: { snow: number; plowedAt: number }[]
  stations: { failedAt: number | null; overload: number; load: number }[]
  feeders: (number | null)[]
  ties: (number | null)[]
  shelters: Shelter[]
  plows: Plow[]
  generatorSites: number[]
  event: { time: number; text: string; severity: 'info' | 'alert' }
}

export function initialWorld(params: Params, response: Response): WorldState {
  return {
    time: 0,
    seed: params.seed,
    response: { ...response },
    homes: blocks.map(({ population: occupants }) => ({
      temperature: 21, exposure: 0, occupants, evacuationCredit: 0, power: 'grid',
    })),
    roads: roads.map((_, index) => ({ snow: params.severe ? 5 + index % 7 : 2, plowedAt: -100 })),
    stations: stations.map(() => ({ failedAt: null, overload: 0, load: 0 })),
    feeders: blocks.map(() => null),
    ties: ties.map(() => null),
    shelters: shelters.map(() => ({ occupants: 0, heated: true })),
    plows: [],
    generatorSites: [],
    event: { time: 0, text: 'All districts reporting. Waiting for the next weather update.', severity: 'info' },
  }
}

function report(world: WorldState, text: string, severity: WorldState['event']['severity'] = 'info') {
  world.event = { time: world.time, text, severity }
}

function random(world: WorldState) {
  world.seed = (Math.imul(world.seed, 1664525) + 1013904223) >>> 0
  return world.seed / 4294967296
}

function supplyingStation(station: number, world: WorldState) {
  if (world.stations[station].failedAt === null) return station
  const queue = [station]
  const visited = new Set(queue)
  for (const node of queue) {
    if (world.stations[node].failedAt === null) return node
    ties.forEach(({ a, b }, index) => {
      if (world.ties[index] !== null || (a !== node && b !== node)) return
      const neighbor = a === node ? b : a
      if (visited.has(neighbor)) return
      visited.add(neighbor)
      queue.push(neighbor)
    })
  }
  return -1
}

function updateGrid(world: WorldState, params: Params, dt: number, weather: ReturnType<typeof weatherAt>) {
  const { wind, temperature, snowfall } = weather
  const lineHazard = Math.max(0, wind - 33) * snowfall * (1 + Math.max(0, -temperature - 5) / 14)
  const firstFailure = params.severe && world.time >= 10 && world.stations[0].failedAt === null
  const tripped: string[] = []
  if (firstFailure) {
    world.stations[0].failedAt = world.time
    tripped.push('North Substation tripped under ice load')
  }
  // Local circuits isolate the fault at a tripped station. Surviving circuits
  // transfer to a neighbor through the interties, adding load to that station.
  world.feeders = world.feeders.map((failed, index) => {
    const draw = random(world)
    const iceFault = firstFailure && blocks[index].station === 0 && index % 3 !== 1
    const hazard = world.time > 10 && draw < 1 - Math.exp(-lineHazard * dt * (1 + index % 4 / 4) / 530000)
    return failed ?? (iceFault || hazard ? world.time : null)
  })

  world.ties = world.ties.map((failed, index) => {
    const draw = random(world)
    return failed ?? (world.time > 29 && draw < 1 - Math.exp(-lineHazard * dt * (index + 1) / 640000)
      ? world.time : null)
  })

  world.stations.forEach((station) => { station.load = 0 })
  blocks.forEach(({ station }, index) => {
    const supplier = supplyingStation(station, world)
    if (world.feeders[index] === null && supplier >= 0) {
      world.stations[supplier].load += 1 + Math.max(0, -temperature - 5) / 33
    }
  })

  world.stations.forEach((station, index) => {
    if (station.failedAt !== null) return
    const excess = station.load - STATION_CAPACITY
    station.overload = Math.max(0, station.overload + (excess > 0 ? excess : -2.5) * dt)
    if (station.overload >= TRIP_OVERLOAD) {
      station.failedAt = world.time
      tripped.push(stations[index].name + ' tripped after load transfer')
    }
  })

  world.homes.forEach((home, index) => {
    home.power = world.feeders[index] === null && supplyingStation(blocks[index].station, world) >= 0 ? 'grid' : 'off'
  })
  world.shelters.forEach((shelter, index) => {
    shelter.heated = supplyingStation(shelters[index].station, world) >= 0
  })
  return tripped
}

function updateRoads(world: WorldState, params: Params, dt: number, weather: ReturnType<typeof weatherAt>) {
  const before = world.roads.filter(({ snow }) => snow < CLOSURE).length
  world.roads.forEach((road, index) => {
    const drift = 0.78 + (index % 7) * 0.075
    const rate = weather.snowfall * drift * (1 + weather.wind / 105)
      * (1 + Math.max(0, -weather.temperature - 5) / 45) / 6.9
    road.snow = Math.min(100, road.snow + rate * dt)
  })

  const fleet = params.severe ? 3 : 1
  if (world.response.plows !== 'off') {
    while (world.plows.length < fleet) world.plows.push({ node: depotNode, edge: -1, progress: 0 })
  }

  const snow = world.roads.map((road) => road.snow)
  const reserved = new Set(world.plows.map(({ edge }) => edge).filter((edge) => edge >= 0))
  world.plows.forEach((plow, index) => {
    if (plow.edge < 0) {
      if (world.response.plows === 'off' || index >= fleet) return
      const routing = routesFrom(plow.node, snow)
      let best = 0
      let next = -1
      roads.forEach(({ a, b, main }, edge) => {
        if (reserved.has(edge)) return
        const target = routing.distances[a] <= routing.distances[b] ? a : b
        const distance = routing.distances[target]
        if (!Number.isFinite(distance)) return
        const first = target === plow.node ? edge : routing.firstEdge(target)
        if (first < 0 || reserved.has(first)) return
        const priority = main === (world.response.plows === 'main') ? 17 : 0
        const score = snow[edge] + priority - distance / 19 - 12
        if (score <= best) return
        best = score
        next = first
      })
      if (next < 0) return
      plow.edge = next
      plow.progress = 0
      reserved.add(next)
    }

    const route = roads[plow.edge]
    const cleared = world.roads[plow.edge]
    plow.progress = Math.min(1, plow.progress + dt * PLOW_SPEED / route.length)
    // A plow may enter a closed street from either accessible end.
    // The whole street reopens only once the plow reaches the other end.
    if (plow.progress < 1) return
    cleared.snow = 3
    cleared.plowedAt = world.time
    snow[plow.edge] = cleared.snow
    plow.node = route.a === plow.node ? route.b : route.a
    plow.edge = -1
    plow.progress = 0
  })

  const after = snow.filter((depth) => depth < CLOSURE).length
  return { closed: after < before, reopened: after > before }
}

function deployGenerators(world: WorldState, snow: number[]) {
  if (world.response.generators === 'off') {
    world.generatorSites = []
    return
  }
  const reachable = routesFrom(depotNode, snow).distances
  const poweredBlocks = new Set<number>()
  const keep = new Set(world.generatorSites)
  const lockedSites = [...keep].filter((site) => site < blocks.length && !Number.isFinite(reachable[site]))
  const stationBackup = shelters.map((_, index) => blocks.length + index).filter((node, index) => {
    // An installed unit keeps operating if its road later closes.
    return (world.response.shelters || world.shelters[index].occupants > 0)
      && !world.shelters[index].heated && (keep.has(node) || reachable[node] <= 620)
  }).sort((a, b) => Number(keep.has(b)) - Number(keep.has(a))).slice(0, GENERATORS - lockedSites.length)
  stationBackup.forEach((node) => { world.shelters[node - blocks.length].heated = true })

  const sites = [...stationBackup]
  function districtCoverage(site: number) {
    const nearby = routesFrom(site, snow).distances
    return blocks.map((_, index) => index)
      .filter((index) => world.homes[index].power === 'off' && !poweredBlocks.has(index) && nearby[index] <= 175)
      .sort((a, b) => nearby[a] - nearby[b])
      .slice(0, 3)
  }
  // A district crew already behind a closure stays in place until a road reopens.
  for (const site of lockedSites) {
    sites.push(site)
    districtCoverage(site).forEach((index) => poweredBlocks.add(index))
  }
  const shelterReserve = world.response.generators === 'shelters' ? shelters.length : stationBackup.length
  const districtLimit = GENERATORS - lockedSites.length - shelterReserve
  for (let unit = 0; unit < districtLimit; unit++) {
    let bestSite = -1
    let bestCoverage: number[] = []
    let bestScore = 0
    blocks.forEach((_, site) => {
      if (sites.includes(site) || (!keep.has(site) && reachable[site] > 620)) return
      const coverage = districtCoverage(site)
      const score = coverage.reduce((total, index) => total + world.homes[index].occupants
        * (1 + (21 - world.homes[index].temperature) / 40), 0)
      // Prefer keeping a useful unit in place. Reassignment needs an open road at both ends.
      const adjusted = score * (keep.has(site) ? 1.6 : 1)
      if (adjusted <= bestScore) return
      bestSite = site
      bestCoverage = coverage
      bestScore = adjusted
    })
    if (bestSite < 0) break
    sites.push(bestSite)
    bestCoverage.forEach((index) => poweredBlocks.add(index))
  }
  poweredBlocks.forEach((index) => { world.homes[index].power = 'generator' })
  world.generatorSites = sites
}

function updateHeatAndEvacuation(world: WorldState, snow: number[], dt: number, outside: number) {
  const destinations = shelters.map((_, index) =>
    world.response.shelters && world.shelters[index].heated ? routesFrom(blocks.length + index, snow).distances : null,
  )
  let evacuated = 0
  world.homes.forEach((home, index) => {
    const target = home.power === 'off' ? outside : home.power === 'grid' ? 21 : 19
    const rate = home.power === 'off' ? 0.018 + (index % 4) * 0.0014 : 0.115
    home.temperature += (target - home.temperature) * (1 - Math.exp(-rate * dt))
    if (home.temperature < DANGER) home.exposure = Math.min(1, home.exposure + dt * (DANGER - home.temperature) / 175)
    else home.exposure = Math.max(0, home.exposure - dt / 22)

    if (home.temperature >= WARM || home.occupants === 0) {
      home.evacuationCredit = 0
      return
    }

    const distances = destinations.map((route, shelter) =>
      world.shelters[shelter].occupants < shelters[shelter].capacity ? (route?.[index] ?? Infinity) : Infinity,
    )
    const closest = distances[0] <= distances[1] ? 0 : 1
    if (!Number.isFinite(distances[closest])) {
      home.evacuationCredit = 0
      return
    }

    home.evacuationCredit += dt * 3.1 / (1 + distances[closest] / 260)
    const moved = Math.min(Math.floor(home.evacuationCredit), home.occupants,
      shelters[closest].capacity - world.shelters[closest].occupants)
    home.evacuationCredit -= moved
    home.occupants -= moved
    world.shelters[closest].occupants += moved
    evacuated += moved
  })
  return evacuated
}

export function step(state: WorldState, params: Params, dt: number): WorldState {
  if (!Number.isFinite(dt) || dt <= 0) return state
  const world: WorldState = {
    ...state,
    time: state.time + dt,
    homes: state.homes.map((home) => ({ ...home })),
    roads: state.roads.map((road) => ({ ...road })),
    stations: state.stations.map((station) => ({ ...station })),
    shelters: state.shelters.map((shelter) => ({ ...shelter })),
    plows: state.plows.map((plow) => ({ ...plow })),
  }
  const weather = weatherAt(world.time, params)
  const trips = updateGrid(world, params, dt, weather)
  const roadChanges = updateRoads(world, params, dt, weather)
  const snow = world.roads.map((road) => road.snow)
  deployGenerators(world, snow)
  const evacuated = updateHeatAndEvacuation(world, snow, dt, weather.temperature)

  const failedLine = world.feeders.includes(world.time) || world.ties.includes(world.time)
  if (trips.length) {
    const unheated = world.homes.filter(({ power }) => power === 'off').length
    report(world, trips.join(' / ') + ' · ' + unheated + ' blocks without power', 'alert')
  } else if (failedLine) {
    report(world, 'Ice and wind brought down a power line.', 'alert')
  } else if (state.event.severity !== 'alert' || world.time - state.event.time >= 3) {
    if (roadChanges.reopened) report(world, 'Snowplows reopened a road. Crews can reach more blocks.')
    else if (roadChanges.closed) report(world, 'Snow closed a road. Crews and evacuees need another route.', 'alert')
    else if (world.generatorSites.some((node) => !state.generatorSites.includes(node))) {
      report(world, 'Portable generators restored heat along accessible streets.')
    } else if (evacuated > 0 && world.time - state.event.time >= 4) {
      report(world, metrics(world).evacuated + ' residents have reached shelter.')
    }
  }

  return world
}

export function metrics(world: WorldState) {
  const warmHomes = world.homes.reduce(
    (total, home, index) => total + (home.temperature >= WARM ? blocks[index].households : 0), 0,
  )
  const evacuated = world.shelters.reduce((total, shelter) => total + shelter.occupants, 0)
  const safe = world.homes.reduce((total, home) => total + (home.temperature >= WARM ? home.occupants : 0),
    world.shelters.reduce((total, shelter) => total + (shelter.heated ? shelter.occupants : 0), 0),
  )
  return {
    warm: 100 * warmHomes / households,
    evacuated,
    crises: world.homes.reduce((total, home) => total + Math.floor(home.occupants * home.exposure), 0),
    open: 100 * world.roads.filter(({ snow }) => snow < CLOSURE).length / roads.length,
    safety: 100 * safe / population,
  }
}
