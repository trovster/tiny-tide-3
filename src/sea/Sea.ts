/** The water: a swell that everything floats on, and the wakes that boats leave across it. Nothing in here is drawn. See Water.ts. */
export interface Point { x: number; z: number }
/** yaw: atan2(x, z) of the way it points. +x is east and +z is south, so 0 is south, and turning left adds to it. */
export interface Pose extends Point { yaw: number }
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** The same angle, between -π and π. */
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
/** A point `d` ahead of a pose, and `left` of that. */
export const ahead = (p: Pose, d: number, left = 0): Point => ({ x: p.x + Math.sin(p.yaw) * d + Math.cos(p.yaw) * left, z: p.z + Math.cos(p.yaw) * d - Math.sin(p.yaw) * left })

/** Each train of waves: the way it goes (rad), its length (m) and its share of the height. Water.ts draws the same ones. */
export const WAVES = ([[0.5, 31, 0.5], [1.75, 19, 0.32], [-0.7, 11.5, 0.18]] as const).map(([way, length, share]) => {
  const k = Math.PI * 2 / length
  return { x: Math.sin(way) * k, z: Math.cos(way) * k, rate: Math.sqrt(9.81 * k) * 0.8, share }
})

const GAP = 1.6 // metres between marks
const SPREAD = 2.3 // how fast the two arms part (m/s)
const CREST = 1.5 // half the width of an arm (m)
export const LIFE = 7 // seconds until a wake is gone
export interface Mark extends Point { /** To its left. */ nx: number; nz: number; power: number; born: number }

/** The V behind a boat, as a trail of marks that spread out as they age. */
export class Wake {
  /** Oldest first. A mark without power is a gap in the trail. */
  readonly marks: Mark[] = []
  /** The highest it gets (m), and half the width of the boat that makes it (m). */
  readonly size: number
  readonly beam: number
  constructor(size: number, beam: number) { this.size = size; this.beam = beam }
  static arm(beam: number, age: number) { return beam + SPREAD * age }
  /** p: where the stern is. speed: through the water (m/s), and full: the speed that makes the most of it. */
  update(time: number, p: Pose, speed: number, full: number) {
    while (this.marks.length && time - this.marks[0].born > LIFE) this.marks.shift()
    const last = this.marks.at(-1), power = speed < 1.4 ? 0 : clamp(speed / full, 0, 1.15) * this.size
    if (last && (far(last, p) < GAP || !power && !last.power)) return
    this.marks.push({ x: p.x, z: p.z, nx: Math.cos(p.yaw), nz: -Math.sin(p.yaw), power, born: time })
  }
  /** How far it lifts the water here (m). */
  height(x: number, z: number, time: number) {
    let most = 0
    for (const m of this.marks) {
      const dx = x - m.x, dz = z - m.z
      if (!m.power || Math.abs(dx) + Math.abs(dz) > 32 || Math.abs(dz * m.nx - dx * m.nz) > GAP * 0.7) continue
      const age = time - m.born, d = (Math.abs(dx * m.nx + dz * m.nz) - Wake.arm(this.beam, age)) / CREST
      if (Math.abs(d) < 1) most = Math.max(most, m.power * (1 - age / LIFE) * (1 - d * d) ** 2)
    }
    return most
  }
}

export class Sea {
  time = 0
  /** Half the height of the swell (m). */
  chop: number
  readonly wakes: Wake[] = []
  /** 0 on the shore to 1 out at sea: the water is calmer by the land. */
  private open: (x: number, z: number) => number
  constructor(chop: number, open: (x: number, z: number) => number = () => 1) { this.chop = chop; this.open = open }
  swell(x: number, z: number) {
    let h = 0
    for (const w of WAVES) h += w.share * Math.sin(w.x * x + w.z * z - w.rate * this.time)
    return h * this.chop * this.open(x, z)
  }
  /** How high the water is (m), without a boat's own wake. */
  height(x: number, z: number, own?: Wake) {
    let h = this.swell(x, z)
    for (const w of this.wakes) if (w !== own) h += w.height(x, z, this.time)
    return h
  }
}
