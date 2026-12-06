export interface Point {
  x: number
  y: number
}

export const MAP_WIDTH = 960
export const MAP_HEIGHT = 510

const streetX = [142, 264, 386, 546, 668, 790]
const streetY = [175, 284, 393]

export const stations = [
  { name: 'North Substation', x: 205, y: 48 },
  { name: 'Cedar Substation', x: 466, y: 48 },
  { name: 'East Substation', x: 725, y: 48 },
]

export const blocks = streetY.flatMap((y, row) =>
  streetX.map((x, col) => {
    const households = 12 + ((row * 7 + col * 3) % 8)
    return {
      x, y, households, population: households * 2 + 6 + (col % 3) * 3,
      station: Math.floor(col / 2),
      name: ['Birch', 'Main', 'Foundry'][row] + ' ' + (col + 1),
    }
  }),
)

export const shelters = [
  { name: 'West Library', x: 239, y: 456, station: 0, capacity: 230 },
  { name: 'East High', x: 693, y: 456, station: 2, capacity: 230 },
]

export const depot = { x: 466, y: 456 }
export const depotNode = blocks.length + shelters.length
export const nodes: Point[] = [...blocks, ...shelters, depot]

function road(a: number, b: number, main: boolean) {
  return { a, b, main, length: Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y) }
}

export const roads = [
  ...streetY.flatMap((_, row) => streetX.slice(1).map((_, col) => {
    const a = row * streetX.length + col
    return road(a, a + 1, row === 1)
  })),
  ...streetY.slice(1).flatMap((_, row) => streetX.map((_, col) => {
    const a = row * streetX.length + col
    return road(a, a + streetX.length, col === 1 || col === 4)
  })),
  road(13, 18, true), road(16, 19, true),
  road(14, 20, true), road(15, 20, true), road(18, 20, true), road(19, 20, true),
]

export const ties = [{ a: 0, b: 1 }, { a: 1, b: 2 }]

export const population = blocks.reduce((total, block) => total + block.population, 0)
export const households = blocks.reduce((total, block) => total + block.households, 0)
