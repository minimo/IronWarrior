import { Vector3 } from 'three'
import { segmentBox } from './rules'
import type { Stage } from './stages'

// Visibility graph around building corners, built once per simulation.
export class StreetNavigation {
  private nodes: Vector3[] = []
  private edges: { to: number; cost: number }[][] = []
  private walls
  constructor(stage: Stage) {
    this.walls = stage.obstacles.map(o => ({ ...o, minX: o.minX - 2, maxX: o.maxX + 2, minZ: o.minZ - 2, maxZ: o.maxZ + 2 }))
    for (const o of this.walls) for (const x of [o.minX - .2, o.maxX + .2]) for (const z of [o.minZ - .2, o.maxZ + .2]) {
      if (Math.abs(x) < stage.limit && Math.abs(z) < stage.limit) this.nodes.push(new Vector3(x, 0, z))
    }
    this.edges = this.nodes.map(() => [])
    for (let i = 0; i < this.nodes.length; i++) for (let j = i + 1; j < this.nodes.length; j++) {
      if (!this.clear(this.nodes[i]!, this.nodes[j]!)) continue
      const cost = this.nodes[i]!.distanceTo(this.nodes[j]!)
      this.edges[i]!.push({ to: j, cost }); this.edges[j]!.push({ to: i, cost })
    }
  }
  clear(from: Vector3, to: Vector3) { return !this.walls.some(o => segmentBox(from, to, o) !== null) }
  route(from: Vector3, target: Vector3): Vector3[] {
    const start = new Vector3(from.x, 0, from.z), end = new Vector3(target.x, 0, target.z)
    if (this.clear(start, end)) return [end]
    const distances = this.nodes.map(n => this.clear(start, n) ? start.distanceTo(n) : Infinity)
    const previous = this.nodes.map(() => -1), visited = new Set<number>()
    let best = -1, bestCost = Infinity
    for (let step = 0; step < this.nodes.length; step++) {
      let index = -1
      for (let i = 0; i < distances.length; i++) if (!visited.has(i) && (index < 0 || distances[i]! < distances[index]!)) index = i
      if (index < 0 || distances[index]! >= bestCost || !Number.isFinite(distances[index])) break
      visited.add(index)
      const node = this.nodes[index]!
      if (this.clear(node, end)) {
        const cost = distances[index]! + node.distanceTo(end)
        if (cost < bestCost) { bestCost = cost; best = index }
      }
      for (const edge of this.edges[index]!) {
        const cost = distances[index]! + edge.cost
        if (cost < distances[edge.to]!) { distances[edge.to] = cost; previous[edge.to] = index }
      }
    }
    if (best < 0) return []
    const route = [end]
    for (let i = best; i >= 0; i = previous[i]!) route.unshift(this.nodes[i]!.clone())
    return route
  }
}
