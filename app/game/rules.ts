import { ARENA_LIMIT, type Obstacle } from './arena'
export const MAX_HP = 10000
export type Phase = 'hangar' | 'countdown' | 'battle' | 'paused' | 'victory' | 'defeat' | 'draw'
export const isTerminal = (phase: Phase) => phase === 'victory' || phase === 'defeat' || phase === 'draw'
export function resultFor(playerHp: number, enemyHp: number): Phase | null {
  if (playerHp <= 0 && enemyHp <= 0) return 'draw'
  if (playerHp <= 0) return 'defeat'
  if (enemyHp <= 0) return 'victory'
  return null
}
export function applyDamage(hp: number, damage: number) { return Math.max(0, hp - Math.max(0, damage)) }
export function deadzone(value: number, threshold = .16) { return Math.abs(value) <= threshold ? 0 : Math.sign(value) * (Math.min(1, Math.abs(value)) - threshold) / (1 - threshold) }
export function moveWithCollisions(position: { x: number; y: number; z: number }, dx: number, dz: number, obstacles: Obstacle[], radius = 1.35) {
  let x = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, position.x + dx))
  let z = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, position.z + dz))
  for (const o of obstacles) {
    if (position.y >= o.height) continue
    if (x > o.minX - radius && x < o.maxX + radius && position.z > o.minZ - radius && position.z < o.maxZ + radius) x = dx > 0 ? o.minX - radius : dx < 0 ? o.maxX + radius : position.x
    if (x > o.minX - radius && x < o.maxX + radius && z > o.minZ - radius && z < o.maxZ + radius) z = dz > 0 ? o.minZ - radius : dz < 0 ? o.maxZ + radius : position.z
  }
  position.x = x; position.z = z
}
export function surfaceHeight(x: number, z: number, obstacles: Obstacle[]) {
  return obstacles.reduce((height, o) => x > o.minX - 1.3 && x < o.maxX + 1.3 && z > o.minZ - 1.3 && z < o.maxZ + 1.3 ? Math.max(height, o.height) : height, 0)
}
// Slab intersection catches fast projectiles crossing thin cover in one simulation step.
export function segmentBox(start: { x: number; y: number; z: number }, end: { x: number; y: number; z: number }, box: Obstacle): number | null {
  let near = 0, far = 1
  for (const [axis, min, max] of [['x', box.minX, box.maxX], ['y', 0, box.height], ['z', box.minZ, box.maxZ]] as const) {
    const delta = end[axis] - start[axis]
    if (Math.abs(delta) < 1e-8) { if (start[axis] < min || start[axis] > max) return null; continue }
    let a = (min - start[axis]) / delta, b = (max - start[axis]) / delta
    if (a > b) [a, b] = [b, a]
    near = Math.max(near, a); far = Math.min(far, b)
    if (near > far) return null
  }
  return near
}
