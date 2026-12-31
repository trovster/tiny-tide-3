import { Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three'
import type { Mesh } from 'three'
import { beam, Buoys, dispose, Flags, Gulls, words } from '../sea/Effects'
import { moored, model } from '../sea/Fleet'
import type { Land } from '../sea/Land'
import type { Mood } from '../sea/Light'
import { boulder, CREAM, DARK, GLASS, Ground, house, jetty, Kit, QUAY, RED, scatter, sheep, STEEL, tree, WHITE, WOOD, YELLOW } from '../sea/Scenery'
import type { Point, Sea } from '../sea/Sea'
import { Batch, flat, shade, snow } from '../sea/Shapes'
import { Foam, Water } from '../sea/Water'
import { BOXES, CRUISES, FLATS, JETTY, LAMP, MOORED } from './Harbour'
import { container, duck } from './Ships'

const STACK = [0xdf3b30, 0x2f6f9f, 0xe5772e, 0x3f8f6a, 0xffbe3d, 0x6b4f8c, 0x4fb0c9, 0xe9dfc6]
const HOUSES: [x: number, z: number, y: number, ry: number][] = [
  [52, 92, 2, 1.4], [51, 102, 2, 1.5], [44, 118, 2, 1.6], [45, 128, 2, 1.5], [46, 150, 2.2, 1.5], [48, 160, 2.2, 1.6], [50, 170, 2.2, 1.5], [46, 196, 2, 1.7], [44, 206, 2, 1.6], [45, 222, 2, 1.5], [46, 232, 2, 1.4],
  [30, 96, 2, 0.1], [22, 104, 2, 0], [32, 112, 2, 0.1], [18, 116, 2, 0], [30, 126, 2, 0], [34, 146, 2.2, 0], [24, 152, 2.2, 0.1], [36, 172, 2.2, 0], [26, 176, 2.2, 0], [30, 204, 2, 0], [20, 210, 2, 0], [32, 218, 2, 0.1], [22, 226, 2, 0], [34, 232, 2, 0],
]
const PATHS = [[[56, 84], [56, 120], [52, 146], [56, 180], [54, 236], [58, 270]], [[52, 140], [12, 138]], [[54, 188], [10, 190]], [[222, 172], [206, 170]]].map(line => line.map(([x, z]) => ({ x, z })))
const NAMES: [string, number, number, number, number][] = [['PORT HAUL', 42, 92, 150, -Math.PI / 2], ['BOX QUAY', 34, 152, 78, 0], ['CRUISE TERMINAL', 46, 140, 268, 0], ['LITTLE HAUL', 34, 192, 204, 0], ['GULL ROCK', 24, 476, 176, 0], ['THE SNAG', 22, 474, 312, 0]]
/** Wind turbines out past the edge of the map. */
const MILLS: Point[] = [{ x: 548, z: 60 }, { x: 566, z: 130 }, { x: 550, z: 210 }, { x: 568, z: 280 }]

/** The harbour, the sea and everything that doesn't move for a living. */
export class World {
  readonly root = new Group()
  private water: Water
  private foam: Foam
  private kit = new Kit(4242)
  private buoys: Buoys
  private flags = new Flags()
  private gulls = new Gulls([{ x: 476, z: 150 }, { x: 88, z: 160 }, { x: 226, z: 172 }, { x: 318, z: 110 }, { x: 474, z: 292 }])
  private beam: Mesh
  private moored = MOORED.map(m => ({ ...m, mesh: model(moored(m.look, m.colour)) }))
  private blades: Group[] = []
  private trolleys: { mesh: Group; x: number; i: number }[] = []
  private ducks = new InstancedMesh(((b: Batch) => (duck(b), b.geometry()))(new Batch()), flat(), 90)
  private flock: { x: number; z: number; dx: number; dz: number; a: number }[] = []
  constructor(land: Land, sea: Sea) {
    const { kit } = this, ground = new Ground(land, FLATS, PATHS)
    this.water = new Water(land); this.foam = new Foam(sea.wakes); this.buoys = new Buoys(land.posts); this.beam = beam(LAMP)
    HOUSES.forEach(([x, z, y, ry]) => house(kit, x, z, y, ry))
    docks(kit); terminal(kit); station(kit); town(kit); lighthouse(kit); snag(kit)
    for (const x of [92, 140, 188, 236]) this.crane(x)
    jetty(kit, JETTY, JETTY.length, 3.8, 0xe5772e)
    this.flags.add(238.6, 6.4, 170.3, 0xe5772e); this.flags.add(196, 12, 160, 0x2f6f9f); for (const x of [84, 126, 168, 210]) this.flags.add(x, 11.2, 297, [RED, YELLOW, 0x4fb0c9, 0x74b98a][(x - 84) / 42])
    for (const o of land.posts) if (o.kind === 'rock') { boulder(kit, o.x, o.z, 0, o.r * 0.95); boulder(kit, o.x + o.r * 0.6, o.z + o.r * 0.5, -0.2, o.r * 0.5) }
    const keep = [...HOUSES.map(([x, z]) => ({ x, z, r: 5.5 })), { x: 200, z: 168, r: 20 }, { ...LAMP, r: 9 }, { x: 20, z: 164, r: 13 }, { x: 474, z: 292, r: 30 }]
    scatter(kit, land, ground, 1700, (x, z) => !['Box Quay', 'Cruise terminal'].includes(land.isle(x, z).name) && z > 60 && !keep.some(k => Math.hypot(k.x - x, k.z - z) < k.r) && !PATHS.some(line => line.some((b, i) => i && near({ x, z }, line[i - 1], b) < 2.6)))
    for (let i = 0; i < 9; i++) sheep(kit.solid.put({ x: 8 + i * 37 % 23, z: 244 + i * 23 % 25 }, i * 2.1, ground.height(8 + i * 37 % 23, 244 + i * 23 % 25)), {}, 1.25)
    this.moored.forEach(m => m.mesh.position.set(m.x, 0, m.z))
    MILLS.forEach((p, i) => { const b = new Batch(), g = new Group(); for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3; b.box(WHITE, 1.1, 13, 0.3, { x: Math.sin(a) * -0.5, y: 0, rz: a }) } kit.solid.put(p).cylinder(YELLOW, 1.5, 3, { y: -1 }, 10).cylinder(WHITE, 1, 24, { y: 2 }, 10, 0.6).box(WHITE, 1.6, 1.6, 3.6, { y: 25.4 }); b.blob(WHITE, 1, {}); g.add(b.mesh()); g.position.set(p.x, 26.2, p.z + 2.1); g.userData.i = i; this.blades.push(g) })
    this.ducks.count = 0; this.ducks.frustumCulled = false; this.ducks.castShadow = true
    this.root.add(this.water.root, this.foam.mesh, ...ground.meshes(), kit.root(), this.buoys.root, this.flags.root, this.gulls.mesh, this.gulls.shadows, this.beam, this.ducks, ...this.moored.map(m => m.mesh), ...this.blades, ...this.trolleys.map(t => t.mesh))
    void document.fonts.load('italic 900 100px Barlow').then(() => this.root.add(...NAMES.map(([text, w, x, z, ry]) => words(text, '#ffffff', w, x, z, { opacity: 0.45, ry })), words('LIFEBOATS', '#fff6e4', 9.4, 199, 166.4, { y: 8.3 })))
  }
  /** A gantry crane over the edge of Box Quay, with its trolley going in and out. */
  private crane(x: number) {
    const b = this.kit.clean.put({ x, z: 36 }, 0, QUAY), c = 0x2f8fb0, t = new Batch()
    for (const s of [-1, 1]) { for (const z of [-7, 7]) b.box(c, 0.9, 17, 0.9, { x: s * 5.4, z }).box(DARK, 1.4, 0.8, 2, { x: s * 5.4, z }); b.box(c, 0.6, 0.6, 14, { x: s * 5.4, y: 9 }).box(shade(c, 1.2), 0.7, 0.9, 42, { x: s * 1.9, y: 17, z: 9 }) }
    for (const z of [-7, 7]) b.box(c, 11.6, 0.9, 0.9, { y: 16.6, z }).box(shade(c, 0.85), 11, 0.5, 0.5, { y: 6, z })
    for (let i = 0; i < 9; i++) b.box(shade(c, 1.1), 3.8, 0.3, 0.4, { y: 17.3, z: -11 + i * 5 })
    b.box(CREAM, 4.6, 2.6, 5, { y: 17.8, z: -8 }).box(c, 0.5, 8, 0.5, { x: 0, y: 17.4, z: 7 }).box(RED, 1.2, 0.4, 1.2, { y: 25.2, z: 7 })
    t.box(WHITE, 3.4, 1.2, 2.6, { y: 15.4 }).box(GLASS, 1.6, 1.4, 1.4, { x: 1.4, y: 14, z: 1 }); for (const s of [-1, 1]) t.box(DARK, 0.1, 6, 0.1, { x: s * 0.9, y: 9.4 }); container(t, STACK[(x / 48 | 0) % 8], { y: 7 })
    const mesh = new Group(); mesh.add(t.mesh()); mesh.position.set(x, QUAY, 36); this.trolleys.push({ mesh, x, i: this.trolleys.length })
  }
  /** A container's worth of rubber ducks. */
  spill(x: number, z: number) { for (let i = 0; i < 30; i++) { const a = i * 2.4, r = 2 + Math.sqrt(i) * 1.5; this.flock.push({ x, z, dx: Math.cos(a) * r, dz: Math.sin(a) * r, a: 0 }) } this.flock.splice(0, this.flock.length - 90) }
  mood(m: Mood) {
    snow.value = 0
    this.water.mood(m.deep, m.shallow, m.glint, m.foam, m.shade); this.foam.mood(m.foam); this.kit.mood(m.leaves, m.glow); this.buoys.mood(m.glow); this.beam.visible = m.glow > 0.3
  }
  update(dt: number, sea: Sea, tug: Point) {
    const { time } = sea
    this.water.update(sea); this.foam.update(time); this.buoys.update(dt, sea); this.flags.update(time); this.gulls.update(time, dt); this.beam.rotation.y = time * 0.62
    this.blades.forEach((g, i) => { g.rotation.z = time * 0.8 + i })
    this.trolleys.forEach(t => { t.mesh.position.z = 36 + Math.sin(time * 0.16 + t.i * 1.7) * 13 - 1 })
    this.moored.forEach(({ mesh, x, z, yaw }, i) => { const e = 1.6, y = sea.height(x, z); mesh.position.y = y; mesh.rotation.set((sea.height(x, z + e) - sea.height(x, z - e)) / -4, yaw + Math.sin(time * 0.25 + i) * 0.05, (sea.height(x + e, z) - sea.height(x - e, z)) / 3 + Math.sin(time * 1.1 + i * 2.3) * 0.03) })
    this.ducks.count = this.flock.length
    this.flock.forEach((d, i) => {
      d.a = Math.min(1, d.a + dt * 0.5); const k = 1 - (1 - d.a) ** 3, px = d.x + d.dx * k - tug.x, pz = d.z + d.dz * k - tug.z, l = Math.hypot(px, pz)
      if (l < 6.5) { d.x += px / (l || 1) * (6.5 - l); d.z += pz / (l || 1) * (6.5 - l) } // out of the way of the tug
      const x = d.x + d.dx * k, z = d.z + d.dz * k
      this.ducks.setMatrixAt(i, new Matrix4().compose(new Vector3(x, sea.height(x, z) + Math.sin(Math.PI * d.a) * 5, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), i * 2.1 + time * 0.15), new Vector3(1, 1, 1)))
    })
    if (this.flock.length) this.ducks.instanceMatrix.needsUpdate = true
  }
  dispose() { this.root.removeFromParent(); dispose(this.root) }
}
const near = (p: Point, a: Point, b: Point) => { const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t) }

/** A quay: a concrete block with a yellow line, bollards and tyres along the edge that ships use. south: which edge that is. */
function edge(kit: Kit, [w, n, e, s]: readonly [number, number, number, number], south: boolean) {
  const z = south ? s : n, out = south ? 1 : -1
  for (let x = w; x < e; x += 48) { const l = Math.min(48, e - x), b = kit.solid.at(x + l / 2, z); b.offset = undefined; b.box(0xa9a69c, l, QUAY + 1.5, s - n, { x: x + l / 2, y: -1.5, z: (n + s) / 2 }).box(0xc4c0b4, l, 0.24, 1.6, { x: x + l / 2, y: QUAY - 0.1, z: z - out * 0.8 }).box(YELLOW, l, 0.02, 0.3, { x: x + l / 2, y: QUAY + 0.16, z: z - out * 2.2 }) }
  for (let x = w + 26; x < e - 2; x += 9) kit.solid.at(x, z - out * 1).cylinder(DARK, 0.4, 0.8, { y: QUAY }, 9).cylinder(DARK, 0.6, 0.24, { y: QUAY + 0.7 }, 9)
  for (let x = w + 28; x < e - 2; x += 6) kit.solid.at(x, z).cylinder(DARK, 0.75, 0.5, { y: 0.7, z: out * 0.05 - 0.25, rx: Math.PI / 2 }, 12)
}
/** Box Quay: a yard full of containers, and the lorries that never seem to take any away. */
function docks(kit: Kit) {
  const { rand } = kit
  edge(kit, BOXES, true)
  for (let row = 0; row < 7; row++) for (let i = 0; i < 26; i++) { // blocks, with roads between them
    const x = 74 + i * 6.6 + (i > 8 ? 6 : 0) + (i > 17 ? 6 : 0), z = 18 - row * 3 - (row > 3 ? 7 : 0), high = Math.floor(rand() * 4)
    if (x < 254) for (let k = 0; k < high; k++) container(kit.solid.at(x, z), STACK[Math.floor(rand() * 8)], { y: QUAY + k * 2.42, ry: Math.PI / 2 }, 6.2)
  }
  for (let i = 0; i < 9; i++) { const b = kit.solid.put({ x: 84 + i * 19, z: 23.6 + (i % 2) * 3 }, Math.PI / 2 * (i % 2 ? 1 : -1), QUAY); b.box(DARK, 2, 0.6, 8.6, { y: 0.4 }).box([RED, WHITE, 0x2f6f9f][i % 3], 2.3, 2, 2, { y: 0.9, z: 3.8 }).box(GLASS, 2.34, 0.8, 1.2, { y: 1.9, z: 4.1 }); if (i % 3) container(b, STACK[i % 8], { y: 1, z: -1 }) }
  for (let x = 72; x < 256; x += 12) kit.solid.at(x, 28.4).box(WHITE, 5, 0.02, 0.24, { y: QUAY + 0.02 })
}
/** The cruise terminal: a long white hall, palms, umbrellas and coaches. */
function terminal(kit: Kit) {
  edge(kit, CRUISES, false)
  const b = kit.solid.put({ x: 150, z: 316 }, 0, QUAY), g = kit.glass.put({ x: 150, z: 316 }, 0, QUAY)
  b.box(WHITE, 104, 6, 16).box(0x2f8fb0, 106, 0.6, 18, { y: 6 }).box(CREAM, 60, 3, 10, { y: 6.6 }).box(0x2f8fb0, 62, 0.5, 11.6, { y: 9.6 })
  for (let i = 0; i < 22; i++) g.box(0x7fc4d4, 3.4, 3.6, 0.3, { x: -48.5 + i * 4.62, y: 1.2, z: -8 })
  for (let i = 0; i < 3; i++) b.box(CREAM, 3, 2.8, 12, { x: -30 + i * 30, y: 3.2, z: -13.6 }).box(0x2f8fb0, 3.4, 0.3, 12.4, { x: -30 + i * 30, y: 6, z: -13.6 }).cylinder(STEEL, 0.4, 3.2, { x: -30 + i * 30, y: 0, z: -18.6 }, 8) // gangways
  for (let x = 84; x < 216; x += 14) { // palms
    const p = kit.solid.put({ x, z: 299.5 }, x, QUAY), l = kit.leaves.put({ x, z: 299.5 }, x, QUAY)
    p.cylinder(0x9a7550, 0.32, 5.4, {}, 7, 0.2); for (let k = 0; k < 7; k++) { const a = k * 0.9; l.box(shade(0xffffff, 0.85 + k % 2 * 0.2), 0.8, 0.12, 2.6, { x: Math.sin(a) * 1.2, y: 5.3, z: Math.cos(a) * 1.2, ry: a, rx: 0.35 }) }
  }
  for (const x of [84, 126, 168, 210]) kit.solid.at(x, 297).cylinder(WHITE, 0.12, 10.4, { y: QUAY }, 7).blob(YELLOW, 0.24, { y: QUAY + 10.5 })
  for (let i = 0; i < 10; i++) kit.solid.at(92 + i * 12.4, 304).cylinder(WHITE, 0.08, 2.2, { y: QUAY }, 6).cone([RED, YELLOW, 0x4fb0c9][i % 3], 1.5, 0.8, { y: QUAY + 2 }, 9)
  for (let i = 0; i < 6; i++) kit.solid.put({ x: 84 + i * 26, z: 332 }, Math.PI / 2, QUAY).box([0xe98a7a, 0x74b98a, WHITE][i % 3], 2.6, 2.6, 10, { y: 0.5 }).box(GLASS, 2.66, 1, 9, { y: 1.7 }).box(DARK, 2.4, 0.5, 8.4)
}
/** Little Haul: the boathouse, with a slipway down to the water and the lifeboat on it. */
function station(kit: Kit) {
  const y = 1.7, at = { x: 199, z: 168 }, b = kit.solid.put(at, 0, y), c = kit.clean.put(at, 0, y), g = kit.glass.put(at, 0, y)
  b.box(0xb9b0a2, 26, 0.3, 17, { y: -0.2 }).box(0xe9dfc6, 15, 5.4, 9, { z: -2 }).gable(0x2f4f7d, 0xe9dfc6, 15.8, 3.2, 10.4, { y: 5.4, z: -2 })
  c.box(0x2f4f7d, 11, 1.6, 0.3, { y: 6, z: 3, rx: -0.4 }).box(0xe5772e, 15.1, 0.7, 9.1, { y: 0.4, z: -2 })
  for (const x of [-5, 5]) { b.box(WHITE, 2, 1.8, 0.16, { x, y: 1.8, z: 2.5 }); g.box(0x5f8494, 1.7, 1.5, 0.22, { x, y: 1.95, z: 2.5 }) }
  b.box(0x7c1f1a, 4.6, 4.2, 0.2, { z: 2.55 }).cylinder(WHITE, 0.12, 7, { x: -3, y: 3.6, z: -8 }, 7)
  for (let i = 0; i < 11; i++) kit.solid.put({ x: 199, z: 172 + i * 1.7 }, 0, 1.6 - i * 0.26).box(i % 2 ? 0x9c9990 : 0xb5b1a6, 6, 0.4, 1.8, { rx: 0.15 })
  const l = kit.clean.put({ x: 199, z: 178 }, 0, 1.4)
  l.prism(0x2f4f7d, [[1.7, -4], [1.9, 0], [1.5, 2.6], [0, 4.6], [-1.5, 2.6], [-1.9, 0], [-1.7, -4]], 1.4, { rx: 0.15 }, 1.1, 0xe5772e).box(0xe5772e, 2.2, 1.4, 3, { y: 1.3, z: -0.8, rx: 0.15 }).box(GLASS, 2.26, 0.6, 2, { y: 1.9, z: -0.4, rx: 0.15 }).box(WHITE, 1.4, 0.2, 1.4, { y: 2.8, z: -0.8 })
  for (let i = 0; i < 4; i++) tree(kit, 180 + i * 3.4, 158 + (i % 2) * 3, 1.8, 0.9)
}
function town(kit: Kit) {
  const y = 2.2, b = kit.solid.put({ x: 20, z: 164 }, 0, y), g = kit.glass.put({ x: 20, z: 164 }, 0, y), stone = 0xc9bfae, slate = 0x6b7280 // the church
  b.box(stone, 12, 5, 6.4, { x: 3, y: -1 }).gable(slate, stone, 12.4, 3, 7.2, { x: 3, y: 4 }).box(shade(stone, 1.06), 4.4, 9, 4.4, { x: -5.2, y: -1 }).box(shade(stone, 0.85), 4.8, 0.4, 4.8, { x: -5.2, y: 8 }).cone(slate, 3, 5, { x: -5.2, y: 8.4, ry: Math.PI / 4 }, 4)
  for (let i = 0; i < 4; i++) g.box(0x7f9fd0, 0.9, 2, 0.12, { x: -1.6 + i * 2.8, y: 1.2, z: 3.2 })
  ;[0xe98a7a, 0x4fb0c9, YELLOW, 0x74b98a, WHITE, RED].forEach((c, i) => kit.solid.put({ x: 61.5 - Math.abs(i - 2.5), z: 176 + i * 4.4 }, Math.PI / 2, 1).box(c, 3, 2.3, 3).gable(shade(c, 0.7), c, 3.4, 1.1, 3.5, { y: 2.3, ry: Math.PI / 2 }).box(WHITE, 1.2, 1.8, 0.1, { z: 1.5 })) // beach huts
}
function lighthouse(kit: Kit) {
  const y = 2.6, b = kit.solid.put(LAMP, 0, y), c = kit.clean.put(LAMP, 0, y), g = kit.glass.put(LAMP, 0, y), R = [2.5, 2.28, 2.06, 1.84, 1.62, 1.42]
  b.cylinder(0xb9b3a8, 3.4, 1.8, { y: -0.8 }, 16)
  for (let i = 0; i < 5; i++) c.cylinder(i % 2 ? 0xf6f1e4 : 0x2f6f9f, R[i], 2.4, { y: 1 + i * 2.4 }, 16, R[i + 1])
  for (const h of [2.4, 7, 9.6]) g.box(GLASS, 0.6, 0.9, 0.3, { y: h, z: 2.45 - h * 0.1 })
  b.cylinder(DARK, 2.1, 0.24, { y: 13 }, 16).cylinder(0x3b4048, 2.1, 0.08, { y: 13.8 }, 16, 2.1).cylinder(0x2f6f9f, 1.5, 1.2, { y: 14.8 }, 12, 0.2); g.cylinder(0xffe7b0, 1.05, 1.7, { y: 13.2 }, 10)
  // A light at the end of each arm of the breakwater: green to the north, red to the south.
  for (const [x, z, k] of [[318, 108, 0x3f9f5f], [317, 256, RED]]) { kit.clean.put({ x, z }, 0, 1.6).cylinder(WHITE, 1.1, 2, {}, 12, 0.95).cylinder(k, 0.95, 3, { y: 2 }, 12, 0.8).cylinder(DARK, 1.2, 0.2, { y: 5 }, 12).cone(k, 1, 0.9, { y: 6.2 }, 12); kit.glass.put({ x, z }, 0, 1.6).cylinder(0xffe7b0, 0.6, 1, { y: 5.2 }, 9) }
}
/** Seals, and the ship that found the Snag first. */
function snag(kit: Kit) {
  for (let i = 0; i < 8; i++) kit.solid.put({ x: 462 + i * 3.6, z: 290 + (i * 5 % 4) * 2 }, i * 2.3, 0.7).blob([0x8a8f96, 0x6f747c, 0xb5aea0][i % 3], 0.62, { y: 0.4, sz: 2.4, sy: 0.75 }).blob([0x8a8f96, 0x6f747c, 0xb5aea0][i % 3], 0.4, { y: 0.8, z: 1.4 }).box(DARK, 0.12, 0.1, 0.1, { y: 0.8, z: 1.8 })
  const w = kit.solid.put({ x: 482, z: 291 }, 0.9, 0.3) // ribs in the sand
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) w.box(shade(WOOD, 0.6), 0.3, 2.2 + Math.sin(i / 6 * Math.PI) * 1.2, 0.4, { x: s * (1 + Math.sin(i / 6 * Math.PI) * 1.1), y: 0, z: -6 + i * 2, rz: s * -0.3 })
  w.box(shade(WOOD, 0.55), 0.4, 0.5, 15, { y: 0.3 })
}
