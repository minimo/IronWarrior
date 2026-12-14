import * as T from 'three'
import type { Stage } from './stages'

export function createCity(scene: T.Scene, stage: Stage) {
  scene.background = new T.Color(0x8faab6)
  scene.fog = new T.FogExp2(0x8faab6, .0026)
  scene.add(new T.HemisphereLight(0xd9f2ff, 0x555b60, 2.5))
  const sun = new T.DirectionalLight(0xffe0b8, 3.2)
  sun.position.set(-100, 180, -85); sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -175, right: 175, top: 175, bottom: -175, far: 450 })
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .15; scene.add(sun)
  const material = (color: number, metalness = .1) => new T.MeshStandardMaterial({ color, roughness: .72, metalness })
  const asphalt = material(0x303c44), pavement = material(0x899394), concrete = material(0xa5adb0)
  const glass = [material(0x365568, .55), material(0x456574, .5), material(0x526473, .45)]
  const frame = material(0x263943, .6), white = material(0xcbd3ce), gold = material(0xd6b475)
  const facadeTrim = concrete.clone()
  const windows = new T.MeshBasicMaterial({ color: 0xb9dbe1 })
  const warm = new T.MeshBasicMaterial({ color: 0xf4d39a })
  const batches = new Map<T.Material, T.Matrix4[]>()
  const dummy = new T.Object3D()
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: T.Material) => {
    dummy.position.set(x, y, z); dummy.scale.set(w, h, d); dummy.updateMatrix()
    if (!batches.has(mat)) batches.set(mat, [])
    batches.get(mat)!.push(dummy.matrix.clone())
  }
  box(0, -.5, 0, 430, 1, 430, asphalt)
  // Road markings leave intersections open and identify connected streets.
  const roads = [-142, -98, -54, 0, 54, 98, 142]
  for (const road of roads) {
    for (let p = -146; p <= 146; p += 8) {
      if (roads.some(cross => Math.abs(p - cross) < 11)) continue
      box(road, .025, p, .22, .04, 3.5, gold)
      box(p, .025, road, 3.5, .04, .22, gold)
    }
  }
  stage.obstacles.forEach((o, i) => {
    const x = (o.minX + o.maxX) / 2, z = (o.minZ + o.maxZ) / 2
    const w = o.maxX - o.minX, d = o.maxZ - o.minZ, h = o.height
    // Flush sidewalks are decorative; the full building volume is collidable.
    box(x, .035, z, w + 4, .07, d + 4, pavement)
    // Separate the facade, plinth and roof vertically. Coincident roof faces
    // and corner-post faces previously competed in the depth buffer.
    const baseHeight = 3.6, roofHeight = .6
    const facadeHeight = h - baseHeight - roofHeight
    box(x, baseHeight + facadeHeight / 2, z, w, facadeHeight, d, glass[i % 3]!)
    box(x, 1.8, z, w + .04, 3.6, d + .04, frame)
    box(x, h - .3, z, w + .08, .6, d + .08, concrete)
    for (let y = 5; y + 2.15 < h - roofHeight; y += 3.8) {
      for (const sign of [-1, 1]) {
        box(x, y, z + sign * (d / 2 + .12), w - 1, .18, .12, facadeTrim)
        box(x + sign * (w / 2 + .12), y, z, .12, .18, d - 1, facadeTrim)
        for (let u = -w / 2 + 2; u <= w / 2 - 1.6; u += 3.6) box(x + u, y + 1.4, z + sign * (d / 2 + .12), 2.1, 1.5, .05, (i + Math.round(y) + Math.round(u)) % 4 ? windows : warm)
        for (let u = -d / 2 + 2; u <= d / 2 - 1.6; u += 3.6) box(x + sign * (w / 2 + .12), y + 1.4, z + u, .05, 1.5, 2.1, windows)
      }
    }
    for (const sign of [-1, 1]) {
      for (const side of [-1, 1]) {
        box(x + sign * (w / 2), baseHeight + facadeHeight / 2, z + side * (d / 2), .5, facadeHeight, .5, concrete)
      }
      box(x, 2.8, z + sign * (d / 2 + .08), 5, .6, .12, i % 2 ? warm : windows)
    }
  })
  // Crosswalks across the central boulevard, between the blocks.
  for (const z of [-98, -54, 54, 98]) for (const sign of [-1, 1]) for (let x = -12; x <= 12; x += 2.4) box(x, .035, z + sign * 7, 1.2, .05, 3, white)
  // A low perimeter and skyline make the playable boundary visible.
  for (const sign of [-1, 1]) {
    box(sign * 153, 1.5, 0, 2, 3, 308, frame); box(0, 1.5, sign * 153, 308, 3, 2, frame)
    box(sign * 151.95, 2.8, 0, .08, .12, 306, warm); box(0, 2.8, sign * 151.95, 306, .12, .08, warm)
    for (let p = -180; p <= 180; p += 36) {
      const h = 35 + Math.abs(p * 7) % 67
      box(p, h / 2, sign * 188, 22, h, 24, glass[1]!)
      // The front/back rows already occupy the four skyline corners.
      if (Math.abs(p) < 180) box(sign * 188, h / 2, p, 24, h, 22, glass[0]!)
    }
  }
  const geometry = new T.BoxGeometry(1, 1, 1)
  for (const [mat, matrices] of batches) {
    const mesh = new T.InstancedMesh(geometry, mat, matrices.length)
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
    mesh.castShadow = mat !== windows && mat !== warm && mat !== facadeTrim; mesh.receiveShadow = true
    mesh.computeBoundingSphere(); scene.add(mesh)
  }
}
