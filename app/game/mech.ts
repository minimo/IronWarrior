import * as T from 'three'

export interface Mech {
  root: T.Group
  torso: T.Group
  legs: T.Group[]
  arms: T.Group[]
  jets: T.Mesh[]
}

export function createMech(enemy = false): Mech {
  const root = new T.Group()
  const torso = new T.Group()
  root.add(torso)
  const armor = new T.MeshStandardMaterial({ color: enemy ? 0x672f2b : 0x64716b, metalness: .72, roughness: .42 })
  const secondary = new T.MeshStandardMaterial({ color: enemy ? 0x372b2a : 0x333e3c, metalness: .8, roughness: .47 })
  const edge = new T.MeshStandardMaterial({ color: 0xabb0a4, metalness: .85, roughness: .32 })
  const dark = new T.MeshStandardMaterial({ color: 0x151c20, metalness: .75, roughness: .5 })
  const stripe = new T.MeshStandardMaterial({ color: enemy ? 0xef6942 : 0xe1aa5f, metalness: .45, roughness: .4 })
  const glow = new T.MeshStandardMaterial({ color: enemy ? 0xff492c : 0x66ffff, emissive: enemy ? 0xff3010 : 0x22ddff, emissiveIntensity: 3 })
  const box = (parent: T.Group, pos: number[], size: number[], mat: T.Material, rz = 0) => {
    const mesh = new T.Mesh(new T.BoxGeometry(size[0], size[1], size[2]), mat)
    mesh.position.set(pos[0]!, pos[1]!, pos[2]!); mesh.rotation.z = rz
    mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh)
    return mesh
  }
  const cylinder = (parent: T.Group, pos: number[], radius: number, length: number, mat: T.Material, axis: 'x' | 'z' = 'z') => {
    const m = new T.Mesh(new T.CylinderGeometry(radius, radius, length, 10), mat)
    m.position.set(pos[0]!, pos[1]!, pos[2]!); m.rotation[axis === 'x' ? 'z' : 'x'] = Math.PI / 2
    m.castShadow = true; parent.add(m); return m
  }
  box(torso, [0, 3.55, 0], [1.8, 1.4, 1.1], dark)
  box(torso, [-.55, 3.8, .15], [.95, 1.1, 1.4], armor, -.16)
  box(torso, [.55, 3.8, .15], [.95, 1.1, 1.4], armor, .16)
  box(torso, [0, 3.75, .89], [.7, .65, .3], secondary)
  box(torso, [0, 4.08, 1.02], [.5, .07, .05], glow)
  for (const x of [-.58, .58]) for (let y = 0; y < 4; y++) box(torso, [x, 3.45 + y * .12, .87], [.35, .06, .08], dark)
  box(torso, [0, 2.8, .05], [.8, .45, .7], edge)
  box(torso, [0, 2.5, 0], [1.45, .45, .9], secondary)
  // Narrow sensor head, swept fins and independent antenna.
  box(torso, [0, 4.68, .16], [.72, .54, .8], armor)
  box(torso, [0, 4.69, .59], [.61, .15, .12], dark)
  box(torso, [0, 4.71, .66], [.43, .07, .05], glow)
  box(torso, [0, 4.97, .1], [.24, .15, .7], edge)
  box(torso, [-.37, 5.2, -.06], [.04, .88, .05], dark, -.13)
  const legs: T.Group[] = [], arms: T.Group[] = [], jets: T.Mesh[] = []
  for (const side of [-1, 1]) {
    const leg = new T.Group(); leg.position.set(side * .63, 2.35, 0); root.add(leg); legs.push(leg)
    cylinder(leg, [0, -.1, 0], .3, .58, dark, 'x')
    box(leg, [0, -.48, .03], [.65, .9, .7], armor, side * -.07)
    box(leg, [side * .31, -.55, -.24], [.11, .76, .12], edge)
    cylinder(leg, [0, -1, .03], .27, .74, edge, 'x')
    box(leg, [0, -1.06, .43], [.69, .5, .35], secondary)
    box(leg, [0, -1.54, -.04], [.78, .88, .86], armor, side * .06)
    box(leg, [0, -1.4, .45], [.57, .3, .1], stripe)
    box(leg, [0, -2.06, .27], [.85, .32, 1.42], dark)
    box(leg, [0, -1.93, .58], [.78, .26, .87], secondary)
    box(torso, [side * .83, 2.52, .53], [.7, .64, .25], armor, side * .16)
    const arm = new T.Group(); arm.position.set(side * 1.38, 3.9, 0); torso.add(arm); arms.push(arm)
    cylinder(arm, [0, 0, 0], .32, .55, edge, 'x')
    box(arm, [side * .15, .16, .06], [1.05, .65, 1.25], armor, side * .12)
    box(arm, [side * .25, .48, .04], [.8, .1, 1.13], secondary)
    box(arm, [side * .38, .13, .7], [.4, .22, .06], stripe)
    box(arm, [side * .1, -.5, 0], [.5, .74, .55], dark)
    cylinder(arm, [side * .1, -.9, .05], .23, .57, edge, 'x')
    box(arm, [side * .1, -1.12, .34], [.66, .73, .85], armor)
    box(arm, [side * .1, -1.5, .43], [.43, .24, .45], dark)
    box(torso, [side * .58, 3.7, -.9], [.57, 1.18, .65], secondary)
    cylinder(torso, [side * .58, 3.5, -1.28], .24, .35, dark)
    const jet = new T.Mesh(new T.ConeGeometry(.21, 1.55, 8), new T.MeshBasicMaterial({ color: 0x66e6ff, transparent: true, opacity: .75 }))
    jet.rotation.x = -Math.PI / 2; jet.position.set(side * .58, 3.5, -2.05); torso.add(jet); jets.push(jet); jet.visible = false
  }
  // Right hand multi-barrel rifle and left shoulder missile pod.
  box(torso, [-1.49, 2.51, 1.23], [.48, .52, 1.65], dark)
  box(torso, [-1.49, 2.73, 1.09], [.38, .15, 1.2], armor)
  for (let i = 0; i < 3; i++) cylinder(torso, [-1.49 + Math.cos(i * 2.094) * .12, 2.5 + Math.sin(i * 2.094) * .12, 2.2], .065, 1.05, edge)
  box(torso, [1.05, 4.42, -.55], [.85, .8, 1.36], secondary, -.08)
  for (const x of [.81, 1.1, 1.37]) for (const y of [4.25, 4.55]) cylinder(torso, [x, y, .16], .095, .08, dark)
  return { root, torso, legs, arms, jets }
}
