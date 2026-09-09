import * as T from 'three'
export interface Obstacle { minX: number; maxX: number; minZ: number; maxZ: number; height: number }
export const ARENA_LIMIT = 67
export const OBSTACLES: Obstacle[] = [
  { minX: -27, maxX: -17, minZ: -13, maxZ: -3, height: 9 },
  { minX: 17, maxX: 29, minZ: 7, maxZ: 17, height: 7 },
  { minX: -10, maxX: 0, minZ: 24, maxZ: 30, height: 4 },
  { minX: 6, maxX: 18, minZ: -30, maxZ: -23, height: 5 },
  { minX: -40, maxX: -32, minZ: 23, maxZ: 38, height: 12 },
  { minX: 34, maxX: 42, minZ: -38, maxZ: -23, height: 13 },
  { minX: -46, maxX: -35, minZ: -44, maxZ: -36, height: 5 },
  { minX: 36, maxX: 47, minZ: 34, maxZ: 41, height: 5 },
]
export function createArena(scene: T.Scene) {
  scene.background = new T.Color(0x303c40)
  scene.fog = new T.FogExp2(0x303c40, .006)
  scene.add(new T.HemisphereLight(0xc7e7ed, 0x343028, 2.3))
  const sun = new T.DirectionalLight(0xffdab1, 3.5); sun.position.set(-35, 65, -40)
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, far: 200 }); sun.shadow.bias = -.0003
  scene.add(sun)
  const ground = new T.MeshStandardMaterial({ color: 0x424e4e, roughness: .93, metalness: .17 })
  const concrete = new T.MeshStandardMaterial({ color: 0x535b58, roughness: .86, metalness: .14 })
  const steel = new T.MeshStandardMaterial({ color: 0x293738, roughness: .6, metalness: .7 })
  const trim = new T.MeshStandardMaterial({ color: 0xa17b47, roughness: .6, metalness: .45 })
  const light = new T.MeshBasicMaterial({ color: 0xffb859 })
  const batches = new Map<T.Material, T.Object3D[]>()
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: T.Material) => {
    const m = new T.Object3D(); m.position.set(x, y, z); m.scale.set(w, h, d)
    if (!batches.has(mat)) batches.set(mat, [])
    batches.get(mat)!.push(m); return m
  }
  box(0, -.5, 0, 150, 1, 150, ground)
  const grid = new T.GridHelper(144, 36, 0x717b72, 0x515d5a); grid.position.y = .012; scene.add(grid)
  // Industrial runway markings and inset channels.
  for (let i = -60; i <= 60; i += 8) {
    box(-4.5, .025, i, .14, .035, 4, trim); box(4.5, .025, i, .14, .035, 4, trim)
  }
  for (const o of OBSTACLES) {
    const x = (o.minX + o.maxX) / 2, z = (o.minZ + o.maxZ) / 2, w = o.maxX - o.minX, d = o.maxZ - o.minZ
    box(x, o.height / 2, z, w, o.height, d, concrete)
    box(x, o.height + .15, z, w + .4, .3, d + .4, steel)
    box(x, .6, z, w + .15, 1.2, d + .15, steel)
    for (let i = o.minX + 1; i < o.maxX; i += 2) {
      box(i, o.height / 2, o.maxZ + .04, .15, o.height - 1.5, .12, steel)
      box(i, 1.35, o.maxZ + .08, 1, .3, .06, trim)
    }
    box(x, o.height - 1, o.maxZ + .1, w * .55, .1, .08, light)
    if (o.height > 6) {
      box(x, o.height + .8, z, w * .5, 1.2, d * .5, steel)
      for (let i = 0; i < 5; i++) box(x - 1.5 + i * .7, o.height + 1.42, z, .2, .05, d * .4, concrete)
    }
  }
  // Visible perimeter; collision bounds are slightly inside the wall.
  for (const side of [-1, 1]) {
    box(side * 71, 2, 0, 2, 4, 144, steel); box(0, 2, side * 71, 144, 4, 2, steel)
    box(side * 69.95, 3.6, 0, .09, .12, 140, light); box(0, 3.6, side * 69.95, 140, .12, .09, light)
  }
  // Deterministic skyline, gantries and chimneys, outside the playable boundary.
  for (let i = 0; i < 48; i++) {
    const a = i * 2.39996, r = 99 + (i % 5) * 13, h = 10 + ((i * 17) % 43), x = Math.sin(a) * r, z = Math.cos(a) * r
    box(x, h / 2, z, 8 + i % 8, h, 9 + i % 6, i % 3 ? steel : concrete)
    for (let y = 4; y < h; y += 5) box(x, y, z + (9 + i % 6) / 2 + .02, 5, .12, .04, trim)
  }
  for (const x of [-60, 60]) {
    for (const z of [-55, 55]) {
      box(x, 10, z, .8, 20, .8, steel); box(x, 19, z + 3, .8, .7, 7, steel)
      box(x, 18.7, z + 5, 1.5, .2, 2, light)
    }
  }
  for (const z of [-84, 84]) {
    box(-42, 13, z, 2, 26, 2, steel); box(42, 13, z, 2, 26, 2, steel)
    box(0, 25, z, 86, 2, 2, trim)
    for (let x = -36; x <= 36; x += 8) { const brace = box(x, 23, z, .4, 5, .5, steel); brace.rotation.z = .8 }
  }
  const unitBox = new T.BoxGeometry(1, 1, 1)
  for (const [material, objects] of batches) {
    const instances = new T.InstancedMesh(unitBox, material, objects.length)
    objects.forEach((object, index) => { object.updateMatrix(); instances.setMatrixAt(index, object.matrix) })
    instances.castShadow = true; instances.receiveShadow = true; instances.computeBoundingSphere(); scene.add(instances)
  }
  const pad = new T.Mesh(new T.RingGeometry(6, 6.12, 64), new T.MeshBasicMaterial({ color: 0xc69453, side: T.DoubleSide })); pad.rotation.x = -Math.PI / 2; pad.position.set(0, .04, 39); scene.add(pad)
}
