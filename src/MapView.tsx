import { useEffect, useRef, useState } from 'react'
import { FIXED_DT, type Params, weatherAt } from './sim/presets'
import { CLOSURE } from './sim/routing'
import { blocks, depot, MAP_HEIGHT, MAP_WIDTH, nodes, type Point, roads, shelters, stations, ties } from './sim/town'
import { PLOW_SPEED, type WorldState } from './sim/world'

const W = MAP_WIDTH
const H = MAP_HEIGHT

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

function mixColor(cold: readonly number[], warm: readonly number[], heat: number) {
  const channels = cold.map((channel, index) => Math.round(channel + (warm[index] - channel) * heat))
  return 'rgb(' + channels.join(' ') + ')'
}

function drawTerrain() {
  const canvas = document.createElement('canvas')
  canvas.width = W * 2
  canvas.height = H * 2
  const ctx = canvas.getContext('2d')!
  ctx.scale(2, 2)
  const glow = ctx.createRadialGradient(450, 261, 40, 430, 245, 560)
  glow.addColorStop(0, '#273c4b')
  glow.addColorStop(1, '#121f2c')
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

  for (let n = 0; n < 680; n++) {
    const x = hash(n + 112) * W
    const y = hash(n + 931) * H
    ctx.fillStyle = n % 5 === 0 ? '#c0d8e41d' : '#a1bfd013'
    ctx.fillRect(x, y, 1 + (n % 3) * 0.7, 1)
  }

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
  const age = failed === null ? 99 : time - failed
  const fading = age < 4 && !reduced
  if (failed !== null) {
    ctx.setLineDash([5, 6])
    ctx.lineDashOffset = fading ? -age * 10 : 0
  } else ctx.setLineDash([2, 4])
  if (fading) ctx.globalAlpha = 0.65 + 0.35 * (0.5 + 0.5 * Math.cos(age * 10))
  line(ctx, a, b, failed === null ? '#8fcfc297' : fading ? '#d5e9f2ae' : '#829bad80', 1.35)
  ctx.globalAlpha = 1
  ctx.setLineDash([])
  ctx.lineDashOffset = 0

  if (age >= 0 && age < 0.95 && !reduced) {
    const x = (a.x + b.x) / 2
    const y = (a.y + b.y) / 2
    ctx.globalAlpha = 1 - age / 0.95
    for (let ray = 0; ray < 6; ray++) {
      const angle = ray * Math.PI / 3 + 0.45
      const spread = 3 + (ray % 3) + age * 15
      line(ctx, { x, y }, { x: x + Math.cos(angle) * spread, y: y + Math.sin(angle) * spread }, '#fff', 1.5)
    }
    ctx.globalAlpha = 1
  }
}

function drawHomes(ctx: CanvasRenderingContext2D, world: WorldState, temperatures: number[], heat: number[]) {
  blocks.forEach(({ x, y }, index) => {
    const home = world.homes[index]
    const warmth = Math.max(0, Math.min(1, (temperatures[index] - 2) / 19))
    const lit = heat[index] * 0.76 + warmth * 0.24
    const wall = mixColor([36, 59, 81], [157, 93, 39], lit)
    const roof = mixColor([61, 86, 108], [194, 131, 66], lit)
    const window = mixColor([27, 94, 139], [255, 195, 113], lit)
    ctx.fillStyle = '#6b8b9a12'
    ctx.strokeStyle = '#a5c3d22c'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.roundRect(x - 46, y - 63, 92, 52, 4)
    ctx.fill()
    ctx.stroke()

    for (let lot = 0; lot < 4; lot++) {
      const hx = x - 34 + lot * 18 + (index % 2) * 2
      const hy = y - 36 + (lot % 2) * 5
      const height = 11 + (lot + index) % 3 * 3
      ctx.fillStyle = '#0e1d2a'
      ctx.fillRect(hx + 2, hy - height + 3, 14, height + 8)
      ctx.fillStyle = wall
      ctx.fillRect(hx, hy - height, 13, height + 6)
      ctx.beginPath()
      ctx.moveTo(hx - 1, hy - height + 3)
      ctx.lineTo(hx + 6.5, hy - height - 5)
      ctx.lineTo(hx + 14, hy - height + 3)
      ctx.closePath()
      ctx.fillStyle = roof
      ctx.fill()
      ctx.fillStyle = '#c1d4dc80'
      ctx.fillRect(hx + 2, hy - height - 1, 6, 1)
      ctx.fillStyle = window
      if (lit > 0.39) {
        ctx.shadowColor = '#ffab55'
        ctx.shadowBlur = lit * 11
      }
      ctx.fillRect(hx + 3, hy - 3, 3, 4)
      ctx.fillRect(hx + 8, hy - 3, 2, 4)
      ctx.shadowBlur = 0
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

function drawTown(
  ctx: CanvasRenderingContext2D, world: WorldState, params: Params, time: number, weatherTime: number,
  terrain: HTMLCanvasElement, temperatures: number[], heat: number[], reduced: boolean,
) {
  ctx.drawImage(terrain, 0, 0, W, H)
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

  ctx.lineCap = 'round'
  roads.forEach(({ a, b, main }, index) => {
    const { snow, plowedAt } = world.roads[index]
    const roadWidth = main ? 11 : 8
    const closed = snow >= CLOSURE
    line(ctx, nodes[a], nodes[b], '#738e9e5e', roadWidth + 3)
    const lightness = Math.min(57, 16 + snow * 0.42)
    line(ctx, nodes[a], nodes[b], 'hsl(206 21% ' + lightness + '%)', roadWidth)
    if (closed) {
      ctx.setLineDash([2, 6])
      const mid = { x: (nodes[a].x + nodes[b].x) / 2, y: (nodes[a].y + nodes[b].y) / 2 }
      line(ctx, nodes[a], nodes[b], '#dae9eeaa', 1.4)
      ctx.setLineDash([])
      label(ctx, '×', mid.x, mid.y + 4, '#eff4f6', 13)
    } else if (time - plowedAt < 7) {
      line(ctx, nodes[a], nodes[b], '#13222e', roadWidth - 3)
      line(ctx, nodes[a], nodes[b], '#9cdfd590', 1.3)
    } else if (main) {
      ctx.setLineDash([5, 7])
      line(ctx, nodes[a], nodes[b], '#9caebd7a', 1)
      ctx.setLineDash([])
    }
  })

  drawHomes(ctx, world, temperatures, heat)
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
    if (road) line(ctx, a, { x, y }, '#182836', road.main ? 7 : 5)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x))
    ctx.fillStyle = '#f0c382'
    ctx.fillRect(-6, -3, 11, 6)
    ctx.fillStyle = '#112b3a'
    ctx.fillRect(0, -2, 3, 4)
    ctx.fillStyle = '#bde4e7'
    ctx.fillRect(5, -5, 2, 10)
    ctx.restore()
  })

  if (reduced) return
  const { snowfall, wind } = weatherAt(world.time, params)
  for (let n = 0; n < 29 + snowfall * 10; n++) {
    const drift = (21 + wind * 1.4) * (0.6 + hash(n + 318))
    const x = (hash(n + 174) * W + weatherTime * drift) % W
    const y = (hash(n + 717) * H + weatherTime * (14 + hash(n + 8) * 23)) % H
    line(ctx, { x, y }, { x: x + 2 + wind / 13, y: y + 2.1 },
      'rgba(219,239,252,' + (0.09 + hash(n + 278) * 0.27) + ')', n % 11 === 0 ? 1.7 : 0.85)
  }
}

export function MapView({ world, params, playing, speed }: {
  world: WorldState; params: Params; playing: boolean; speed: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawState = useRef({ world, params, playing, speed })
  const [available, setAvailable] = useState(true)

  useEffect(() => {
    drawState.current = { world, params, playing, speed }
  }, [world, params, playing, speed])

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      setAvailable(false)
      return
    }
    const terrain = drawTerrain()
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const temperatures = drawState.current.world.homes.map((home) => home.temperature)
    const heat = drawState.current.world.homes.map((home) => Number(home.power !== 'off'))
    let request = 0
    let previousFrame = 0
    let lastWorld = drawState.current.world
    let lastTick = 0
    let weatherTime = 0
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
      if (reset) weatherTime = 0
      if (current.playing) weatherTime += elapsed * current.speed
      current.world.homes.forEach((home, index) => {
        const blend = reset || reduced || !current.playing ? 1 : 1 - Math.exp(-elapsed * 10)
        temperatures[index] += (home.temperature - temperatures[index]) * blend
        heat[index] += (Number(home.power !== 'off') - heat[index]) * blend
      })

      const time = current.world.time + (current.playing ? Math.min(FIXED_DT, (now - lastTick) / 1000 * current.speed) : 0)
      ctx!.setTransform(width / W, 0, 0, height / H, 0, 0)
      drawTown(ctx!, current.world, current.params, time, weatherTime, terrain, temperatures, heat, reduced)
    }
    request = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(request)
  }, [])

  return (
    <div className="map-stage">
      <canvas ref={ref} aria-label="Town map with 18 residential blocks, three substations, two shelters and the public works depot" role="img" />
      {!available && <p className="canvas-message">This browser cannot draw the street map. Dispatch controls and readings are still available.</p>}
    </div>
  )
}
