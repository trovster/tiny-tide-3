import { Group } from 'three'
import { body, DECK, outline, scaled, solid } from '../sea/Fleet'
import { CREAM, DARK, GLASS, RED, WHITE, YELLOW } from '../sea/Scenery'
import { Batch, seeded, shade } from '../sea/Shapes'
import type { Colour, Place } from '../sea/Shapes'
import { SHIPS } from './Shift'
import type { ShipKind } from './Shift'

const BOXES = [0xdf3b30, 0x2f6f9f, 0xe5772e, 0x3f8f6a, 0xffbe3d, 0x6b4f8c, 0x4fb0c9, 0xe9dfc6, 0xb5533f]
const SKIN = [0xf0b48a, 0x8a5a3c, 0xd9a072, 0xf4c7a0, 0x6b4630], CLOTHES = [0x3f7fc1, 0xe98a7a, 0x74b98a, 0xa883e0, 0x4fb0c9, 0xffbe3d]

/** The tug from the logo: tyres all the way round, a white wheelhouse and a tall black funnel. */
export function tug() {
  const b = new Batch(), y = DECK + 0.25
  body(b, 5, 11, 2, { side: RED, stripe: 0x7c1f1a, rail: RED, deck: 0xb08a5e, blunt: 0.75, sunk: 0.5 }, { y: y - 2 })
  b.poly(0xc79a62, scaled(outline(4.3, 10, 0.75), 1).filter(([, z]) => z > 1.6), { y: y + 0.3 })
  for (let i = 0; i < 7; i++) b.box(shade(0xb08a5e, 0.88 + (i % 3) * 0.1), 0.5, 0.02, 4.4, { x: -1.5 + i * 0.5, y, z: -2.9 })
  // Wheelhouse, funnel and mast.
  b.box(WHITE, 3, 1.1, 3.6, { y, z: 1.3 }).taper(WHITE, 2.7, 1.7, 2.5, 2.4, 2.1, { y: y + 1.1, z: 1.7 }).box(GLASS, 2.62, 0.72, 2, { y: y + 1.75, z: 1.72 }).box(0x9fd0d8, 1.9, 0.62, 0.08, { y: y + 1.8, z: 2.85, rx: -0.1 }).box(RED, 3.1, 0.24, 3, { y: y + 2.8, z: 1.7 }).box(shade(RED, 1.2), 2.5, 0.06, 2.4, { y: y + 3.04, z: 1.7 })
  b.cylinder(DARK, 0.62, 2.7, { y: y + 0.6, z: -0.5 }, 12).cylinder(YELLOW, 0.65, 0.75, { y: y + 1.9, z: -0.5 }, 12).cylinder(0x0c0d10, 0.42, 0.05, { y: y + 3.3, z: -0.5 }, 12)
  b.cylinder(WHITE, 0.08, 2.4, { x: 0.8, y: y + 3, z: 0.9 }, 6).box(WHITE, 1.3, 0.1, 0.22, { x: -0.4, y: y + 3.4, z: 1.6, ry: 0.5 }).cylinder(YELLOW, 0.2, 0.3, { x: 0.8, y: y + 5.3, z: 0.9 }, 8)
  // The hook, a coil of rope and a winch.
  b.box(YELLOW, 1, 0.9, 0.7, { y, z: -1.9 }).cylinder(DARK, 0.2, 0.5, { y: y + 0.6, z: -2 }, 8).cylinder(0xe9dfc6, 0.5, 0.22, { x: -1.1, y, z: -3.6 }, 11).cylinder(0xe9dfc6, 0.36, 0.2, { x: -1.1, y: y + 0.22, z: -3.6 }, 11).cylinder(DARK, 0.2, 0.55, { y: y + 0.3, z: 4.3 }, 8)
  for (const s of [-1, 1]) { b.box(CREAM, 0.06, 0.22, 8.6, { x: s * 2.47, y: y - 0.12, z: -0.7 }); b.cylinder(0xe5772e, 0.42, 0.12, { x: s * 1.53 - (s > 0 ? 0 : 0.12), y: y + 0.6, z: 0.4, rz: -Math.PI / 2 }, 12) }
  // Tyres with red middles.
  const tyre = (place: Place) => b.cylinder(DARK, 0.6, 0.36, place, 12).cylinder(RED, 0.26, 0.4, place, 10)
  for (const s of [-1, 1]) for (const z of [-4, -2.3, -0.6, 1.1, 2.7]) tyre({ x: s * (z > 2 ? 2.4 : 2.62) - 0.18, y: y - 0.4, z, rz: -Math.PI / 2 })
  for (const [x, z, a] of [[1.65, 4.35, 0.75], [-1.65, 4.35, -0.75], [0.55, 5.3, 0.25], [-0.55, 5.3, -0.25]]) tyre({ x: x - Math.sin(a) * 0.1, y: y - 0.35, z: z - Math.cos(a) * 0.1, ry: a, rx: Math.PI / 2 })
  return b
}

/** Where every container stands on a ship, from the bottom up and with the first to fall last. */
function stack(kind: ShipKind) {
  const rand = seeded(kind === 'cargo' ? 91 : 17), [across, along, high, first] = kind === 'cargo' ? [5, 7, 3, -14.5] : [3, 3, 2, -4.5], list: { x: number; y: number; z: number; c: number }[] = []
  for (let l = 0; l < high; l++) for (let k = 0; k < along; k++) for (let i = 0; i < across; i++) if (l < 1 || rand() < (l === 1 ? 0.86 : 0.5) && list.some(o => o.z === first + k * 6.5 && o.x === (i - (across - 1) / 2) * 2.55 && o.y === (l - 1) * 2.5)) list.push({ x: (i - (across - 1) / 2) * 2.55, y: l * 2.5, z: first + k * 6.5, c: BOXES[Math.floor(rand() * BOXES.length)] })
  return list
}
const STACKS = { cargo: stack('cargo'), coaster: stack('coaster') }
export const container = (b: Batch, c: Colour, p: Place, long = 6.1) => { b.box(c, 2.4, 2.4, long, p); for (const e of [-1, 0, 1]) b.box(shade(c, 0.8), 2.46, 2.42, 0.16, { ...p, x: (p.x ?? 0) + Math.sin(p.ry ?? 0) * e * long * 0.36, z: (p.z ?? 0) + Math.cos(p.ry ?? 0) * e * long * 0.36 }); return b }
/** What's still on board, once `lost` of them have gone. */
export function cargo(kind: ShipKind, lost: number) {
  const b = new Batch(), y = kind === 'cargo' ? 4.4 : 3
  if (kind !== 'cruise') for (const o of STACKS[kind].slice(0, STACKS[kind].length - lost * 2)) container(b, o.c, { x: o.x, y: y + o.y, z: o.z })
  return solid(b)
}
const bridge = (b: Batch, w: number, d: number, floors: number, place: Place, roof: Colour) => {
  const { y = 0, z = 0 } = place
  for (let i = 0; i < floors; i++) { b.box(WHITE, w, 2.3, d, { y: y + i * 2.3, z }).box(GLASS, w + 0.06, 0.7, d * 0.86, { y: y + i * 2.3 + 1.1, z }).box(GLASS, w * 0.9, 0.7, d + 0.06, { y: y + i * 2.3 + 1.1, z }) }
  b.box(roof, w + 1.6, 0.3, d + 0.8, { y: y + floors * 2.3, z })
}
function freighter(kind: 'coaster' | 'cargo') {
  const { length: l, width: w } = SHIPS[kind], large = kind === 'cargo', b = new Batch(), y = large ? 4.4 : 3, side = large ? 0x1f5f8f : 0x2f7d5b, aft = -l / 2 + (large ? 8 : 6)
  body(b, w, l, y + 2, { side, stripe: 0xa3392e, rail: shade(side, 1.25), deck: 0x8b5b4a, blunt: 0.55, sunk: 0.8 }, { y: -2 })
  b.poly(0x9d6a56, scaled(outline(w * 0.86, l * 0.93, 0.55), 1).filter(([, z]) => z > l * 0.28), { y: y + 0.4 })
  for (const s of [-1, 1]) b.box(WHITE, 0.08, 0.5, l * 0.62, { x: s * (w / 2 + 0.02), y: y - 1.1, z: -l * 0.06 })
  bridge(b, w * 0.72, large ? 6 : 4, large ? 4 : 2, { y, z: aft }, RED)
  const top = y + (large ? 4 : 2) * 2.3
  b.box(WHITE, w * 0.98, 0.9, 1.6, { y: top - 2, z: aft + (large ? 2.6 : 1.7) }).cylinder(side, large ? 1.3 : 0.85, large ? 4 : 2.6, { y: y + (large ? 7 : 3), z: aft - (large ? 4.6 : 3.2) }, 12).cylinder(YELLOW, large ? 1.34 : 0.89, 0.9, { y: y + (large ? 9 : 4.3), z: aft - (large ? 4.6 : 3.2) }, 12).cylinder(DARK, large ? 1.34 : 0.89, 0.6, { y: y + (large ? 11 : 5.6), z: aft - (large ? 4.6 : 3.2) }, 12)
  b.cylinder(WHITE, 0.14, 4, { y: top + 0.3, z: aft }, 7).box(WHITE, 2.4, 0.2, 0.36, { y: top + 2.6, z: aft, ry: 0.4 })
  // Bow: winches, an anchor each side, and a mast.
  b.cylinder(WHITE, 0.18, 6, { y: y + 0.4, z: l * 0.36 }, 7).cylinder(DARK, 0.3, 0.7, { y: y + 0.4, z: l / 2 - 1.6 }, 8).cylinder(DARK, 0.3, 0.7, { y, z: -l / 2 + 1 }, 8)
  for (const s of [-1, 1]) b.cylinder(0x3f8f6a, 0.6, 1.6, { x: s * w * 0.17 - 0.8, y: y + 0.95, z: l * 0.4, rz: -Math.PI / 2 }, 10).box(DARK, 0.3, 1, 0.8, { x: s * w * 0.34, y: y - 1.4, z: l * 0.385 }).box(0xe5772e, 1.2, 1.1, 3.4, { x: s * w * 0.42, y: y + 1.6, z: aft - 0.5 })
  return b
}
/** The cruise ship, with a pool, a slide, and somewhere to lie down for everybody. */
function liner() {
  const { length: l, width: w } = SHIPS.cruise, b = new Batch(), y = 5, rand = seeded(5)
  body(b, w, l, y + 2, { side: WHITE, stripe: 0x1f3f63, rail: WHITE, deck: 0xc79a62, blunt: 0.35, sunk: 0.6 }, { y: -2 })
  for (const s of [-1, 1]) { b.box(0x2f8fb0, 0.1, 0.7, l * 0.62, { x: s * (w / 2 + 0.03), y: y - 1.2, z: -l * 0.06 }); for (let i = 0; i < 22; i++) b.box(GLASS, 0.12, 0.6, 1, { x: s * (w / 2 + 0.02), y: 2, z: -30 + i * 2.2 }) }
  // Decks, each a little smaller than the one under it.
  const tiers: [number, number, number][] = [[w - 1.4, l * 0.78, -2], [w - 2.4, l * 0.7, -3], [w - 3.2, l * 0.6, -4]]
  tiers.forEach(([tw, tl, z], i) => { const h = y + i * 2.4; b.prism(WHITE, scaled(outline(tw, tl, 0.4), 1), 2.4, { y: h, z }, 1, 0xd8b98a); for (const s of [-1, 1]) for (let k = 0; k < tl / 2.2 - 4; k++) b.box(GLASS, 0.1, 1, 1.5, { x: s * (tw / 2 + 0.01), y: h + 0.8, z: z - tl * 0.42 + k * 2.1 }) })
  const top = y + 7.2
  // Lifeboats.
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.blob(0xe5772e, 0.9, { x: s * (w / 2 - 0.3), y: y + 1.5, z: -20 + i * 6.4, sz: 2.5, sx: 0.8 }).box(WHITE, 1.2, 0.3, 4, { x: s * (w / 2 - 0.35), y: y + 0.9, z: -20 + i * 6.4 })
  // The bridge, right across.
  b.box(WHITE, w + 1.4, 1.8, 3.4, { y: top - 2.6, z: 19.5 }).box(GLASS, w + 1.5, 0.8, 3.5, { y: top - 1.7, z: 19.5 }).box(0x2f8fb0, w + 1.5, 0.2, 3.7, { y: top - 0.8, z: 19.5 })
  // The pool, with a slide into it.
  b.box(0xf3e2bd, 8.4, 0.3, 12, { y: top, z: 8 }).box(0x35c3dc, 6, 0.1, 8, { y: top + 0.3, z: 8 }).box(0x7be3ee, 2, 0.12, 0.3, { x: -1, y: top + 0.32, z: 9 }).box(0x7be3ee, 1.6, 0.12, 0.3, { x: 1.4, y: top + 0.32, z: 6.4 })
  for (let i = 0; i < 9; i++) { const a = i * 0.7; b.box([YELLOW, 0xf29f05][i % 2], 1.1, 0.24, 1.3, { x: 3.2 + Math.cos(a) * 1.5, y: top + 3.6 - i * 0.38, z: 1.4 + Math.sin(a) * 1.5 + i * 0.12, ry: -a, rx: 0.2 }) }
  b.cylinder(WHITE, 0.3, 3.8, { x: 3.2, y: top, z: 1.4 }, 8).box(WHITE, 1.4, 0.2, 1.4, { x: 4.4, y: top + 3.7, z: 1 })
  for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, z = 2.6 + (i >> 1) * 0.92, c = CLOTHES[i * 5 % 6]; b.box(c, 1.5, 0.16, 0.6, { x: s * 4.7, y: top + 0.35, z }); if (rand() < 0.55) b.box(SKIN[i % 5], 0.9, 0.2, 0.34, { x: s * 4.6, y: top + 0.5, z }).blob(SKIN[i % 5], 0.2, { x: s * 5.2, y: top + 0.65, z }) }
  for (const [x, z] of [[-3.6, 14.8], [0, 15.2], [3.6, 14.8], [-4, -2], [-1.6, -2.4]]) b.cylinder(WHITE, 0.08, 2, { x, y: top, z }, 6).cone([RED, YELLOW, 0x4fb0c9][Math.abs(x * 10 | 0) % 3], 1.4, 0.7, { x, y: top + 1.9, z }, 9)
  for (const [x, z, c] of [[-0.8, 7, 0], [1.6, 10, 1], [-1.8, 10.4, 2]]) b.cylinder([0xe98a7a, YELLOW, 0x74b98a][c], 0.7, 0.24, { x, y: top + 0.38, z }, 11).blob(SKIN[c], 0.24, { x, y: top + 0.75, z })
  // A helipad on the bow, a tennis court, and two funnels.
  b.disc(0x3b6f8a, 3.2, 0, 29.5, y + 0.62, 20).disc(0xffffff, 2.7, 0, 29.5, y + 0.64, 20).disc(0x3b6f8a, 2.4, 0, 29.5, y + 0.66, 20).box(0xffffff, 0.4, 0.02, 2, { x: -0.7, y: y + 0.68, z: 29.5 }).box(0xffffff, 0.4, 0.02, 2, { x: 0.7, y: y + 0.68, z: 29.5 }).box(0xffffff, 1.2, 0.02, 0.4, { y: y + 0.68, z: 29.5 })
  b.box(0x3f8f6a, 6.4, 0.08, 9, { y: top, z: -19 }).box(0xb5533f, 5, 0.1, 7.4, { y: top, z: -19 }).box(WHITE, 5, 0.12, 0.12, { y: top, z: -19 }).box(0xffffff, 6, 0.8, 0.06, { y: top, z: -19 })
  for (const z of [-7, -12.4]) b.prism(RED, scaled(outline(3.4, 4.6, 0.8), 1), 4.4, { y: top, z }, 0.86, DARK).prism(WHITE, scaled(outline(3.44, 4.64, 0.8), 0.95), 0.8, { y: top + 2.4, z }, 0.98)
  b.cylinder(WHITE, 0.16, 5, { y: top, z: 17 }, 7).box(WHITE, 3, 0.2, 0.4, { y: top + 3.4, z: 17, ry: 0.4 }).cylinder(DARK, 0.3, 0.7, { y: y + 0.6, z: l / 2 - 1.8 }, 8).cylinder(DARK, 0.3, 0.7, { y: y + 0.6, z: -l / 2 + 1 }, 8)
  return b
}
/** Bow and stern of a ship, and how high up a rope is made fast. */
export const RAIL: Record<ShipKind, number> = { coaster: 3.4, cargo: 4.8, cruise: 5.6 }
export function ship(kind: ShipKind) { const g = new Group(); g.rotation.order = 'YXZ'; g.add(solid(kind === 'cruise' ? liner() : freighter(kind))); return g }

/** A dinghy with its keel in the air. */
export function turtle() {
  const b = new Batch(), out = outline(2.6, 6.4, 0.2)
  b.prism(shade(YELLOW, 0.8), out, 0.5, { y: -0.2 }, 0.92).prism(YELLOW, scaled(out, 0.92), 0.55, { y: 0.3 }, 0.6).box(CREAM, 0.16, 0.5, 4, { y: 0.8, z: -0.1 }).box(DARK, 0.1, 0.9, 0.5, { y: 0.7, z: -2.5 })
  return b
}
/** Somebody in a lifejacket. y = 0 is their feet, or their waist if they're swimming. */
export function person(look: number, swimming = false) {
  const b = new Batch(), skin = SKIN[look % 5], c = CLOTHES[look * 5 % 6]
  if (!swimming) b.box(shade(c, 0.6), 0.62, 0.7, 0.4)
  const y = swimming ? -0.1 : 0.7
  b.taper(0xf07a22, 1, 0.95, 0.66, 0.8, 0.5, { y }).box(CREAM, 1.02, 0.14, 0.68, { y: y + 0.42 }).blob(skin, 0.38, { y: y + 1.3 }).blob([0x3a2a20, 0xd8a24a, 0x1c1c20, 0xa8502a, 0xe9dfc6][look % 5], 0.39, { y: y + 1.42, z: -0.08, sy: 0.8 })
  for (const s of [-1, 1]) b.box(skin, 0.2, 0.95, 0.2, { x: s * 0.6, y: y + 0.6, rz: s * -0.5 }) // waving
  return b
}
export function duck(b: Batch) { b.blob(YELLOW, 0.6, { y: 0.25, sz: 1.25, sy: 0.8 }).blob(YELLOW, 0.4, { y: 0.95, z: 0.4 }).cone(0xf07a22, 0.2, 0.4, { y: 0.9, z: 0.72, rx: Math.PI / 2 }, 6).cone(YELLOW, 0.3, 0.5, { y: 0.3, z: -0.75, rx: -1 }, 6) }
