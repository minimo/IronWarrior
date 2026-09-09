import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { applyDamage, deadzone, moveWithCollisions, resultFor, segmentBox, surfaceHeight } from '../app/game/rules'
import { mapGamepad, emptyControls } from '../app/game/input'
import { Simulation } from '../app/game/simulation'
import { OBSTACLES } from '../app/game/arena'
const idle = emptyControls()
test('耐久力を0で止め、双方の撃破と相討ちを判定する', () => {
  assert.equal(applyDamage(100, 230), 0); assert.equal(applyDamage(100, -10), 100)
  assert.equal(resultFor(1, 1), null); assert.equal(resultFor(0, 1), 'defeat'); assert.equal(resultFor(1, 0), 'victory'); assert.equal(resultFor(0, 0), 'draw')
})
test('高速弾の遮蔽物通過を検出する', () => {
  const box = { minX: 0, maxX: 1, minZ: -1, maxZ: 1, height: 5 }
  assert.equal(segmentBox({ x: -10, y: 2, z: 0 }, { x: 10, y: 2, z: 0 }, box), .5)
  assert.equal(segmentBox({ x: -10, y: 6, z: 0 }, { x: 10, y: 6, z: 0 }, box), null)
})
test('壁との衝突、壁沿い移動、高さを越えた通過、場外制限', () => {
  const cover = [{ minX: 0, maxX: 5, minZ: 0, maxZ: 5, height: 5 }]
  const p = { x: -2, y: 0, z: 2 }; moveWithCollisions(p, 1, 1, cover)
  assert.equal(p.x, -1.35); assert.equal(p.z, 3)
  p.y = 6; moveWithCollisions(p, 2, 0, cover); assert.ok(p.x > 0)
  assert.equal(surfaceHeight(2, 2, cover), 5)
  moveWithCollisions(p, 1000, -1000, cover); assert.equal(p.x, 67); assert.equal(p.z, -67)
})
function pad(button: number, raw = false) {
  return { axes: [0, 0, .5, -.8, 0, .7], id: 'Sony DualShock 4 054c', mapping: raw ? '' : 'standard', buttons: Array.from({ length: 18 }, (_, i) => ({ pressed: i === button, touched: i === button, value: i === button ? 1 : 0 })) } as Pick<Gamepad, 'axes' | 'buttons' | 'id' | 'mapping'>
}
test('PS4標準配置でR2射撃・R1ミサイル・○ブースト・×上昇・R3ロック・OPTIONS停止', () => {
  assert.ok(mapGamepad(pad(7)).fire); assert.ok(mapGamepad(pad(5)).missile)
  assert.ok(mapGamepad(pad(1)).boost); assert.ok(mapGamepad(pad(0)).jump)
  assert.ok(mapGamepad(pad(11)).lock); assert.ok(mapGamepad(pad(9)).pause)
  assert.ok(mapGamepad(pad(0)).lookY < 0)
})
test('非標準DS4のフェイスボタンと右スティック軸に対応する', () => {
  assert.ok(mapGamepad(pad(1, true)).jump); assert.ok(mapGamepad(pad(2, true)).boost)
  assert.ok(mapGamepad(pad(1, true)).lookY > 0)
  assert.ok(mapGamepad(pad(1, true), 'standard').boost)
  assert.equal(deadzone(.15), 0); assert.equal(deadzone(-.1), 0); assert.equal(deadzone(1), 1)
})
test('カウントダウン中は攻撃せず、開始後に移動・射撃できる', () => {
  const sim = new Simulation(); sim.start()
  sim.step(1 / 60, { ...idle, fire: true, z: 1 }); assert.equal(sim.player.position.z, 39); assert.equal(sim.projectiles.length, 0)
  for (let i = 0; i < 181; i++) sim.step(1 / 60, idle)
  assert.equal(sim.phase, 'battle'); sim.step(1 / 60, { ...idle, fire: true, z: 1 }); assert.ok(sim.player.position.z < 39); assert.ok(sim.shots > 0)
})
test('一時停止中とゲーム終了後は時刻・耐久力・位置を変更しない', () => {
  const sim = new Simulation(); sim.start(); sim.phase = 'battle'; sim.pause()
  sim.step(1, { ...idle, z: 1, fire: true }); assert.equal(sim.elapsed, 0); assert.equal(sim.player.position.z, 39)
  sim.pause(); sim.enemy.hp = 0; sim.step(1 / 60, idle); assert.equal(sim.phase, 'victory')
  const elapsed = sim.elapsed, hp = sim.player.hp, pos = sim.player.position.clone()
  for (let i = 0; i < 600; i++) sim.step(1 / 60, { ...idle, fire: true, z: 1 })
  assert.equal(sim.elapsed, elapsed); assert.equal(sim.player.hp, hp); assert.deepEqual(sim.player.position, pos); assert.equal(sim.projectiles.length, 0)
  sim.start(); assert.equal(sim.player.hp, 10000); assert.equal(sim.enemy.hp, 10000); assert.equal(sim.elapsed, 0); assert.equal(sim.phase, 'countdown')
})
test('上昇・自然降下・ブースト消費とエネルギー回復', () => {
  const sim = new Simulation(); sim.start(); sim.phase = 'battle'
  for (let i = 0; i < 60; i++) sim.step(1 / 60, { ...idle, jump: true, boost: true, x: 1 })
  assert.ok(sim.player.position.y > 0); assert.ok(sim.player.energy < 75)
  for (let i = 0; i < 180; i++) sim.step(1 / 60, idle)
  assert.equal(sim.player.position.y, 0); assert.equal(sim.player.energy, 100)
})
test('弾は敵へダメージを与え、遮蔽物に先に当たれば敵へ届かない', () => {
  const sim = new Simulation(); sim.start(); sim.phase = 'battle'; sim.player.position.set(-22, 0, -20); sim.enemy.position.set(-22, 0, 0)
  sim.projectiles = [{ id: 99, position: new Vector3(-22, 2.6, -20), velocity: new Vector3(0, 0, 2000), owner: 'player', missile: false, ttl: 2, damage: 500, age: 0 }]
  sim.step(1 / 60, idle); assert.equal(sim.enemy.hp, 10000); assert.ok(sim.events.some(e => e.type === 'impact'))
  sim.player.position.set(0, 0, -10); sim.enemy.position.set(0, 0, 0)
  sim.projectiles = [{ id: 100, position: new Vector3(0, 2.6, -8), velocity: new Vector3(0, 0, 800), owner: 'player', missile: false, ttl: 2, damage: 500, age: 0 }]
  sim.step(1 / 60, idle); assert.equal(sim.enemy.hp, 9500)
})
test('実戦シミュレーションで敵AIが攻撃し、決着まで進行する', () => {
  const sim = new Simulation(); sim.start(); sim.phase = 'battle'
  for (let i = 0; i < 60 * 180 && sim.phase === 'battle'; i++) sim.step(1 / 60, idle)
  assert.equal(sim.phase, 'defeat'); assert.equal(sim.player.hp, 0); assert.ok(sim.elapsed > 5); assert.ok(sim.elapsed < 180)
})
test('ミサイルの再装填時間、ロック切替、プレイヤーによる撃破', () => {
  const sim = new Simulation(); sim.start(); sim.phase = 'battle'
  sim.fire('player', true); sim.fire('player', true)
  assert.equal(sim.projectiles.length, 1); assert.equal(sim.player.missileCooldown, 4.5)
  sim.step(1 / 60, { ...idle, lock: true }); assert.equal(sim.locked, false)
  sim.locked = true; sim.enemy.hp = 230; sim.enemy.position.set(0, 0, 30)
  for (let i = 0; i < 60 * 30 && sim.phase === 'battle'; i++) sim.step(1 / 60, { ...idle, fire: true, missile: true })
  assert.equal(sim.phase, 'victory'); assert.equal(sim.enemy.hp, 0)
})
test('長時間移動で障害物内部への侵入がない', () => {
  const sim = new Simulation(); sim.start(); sim.phase = 'battle'
  for (let i = 0; i < 3000 && sim.phase === 'battle'; i++) {
    sim.step(1 / 60, { ...idle, z: 1, x: Math.sin(i / 60), boost: true })
    for (const f of [sim.player, sim.enemy]) for (const o of OBSTACLES) {
      assert.ok(!(f.position.y < o.height - .01 && f.position.x > o.minX && f.position.x < o.maxX && f.position.z > o.minZ && f.position.z < o.maxZ), 'fighter penetrated obstacle')
    }
  }
})
