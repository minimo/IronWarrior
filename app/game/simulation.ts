import { Vector3 } from 'three'
import { StreetNavigation } from './navigation'
import { STAGES, type Stage } from './stages'
import { MAX_HP, applyDamage, moveWithCollisions, resultFor, segmentBox, surfaceHeight, type Phase } from './rules'
import type { Controls } from './input'
export interface Fighter { position: Vector3; velocity: Vector3; hp: number; energy: number; yaw: number; fireCooldown: number; missileCooldown: number; boosting: boolean; grounded: boolean }
export interface Projectile { id: number; position: Vector3; velocity: Vector3; owner: 'player' | 'enemy'; missile: boolean; ttl: number; damage: number; age: number }
export interface CombatEvent { type: 'shot' | 'impact' | 'damage' | 'end'; position: Vector3; owner?: 'player' | 'enemy'; missile?: boolean }
const fighter = (z: number, yaw: number): Fighter => ({ position: new Vector3(0, 0, z), velocity: new Vector3(), hp: MAX_HP, energy: 100, yaw, fireCooldown: 0, missileCooldown: 0, boosting: false, grounded: true })
export class Simulation {
  private navigation?: StreetNavigation
  private route: Vector3[] = []
  private routeTime = 0
  constructor(public stage: Stage = STAGES.industrial) { this.player = fighter(stage.spawn, Math.PI); this.enemy = fighter(-stage.spawn, 0); if (stage.id === 'city') this.navigation = new StreetNavigation(stage) }
  phase: Phase = 'hangar'
  player = fighter(39, Math.PI)
  enemy = fighter(-39, 0)
  projectiles: Projectile[] = []
  events: CombatEvent[] = []
  elapsed = 0; countdown = 3; locked = true; yaw = 0; pitch = .15
  shots = 0; hits = 0; damageDealt = 0
  difficulty: 'normal' | 'hard' = 'normal'
  private nextId = 1
  start() { this.route = []; this.routeTime = 0; this.player = fighter(this.stage.spawn, Math.PI); this.enemy = fighter(-this.stage.spawn, 0); this.projectiles = []; this.events = []; this.elapsed = 0; this.countdown = 3; this.phase = 'countdown'; this.locked = true; this.yaw = 0; this.pitch = .15; this.shots = this.hits = this.damageDealt = 0 }
  pause() { if (this.phase === 'battle') this.phase = 'paused'; else if (this.phase === 'paused') this.phase = 'battle' }
  step(dt: number, input: Controls) {
    this.events = []
    if (this.phase === 'countdown') { this.countdown -= dt; if (this.countdown <= 0) this.phase = 'battle'; return }
    if (this.phase !== 'battle') return
    this.elapsed += dt
    if (input.lock) this.locked = !this.locked
    this.yaw -= input.lookX * dt * 2.2; this.pitch = Math.max(-.45, Math.min(.95, this.pitch + input.lookY * dt * 1.5))
    const toEnemy = this.enemy.position.clone().sub(this.player.position)
    if (this.locked) this.yaw = Math.atan2(-toEnemy.x, -toEnemy.z)
    const forward = new Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), right = new Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
    const movement = forward.multiplyScalar(input.z).addScaledVector(right, input.x)
    if (movement.lengthSq() > 1) movement.normalize()
    this.move(this.player, movement, input.boost, input.jump, dt)
    const desiredYaw = this.locked ? Math.atan2(toEnemy.x, toEnemy.z) : Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw))
    this.player.yaw = desiredYaw
    this.cooldowns(this.player, dt); this.cooldowns(this.enemy, dt)
    if (input.fire) this.fire('player', false)
    if (input.missile) this.fire('player', true)
    this.ai(dt)
    this.updateProjectiles(dt)
    const result = resultFor(this.player.hp, this.enemy.hp)
    if (result) { this.phase = result; this.events.push({ type: 'end', position: (this.player.hp <= 0 ? this.player : this.enemy).position.clone().add(new Vector3(0, 2.5, 0)) }); this.projectiles = []; this.player.boosting = this.enemy.boosting = false }
  }
  private cooldowns(f: Fighter, dt: number) { f.fireCooldown = Math.max(0, f.fireCooldown - dt); f.missileCooldown = Math.max(0, f.missileCooldown - dt) }
  private move(f: Fighter, direction: Vector3, boost: boolean, jump: boolean, dt: number) {
    f.boosting = boost && f.energy > 2 && direction.lengthSq() > .01
    const lift = jump && f.energy > 2 && f.position.y < 17
    f.energy = Math.max(0, Math.min(100, f.energy + (f.boosting || lift ? -(f.boosting ? 26 : 0) - (lift ? 17 : 0) : 20) * dt))
    const speed = f.boosting ? 31 : 12
    f.velocity.x = direction.x * speed; f.velocity.z = direction.z * speed
    if (lift) f.velocity.y = Math.min(10, f.velocity.y + 42 * dt)
    else f.velocity.y -= 26 * dt
    moveWithCollisions(f.position, f.velocity.x * dt, f.velocity.z * dt, this.stage.obstacles, 1.35, this.stage.limit)
    const previousY = f.position.y
    f.position.y += f.velocity.y * dt
    const floor = surfaceHeight(f.position.x, f.position.z, this.stage.obstacles)
    f.grounded = f.position.y <= floor && previousY >= floor - .01
    if (f.grounded) { f.position.y = floor; f.velocity.y = 0 }
    f.position.y = Math.max(0, f.position.y)
  }
  private ai(dt: number) {
    const toPlayer = this.player.position.clone().sub(this.enemy.position); toPlayer.y = 0
    const distance = toPlayer.length(), forward = toPlayer.clone().normalize()
    this.enemy.yaw = Math.atan2(toPlayer.x, toPlayer.z)
    const strafe = Math.sin(this.elapsed * .55) > 0 ? 1 : -1
    const direction = new Vector3(forward.z, 0, -forward.x).multiplyScalar(strafe * .85)
    direction.addScaledVector(forward, distance > 36 ? .9 : distance < 19 ? -.95 : .1)
    direction.normalize()
    const test = this.enemy.position.clone().addScaledVector(direction, 5)
    const obstruction = this.stage.obstacles.some(o => test.x > o.minX - 2 && test.x < o.maxX + 2 && test.z > o.minZ - 2 && test.z < o.maxZ + 2)
    if (obstruction) { direction.set(-forward.z * strafe, 0, forward.x * strafe).addScaledVector(forward, .35).normalize() }
    if (this.navigation) {
      this.routeTime -= dt
      const from = new Vector3(this.enemy.position.x, 0, this.enemy.position.z)
      const target = new Vector3(this.player.position.x, 0, this.player.position.z)
      if (!this.navigation.clear(from, target)) {
        if (this.routeTime <= 0) { this.route = this.navigation.route(from, target); this.routeTime = .8 }
        while (this.route.length && from.distanceTo(this.route[0]!) < 1.2) this.route.shift()
        if (this.route.length) direction.copy(this.route[0]!).sub(from).normalize()
      } else if (obstruction || distance > 60) direction.copy(forward)
    }
    const burst = Math.sin(this.elapsed * 1.6) > .8 || obstruction
    this.move(this.enemy, direction, burst, obstruction || (Math.sin(this.elapsed * .63) > .9 && distance < 48), dt)
    const from = this.enemy.position.clone().add(new Vector3(0, 3, 0)), to = this.player.position.clone().add(new Vector3(0, 2.7, 0))
    const clear = !this.stage.obstacles.some(o => segmentBox(from, to, o) !== null)
    if (clear && distance < 100) {
      if (Math.sin(this.elapsed * 1.8) > -.5) this.fire('enemy', false)
      if (this.elapsed > 4) this.fire('enemy', true)
    }
  }
  fire(owner: 'player' | 'enemy', missile: boolean) {
    if (this.phase !== 'battle') return
    const f = this[owner], target = this[owner === 'player' ? 'enemy' : 'player']
    if (missile ? f.missileCooldown > 0 : f.fireCooldown > 0) return
    if (missile) f.missileCooldown = owner === 'player' ? 4.5 : this.difficulty === 'hard' ? 5 : 7
    else f.fireCooldown = owner === 'player' ? .13 : this.difficulty === 'hard' ? .18 : .28
    const origin = f.position.clone().add(new Vector3(0, missile ? 4.6 : 2.7, 0))
    const targetPos = target.position.clone().add(new Vector3(0, 2.7, 0))
    if (owner === 'enemy') {
      targetPos.addScaledVector(target.velocity, Math.min(.35, origin.distanceTo(targetPos) / 135) * (this.difficulty === 'hard' ? .8 : .35))
      targetPos.x += Math.sin(this.elapsed * 17) * (this.difficulty === 'hard' ? .5 : 1.7)
    }
    let direction = targetPos.sub(origin).normalize()
    if (owner === 'player' && !this.locked) direction = new Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), -Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch))
    origin.addScaledVector(direction, 2.5)
    if (missile) direction.y += .3
    this.projectiles.push({ id: this.nextId++, position: origin, velocity: direction.normalize().multiplyScalar(missile ? 38 : 140), owner, missile, ttl: missile ? 5 : 1.4, damage: missile ? (owner === 'player' ? 850 : 650) : (owner === 'player' ? 230 : 170), age: 0 })
    if (owner === 'player') this.shots++
    this.events.push({ type: 'shot', owner, missile, position: origin.clone() })
  }
  private updateProjectiles(dt: number) {
    this.projectiles = this.projectiles.filter(p => {
      p.ttl -= dt; p.age += dt
      if (p.ttl <= 0) return false
      const target = this[p.owner === 'player' ? 'enemy' : 'player']
      const center = target.position.clone().add(new Vector3(0, 2.6, 0))
      if (p.missile && p.age > .15 && (p.owner === 'enemy' || this.locked)) {
        const desired = center.clone().sub(p.position).normalize().multiplyScalar(48)
        p.velocity.lerp(desired, 1 - Math.exp(-2 * dt))
      }
      const end = p.position.clone().addScaledVector(p.velocity, dt)
      let wallT = 2
      for (const o of this.stage.obstacles) { const t = segmentBox(p.position, end, o); if (t !== null) wallT = Math.min(wallT, t) }
      if (end.y < 0) wallT = Math.min(wallT, p.position.y / (p.position.y - end.y))
      // Swept sphere intersection, compared against the nearest wall along the same segment.
      const delta = end.clone().sub(p.position), offset = p.position.clone().sub(center), radius = p.missile ? 2 : 1.8
      const a = delta.lengthSq(), b = 2 * offset.dot(delta), c = offset.lengthSq() - radius * radius
      const disc = b * b - 4 * a * c
      const targetT = c <= 0 ? 0 : disc >= 0 && a > 0 ? (-b - Math.sqrt(disc)) / (2 * a) : 2
      if (targetT >= 0 && targetT <= 1 && targetT <= wallT) {
        const before = target.hp; target.hp = applyDamage(target.hp, p.damage)
        if (p.owner === 'player') { this.hits++; this.damageDealt += before - target.hp }
        this.events.push({ type: 'damage', position: p.position.clone().lerp(end, targetT), owner: p.owner, missile: p.missile })
        return false
      }
      if (wallT <= 1) { this.events.push({ type: 'impact', position: p.position.clone().lerp(end, wallT), missile: p.missile }); return false }
      p.position.copy(end)
      return Math.abs(end.x) < this.stage.limit + 6 && Math.abs(end.z) < this.stage.limit + 6
    })
  }
}
