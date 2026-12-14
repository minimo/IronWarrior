import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3, Scene, InstancedMesh } from 'three'
import { STAGES } from '../app/game/stages'
import { Simulation } from '../app/game/simulation'
import { emptyControls } from '../app/game/input'
import { moveWithCollisions, segmentBox } from '../app/game/rules'
import { StreetNavigation } from '../app/game/navigation'
import { createCity } from '../app/game/city'

test('都市の出撃地点と大通りはビルに重ならず、従来より広い範囲を移動できる', () => {
  const stage = STAGES.city, sim = new Simulation(stage)
  assert.equal(stage.obstacles.length, 36)
  assert.equal(sim.player.position.z, 65)
  for (const o of stage.obstacles) assert.equal(segmentBox(new Vector3(0, 0, -150), new Vector3(0, 0, 150), o), null)
  const pos = { x: 0, y: 0, z: 65 }
  moveWithCollisions(pos, 0, 70, stage.obstacles, 1.35, stage.limit)
  assert.equal(pos.z, 135)
  moveWithCollisions(pos, 0, 100, stage.obstacles, 1.35, stage.limit)
  assert.equal(pos.z, 150)
  sim.start(); assert.equal(sim.enemy.position.z, -65)
})
test('都市の外縁でも弾が消えず、ビルで射線が遮られる', () => {
  const sim = new Simulation(STAGES.city); sim.start(); sim.phase = 'battle'
  sim.projectiles = [{ id: 1, owner: 'player', position: new Vector3(0, 3, 120), velocity: new Vector3(0, 0, 140), ttl: 1, age: 0, damage: 230, missile: false }]
  sim.step(1 / 60, emptyControls()); assert.equal(sim.projectiles.length, 1)
  sim.projectiles = [{ id: 2, owner: 'player', position: new Vector3(0, 3, 120), velocity: new Vector3(3000, 0, 0), ttl: 1, age: 0, damage: 230, missile: false }]
  sim.step(1 / 60, emptyControls()); assert.equal(sim.projectiles.length, 0)
  assert.ok(sim.events.some(e => e.type === 'impact'))
})
test('敵の経路は高層ビルを迂回する', () => {
  const nav = new StreetNavigation(STAGES.city)
  let previous = new Vector3(0, 0, 32)
  const target = new Vector3(60, 0, 32), route = nav.route(previous, target)
  assert.ok(route.length > 1)
  for (const point of route) { assert.ok(nav.clear(previous, point)); previous = point }
  assert.deepEqual(previous, target)
})
test('都市ステージで敵AIが戦闘し、ビルを貫通せず決着する', () => {
  const sim = new Simulation(STAGES.city); sim.start(); sim.phase = 'battle'
  for (let i = 0; i < 60 * 180 && sim.phase === 'battle'; i++) {
    sim.step(1 / 60, emptyControls())
    for (const o of sim.stage.obstacles) {
      const p = sim.enemy.position
      assert.ok(!(p.y < o.height && p.x > o.minX && p.x < o.maxX && p.z > o.minZ && p.z < o.maxZ))
    }
  }
  assert.equal(sim.phase, 'defeat')
})
test('都市描画は多数の窓を材質別にまとめる', () => {
  const scene = new Scene(); createCity(scene, STAGES.city)
  const batches = scene.children.filter(o => o instanceof InstancedMesh)
  assert.ok(batches.length < 15)
  assert.ok(batches.reduce((count, mesh) => count + mesh.count, 0) > 5000)
})
