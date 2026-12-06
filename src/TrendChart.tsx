import { useEffect, useRef } from 'react'
import { formatTime } from './formatTime'

export interface Sample {
  time: number
  warm: number
  crises: number
}

export function TrendChart({ samples, current }: { samples: Sample[]; current: Sample }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const context = canvas.getContext('2d')
    if (!context) return
    const ctx = context
    const points = samples[samples.length - 1].time === current.time ? samples : [...samples, current]

    function draw() {
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (width < 100 || height < 80) return
      const dpr = Math.min(devicePixelRatio, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const left = 43
      const top = 13
      const right = width - 34
      const bottom = height - 28
      const end = Math.max(90, Math.ceil(current.time / 30) * 30)
      const start = end - 90
      const visible = points.filter((point) => point.time >= start)
      const maxCrises = Math.max(50, Math.ceil(Math.max(...visible.map(({ crises }) => crises), 0) / 50) * 50)
      const x = (time: number) => left + (time - start) / 90 * (right - left)
      const y = (fraction: number) => bottom - fraction * (bottom - top)
      ctx.font = '11px ui-monospace, monospace'
      ctx.textBaseline = 'middle'
      for (let tick = 0; tick <= 4; tick++) {
        const fraction = tick / 4
        const hy = y(fraction)
        ctx.beginPath()
        ctx.moveTo(left, hy)
        ctx.lineTo(right, hy)
        ctx.strokeStyle = '#95adbd2c'
        ctx.stroke()
        ctx.fillStyle = '#cab291'
        ctx.textAlign = 'right'
        ctx.fillText(tick * 25 + '%', left - 8, hy)
        ctx.fillStyle = '#a7c9e0'
        ctx.textAlign = 'left'
        ctx.fillText(String(Math.round(maxCrises * fraction)), right + 7, hy)
      }

      ctx.textAlign = 'center'
      ctx.fillStyle = '#94a8bc'
      for (let tick = start; tick <= end; tick += 30) ctx.fillText(formatTime(tick), x(tick), bottom + 17)

      const warmFill = ctx.createLinearGradient(0, top, 0, bottom)
      warmFill.addColorStop(0, '#f1b4712d')
      warmFill.addColorStop(1, '#f1b47100')
      if (visible.length > 1) {
        ctx.beginPath()
        ctx.moveTo(x(visible[0].time), bottom)
        visible.forEach((point) => ctx.lineTo(x(point.time), y(point.warm / 100)))
        ctx.lineTo(x(visible[visible.length - 1].time), bottom)
        ctx.fillStyle = warmFill
        ctx.fill()
      }

      for (const [key, max, color] of [['warm', 100, '#f5bc7c'], ['crises', maxCrises, '#9bccec']] as const) {
        ctx.beginPath()
        visible.forEach((point, index) => {
          if (index === 0) ctx.moveTo(x(point.time), y(point[key] / max))
          else ctx.lineTo(x(point.time), y(point[key] / max))
        })
        ctx.lineWidth = 2
        ctx.lineJoin = 'round'
        ctx.strokeStyle = color
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(x(current.time), y(current[key] / max), 3, 0, Math.PI * 2)
        ctx.fillStyle = color
        ctx.fill()
      }
    }

    draw()
    const resize = new ResizeObserver(draw)
    resize.observe(canvas)
    return () => resize.disconnect()
  }, [current, samples])

  return (
    <section className="panel chart-panel" aria-labelledby="chart-title">
      <div className="panel-heading flex flex-wrap items-center justify-between gap-3">
        <h2 id="chart-title">Storm timeline</h2>
        <div className="chart-key">
          <span><i className="trace warm" /> Warm homes %</span>
          <span><i className="trace cold" /> Hypothermia cases</span>
        </div>
      </div>
      <canvas ref={ref} role="img" aria-label="Timeline of warm homes and hypothermia cases. Current values are listed in the town status above." />
    </section>
  )
}
