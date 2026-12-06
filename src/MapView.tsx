import { useEffect, useRef, useState } from 'react'
import { FIXED_DT, type weatherAt } from './sim/presets'
import { CLOSURE } from './sim/routing'
import { blocks, depot, MAP_HEIGHT, MAP_WIDTH, nodes, type Point, roads, shelters, stations, ties } from './sim/town'
import { PLOW_SPEED, type WorldState } from './sim/world'

const W = MAP_WIDTH
const H = MAP_HEIGHT
const HALF_GLOW = 64
type Weather = ReturnType<typeof weatherAt>

function line(ctx: CanvasRenderingContext2D, a: Point, b: Point, color: string, width: number) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.stroke()
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, size = 11) {
  ctx.fillStyle = color
  ctx.font = '600 ' + size + 'px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(text, x, y)
}

function hash(value: number) {
  const product = Math.sin(value * 127.31 + 24.7) * 43758.5453
  return product - Math.floor(product)
}

const snowflakes = Array.from({ length: 160 }, (_, index) => ({
  x: hash(index + 174) * W,
  y: hash(index + 717) * H,
  depth: 0.48 + hash(index + 318) * 0.72,
  opacity: 0.13 + hash(index + 278) * 0.38,
  near: index % 9 === 0,
}))

function mixColor(cold: readonly number[], warm: readonly number[], heat: number) {
  const channels = cold.map((channel, index) => Math.round(channel + (warm[index] - channel) * heat))
  return 'rgb(' + channels.join(' ') + ')'
}

function drawHouseGlow() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = HALF_GLOW * 2
  const ctx = canvas.getContext('2d')!
  const glow = ctx.createRadialGradient(HALF_GLOW, HALF_GLOW, 0, HALF_GLOW, HALF_GLOW, HALF_GLOW)
  glow.addColorStop(0, '#ff962d73')
  glow.addColorStop(0.42, '#f88a2e38')
  glow.addColorStop(1, '#ed702100')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return canvas
}

function drawTerrain() {
  const canvas = document.createElement('canvas')
  canvas.width = W * 2
  canvas.height = H * 2
  const ctx = canvas.getContext('2d')!
  ctx.scale(2, 2)
  const glow = ctx.createRadialGradient(450, 261, 40, 430, 245, 560)
  glow.addColorStop(0, '#293d50')
  glow.addColorStop(1, '#101c2a')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  for (let n = 0; n < 18; n++) {
    const left = n < 8
    ctx.beginPath()
    for (let y = -5; y <= H + 12; y += 8) {
      const x = left ? n * 13 - 30 : W - (n - 7) * 12 + 26
      const wave = Math.sin(y / 64 + n * 0.16) * 18 + Math.sin(y / 28 + n * 0.2) * 5
      if (y === -5) ctx.moveTo(x + wave, y)
      else ctx.lineTo(x + wave, y)
    }
    ctx.strokeStyle = left ? '#8fb2be17' : '#83b6c423'
    ctx.stroke()
  }

  // A frozen river runs through the woodland beyond the town's east edge.
  ctx.beginPath()
  ctx.moveTo(900, -16)
  ctx.bezierCurveTo(804, 123, 938, 169, 867, 319)
  ctx.bezierCurveTo(843, 378, 840, 414, 905, 526)
  ctx.strokeStyle = '#99c5cf21'
  ctx.lineWidth = 27
  ctx.stroke()
  ctx.strokeStyle = '#213d50'
  ctx.lineWidth = 22
  ctx.stroke()
  ctx.setLineDash([2, 7, 14, 8])
  ctx.strokeStyle = '#57788b60'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.setLineDash([])

  for (let n = 0; n < 1450; n++) {
    const x = hash(n + 112) * W
    const y = hash(n + 931) * H
    ctx.fillStyle = n % 5 === 0 ? '#c0d8e437' : '#a1bfd020'
    ctx.fillRect(x, y, 1 + (n % 3) * 0.7, 1)
  }

  blocks.forEach(({ x, y }, index) => {
    ctx.fillStyle = '#a1c5d528'
    ctx.beginPath()
    ctx.ellipse(x, y - 31, 45, 21, (index % 3 - 1) * 0.08, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#a1c5d51e'
    ctx.beginPath()
    ctx.ellipse(x - 23, y - 22, 22, 12, -0.24, 0, Math.PI * 2)
    ctx.ellipse(x + 24, y - 39, 25, 10, 0.18, 0, Math.PI * 2)
    ctx.fill()
  })

  for (let n = 0; n < 218; n++) {
    const x = hash(n + 403) * W
    const y = hash(n + 807) * H
    if (x > 86 && x < 827 && y < 476) continue
    const height = 5 + hash(n + 164) * 13
    ctx.beginPath()
    ctx.moveTo(x, y - height)
    ctx.lineTo(x + height * 0.34, y)
    ctx.lineTo(x - height * 0.34, y)
    ctx.closePath()
    ctx.fillStyle = n % 3 === 0 ? '#4b667270' : '#122531'
    ctx.fill()
    line(ctx, { x, y: y - height + 1 }, { x: x - height * 0.34, y }, '#a5c1cc24', 1)
  }
  ctx.fillStyle = '#a4c5d60c'
  for (let x = 24; x < W; x += 48) {
    for (let y = 24; y < H; y += 48) {
      ctx.fillRect(x - 2, y, 5, 1)
      ctx.fillRect(x, y - 2, 1, 5)
    }
  }
  label(ctx, 'N', 49, 62, '#b3c9d6', 12)
  line(ctx, { x: 49, y: 68 }, { x: 49, y: 88 }, '#b3c9d6', 1)
  line(ctx, { x: 44, y: 77 }, { x: 49, y: 68 }, '#b3c9d6', 1)
  line(ctx, { x: 54, y: 77 }, { x: 49, y: 68 }, '#b3c9d6', 1)
  return canvas
}

function drawPowerLine(
  ctx: CanvasRenderingContext2D, a: Point, b: Point, failed: number | null, time: number, reduced: boolean,
) {
  const age = failed === null ? Infinity : time - failed
  const flicker = age < 5 && !reduced
  if (failed !== null) {
    ctx.setLineDash([6, 5])
    ctx.lineDashOffset = flicker ? -age * 13 : 0
  } else ctx.setLineDash([2, 4])
  if (flicker) ctx.globalAlpha = 0.63 + 0.37 * Math.cos(age * 8)
  line(ctx, a, b, failed === null ? '#8fcfc28a' : flicker ? '#ecf9ff' : '#a7c9ddba', failed === null ? 1.25 : 2)
  ctx.globalAlpha = 1
  ctx.setLineDash([])
  ctx.lineDashOffset = 0

  if (age >= 0 && age < 1.2 && !reduced) {
    const x = (a.x + b.x) / 2
    const y = (a.y + b.y) / 2
    ctx.globalAlpha = 1 - age / 1.2
    ctx.fillStyle = '#c4e9ff'
    ctx.beginPath()
    ctx.arc(x, y, 4.5, 0, Math.PI * 2)
    ctx.fill()
    for (let ray = 0; ray < 7; ray++) {
      const angle = ray * Math.PI * 2 / 7 + 0.45
      const dx = Math.cos(angle)
      const dy = Math.sin(angle)
      const spread = 9 + (ray % 3) * 3 + age * 16
      const tail = 2 + age * 14
      line(ctx, { x: x + dx * tail, y: y + dy * tail },
        { x: x + dx * spread, y: y + dy * spread }, '#fff', ray % 3 === 0 ? 2.4 : 1.4)
    }
    ctx.globalAlpha = 1
  }
}

function drawHomes(
  ctx: CanvasRenderingContext2D, world: WorldState, temperatures: number[], heat: number[], glow: HTMLCanvasElement,
) {
  blocks.forEach(({ x, y }, index) => {
    const home = world.homes[index]
    const warmth = Math.max(0, Math.min(1, (temperatures[index] + 5) / 26))
    const powered = heat[index]
    const wall = mixColor([35, 48, 64], [162, 79, 29], powered)
    const wallShade = mixColor([25, 37, 50], [96, 54, 27], powered)
    const roof = mixColor([49, 63, 78], [138, 76, 39], powered)
    const snow = mixColor([88, 111, 132], [173, 198, 215], Math.max(warmth, powered * 0.8))
    const coldWindow = [50 + 60 * warmth, 68 + 124 * warmth, 86 + 151 * warmth]
    const window = mixColor(coldWindow, [255, 211, 135], powered)

    if (powered > 0.02) {
      ctx.globalAlpha = powered
      ctx.drawImage(glow, x - 63, y - 69, 126, 93)
      ctx.globalAlpha = 1
    }

    for (let lot = 0; lot < 4; lot++) {
      const hx = x - 41 + lot * 21 + (index % 2) * 2
      const hy = y - 25 + ((lot + index) % 2) * 5
      const width = 12 + (lot + index) % 3 * 2
      const eave = hy - 9 - (lot + index) % 3 * 2
      const ridge = eave - 7 - (lot % 2) * 3
      const peak = hx + width * 0.49
      ctx.fillStyle = '#101c2bd9'
      ctx.beginPath()
      ctx.ellipse(hx + width / 2 + 3, hy + 2, width * 0.7, 4, 0.16, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = wall
      ctx.fillRect(hx, eave, width, hy - eave)
      ctx.fillStyle = wallShade
      ctx.fillRect(hx + width - 3, eave, 3, hy - eave)

      ctx.beginPath()
      ctx.moveTo(hx - 2, eave + 1)
      ctx.lineTo(peak, ridge)
      ctx.lineTo(hx + width + 2, eave + 1)
      ctx.closePath()
      ctx.fillStyle = roof
      ctx.fill()
      line(ctx, { x: hx, y: eave - 1 }, { x: peak, y: ridge }, snow, 2)
      line(ctx, { x: peak, y: ridge }, { x: hx + width - 2, y: eave - 2 }, snow, 1.2)
      if ((index + lot) % 3 === 0) {
        ctx.fillStyle = wallShade
        ctx.fillRect(hx + width - 5, ridge + 1, 3, 6)
        ctx.fillStyle = snow
        ctx.fillRect(hx + width - 5, ridge + 1, 3, 1)
      }

      ctx.fillStyle = window
      ctx.fillRect(hx + 2.5, hy - 7, 3.5, 4.5)
      ctx.fillRect(hx + width - 6.5, hy - 6, 2.5, 3.5)
      if (powered > 0.02) {
        ctx.globalAlpha = powered * 0.34
        ctx.fillRect(hx + 1, hy - 8, 6, 6.5)
        ctx.fillRect(hx + 3, hy + 1, width - 4, 1.3)
        ctx.globalAlpha = 1
      }
    }
    if (home.power === 'off') {
      label(ctx, '×', x + 38, y - 48, '#b4cede', 14)
    }
    if (home.power === 'generator' && world.generatorSites.includes(index)) {
      label(ctx, '+', x + 38, y - 48, '#b1e1d0', 14)
    }
  })
}

function marker(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, symbol: string, text: string) {
  ctx.fillStyle = '#132432'
  ctx.strokeStyle = color
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.roundRect(x - 11, y - 11, 22, 22, 4)
  ctx.fill()
  ctx.stroke()
  label(ctx, symbol, x, y + 4, color, 13)
  const width = ctx.measureText(text).width + 15
  ctx.fillStyle = '#152432e8'
  ctx.fillRect(x - width / 2, y + 15, width, 19)
  label(ctx, text, x, y + 28, color)
}

function drawAsphalt(ctx: CanvasRenderingContext2D, a: Point, b: Point, width: number, main: boolean) {
  line(ctx, a, b, '#8199a9', width + 2)
  line(ctx, a, b, '#10202d', width)
  if (main) {
    ctx.setLineDash([5, 7])
    line(ctx, a, b, '#b7aa8999', 1)
    ctx.setLineDash([])
  }
}

function drawTown(
  ctx: CanvasRenderingContext2D, world: WorldState, weather: Weather, time: number, drift: Point,
  terrain: HTMLCanvasElement, glow: HTMLCanvasElement, temperatures: number[], heat: number[], reduced: boolean,
) {
  ctx.drawImage(terrain, 0, 0, W, H)
  ctx.lineCap = 'round'
  ties.forEach(({ a, b }, index) => drawPowerLine(ctx, stations[a], stations[b], world.ties[index], time, reduced))
  const busY = 92
  stations.forEach(({ x, y }, index) => {
    const left = blocks[index * 2].x - 48
    const right = blocks[index * 2 + 1].x + 48
    line(ctx, { x, y: y + 11 }, { x, y: busY }, '#8fcfc270', 1)
    line(ctx, { x: left, y: busY }, { x: right, y: busY }, '#8fcfc270', 1)
  })
  blocks.forEach(({ x, y }, index) => {
    const poleX = x + (index % 2 === 0 ? -48 : 48)
    const tap = { x: poleX, y: y - 64 }
    const poleTop = index < 6 ? busY : y - 173
    line(ctx, { x: poleX, y: poleTop }, tap, '#8fcfc270', 1)
    drawPowerLine(ctx, tap, { x, y: y - 63 }, world.feeders[index], time, reduced)
  })

  roads.forEach(({ a, b, main }, index) => {
    const { snow, plowedAt } = world.roads[index]
    const roadWidth = main ? 11 : 8
    const closed = snow >= CLOSURE
    line(ctx, nodes[a], nodes[b], '#acc6d071', roadWidth + 3)
    const lightness = 15 + snow * 0.51
    line(ctx, nodes[a], nodes[b], 'hsl(208 22% ' + lightness + '%)', roadWidth)
    if (closed) {
      ctx.setLineDash([2, 6])
      const mid = { x: (nodes[a].x + nodes[b].x) / 2, y: (nodes[a].y + nodes[b].y) / 2 }
      line(ctx, nodes[a], nodes[b], '#dae9eeaa', 1.4)
      ctx.setLineDash([])
      label(ctx, '×', mid.x, mid.y + 4, '#eff4f6', 13)
    } else if (time - plowedAt < 10) {
      ctx.globalAlpha = Math.min(1, (10 - (time - plowedAt)) / 3)
      drawAsphalt(ctx, nodes[a], nodes[b], roadWidth - 3, main)
      ctx.globalAlpha = 1
    } else if (main) {
      ctx.setLineDash([5, 7])
      line(ctx, nodes[a], nodes[b], '#9caebd7a', 1)
      ctx.setLineDash([])
    }
  })

  drawHomes(ctx, world, temperatures, heat, glow)
  stations.forEach(({ x, y, name }, index) => {
    const failed = world.stations[index].failedAt !== null
    marker(ctx, x, y, failed ? '#f2a78e' : '#a5d5cf', failed ? '×' : '↯', name)
  })
  shelters.forEach(({ x, y, name, capacity }, index) => {
    const shelter = world.shelters[index]
    const color = world.response.shelters && shelter.heated ? '#a9e0d0' : '#a0b4c4'
    const badge = shelter.occupants ? '  ' + shelter.occupants + '/' + capacity : ''
    marker(ctx, x, y, color, world.response.shelters ? '+' : '□', name + badge)
  })
  marker(ctx, depot.x, depot.y, '#9bafbf', '▰', 'Works Depot')

  world.plows.forEach((plow) => {
    if (plow.edge < 0 && world.response.plows === 'off') return
    const a = nodes[plow.node]
    const road = roads[plow.edge]
    const b = road ? nodes[road.a === plow.node ? road.b : road.a] : a
    const progress = road && !reduced
      ? Math.min(1, plow.progress + (time - world.time) * PLOW_SPEED / road.length) : plow.progress
    const x = a.x + (b.x - a.x) * progress
    const y = a.y + (b.y - a.y) * progress
    if (road) drawAsphalt(ctx, a, { x, y }, road.main ? 8 : 5, road.main)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x))
    ctx.fillStyle = '#bdedff42'
    ctx.beginPath()
    ctx.moveTo(6, -3)
    ctx.lineTo(22, -7)
    ctx.lineTo(22, 7)
    ctx.lineTo(6, 3)
    ctx.fill()
    ctx.fillStyle = '#f0c382'
    ctx.fillRect(-6, -3, 11, 6)
    ctx.fillStyle = '#112b3a'
    ctx.fillRect(0, -2, 3, 4)
    ctx.fillStyle = '#bde4e7'
    ctx.fillRect(5, -5, 2, 10)
    ctx.restore()
  })

  if (reduced) return
  for (let n = 0; n < Math.min(snowflakes.length, 26 + weather.snowfall * 13); n++) {
    const flake = snowflakes[n]
    const x = (flake.x + drift.x * flake.depth) % W
    const y = (flake.y + drift.y * flake.depth) % H
    ctx.globalAlpha = flake.opacity
    line(ctx, { x, y }, { x: x + (2 + weather.wind * 0.18) * flake.depth, y: y + 3 * flake.depth },
      '#dbeffc', flake.near ? 2.15 : 0.95)
  }
  ctx.globalAlpha = 1
}

export function MapView({ world, weather, playing, speed }: {
  world: WorldState; weather: Weather; playing: boolean; speed: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawState = useRef({ world, weather, playing, speed })
  const [available, setAvailable] = useState(true)

  useEffect(() => {
    drawState.current = { world, weather, playing, speed }
  }, [world, weather, playing, speed])

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      setAvailable(false)
      return
    }
    const terrain = drawTerrain()
    const glow = drawHouseGlow()
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const temperatures = drawState.current.world.homes.map((home) => home.temperature)
    const heat = drawState.current.world.homes.map((home) => Number(home.power !== 'off'))
    let request = 0
    let previousFrame = 0
    let lastWorld = drawState.current.world
    let lastTick = 0
    const drift = { x: 0, y: 0 }
    let motionWasReduced = motion.matches

    function frame(now: number) {
      request = requestAnimationFrame(frame)
      const current = drawState.current
      const reduced = motion.matches
      const reset = current.world.time < lastWorld.time ||
        (current.world !== lastWorld && current.world.time === 0)
      const changed = lastWorld !== current.world
      if (changed) lastTick = now
      lastWorld = current.world

      const dpr = Math.min(devicePixelRatio, 2)
      const width = Math.round(canvas.clientWidth * dpr)
      const height = Math.round(canvas.clientHeight * dpr)
      if (width === 0 || height === 0) return
      const resized = canvas.width !== width || canvas.height !== height
      if (resized) {
        canvas.width = width
        canvas.height = height
      }
      if (previousFrame && !resized && !changed && (reduced || !current.playing) && reduced === motionWasReduced) return

      const elapsed = Math.min(0.05, (now - (previousFrame || now)) / 1000)
      previousFrame = now
      motionWasReduced = reduced
      if (reset) drift.x = drift.y = 0
      if (current.playing && !reduced) {
        drift.x += elapsed * current.speed * (21 + current.weather.wind * 2.1)
        drift.y += elapsed * current.speed * 32
      }
      current.world.homes.forEach((home, index) => {
        const blend = reset || reduced || !current.playing ? 1 : 1 - Math.exp(-elapsed * 10)
        temperatures[index] += (home.temperature - temperatures[index]) * blend
        heat[index] += (Number(home.power !== 'off') - heat[index]) * blend
      })

      const time = current.world.time + (current.playing ? Math.min(FIXED_DT, (now - lastTick) / 1000 * current.speed) : 0)
      ctx!.setTransform(width / W, 0, 0, height / H, 0, 0)
      drawTown(ctx!, current.world, current.weather, time, drift, terrain, glow, temperatures, heat, reduced)
    }
    request = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(request)
  }, [])

  return (
    <div className="map-stage" tabIndex={0} role="region" aria-label="Street map viewport">
      <canvas ref={ref} aria-label="Town map with 18 residential blocks, three substations, two shelters and the public works depot" role="img" />
      {!available && <p className="canvas-message">This browser cannot draw the street map. Dispatch controls and readings are still available.</p>}
    </div>
  )
}
