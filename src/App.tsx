import { useEffect, useReducer, useState } from 'react'
import { MapView } from './MapView'
import { formatTime } from './formatTime'
import { type Sample, TrendChart } from './TrendChart'
import { FIXED_DT, presets, type Response, weatherAt } from './sim/presets'
import { population, shelters } from './sim/town'
import { GENERATORS, initialWorld, metrics, step, type WorldState } from './sim/world'

interface Run {
  preset: number
  world: WorldState
  history: Sample[]
  playing: boolean
  speed: 1 | 2
  epoch: number
}

type Command =
  | { type: 'advance'; ticks: number; epoch: number }
  | { type: 'preset'; index: number }
  | { type: 'reset' }
  | { type: 'play' }
  | { type: 'speed'; speed: Run['speed'] }
  | { type: 'dispatch'; response: Partial<Response>; message: string }

function sample(world: WorldState): Sample {
  const { warm, crises } = metrics(world)
  return { time: world.time, warm, crises }
}

function setup(preset: number, playing = false, speed: Run['speed'] = 1, epoch = 0): Run {
  const { params, response } = presets[preset]
  const world = initialWorld(params, response)
  return { preset, world, history: [sample(world)], playing, speed, epoch }
}

function control(run: Run, command: Command): Run {
  switch (command.type) {
    case 'preset': return setup(command.index, true, run.speed, run.epoch + 1)
    case 'reset': return setup(run.preset, false, run.speed, run.epoch + 1)
    case 'play': return { ...run, playing: !run.playing, epoch: run.epoch + 1 }
    case 'speed': return { ...run, speed: command.speed, epoch: run.epoch + 1 }
    case 'dispatch':
      return {
        ...run,
        world: {
          ...run.world,
          response: { ...run.world.response, ...command.response },
          event: { time: run.world.time, text: command.message, severity: 'info' },
        },
      }
    case 'advance': {
      if (!run.playing || command.epoch !== run.epoch) return run
      let { world, history } = run
      for (let tick = 0; tick < command.ticks; tick++) {
        world = step(world, presets[run.preset].params, FIXED_DT)
        if (world.time % 1 === 0) history = [...history.slice(-90), sample(world)]
      }
      return { ...run, world, history }
    }
  }
}

const number = new Intl.NumberFormat('en-US')
const percent = (value: number) => Math.round(value) + '%'
const guideKey = 'blizzard-blackout:guide-seen'

function isFirstVisit() {
  try {
    return localStorage.getItem(guideKey) === null
  } catch {
    return true
  }
}

function App() {
  const [run, dispatch] = useReducer(control, 0, setup)
  const [showGuide, setShowGuide] = useState(isFirstVisit)
  const { world, playing, speed, epoch, history } = run
  const preset = presets[run.preset]
  const data = metrics(world)
  const weather = weatherAt(world.time, preset.params)

  useEffect(() => {
    try {
      localStorage.setItem(guideKey, '1')
    } catch {
      // The guide can still be dismissed when browser storage is unavailable.
    }
  }, [])

  useEffect(() => {
    if (!playing) return
    let request = 0
    let previous = performance.now()
    let accumulator = 0
    function frame(now: number) {
      accumulator += Math.min((now - previous) / 1000, 0.25) * speed
      previous = now
      const ticks = Math.floor(accumulator / FIXED_DT)
      if (ticks > 0) {
        accumulator -= ticks * FIXED_DT
        dispatch({ type: 'advance', ticks, epoch })
      }
      request = requestAnimationFrame(frame)
    }
    request = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(request)
  }, [playing, speed, epoch])

  function send(response: Partial<Response>, message: string) {
    dispatch({ type: 'dispatch', response, message })
  }

  return (
    <main className="shell">
      <header className="masthead flex flex-wrap items-center justify-between gap-5">
        <div className="identity flex items-center gap-4">
          <img src={import.meta.env.BASE_URL + 'flake.svg'} alt="" width="48" height="48" />
          <div>
            <h1>Blizzard Blackout</h1>
            <p>Winter emergency simulator</p>
          </div>
        </div>
        <div className="transport flex flex-wrap items-center gap-2" aria-label="Simulation controls">
          <div className="clock"><span>Sim time</span><output aria-label="Simulation time">{formatTime(world.time)}</output></div>
          <button type="button" className="play-button" onClick={() => dispatch({ type: 'play' })}>
            <span aria-hidden="true">{playing ? 'Ⅱ' : '▶'}</span> {playing ? 'Pause' : 'Play'}
          </button>
          <div className="segmented" role="group" aria-label="Simulation speed">
            {([1, 2] as const).map((value) => (
              <button key={value} type="button" aria-pressed={speed === value}
                onClick={() => dispatch({ type: 'speed', speed: value })}>{value}×</button>
            ))}
          </div>
          <button type="button" className="reset" onClick={() => dispatch({ type: 'reset' })}>Reset</button>
        </div>
      </header>

      {showGuide && (
        <aside className="quick-start" aria-label="Quick start">
          <ol>
            <li>Choose a storm</li>
            <li>Dispatch crews or open shelters</li>
            <li>Watch the storm timeline</li>
          </ol>
          <button type="button" aria-label="Dismiss quick start" onClick={() => setShowGuide(false)}>×</button>
        </aside>
      )}

      <section className="scenario-strip" aria-labelledby="scenario-title">
        <div className="scenario-intro">
          <h2 id="scenario-title">Choose a storm</h2>
          <p>Keep 80% of residents safe</p>
        </div>
        <div className="scenarios" role="group" aria-label="Storm presets">
          {presets.map(({ name, label }, index) => (
            <button key={name} type="button" className={'scenario scenario-' + index} aria-pressed={index === run.preset}
              onClick={() => dispatch({ type: 'preset', index })}>
              <i aria-hidden="true" />
              <span><strong>{name}</strong><small>{label}</small></span>
            </button>
          ))}
        </div>
      </section>

      <section className="readings" aria-label="Town status">
        <div className="reading warm-reading"><span className="reading-symbol" aria-hidden="true">⌂</span><div>
          <h2>Warm homes</h2><output aria-label="Warm homes">{percent(data.warm)}</output>
        </div></div>
        <div className="reading"><span className="reading-symbol" aria-hidden="true">⇥</span><div>
          <h2>Evacuated</h2><output aria-label="Evacuated residents">{number.format(data.evacuated)} <small>people</small></output>
        </div></div>
        <div className="reading cold-reading"><span className="reading-symbol" aria-hidden="true">✚</span><div>
          <h2>Hypothermia cases</h2><output aria-label="Hypothermia cases">{number.format(data.crises)}</output>
        </div></div>
        <div className="reading"><span className="reading-symbol" aria-hidden="true">↔</span><div>
          <h2>Open roads</h2><output aria-label="Open roads">{percent(data.open)}</output>
        </div></div>
      </section>

      <div className="operations">
        <section className="panel map-panel" aria-labelledby="map-title">
          <div className="panel-heading map-heading flex flex-wrap items-center justify-between gap-3">
            <h2 id="map-title">Town operations map</h2>
            <div className="weather" aria-label="Current weather">
              <span aria-label="Outside temperature">{Math.round(weather.temperature)}°C</span>
              <span><b aria-hidden="true">❄</b> {weather.snowfall.toFixed(1)} cm/h</span>
              <span><b aria-hidden="true">↗</b> {Math.round(weather.wind)} km/h</span>
            </div>
          </div>
          <MapView world={world} weather={weather} playing={playing} speed={speed} />
          <div className="map-key flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Map legend">
            <span><i className="key-square warm" /> Heated block</span>
            <span><i className="key-square cold" /> Cooling block</span>
            <span><i className="key-road" /> Closed road</span>
            <span><i className="key-line" /> Failed line</span>
            <span><i className="key-shelter">+</i> Shelter</span>
          </div>
          <div className={'ticker ' + world.event.severity} aria-live="polite" aria-atomic="true" title={world.event.text}>
            <span className="ticker-mark" aria-hidden="true">◆</span>
            <time>{formatTime(world.event.time)}</time>
            <span className="ticker-message">{world.event.text}</span>
          </div>
        </section>

        <aside className="panel dispatch" aria-labelledby="dispatch-title">
          <div className="panel-heading"><h2 id="dispatch-title">Dispatch</h2></div>
          <p className="scenario-description">{preset.description}</p>
          <div className="dispatch-controls">
            <section className="dispatch-unit" aria-labelledby="plow-title">
              <div className="unit-head">
                <span className="unit-icon" aria-hidden="true">▰</span>
                <div><h3 id="plow-title">Snowplows</h3><p>Clear streets for crews and evacuees.</p></div>
              </div>
              <div className="lever-grid" role="group" aria-label="Snowplow priority">
                <button type="button" aria-pressed={world.response.plows === 'main'}
                  onClick={() => send({ plows: 'main' }, 'Snowplows dispatched to main roads.')}>Main roads</button>
                <button type="button" aria-pressed={world.response.plows === 'residential'}
                  onClick={() => send({ plows: 'residential' }, 'Snowplows dispatched to residential streets.')}>Residential</button>
                <button type="button" aria-pressed={world.response.plows === 'off'}
                  onClick={() => send({ plows: 'off' }, 'Snowplows will stop after clearing their current street.')}>Off</button>
              </div>
            </section>

            <section className="dispatch-unit" aria-labelledby="shelter-title">
              <div className="unit-head">
                <span className="unit-icon" aria-hidden="true">✚</span>
                <div><h3 id="shelter-title">Emergency shelters</h3><p>{data.evacuated} / {shelters.reduce((total, { capacity }) => total + capacity, 0)} places occupied</p></div>
              </div>
              <button type="button" className="shelter-button" aria-pressed={world.response.shelters}
                onClick={() => send({ shelters: !world.response.shelters }, world.response.shelters
                  ? 'Shelters stopped admitting evacuees. Residents already inside can stay.'
                  : 'Both shelters opened. Residents need a passable route and a heated shelter.')}>
                {world.response.shelters ? 'Close shelters' : 'Open both shelters'}
                <span className="switch" aria-hidden="true" />
              </button>
            </section>

            <section className="dispatch-unit" aria-labelledby="generator-title">
              <div className="unit-head">
                <span className="unit-icon" aria-hidden="true">ϟ</span>
                <div><h3 id="generator-title">Mobile generators</h3><p>{world.generatorSites.length} / {GENERATORS} deployed</p></div>
              </div>
              <div className="lever-grid" role="group" aria-label="Generator allocation">
                <button type="button" aria-pressed={world.response.generators === 'districts'}
                  onClick={() => send({ generators: 'districts' }, 'Generators assigned to reachable homes and occupied or open shelters.')}>Districts</button>
                <button type="button" title="Reserve two units for shelters" aria-pressed={world.response.generators === 'shelters'}
                  onClick={() => send({ generators: 'shelters' }, 'Two generators reserved for shelter backup.')}>Shelters first</button>
                <button type="button" aria-pressed={world.response.generators === 'off'}
                  onClick={() => send({ generators: 'off' }, 'Generator crews stood down.')}>Off</button>
              </div>
            </section>
          </div>

          <div className="safety">
            <div className="flex items-baseline justify-between gap-3">
              <h3>Residents safe</h3>
              <output aria-label="Residents safe">{percent(data.safety)}</output>
            </div>
            <meter min={0} max={100} low={60} high={80} optimum={100} value={data.safety} aria-label="Share of residents safe" />
            <p>People in warm homes or heated shelters out of {population} residents.</p>
          </div>
        </aside>

        <TrendChart samples={history} current={sample(world)} />
      </div>
    </main>
  )
}

export default App
