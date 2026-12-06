import { nodes, roads } from './town'

export const CLOSURE = 72

export function routesFrom(start: number, snow: number[]) {
  const distances = nodes.map(() => Infinity)
  const previous = nodes.map(() => -1)
  const unvisited = new Set(nodes.map((_, index) => index))
  distances[start] = 0

  while (unvisited.size > 0) {
    let node = -1
    for (const candidate of unvisited) {
      if (distances[candidate] < (node < 0 ? Infinity : distances[node])) node = candidate
    }
    if (node < 0) break
    unvisited.delete(node)

    roads.forEach(({ a, b, length }, edge) => {
      if (snow[edge] >= CLOSURE || (a !== node && b !== node)) return
      const neighbor = a === node ? b : a
      if (!unvisited.has(neighbor)) return
      const distance = distances[node] + length / (1 - snow[edge] / 110)
      if (distance >= distances[neighbor]) return
      distances[neighbor] = distance
      previous[neighbor] = edge
    })
  }

  return {
    distances,
    firstEdge(target: number) {
      if (target === start || previous[target] < 0) return -1
      let edge = previous[target]
      let from = roads[edge].a === target ? roads[edge].b : roads[edge].a
      while (from !== start) {
        edge = previous[from]
        from = roads[edge].a === from ? roads[edge].b : roads[edge].a
      }
      return edge
    },
  }
}
