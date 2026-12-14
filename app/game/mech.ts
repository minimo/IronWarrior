import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export interface Mech {
  root: T.Group
  torso: T.Object3D
  legs: T.Object3D[]
  arms: T.Object3D[]
  jets: T.Mesh[]
}

export function disposeMech(root: T.Object3D) {
  const geometries = new Set<T.BufferGeometry>(), materials = new Set<T.Material>()
  root.traverse(object => {
    if (!(object instanceof T.Mesh)) return
    geometries.add(object.geometry)
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material)
  })
  geometries.forEach(geometry => geometry.dispose())
  materials.forEach(material => material.dispose())
}

/** Blender exports rigid pivots as extras so object-name suffixes are harmless. */
export function assembleMech(root: T.Group, enemy = false): Mech {
  const pivots = new Map<string, T.Object3D>()
  root.traverse(object => {
    if (object.userData.rigRole) pivots.set(object.userData.rigRole, object)
    if (object instanceof T.Mesh) { object.castShadow = true; object.receiveShadow = true }
  })
  const pivot = (role: string) => {
    const object = pivots.get(role)
    if (!object) throw new Error(`Mech asset is missing pivot: ${role}`)
    return object
  }
  const torso = pivot('Torso')
  const legs = [pivot('LegR'), pivot('LegL')]
  const arms = [pivot('ArmR'), pivot('ArmL')]
  const sockets = [pivot('JetR'), pivot('JetL')]
  const jets = sockets.map(socket => {
    const jet = new T.Mesh(new T.ConeGeometry(.16, 1.5, 10), new T.MeshBasicMaterial({
      color: enemy ? 0xff7744 : 0x66e6ff, transparent: true, opacity: .8,
      blending: T.AdditiveBlending, depthWrite: false,
    }))
    // Cone base meets the nozzle; the tip extends behind the mech.
    jet.geometry.translate(0, .75, 0)
    jet.rotation.x = -Math.PI / 2
    socket.add(jet); jet.visible = false
    return jet
  })
  return { root, torso, legs, arms, jets }
}

export async function loadMechs(baseURL = '/'): Promise<[Mech, Mech]> {
  const loader = new GLTFLoader()
  // Settle both requests so a failed asset also releases its successful sibling.
  const results = await Promise.allSettled(['strider', 'revenant'].map(async (name, index) => {
    const { scene } = await loader.loadAsync(`${baseURL}models/${name}.glb`)
    try { return assembleMech(scene, index === 1) }
    catch (error) { disposeMech(scene); throw error }
  }))
  if (results[0]!.status === 'fulfilled' && results[1]!.status === 'fulfilled') {
    return [results[0]!.value, results[1]!.value]
  }
  for (const result of results) if (result.status === 'fulfilled') disposeMech(result.value.root)
  throw new Error('機体モデルを読み込めませんでした。接続を確認して再読み込みしてください。')
}
