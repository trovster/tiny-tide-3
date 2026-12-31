import { Euler, Group, Vector3 } from 'three'
import { CREAM, DARK, GLASS, RED, STEEL, WHITE, WOOD, YELLOW } from './Scenery'
import { Batch, flat, shade } from './Shapes'
import type { Colour, Place } from './Shapes'
import type { Hull } from './Hull'

type XZ = [number, number]
/** Shared by everything afloat, so one call lights it all up at night. */
const paint = flat()
export const paintMood = (glow: number) => { paint.color.setRGB(1 + glow * 1.5, 1 + glow * 1.15, 1 + glow * 0.75) }
export const solid = (b: Batch) => b.mesh(paint)
export const model = (b: Batch) => { const g = new Group(); g.rotation.order = 'YXZ'; g.add(solid(b)); return g }
/** Puts a model where its hull is, `t` of the way through the current step. */
export function pose(g: Group, h: Hull, t = 1) { const { x, y, z, yaw, pitch, roll } = h.between(t); g.position.set(x, y, z); g.rotation.set(-pitch, yaw, -roll) }

/** The outline of a hull seen from above, bow along +z: `w` wide and `l` long. blunt: how square the bow is, 0 to 1. */
export const outline = (w: number, l: number, blunt = 0): XZ[] => {
  const h = w / 2, half: XZ[] = [[h * 0.82, -l / 2], [h, -l * 0.2], [h, l * 0.12], [h * (0.8 + blunt * 0.12), l * 0.3], [h * (0.36 + blunt * 0.36), l * 0.44]]
  return [...half, [0, l / 2], ...half.map(([x, z]): XZ => [-x, z]).reverse()]
}
export const scaled = (list: XZ[], x: number, z = x): XZ[] => list.map(([a, b]) => [a * x, b * z])
/** A hull with its deck let in below the rail: `deep` from the keel to the rail. */
export function body(b: Batch, w: number, l: number, deep: number, { side, stripe, rail, deck, blunt = 0, sunk = 0.3 }: { side: Colour; stripe: Colour; rail: Colour; deck: Colour; blunt?: number; sunk?: number }, place: Place = {}) {
  const out = outline(w, l, blunt), y = place.y ?? 0
  b.prism(stripe, scaled(out, 0.74, 0.8), deep * 0.45, { ...place, y }, 1.2)
  b.prism(side, scaled(out, 0.88, 0.89), deep * 0.55, { ...place, y: y + deep * 0.45 }, 1.1, deck)
  const inner = scaled(out, 0.84, 0.9)
  out.forEach((_, i) => { // the rail, all the way round
    const j = (i + 1) % out.length, [ax, az] = out[i], [bx, bz] = out[j], [cx, cz] = inner[i], [dx, dz] = inner[j]
    b.box(rail, w * 0.09, sunk, Math.hypot(bx - ax, bz - az) * 1.02, { x: (place.x ?? 0) + (ax + bx + cx + dx) / 4, y: y + deep, z: (place.z ?? 0) + (az + bz + cz + dz) / 4, ry: Math.atan2(bx - ax, bz - az) })
  })
}
/** A sail or a flag standing up along the boat, its corners given as [along, up]. */
export const sail = (b: Batch, colour: Colour, corners: XZ[], place: Place) => {
  const pts = corners.map(([z, y]): XZ => [y, z]), area = pts.reduce((s, [x, z], i) => { const [u, w] = pts[(i + 1) % pts.length]; return s + x * w - u * z }, 0)
  b.prism(colour, area > 0 ? pts : [...pts].reverse(), 0.08, { ...place, rz: Math.PI / 2 })
}
const fenders = (b: Batch, x: number, y: number, at: number[], r = 0.42) => { for (const s of [-1, 1]) for (const z of at) b.cylinder(DARK, r, 0.24, { x: s * x - 0.12, y, z, rz: -Math.PI / 2 }, 10) }
/** A tyre or a lifebuoy, round the middle of `place`: a ring, and a centre that stands out on both sides, so that no two faces are in the same place. */
export function ring(b: Batch, colour: Colour, r: number, thick: number, centre: Colour, hole: number, place: Place) {
  const { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0 } = place
  for (const [c, wide, t] of [[colour, r, thick], [centre, hole, thick + 0.04]] as const) { const o = new Vector3(0, -t / 2, 0).applyEuler(new Euler(rx, ry, rz, 'YXZ')); b.cylinder(c, wide, t, { ...place, x: x + o.x, y: y + o.y, z: z + o.z }, 12) }
}
const lifebuoy = (b: Batch, x: number, y: number, z: number) => ring(b, 0xe5772e, 0.42, 0.12, WHITE, 0.2, { x, y, z, rz: -Math.PI / 2 })

/** The red boat from the logo: wheelhouse forward, and a long open deck behind it for whatever has to go. */
export const DECK = 0.95 // how high its deck is (m)
export function delivery(colour: Colour = RED) {
  const b = new Batch(), y = DECK
  body(b, 3.9, 9.4, 1.5, { side: colour, stripe: 0x7c1f1a, rail: colour, deck: 0xc79a62, blunt: 0.5, sunk: 0.34 }, { y: y - 1.5 })
  b.poly(0xf3e2bd, scaled(outline(3.4, 8.7, 0.5), 1).filter(([, z]) => z > 1), { y: y + 0.2 })
  for (let i = 0; i < 6; i++) b.box(shade(0xc79a62, 0.88 + (i % 3) * 0.1), 0.48, 0.02, 5.2, { x: -1.3 + i * 0.52, y, z: -1.8 })
  // Wheelhouse, with a red roof and a yellow flag.
  b.taper(CREAM, 2.3, 1.75, 2, 2.1, 1.7, { y, z: 1.9 }).box(GLASS, 2.34, 0.62, 1.4, { y: y + 0.92, z: 1.95 }).box(0x9fd0d8, 1.8, 0.56, 0.08, { y: y + 0.95, z: 2.84, rx: -0.09 }).box(colour, 2.7, 0.2, 2.5, { y: y + 1.75, z: 1.95 }).box(shade(colour, 1.2), 2.2, 0.06, 2, { y: y + 1.95, z: 1.95 })
  b.cylinder(DARK, 0.07, 2.2, { x: -0.8, y: y + 1.9, z: 1.2 }, 6).box(YELLOW, 0.06, 0.5, 0.95, { x: -0.8, y: y + 3.5, z: 0.7 }).cylinder(YELLOW, 0.24, 0.8, { x: 0.75, y: y + 1.95, z: 1.2 }, 9).cylinder(DARK, 0.26, 0.16, { x: 0.75, y: y + 2.75, z: 1.2 }, 9)
  b.box(WHITE, 1.1, 0.1, 0.22, { x: 0, y: y + 2.3, z: 2.2, ry: 0.4 }).cylinder(STEEL, 0.05, 0.4, { y: y + 1.95, z: 2.2 }, 6)
  lifebuoy(b, 1.18, y + 0.7, 1.3)
  b.cylinder(DARK, 0.17, 0.4, { y: y + 0.2, z: 3.9 }, 8).cylinder(DARK, 0.17, 0.42, { y, z: -4.2 }, 8).cylinder(0xe9dfc6, 0.36, 0.16, { x: 0.9, y, z: -4 }, 10)
  for (const s of [-1, 1]) b.box(CREAM, 0.05, 0.2, 7.4, { x: s * 1.93, y: y - 0.28, z: -0.7 })
  fenders(b, 1.98, y - 0.35, [-3, -0.4, 2], 0.34)
  return b
}
/** The islands' ferry: a car deck with a ramp at each end, and a bridge across the middle. */
export function ferry() {
  const b = new Batch(), y = 1.7, l = 22, w = 7.6
  body(b, w, l, 2.9, { side: 0x1f3f63, stripe: 0xa3392e, rail: WHITE, deck: 0x6f7a80, blunt: 1, sunk: 0.7 }, { y: y - 2.9 })
  for (const x of [-1.5, 0, 1.5]) for (let z = -7; z <= 7; z += 2) b.box(0xe8e2d0, 0.1, 0.02, 1, { x, y, z })
  for (const s of [-1, 1]) b.box(STEEL, 4.2, 0.18, 2.4, { y: y + 0.4, z: s * 9.3, rx: s * -0.55 }).box(YELLOW, 4.26, 0.22, 0.3, { y: y + 1, z: s * 10.2, rx: s * -0.55 }) // ramps, up
  // Down both sides, and the bridge over the cars.
  for (const s of [-1, 1]) { b.box(WHITE, 1, 2.7, 11, { x: s * 3, y }); for (let i = 0; i < 5; i++) b.box(GLASS, 1.04, 0.7, 1.3, { x: s * 3, y: y + 1.4, z: -4.2 + i * 2.1 }); lifebuoy(b, s * 3.58, y + 0.9, 4.9) }
  b.box(WHITE, 7.1, 0.3, 11.4, { y: y + 2.7 }).box(0xd9e4e6, 6.5, 0.04, 10.8, { y: y + 3 }).box(WHITE, 5.4, 1.7, 3.4, { y: y + 3, z: 1.6 }).box(GLASS, 5.5, 0.75, 3.5, { y: y + 3.6, z: 1.6 }).box(RED, 5.9, 0.24, 3.9, { y: y + 4.7, z: 1.6 })
  b.cylinder(RED, 0.75, 1.9, { y: y + 3, z: -2.6 }, 12).cylinder(DARK, 0.77, 0.4, { y: y + 4.9, z: -2.6 }, 12).box(WHITE, 1.54, 0.34, 0.4, { y: y + 3.9, z: -2.6 }).cylinder(WHITE, 0.1, 3, { y: y + 4.9, z: 1.6 }, 7).box(WHITE, 1.8, 0.14, 0.3, { y: y + 6.6, z: 1.6, ry: 0.5 })
  for (let i = 0; i < 4; i++) b.box([0xc79a62, 0xd9a868][i % 2], 1.6, 0.4, 0.5, { x: i < 2 ? -1.6 : 1.6, y: y + 3.04, z: i % 2 ? -4.4 : -3.2 })
  for (const [x, z, c] of [[-1.1, -7, 0x4fb0c9], [1.1, -5.6, 0xf0b43c], [-1.1, 6.6, 0xe98a7a], [1.1, 7.6, 0x74b98a]]) b.box(c, 1.6, 0.6, 3, { x, y: y + 0.25, z }).taper(GLASS, 1.5, 0.5, 1.8, 1.3, 1.3, { x, y: y + 0.85, z }).box(c, 1.3, 0.06, 1.2, { x, y: y + 1.33, z })
  fenders(b, 3.75, 0.9, [-6, -2, 2, 6], 0.55)
  return b
}
/** A few planks and some barrels. */
export function raft() {
  const b = new Batch()
  for (const s of [-1, 1]) for (const z of [-1.5, 0, 1.5]) b.cylinder([0x3f7fc1, 0xe5772e, 0x3f8f86][z + 1.5 | 0] ?? 0x3f7fc1, 0.46, 1.2, { x: s * 1.2 - 0.6, y: 0.02, z, rz: -Math.PI / 2 }, 10)
  for (let i = 0; i < 7; i++) b.box(shade(0xb98a57, 0.86 + (i * 5 % 4) * 0.07), 3.7, 0.16, 0.56, { y: 0.44, z: -1.86 + i * 0.62, ry: (i % 3 - 1) * 0.015 })
  b.box(0x8a6a48, 0.2, 0.12, 4.2, { x: 1.2, y: 0.6 }).box(0x8a6a48, 0.2, 0.12, 4.2, { x: -1.2, y: 0.6 }).cylinder(DARK, 0.12, 0.4, { y: 0.6, z: 1.9 }, 7)
  return b
}
/** A trawler: a wheelhouse aft, a gantry, a net drum and lobster pots on deck. */
export function trawler(colour: Colour) {
  const b = new Batch(), y = 1.5
  body(b, 4.6, 14, 2.6, { side: colour, stripe: 0xa3392e, rail: WHITE, deck: 0x9a7550, blunt: 0.6, sunk: 0.5 }, { y: -1.1 })
  for (let i = 0; i < 7; i++) b.box(shade(0x9a7550, 0.86 + (i % 3) * 0.09), 0.46, 0.02, 9.5, { x: -1.5 + i * 0.5, y, z: 0.2 })
  b.box(WHITE, 2.9, 1.9, 3, { y, z: -4 }).box(GLASS, 2.95, 0.7, 2.4, { y: y + 1, z: -3.75 }).box(colour, 3.2, 0.2, 3.4, { y: y + 1.9, z: -4 }).box(shade(WHITE, 0.92), 2.7, 0.06, 2.9, { y: y + 2.1, z: -4 })
  b.cylinder(0xe5772e, 0.4, 1.1, { x: -0.7, y: y + 2.1, z: -4.8 }, 10).cylinder(DARK, 0.42, 0.25, { x: -0.7, y: y + 3.2, z: -4.8 }, 10).box(WHITE, 1.3, 0.12, 0.28, { x: 0.5, y: y + 2.6, z: -3.9, ry: 0.5 })
  lifebuoy(b, 1.52, y + 0.9, -4.6)
  b.cylinder(0xd8a24a, 0.13, 6.2, { y, z: -2 }, 8, 0.08).box(0xd8a24a, 0.14, 0.14, 5, { y: y + 3.4, z: 0.3, rx: -0.22 })
  b.cylinder(STEEL, 0.55, 2.3, { x: -1.15, y: y + 0.55, z: -6, rz: -Math.PI / 2 }, 12).cylinder(0x3f8f6a, 0.8, 1.7, { x: -0.85, y: y + 0.55, z: -6, rz: -Math.PI / 2 }, 12)
  for (const [x, z, h] of [[-1, 0.3, 0], [0.1, 0.1, 0], [1.18, 0.4, 0], [-0.9, 2, 0], [0.3, 1.9, 0], [-0.4, 0.4, 0.8]]) b.box(0xc79a62, 0.95, 0.75, 0.95, { x, y: y + h, z, ry: x * 0.1 }).box([0x4fb0c9, 0xe5772e, 0x3f8f6a][(x * 10 & 3) % 3], 0.98, 0.2, 0.98, { x, y: y + h + 0.28, z, ry: x * 0.1 })
  b.cylinder(0xe9dfc6, 0.5, 0.2, { y, z: 4.3 }, 10).cylinder(DARK, 0.18, 0.5, { y, z: 5.4 }, 8)
  fenders(b, 2.3, 0.55, [-4, -1, 2])
  return b
}
/** Too much engine, and a windscreen. */
export function speedboat(colour: Colour) {
  const b = new Batch(), y = 0.85
  body(b, 2.6, 7, 1.2, { side: colour, stripe: WHITE, rail: shade(colour, 0.85), deck: 0xe9dfc6, sunk: 0.14 }, { y: y - 1.2 })
  b.poly(shade(colour, 1.12), scaled(outline(2.3, 6.4), 1).filter(([, z]) => z > 0.5), { y: y + 0.12 }).box(WHITE, 0.5, 0.02, 2, { y: y + 0.13, z: 1.8 })
  b.box(GLASS, 1.9, 0.5, 0.1, { y: y + 0.1, z: 0.6, rx: -0.6 }).box(0x9fd0d8, 1.6, 0.3, 0.05, { y: y + 0.2, z: 0.67, rx: -0.6 })
  for (const s of [-1, 1]) b.box(WHITE, 0.7, 0.34, 0.6, { x: s * 0.5, y, z: -0.6 }).box(colour, 0.74, 0.46, 0.16, { x: s * 0.5, y: y + 0.2, z: -0.95 }).box(DARK, 0.5, 0.7, 0.6, { x: s * 0.5, y: y - 0.1, z: -3.5 }).box(WHITE, 0.52, 0.12, 0.62, { x: s * 0.5, y: y + 0.4, z: -3.5 })
  b.blob(0xf0b48a, 0.24, { x: 0.5, y: y + 0.95, z: -0.5 }).box(0xe5772e, 0.5, 0.5, 0.35, { x: 0.5, y: y + 0.3, z: -0.55 })
  return b
}
/** A ketch with coloured sails, let right out so that they show from above. */
export function yacht(colour: Colour) {
  const b = new Batch(), y = 1, tan = colour, out = 0.95
  body(b, 3.6, 11, 1.7, { side: 0x2b3f63, stripe: 0xa3392e, rail: WOOD, deck: 0xc79a62, sunk: 0.2 }, { y: -0.7 })
  b.taper(WHITE, 1.9, 0.7, 3.6, 1.7, 3.3, { y, z: -0.2 }).box(GLASS, 1.92, 0.24, 2.6, { y: y + 0.25, z: -0.2 }).box(WOOD, 1.5, 0.08, 1, { y: y + 0.7, z: -0.4 }).box(DARK, 1.7, 0.03, 1.8, { y: y + 0.02, z: -3.2 }).box(WOOD, 0.12, 0.12, 2.2, { y: y + 0.2, z: 5.9 })
  b.cylinder(0xd8a24a, 0.12, 9.5, { y, z: 1.2 }, 8, 0.07).cylinder(0xd8a24a, 0.1, 6, { y, z: -3.6 }, 8, 0.06)
  sail(b, tan, [[-0.2, 1.6], [-3.8, 1.8], [-2.8, 6.2], [-0.2, 8.8]], { y, z: 1.2, ry: out }); sail(b, shade(tan, 1.15), [[0.3, 8.4], [5, 0.7], [0.7, 1]], { y, z: 1.2, ry: 0.16 }); sail(b, shade(tan, 0.9), [[-0.2, 1.4], [-2.4, 1.6], [-1.6, 4], [-0.2, 5.4]], { y, z: -3.6, ry: out })
  b.box(0xd8a24a, 0.12, 0.12, 3.7, { x: -Math.sin(out) * 1.9, y: y + 1.55, z: 1.2 - Math.cos(out) * 1.9, ry: out })
  return b
}
/** Something small on a mooring: a rowing boat, a day boat or a yacht with its sails down. */
export function moored(kind: number, colour: Colour, b = new Batch()) {
  if (kind === 0) {
    body(b, 1.8, 4, 0.8, { side: colour, stripe: shade(colour, 0.7), rail: WOOD, deck: 0x8a6a48, sunk: 0.14 }, { y: -0.3 })
    for (const z of [-1.1, 0, 0.9]) b.box(0xd9b98a, 1.3, 0.08, 0.36, { y: 0.54, z })
    for (const s of [-1, 1]) b.box(0xd9b98a, 0.08, 0.06, 2.6, { x: s * 0.4, y: 0.66, z: -0.2, ry: s * 0.08 })
  } else if (kind === 1) {
    body(b, 2.3, 5.8, 1.1, { side: WHITE, stripe: colour, rail: colour, deck: 0xd9b98a, sunk: 0.16 }, { y: -0.35 })
    b.box(WHITE, 1.4, 0.9, 1.5, { y: 0.75, z: 0.5 }).box(GLASS, 1.45, 0.4, 1.2, { y: 1.1, z: 0.6 }).box(colour, 1.6, 0.1, 1.8, { y: 1.65, z: 0.5 }).box(DARK, 0.5, 0.6, 0.5, { y: 0.7, z: -2.93 }).box(0xe5772e, 0.7, 0.3, 0.7, { x: -0.3, y: 0.75, z: -1.4 })
  } else {
    body(b, 2.4, 7.4, 1.2, { side: colour, stripe: 0x9b3b30, rail: WHITE, deck: 0xc79a62, sunk: 0.14 }, { y: -0.4 })
    b.taper(WHITE, 1.4, 0.5, 2.6, 1.2, 2.4, { y: 0.8, z: 0.3 }).box(GLASS, 1.42, 0.2, 1.9, { y: 0.95, z: 0.3 }).cylinder(0xe9e4d8, 0.09, 8, { y: 0.8, z: 0.9 }, 7).box(shade(colour, 1.1), 0.32, 0.32, 2.9, { y: 2, z: -0.8 }).box(DARK, 1.2, 0.03, 1.4, { y: 0.83, z: -2.3 })
  }
  return b
}
