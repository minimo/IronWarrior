import * as T from 'three'
import { createArena } from './arena'
import { createCity } from './city'
import { STAGES, type StageId } from './stages'
import type { Mech } from './mech'
import { GameInput, emptyControls } from './input'
import { Simulation, type Fighter } from './simulation'
import { CombatAudio } from './audio'
import { isTerminal, segmentBox } from './rules'
export interface HudState { phase: string; playerHp: number; enemyHp: number; energy: number; missile: number; elapsed: number; countdown: number; locked: boolean; visibleTarget: boolean; targetX: number; targetY: number; distance: number; speed: number; altitude: number; pad: string; mapping: string; fps: number; damage: number; accuracy: number; radarX: number; radarY: number; hit: number; incoming: boolean }
interface Particle { mesh: T.Mesh; velocity: T.Vector3; life: number; max: number }
export class GameEngine {
  sim = new Simulation(STAGES.city)
  private arena = new T.Scene()
  uiBlocked = false
  private lockedBefore = false
  input: GameInput
  audio = new CombatAudio()
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(53, 1, .15, 600)
  renderer: T.WebGLRenderer
  private player: Mech; private enemy: Mech
  private bullets = new Map<number, T.Mesh>()
  private particles: Particle[] = []
  private bulletGeometry = new T.CylinderGeometry(.07, .07, 1.7, 5)
  private missileGeometry = new T.ConeGeometry(.18, 1.3, 6)
  private sparkGeometry = new T.BoxGeometry(.12, .12, .5)
  private bulletMaterials = [new T.MeshBasicMaterial({ color: 0xa8ffff }), new T.MeshBasicMaterial({ color: 0xff7543 })]
  private clock = 0; private accumulator = 0; private raf = 0; private last = 0; private hudTime = 0; private hit = 0; private shake = 0; private frameCount = 0; private fps = 60; private fpsTime = 0; private dead = false
  private resizeObserver: ResizeObserver
  constructor(private host: HTMLElement, private update: (hud: HudState) => void, private onError: (message: string) => void, mechs: [Mech, Mech]) {
    this.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8))
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = T.PCFSoftShadowMap
    this.renderer.toneMapping = T.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.25
    host.appendChild(this.renderer.domElement)
    this.renderer.domElement.setAttribute('aria-label', 'IronWarrior 3Dバトルフィールド')
    this.renderer.domElement.addEventListener('webglcontextlost', this.contextLost)
    document.addEventListener('pointerlockchange', this.pointerLockChange)
    this.buildArena()
    this.player = mechs[0]; this.enemy = mechs[1]
    this.scene.add(this.player.root, this.enemy.root)
    this.input = new GameInput(this.renderer.domElement, () => { if (this.sim.phase === 'battle') this.pause(); else if (this.sim.phase === 'countdown') this.sim.phase = 'hangar' })
    this.resizeObserver = new ResizeObserver(() => this.resize()); this.resizeObserver.observe(host); this.resize()
    this.camera.position.set(12, 7, this.sim.stage.spawn + 14)
    this.raf = requestAnimationFrame(this.frame)
  }
  private pointerLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement
    if (this.lockedBefore && !locked && this.sim.phase === 'battle') this.pause()
    this.lockedBefore = locked
  }
  private contextLost = (event: Event) => { event.preventDefault(); this.pause(); this.onError('3D描画が中断されました。ページを再読み込みしてください。') }
  private resize() { const w = this.host.clientWidth, h = this.host.clientHeight; this.camera.aspect = w / Math.max(1, h); this.camera.updateProjectionMatrix(); this.renderer.setSize(w, h) }
  private buildArena() {
    if (this.sim.stage.id === 'city') createCity(this.arena, this.sim.stage)
    else createArena(this.arena)
    this.scene.background = this.arena.background; this.scene.fog = this.arena.fog
    this.scene.add(this.arena)
  }
  private disposeArena() {
    const geometries = new Set<T.BufferGeometry>(), materials = new Set<T.Material>()
    this.arena.traverse(obj => {
      if (obj instanceof T.Mesh || obj instanceof T.LineSegments) {
        geometries.add(obj.geometry)
        for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) materials.add(mat)
        if (obj instanceof T.InstancedMesh) obj.dispose()
      }
      if (obj instanceof T.DirectionalLight) obj.shadow.dispose()
    })
    geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose())
    this.scene.remove(this.arena); this.arena = new T.Scene()
  }
  selectStage(id: StageId) {
    if (this.sim.phase !== 'hangar' || this.sim.stage.id === id) return
    this.disposeArena()
    const difficulty = this.sim.difficulty
    this.sim = new Simulation(STAGES[id]); this.sim.difficulty = difficulty
    this.buildArena(); this.input.clear()
    this.camera.position.set(12, 7, this.sim.stage.spawn + 14)
    this.emitHud()
  }
  start() { this.sim.start(); this.audio.unlock(); this.input.clear(); (document.activeElement as HTMLElement)?.blur() }
  pause() { this.sim.pause(); if (this.sim.phase === 'paused') document.exitPointerLock?.() }
  hangar() { this.sim.phase = 'hangar'; this.sim.player.position.set(0, 0, this.sim.stage.spawn); this.sim.player.yaw = Math.PI; this.sim.player.hp = 10000; this.sim.enemy.hp = 10000; this.sim.projectiles = []; this.input.clear(); document.exitPointerLock?.() }
  capture() { if (this.sim.phase === 'battle') { this.audio.unlock(); try { const result = this.renderer.domElement.requestPointerLock?.(); if (result) void result.catch(() => {}) } catch { /* Right drag and arrow keys remain available. */ } } }
  private frame = (now: number) => {
    if (this.dead) return
    const dt = this.last ? Math.min(.06, (now - this.last) / 1000) : 1 / 60; this.last = now; this.clock += dt
    const sampled = this.input.read(), mouse = this.input.consumeMouse()
    const controls = this.uiBlocked ? emptyControls() : sampled
    if (controls.pause) { if (this.sim.phase === 'battle' || this.sim.phase === 'paused') this.pause() }
    else if (controls.confirm) { if (this.sim.phase === 'hangar' || isTerminal(this.sim.phase)) this.start(); else if (this.sim.phase === 'paused') this.pause() }
    if (this.sim.phase === 'battle' && !this.uiBlocked) { if (controls.lock) this.sim.locked = !this.sim.locked; if (!this.sim.locked) this.sim.yaw -= mouse.x * .0025; this.sim.pitch = T.MathUtils.clamp(this.sim.pitch + mouse.y * .002, -.45, .95) }
    this.accumulator += dt
    while (this.accumulator >= 1 / 60) {
      this.sim.step(1 / 60, { ...controls, lock: false })
      for (const e of this.sim.events) {
        if (e.type === 'shot') this.audio.play(e.missile ? 'missile' : 'shot', e.owner === 'enemy')
        else {
          this.explode(e.position, e.type === 'end' ? 70 : e.missile ? 22 : 7, e.type === 'end')
          this.audio.play(e.type === 'end' ? 'end' : 'impact', e.owner === 'player')
          if (e.type === 'damage') { if (e.owner === 'enemy') { this.hit = 1; this.shake = .2; this.input.vibrate() } else this.shake = .05 }
          if (e.type === 'end') document.exitPointerLock?.()
        }
      }
      this.accumulator -= 1 / 60
    }
    this.renderMech(this.player, this.sim.player, dt); this.renderMech(this.enemy, this.sim.enemy, dt)
    this.enemy.root.visible = this.sim.phase !== 'hangar'
    if (this.sim.phase === 'hangar') {
      const t = this.clock * .1
      this.camera.position.lerp(new T.Vector3(11 + Math.sin(t) * 3, 6.7, this.sim.stage.spawn + 14 + Math.cos(t) * 2), 1 - Math.exp(-3 * dt))
      this.camera.lookAt(-3.5, 2.7, this.sim.stage.spawn)
      this.player.root.rotation.y = -.48 + Math.sin(this.clock * .18) * .15
    } else this.updateCamera(dt)
    const live = new Set(this.sim.projectiles.map(p => p.id))
    for (const [id, mesh] of this.bullets) if (!live.has(id)) { this.scene.remove(mesh); this.bullets.delete(id) }
    for (const p of this.sim.projectiles) {
      let mesh = this.bullets.get(p.id)
      if (!mesh) { mesh = new T.Mesh(p.missile ? this.missileGeometry : this.bulletGeometry, this.bulletMaterials[p.owner === 'player' ? 0 : 1]); this.scene.add(mesh); this.bullets.set(p.id, mesh) }
      mesh.position.copy(p.position); mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), p.velocity.clone().normalize())
    }
    const animating = this.sim.phase !== 'paused'
    if (animating) this.particles = this.particles.filter(p => {
      p.life -= dt; if (p.life <= 0) { this.scene.remove(p.mesh); (p.mesh.material as T.Material).dispose(); return false }
      p.mesh.position.addScaledVector(p.velocity, dt); p.velocity.y -= 8 * dt
      p.mesh.scale.setScalar(Math.max(.1, p.life / p.max)); return true
    })
    this.hit = Math.max(0, this.hit - dt * 2.5); this.shake = Math.max(0, this.shake - dt)
    this.renderer.render(this.scene, this.camera)
    this.frameCount++; this.fpsTime += dt
    if (this.fpsTime >= .5) { this.fps = Math.round(this.frameCount / this.fpsTime); this.fpsTime = 0; this.frameCount = 0 }
    this.hudTime += dt
    if (this.hudTime > .05) { this.emitHud(); this.hudTime = 0 }
    this.raf = requestAnimationFrame(this.frame)
  }
  private renderMech(mech: Mech, f: Fighter, dt: number) {
    mech.root.position.copy(f.position); mech.root.rotation.y = f.yaw
    const active = this.sim.phase === 'battle', moving = active && f.grounded && Math.hypot(f.velocity.x, f.velocity.z) > 1
    mech.legs.forEach((leg, i) => { leg.rotation.x = moving ? Math.sin(this.clock * (f.boosting ? 18 : 12) + i * Math.PI) * (f.boosting ? .24 : .4) : !f.grounded && active ? -.25 : 0 })
    mech.torso.rotation.x = T.MathUtils.lerp(mech.torso.rotation.x, f.boosting && active ? .12 : 0, dt * 8)
    mech.jets.forEach(jet => { jet.visible = active && (f.boosting || !f.grounded); jet.scale.y = .75 + Math.sin(this.clock * 70) * .25 })
    if (f.hp <= 0) { mech.root.rotation.z = -.7; mech.root.position.y -= 1.2 } else mech.root.rotation.z = 0
  }
  private updateCamera(dt: number) {
    const p = this.sim.player.position, yaw = this.sim.yaw
    const focus = p.clone().add(new T.Vector3(0, 3.6, 0)), distance = this.sim.player.boosting ? 15 : 12
    const desired = focus.clone().add(new T.Vector3(Math.sin(yaw) * distance * Math.cos(this.sim.pitch), 3 + Math.sin(this.sim.pitch) * distance, Math.cos(yaw) * distance * Math.cos(this.sim.pitch)))
    let fraction = 1
    for (const box of this.sim.stage.obstacles) { const t = segmentBox(focus, desired, { minX: box.minX - .4, maxX: box.maxX + .4, minZ: box.minZ - .4, maxZ: box.maxZ + .4, height: box.height + .4 }); if (t !== null) fraction = Math.min(fraction, Math.max(.12, t - .05)) }
    desired.lerpVectors(focus, desired, fraction); desired.y = Math.max(1, desired.y)
    this.camera.position.lerp(desired, 1 - Math.exp(-9 * dt))
    if (this.shake > 0) this.camera.position.add(new T.Vector3(Math.sin(this.clock * 110), Math.cos(this.clock * 97), 0).multiplyScalar(this.shake))
    const target = this.sim.locked ? this.sim.enemy.position.clone().add(new T.Vector3(0, 2.8, 0)).lerp(focus, .22) : focus.clone().add(new T.Vector3(-Math.sin(yaw) * 35, -Math.sin(this.sim.pitch) * 35, -Math.cos(yaw) * 35))
    this.camera.lookAt(target)
  }
  private explode(position: T.Vector3, count: number, big = false) {
    for (let i = 0; i < count && this.particles.length < 280; i++) {
      const mat = new T.MeshBasicMaterial({ color: i % 3 ? 0xffb454 : 0xffefb2 })
      const mesh = new T.Mesh(this.sparkGeometry, mat); mesh.position.copy(position)
      const velocity = new T.Vector3(Math.random() - .5, Math.random() - .2, Math.random() - .5).multiplyScalar(big ? 30 : 13)
      mesh.lookAt(position.clone().add(velocity)); this.scene.add(mesh)
      const life = big ? 1.7 : .35 + Math.random() * .4; this.particles.push({ mesh, velocity, life, max: life })
    }
  }
  private emitHud() {
    const s = this.sim, target = s.enemy.position.clone().add(new T.Vector3(0, 2.7, 0)).project(this.camera)
    const relative = s.enemy.position.clone().sub(s.player.position)
    const rx = relative.x * Math.cos(s.yaw) - relative.z * Math.sin(s.yaw), ry = relative.x * Math.sin(s.yaw) + relative.z * Math.cos(s.yaw)
    this.update({ phase: s.phase, playerHp: s.player.hp, enemyHp: s.enemy.hp, energy: s.player.energy, missile: s.player.missileCooldown, elapsed: s.elapsed, countdown: Math.ceil(s.countdown), locked: s.locked, targetX: (target.x + 1) * 50, targetY: (1 - target.y) * 50, visibleTarget: target.z < 1 && Math.abs(target.x) < .95 && Math.abs(target.y) < .9, distance: Math.round(relative.length()), speed: Math.round(Math.hypot(s.player.velocity.x, s.player.velocity.z) * 3.6), altitude: Math.round(s.player.position.y), pad: this.input.gamepadName, mapping: this.input.mapping, fps: this.fps, damage: s.damageDealt, accuracy: s.shots ? Math.round(s.hits / s.shots * 100) : 0, radarX: T.MathUtils.clamp(rx / 1.8, -42, 42), radarY: T.MathUtils.clamp(ry / 1.8, -42, 42), hit: this.hit, incoming: s.projectiles.some(p => p.missile && p.owner === 'enemy') })
  }
  dispose() {
    this.dead = true; cancelAnimationFrame(this.raf); this.resizeObserver.disconnect(); this.input.dispose(); this.audio.dispose()
    document.removeEventListener('pointerlockchange', this.pointerLockChange)
    document.exitPointerLock?.(); this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLost)
    this.disposeArena()
    const geometries = new Set<T.BufferGeometry>(), materials = new Set<T.Material>()
    this.scene.traverse(obj => { if (obj instanceof T.Mesh || obj instanceof T.LineSegments) { geometries.add(obj.geometry); for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) materials.add(m) } })
    geometries.add(this.bulletGeometry); geometries.add(this.missileGeometry); geometries.add(this.sparkGeometry); this.bulletMaterials.forEach(m => materials.add(m))
    geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); this.renderer.dispose(); this.renderer.domElement.remove()
  }
}
