import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { assembleMech, disposeMech } from '../app/game/mech'

for (const name of ['strider', 'revenant']) {
  test(`${name}: Blender asset loads at game scale with working articulation and exhaust`, async () => {
    const bytes = await readFile(new URL(`../public/models/${name}.glb`, import.meta.url))
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
    assert.equal(gltf.scenes.length, 1, 'Export only the unit, without the Blender studio/default scene')
    const mech = assembleMech(gltf.scene, name === 'revenant')
    try {
      mech.root.updateMatrixWorld(true)
      // Merged parts retain local rotations. Measure vertices, since transformed
      // local AABBs overestimate the soles and shoulders of the articulated GLB.
      const bounds = new T.Box3().setFromObject(mech.root, true)
      assert.ok(bounds.min.y >= -.02 && bounds.min.y < .15, 'Feet start at ground level')
      assert.ok(bounds.max.y > 5 && bounds.max.y < 5.5, 'Model matches the existing combat scale')
      assert.ok(bounds.getSize(new T.Vector3()).x < 3.8, 'Slim silhouette fits the camera')
      assert.equal(mech.arms[0]!.parent, mech.torso)
      const headBefore = mech.torso.getWorldPosition(new T.Vector3())
      const footBoundsBefore = new T.Box3().setFromObject(mech.legs[0]!, true)
      mech.legs[0]!.rotation.x = .4
      mech.root.updateMatrixWorld(true)
      assert.ok(!new T.Box3().setFromObject(mech.legs[0]!, true).equals(footBoundsBefore))
      assert.deepEqual(mech.torso.getWorldPosition(new T.Vector3()), headBefore)
      for (const jet of mech.jets) {
        assert.equal(jet.visible, false)
        const nozzle = jet.parent!.getWorldPosition(new T.Vector3())
        const tip = jet.localToWorld(new T.Vector3(0, 1.5, 0))
        assert.ok(tip.z < nozzle.z - 1.4, 'Exhaust points backward')
        assert.ok(Math.abs(tip.y - nozzle.y) < .001)
      }
      let meshCount = 0, triangles = 0
      mech.root.traverse(object => {
        if (object instanceof T.Mesh) {
          meshCount++
          triangles += (object.geometry.index?.count ?? object.geometry.attributes.position!.count) / 3
        }
      })
      assert.ok(meshCount < 40, 'Details are batched for runtime performance')
      assert.ok(triangles < 15000)
    } finally { disposeMech(mech.root) }
  })
}

test('An incomplete model is rejected before gameplay starts', () => {
  assert.throws(() => assembleMech(new T.Group()), /missing pivot: Torso/)
})
