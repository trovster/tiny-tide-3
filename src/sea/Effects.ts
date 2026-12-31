import { AdditiveBlending, BufferAttribute, CanvasTexture, Color, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from 'three'
import type { Material, Object3D } from 'three'
import type { Post } from './Hull'
import { CREAM, DARK, RED, YELLOW } from './Scenery'
import type { Sea } from './Sea'
import { Batch, flat } from './Shapes'
import type { Colour } from './Shapes'

const m4 = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), axis = new Vector3(), lean = new Quaternion(), UP = new Vector3(0, 1, 0)

/** Chunky round puffs: spray, smoke and splinters. */
const PUFFS = 260
export class Puffs {
  readonly mesh = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshLambertMaterial({ flatShading: true, emissive: 0xffffff, emissiveIntensity: 0.12 }), PUFFS)
  private list = Array.from({ length: PUFFS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 9, life: 1, size: 0, fall: 0 }))
  private next = 0
  private colour = new Color()
  constructor() { this.mesh.frustumCulled = false; this.mesh.castShadow = true; for (let i = 0; i < PUFFS; i++) this.mesh.setColorAt(i, this.colour.set(0xffffff)); this.update(0) }
  add(x: number, y: number, z: number, colour: number, size: number, life: number, vx = 0, vy = 0.6, vz = 0, fall = 0) {
    const i = this.next; this.next = (i + 1) % PUFFS
    Object.assign(this.list[i], { x, y, z, vx, vy, vz, age: 0, life, size, fall })
    this.mesh.setColorAt(i, this.colour.set(colour)); this.mesh.instanceColor!.needsUpdate = true
  }
  burst(x: number, y: number, z: number, colours: number[], n: number, size: number, speed: number, fall = 9) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.8); this.add(x, y, z, colours[i % colours.length], size * (0.5 + Math.random()), 0.45 + Math.random() * 0.45, Math.cos(a) * v, 1 + Math.random() * speed * 0.7, Math.sin(a) * v, fall) }
  }
  splash(x: number, z: number, big: number) { this.burst(x, 0.4, z, [0xeaf7fa, 0xffffff, 0xbfe3ec], Math.round(26 * big), 0.42 * big, 8 * big); this.burst(x, 0.2, z, [0xeaf7fa], Math.round(12 * big), 0.8 * big, 4 * big, 0) }
  update(dt: number) {
    this.list.forEach((o, i) => {
      o.age += dt
      const t = o.age / o.life
      if (t < 1) { o.x += o.vx * dt; o.y = Math.max(0.05, o.y + o.vy * dt); o.z += o.vz * dt; o.vy -= o.fall * dt; if (!o.fall) { o.vx *= 1 - 2 * dt; o.vz *= 1 - 2 * dt } }
      const r = t < 1 ? o.size * (o.fall ? 1 - t * 0.7 : Math.sin(Math.PI * Math.min(1, t * 0.82 + 0.18))) : 0
      this.mesh.setMatrixAt(i, m4.compose(p.set(o.x, o.y, o.z), q.identity(), s.setScalar(r)))
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

/** A picture made from a brightness (0 to 1) for each point (0 to 1 across and down), added to whatever it is drawn over. */
export function glow(w: number, h: number, colour: number, level: (u: number, v: number) => number) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, image = ctx.createImageData(w, h)
  canvas.width = w; canvas.height = h
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = Math.min(1, level((x + 0.5) / w, (y + 0.5) / h)) ** (1 / 2.2) * 255; image.data.set([v, v, v, 255], (y * w + x) * 4) }
  ctx.putImageData(image, 0, 0)
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace // most of the steps go to the faint end, so that it fades without rings
  return new MeshBasicMaterial({ map, color: colour, transparent: true, blending: AdditiveBlending, depthWrite: false })
}
/** A round pool of light. */
export const pool = (colour: number) => glow(128, 128, colour, (u, v) => 0.8 * Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2) ** 1.8)
/** A searchlight on the water ahead of a boat. */
export function searchlight(reach = 34) {
  const material = glow(128, 256, 0xffe2a4, (u, v) => { const far = 1 - v, across = Math.abs(u - 0.5) / (0.03 + far * 0.24); return Math.min(1, 0.62 * Math.exp(-across * across) * (1 - (u * 2 - 1) ** 2) ** 2 * (1 - far) ** 1.3 * Math.min(1, far * 8)) })
  const m = new Mesh(new PlaneGeometry(reach * 0.8, reach).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0.14, reach / 2 + 3), material)
  m.renderOrder = 4
  return m
}
/** The lighthouse's beam: a long fan of light that sweeps round, and a shorter one behind it. */
export function beam(at: { x: number; z: number }) {
  const L = 170, m = glow(128, 256, 0xffeebb, (u, v) => { const far = Math.abs(v - 0.5) * 2, a = Math.abs(u - 0.5) / (0.015 + far * 0.32); return (v > 0.5 ? 0.5 : 1) * 0.42 * Math.exp(-a * a * 1.6) * (1 - far) ** 1.6 * (1 - (u * 2 - 1) ** 2) ** 2 }) // all gone by the edges, or they show
  m.depthTest = false
  const mesh = new Mesh(new PlaneGeometry(90, L * 2).rotateX(-Math.PI / 2), m)
  mesh.position.set(at.x, 0.2, at.z); mesh.renderOrder = 5
  return mesh
}
/** Lettering that lies flat. */
export function words(text: string, colour: string, width: number, x: number, z: number, { y = 0.08, ry = 0, opacity = 1 } = {}) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, font = 'italic 900 150px Barlow, sans-serif'
  ctx.font = font
  canvas.width = Math.ceil(ctx.measureText(text).width) + 30; canvas.height = 150
  ctx.font = font; ctx.fillStyle = colour; ctx.textBaseline = 'middle'; ctx.fillText(text, 15, 80)
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 4
  const m = new Mesh(new PlaneGeometry(width, width * canvas.height / canvas.width).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity }))
  m.position.set(x, y, z); m.rotation.y = ry; m.renderOrder = 1
  return m
}

/** The buoy on the logo, floating at y = 0. */
export function buoy(b: Batch, top: Colour = YELLOW, float: Colour = RED) {
  b.cylinder(float, 0.92, 0.7, { y: -0.3 }, 12, 1.12).cylinder(CREAM, 1.13, 0.3, { y: 0.12 }, 12, 1.13).cylinder(float, 1.1, 0.26, { y: 0.42 }, 12, 0.72)
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), z = Math.sin(a); b.box(DARK, 0.1, 1.9, 0.1, { x: c * 0.42, y: 0.62, z: z * 0.42, rz: c * 0.17, rx: -z * 0.17 }) }
  return b.box(DARK, 0.7, 0.08, 0.08, { y: 1.35 }).box(DARK, 0.08, 0.08, 0.7, { y: 1.35 }).box(top, 0.62, 0.6, 0.62, { y: 2.35 }).box(DARK, 0.68, 0.08, 0.68, { y: 2.3 }).cone(top, 0.4, 0.34, { y: 2.95 }, 8)
}
/** Lobster pot floats: a string of them, with a flag. */
function pots(b: Batch) { b.blob(0xf07a22, 0.42, { y: 0.1 }).cylinder(DARK, 0.04, 1.5, { y: 0.2 }, 5).box(0x3f3f46, 0.05, 0.36, 0.56, { y: 1.3, z: 0.28 }).blob(CREAM, 0.24, { x: 0.7, y: 0.04, z: 0.3 }).blob(0xf07a22, 0.24, { x: 1.1, y: 0.04, z: 0.75 }) }

/** Everything that floats on a chain. It bobs, wobbles when it's nudged, and lies on its side once it's been hit. */
export class Buoys {
  readonly root = new Group()
  private list: { o: Post; mesh: InstancedMesh; i: number; tilt: number; speed: number; slide: number }[] = []
  private pools?: InstancedMesh
  private lamps: Post[]
  constructor(posts: Post[], looks: Record<string, (b: Batch) => unknown> = { buoy, pots }) {
    for (const [kind, draw] of Object.entries(looks)) {
      const mine = posts.filter(o => o.kind === kind)
      if (!mine.length) continue
      const b = new Batch(); draw(b)
      const mesh = new InstancedMesh(b.geometry(), PAINT, mine.length)
      mesh.castShadow = true; mesh.frustumCulled = false
      mine.forEach((o, i) => this.list.push({ o, mesh, i, tilt: 0, speed: 0, slide: 0 })); this.root.add(mesh)
    }
    this.lamps = posts.filter(o => o.kind !== 'pots' && o.kind !== 'rock')
    if (this.lamps.length) { this.pools = new InstancedMesh(new PlaneGeometry(13, 13).rotateX(-Math.PI / 2), pool(0xffb43c), this.lamps.length); this.pools.frustumCulled = false; this.pools.renderOrder = 4; this.root.add(this.pools) }
  }
  mood(glow: number) { PAINT.color.setRGB(1 + glow * 1.6, 1 + glow * 1.2, 1 + glow * 0.7); if (this.pools) { this.pools.visible = glow > 0; (this.pools.material as MeshBasicMaterial).opacity = glow } }
  update(dt: number, sea: Sea) {
    for (const t of this.list) {
      const { o } = t
      if (o.wobble) { t.speed += Math.min(4, o.wobble); o.wobble = 0 }
      if (o.down) { t.slide = Math.min(1, t.slide + dt * 0.9); t.speed += (Math.sin(Math.min(1.35, t.tilt)) * 10 + 5) * dt - t.speed * dt; t.tilt += t.speed * dt; if (t.tilt > 1.35) { t.tilt = 1.35; t.speed = t.speed > 1.5 ? -t.speed * 0.3 : 0 } }
      else { t.speed += (-t.tilt * 60 - t.speed * 1.8) * dt; t.tilt += t.speed * dt }
      const x = o.x + o.dx * t.slide * (2 - t.slide) * 3, z = o.z + o.dz * t.slide * (2 - t.slide) * 3, y = sea.height(x, z), e = 1.2
      // It leans the way that the water does.
      const ax = (sea.swell(x - e, z) - sea.swell(x + e, z)) / e * 0.55, az = (sea.swell(x, z - e) - sea.swell(x, z + e)) / e * 0.55
      q.setFromAxisAngle(axis.set(az, 0, -ax).normalize(), Math.hypot(ax, az) || 0)
      if (o.dx || o.dz) q.premultiply(lean.setFromAxisAngle(axis.set(o.dz, 0, -o.dx).normalize(), t.tilt))
      t.mesh.setMatrixAt(t.i, m4.compose(p.set(x, y, z), q, s.setScalar(1))); t.mesh.instanceMatrix.needsUpdate = true
    }
    if (this.pools?.visible) { this.lamps.forEach((o, i) => this.pools!.setMatrixAt(i, m4.compose(p.set(o.x, 0.12, o.z), q.identity(), s.setScalar(o.down ? 0 : 0.6 + 0.4 * Math.max(0, Math.sin(sea.time * 2.4 + i * 1.9)) ** 0.5)))); this.pools.instanceMatrix.needsUpdate = true }
  }
}
const PAINT = flat()

/** Gulls that wheel round the places given. */
const FLOCK = 18
export class Gulls {
  readonly mesh: InstancedMesh; readonly shadows: InstancedMesh
  private list: { x: number; z: number; r: number; a: number; v: number; y: number }[]
  constructor(places: { x: number; z: number }[]) {
    this.list = Array.from({ length: FLOCK }, (_, i) => ({ ...places[i % places.length], r: 7 + (i * 37 % 13), a: i * 2.4, v: (i % 2 ? 1 : -1) * (0.32 + (i * 7 % 5) * 0.06), y: 8 + (i * 13 % 6) }))
    const b = new Batch(), d = new Batch()
    b.blob(0xffffff, 0.2, { sz: 2.2 }).cone(0xe9a02a, 0.07, 0.3, { z: 0.42, rx: Math.PI / 2 }, 5).box(0xe4e7ea, 0.24, 0.05, 0.4, { z: -0.55 })
    for (const k of [-1, 1]) b.prism(0xf4f6f7, k > 0 ? [[0.05, -0.2], [0.75, 0], [0.75, 0.28], [0.05, 0.26]] : [[-0.05, 0.26], [-0.75, 0.28], [-0.75, 0], [-0.05, -0.2]], 0.05, { rz: k * 0.45 }).prism(0xa9b2ba, k > 0 ? [[0, 0], [0.95, -0.42], [0.55, 0.12], [0, 0.28]] : [[0, 0.28], [-0.55, 0.12], [-0.95, -0.42], [0, 0]], 0.05, { x: k * 0.68, y: 0.31, rz: k * -0.12 })
    d.poly(0x000000, [[-1.4, -0.4], [0, -0.2], [1.4, -0.4], [0.7, 0.2], [0, 0.4], [-0.7, 0.2]])
    this.mesh = new InstancedMesh(b.geometry(), flat(), FLOCK); this.shadows = new InstancedMesh(d.geometry(), new MeshBasicMaterial({ color: 0x10141c, transparent: true, opacity: 0.18, depthWrite: false }), FLOCK)
    this.mesh.frustumCulled = this.shadows.frustumCulled = false
  }
  update(time: number, dt: number) {
    this.list.forEach((g, i) => {
      g.a += g.v * dt
      const x = g.x + Math.cos(g.a) * g.r, z = g.z + Math.sin(g.a) * g.r * 0.8, flap = Math.sin(time * 9 + i * 2) * (Math.sin(time * 0.5 + i) > 0 ? 1 : 0.15)
      q.setFromAxisAngle(UP, Math.atan2(-Math.sin(g.a) * g.v, Math.cos(g.a) * g.v))
      this.mesh.setMatrixAt(i, m4.compose(p.set(x, g.y + Math.sin(time * 0.7 + i) * 0.6, z), q, s.set(1.2, 0.7 + flap * 0.55, 1.2)))
      this.shadows.setMatrixAt(i, m4.compose(p.set(x + 2, 0.1, z + 1.4), q, s.setScalar(1.1)))
    })
    this.mesh.instanceMatrix.needsUpdate = this.shadows.instanceMatrix.needsUpdate = true
  }
}
/** Flags that fly from the poles that jetty() puts up. */
export class Flags {
  readonly root = new Group()
  private list: Mesh[] = []
  add(x: number, y: number, z: number, colour: Colour, w = 2.5, h = 1.5) {
    const g = new PlaneGeometry(w, h, 6, 1).translate(w / 2, 0, 0), m = new Mesh(g, new MeshLambertMaterial({ color: new Color(colour), side: DoubleSide, emissive: new Color(colour), emissiveIntensity: 0.25 }))
    m.position.set(x, y, z); m.castShadow = true; this.root.add(m); this.list.push(m)
  }
  update(time: number) {
    this.list.forEach((m, i) => {
      const at = m.geometry.attributes.position as BufferAttribute
      for (let k = 0; k < at.count; k++) { const x = at.getX(k); at.setZ(k, Math.sin(x * 2.2 - time * 5 + i) * 0.13 * x) }
      at.needsUpdate = true; m.geometry.computeVertexNormals(); m.rotation.y = -0.35 + Math.sin(time * 0.3 + i) * 0.12
    })
  }
}
/** A line drawn between two points, sagging when it's slack. */
export class Line {
  readonly mesh = new InstancedMesh(new Batch().box(0xf3e3b8, 0.13, 0.13, 1.06, { z: 0 }).geometry(), flat(), 10)
  constructor() { this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.visible = false }
  update(from: Vector3, to: Vector3, slack: number) {
    const at = (t: number, v: Vector3) => { v.lerpVectors(from, to, t); v.y = Math.max(0.08, v.y - slack * 4 * t * (1 - t)); return v }, a = new Vector3(), b = new Vector3()
    for (let i = 0; i < 10; i++) { at(i / 10, a); at((i + 1) / 10, b); const d = b.clone().sub(a), l = d.length() || 0.01; q.setFromUnitVectors(axis.set(0, 0, 1), d.divideScalar(l)); this.mesh.setMatrixAt(i, m4.compose(p.addVectors(a, b).multiplyScalar(0.5), q, s.set(1, 1, l))) }
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
export function dispose(o: Object3D) { o.traverse(m => { if (m instanceof Mesh) { m.geometry.dispose(); for (const x of [m.material].flat() as (Material & { map?: { dispose(): void } })[]) { x.map?.dispose(); x.dispose() } } }) }
