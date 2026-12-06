export const FIXED_DT = 0.25

export interface Response {
  plows: 'off' | 'main' | 'residential'
  shelters: boolean
  generators: 'off' | 'districts' | 'shelters'
}

export const STEADY = { seed: 1281, severe: false }
export const WHITEOUT = { seed: 8491, severe: true }
export type Params = typeof STEADY

export const presets = [
  {
    name: 'Steady Snowfall', label: 'Routine patrol',
    description: 'A mild storm with one crew on the main roads.',
    params: STEADY,
    response: { plows: 'main', shelters: false, generators: 'off' },
  },
  {
    name: 'Whiteout Cascade', label: 'No initial response',
    description: 'A severe storm. Deploy a response before roads close.',
    params: WHITEOUT,
    response: { plows: 'off', shelters: false, generators: 'off' },
  },
  {
    name: 'Coordinated Response', label: 'Response at start',
    description: 'The same whiteout with crews and shelters ready.',
    params: WHITEOUT,
    response: { plows: 'main', shelters: true, generators: 'districts' },
  },
] as const satisfies ReadonlyArray<{
  name: string
  label: string
  description: string
  params: Params
  response: Response
}>

export function weatherAt(time: number, params: Params) {
  if (!params.severe) {
    return { snowfall: 2.2 + 0.45 * Math.sin(time / 16), wind: 16 + 4 * Math.sin(time / 9), temperature: -5 }
  }
  const front = Math.min(1, time / 18)
  return {
    snowfall: 4.8 + 4.5 * front + 1.05 * Math.sin(time / 13),
    wind: 32 + 43 * front + 6 * Math.sin(time / 5),
    temperature: -18 - front * 2 - 0.8 * Math.sin(time / 22),
  }
}
