import { closest, Hull, meet, Rope } from '../sea/Hull'
import type { Drive, HullDef } from '../sea/Hull'
import type { Land } from '../sea/Land'
import { ahead, angle, clamp, far, Sea, Wake } from '../sea/Sea'
import type { Point, Pose } from '../sea/Sea'
import { DEPTH, E, harbour, RING, START, STATION, W, WIDTH } from './Harbour'
import { Traffic } from './Traffic'

/** The tug, and what it moves. None of the ships has a working engine until it's out at sea. */
export const TUG: HullDef = { length: 11, width: 5, mass: 20, thrust: 5.4, astern: 4.4, ease: 0.12, drag: 0.042, side: 1.6, turn: 3.6, settle: 2.4, bank: 0.012, squat: 0.05 }
const big = (length: number, width: number, mass: number): HullDef => ({ length, width, mass, thrust: 0.55, astern: 0, ease: 0.075, drag: 0.012, side: 0.42, turn: 0.12, settle: 0.45, bank: 0.002, squat: 0 })
export type ShipKind = 'coaster' | 'cargo' | 'cruise'
export const SHIPS: Record<ShipKind, HullDef & { name: string }> = {
  coaster: { ...big(36, 10, 80), name: 'Rolla Coaster' }, cargo: { ...big(64, 14, 165), name: 'Box Populi' }, cruise: { ...big(78, 15, 215), name: 'Buffet Royale' },
}
const RAFT: HullDef = { length: 5.2, width: 4.4, mass: 1.2, thrust: 0, astern: 0, ease: 0.3, drag: 0.05, side: 0.9, turn: 0, settle: 1.6, bank: 0, squat: 0 }
const TURTLE: HullDef = { ...RAFT, length: 6.4, width: 2.6 }

/** Where ships lie: against Box Quay and the cruise terminal, and out at sea. */
export const BERTHS = { boxes: { x: 170, z: 46, yaw: E }, cruises: { x: 160, z: 292, yaw: E }, sea: { x: 416, z: 170, yaw: E } } satisfies Record<string, Pose>
export type Berth = keyof typeof BERTHS
/** A ship lies this far off the quay's edge. */
const berthOf = (to: Berth, kind: ShipKind): Pose => { const b = BERTHS[to], off = SHIPS[kind].width / 2 + 0.7; return { ...b, z: b.z + (to === 'boxes' ? off : to === 'cruises' ? -off : 0) } }
/** A ship to move, or people to rescue. */
export type Job = { kind: 'ship'; ship: ShipKind; from: Pose | Berth; to: Berth } | { kind: 'capsized' | 'raft'; at: Point; souls: number }
export type ShiftId = 'wharf' | 'turtle' | 'cruise' | 'plank' | 'pier'
export interface ShiftDef { id: ShiftId; name: string; jobs: Job[]; traffic: number; par: number; /** Half the height of the swell (m). */ chop: number }
/** par: the time to beat (s), a little slower than the pilot in tests/bot.test.mjs. */
export const SHIFTS: ShiftDef[] = [
  { id: 'wharf', name: 'Tug of Wharf', traffic: 1, chop: 0.12, par: 100, jobs: [{ kind: 'ship', ship: 'coaster', from: { x: 366, z: 171, yaw: W }, to: 'boxes' }] },
  { id: 'turtle', name: 'Turned Turtle', traffic: 2, chop: 0.2, par: 230, jobs: [{ kind: 'capsized', at: { x: 398, z: 214 }, souls: 4 }, { kind: 'ship', ship: 'cargo', from: { x: 412, z: 112, yaw: W }, to: 'boxes' }] },
  { id: 'cruise', name: 'Cruise Control', traffic: 3, chop: 0.24, par: 260, jobs: [{ kind: 'ship', ship: 'cruise', from: { x: 414, z: 248, yaw: W }, to: 'cruises' }, { kind: 'raft', at: { x: 424, z: 84 }, souls: 3 }] },
  { id: 'plank', name: 'Plank Goodness', traffic: 2, chop: 0.62, par: 300, jobs: [{ kind: 'raft', at: { x: 430, z: 206 }, souls: 5 }, { kind: 'ship', ship: 'cargo', from: { x: 408, z: 92, yaw: -0.95 }, to: 'boxes' }, { kind: 'capsized', at: { x: 276, z: 246 }, souls: 3 }] },
  { id: 'pier', name: 'Pier Pressure', traffic: 4, chop: 0.34, par: 400, jobs: [{ kind: 'ship', ship: 'cargo', from: 'boxes', to: 'sea' }, { kind: 'capsized', at: { x: 430, z: 60 }, souls: 4 }, { kind: 'ship', ship: 'cruise', from: { x: 414, z: 252, yaw: W }, to: 'cruises' }] },
]
/** A tug that hits something harder than this (m/s) pays for it. A ship scratches far sooner. */
export const KNOCK = 3.2, SCRAPE = 1.7
/** The most that a tow rope takes (kN). A steady pull is about 125. Going flat out with the line slack is over 170 with a big ship, and never with the little one. */
export const PARTS = 172
const REACH = 17 // how far the crew can throw a line (m)
const SLOW = 3.4 // the fastest that anybody can be fished out (m/s)
const CREEP = 1.8 // and that lines can be passed (m/s)
const RAFTED = 100 // seconds that a raft holds together
export const starsFor = (def: ShiftDef, time: number, scratches: number) => [true, time <= def.par, scratches === 0]

export type Bill = 'quay' | 'buoy' | 'boat' | 'paint' | 'ducks' | 'buffet'
/** What you pay for hitting, how much (£), and why. */
export const BILLS: Record<Bill, { cost: number; why: string }> = {
  quay: { cost: 50, why: 'The quay was there first' }, buoy: { cost: 250, why: 'That buoy marked something' }, boat: { cost: 400, why: 'That boat had a bow' },
  paint: { cost: 800, why: 'She’d just been painted' }, ducks: { cost: 2000, why: 'That one was full of rubber ducks' }, buffet: { cost: 1500, why: 'There goes the buffet' },
}

/** Where a rope is made fast: the hook behind the wheelhouse, and either end of a ship (1 is the bow). */
export const hook = (h: Pose) => ahead(h, -1.8)
export const cleat = (h: Hull, end: number) => ahead(h, end * (h.def.length / 2 - 0.8))

export class Ship {
  readonly kind: ShipKind
  readonly hull: Hull
  readonly to: Berth
  /** Where it has to go. */
  readonly berth: Pose
  /** idle: waiting its turn. adrift: ours to move. moored: done, and tied up. leaving: done, under its own steam. */
  state: 'idle' | 'adrift' | 'moored' | 'leaving' | 'gone' = 'idle'
  readonly wake: Wake
  /** Containers over the side. */
  lost = 0
  constructor({ ship, from, to }: Job & { kind: 'ship' }) { this.kind = ship; this.to = to; this.berth = berthOf(to, ship); this.hull = new Hull(SHIPS[ship], typeof from === 'string' ? berthOf(from, ship) : from); this.wake = new Wake(0.3, SHIPS[ship].width / 2) }
  /** How far out of its berth it is: along the quay and off it (m), and turned (rad). Either way round will do. */
  get out() {
    const { hull: h, berth: b } = this, dx = h.x - b.x, dz = h.z - b.z, s = Math.sin(b.yaw), c = Math.cos(b.yaw), a = Math.abs(angle(h.yaw - b.yaw))
    return { along: dx * s + dz * c, off: dx * c - dz * s, turn: Math.min(a, Math.PI - a) }
  }
  get fits() { const { along, off, turn } = this.out; return this.to === 'sea' ? Math.hypot(along, off) < 17 : Math.abs(along) < 10 && Math.abs(off) < 9 && turn < 0.28 }
}
/** Somebody who would like to be somewhere else. look: what they're wearing. */
export interface Soul extends Point { id: number; look: number; state: 'water' | 'raft' | 'aboard' | 'ashore' }
export type TargetKind = 'ship' | 'berth' | 'sea' | 'soul' | 'raft' | 'station'
export type EventType = 'job' | 'rope' | 'cast' | 'parted' | 'far' | 'steady' | 'home' | 'pickup' | 'ashore' | 'swamp' | 'breakup' | 'bump' | 'bill' | 'hoot' | 'edge' | 'done'
export interface ShiftEvent { type: EventType; at: Point; power?: number; bill?: Bill; soul?: Soul; ship?: Ship }

/** One shift: the whole game without any drawing. */
export class Shift {
  readonly def: ShiftDef
  readonly land: Land = harbour()
  readonly sea: Sea
  readonly tug = new Hull(TUG, START)
  readonly wake = new Wake(0.5, TUG.width / 2)
  readonly traffic: Traffic
  readonly ships: Ship[]
  /** The raft or the capsized boat, while there is one. */
  float?: { kind: 'capsized' | 'raft'; hull: Hull }
  /** How much of the raft is left, from 1 to 0. */
  health = 1
  souls: Soul[] = []
  events: ShiftEvent[] = []
  time = 0
  running = false
  done = false
  /** Index of the job being done. */
  job = 0
  /** Tied up while people climb out: the tug can't be driven. */
  busy = false
  rope?: { line: Rope; ship: Ship; end: number }
  /** How many times the rope has parted. */
  lost = 0
  readonly hits: Record<Bill, number> = { quay: 0, buoy: 0, boat: 0, paint: 0, ducks: 0, buffet: 0 }
  private readonly walls
  private grace = 0; private wait = 0; private told = -99

  constructor(def: ShiftDef) {
    this.def = def
    this.sea = new Sea(def.chop, (x, z) => clamp((this.land.shore(x, z) - 1) / 23, 0.12, 1) * (x < 318 ? 0.45 : 1)) // it's calmer behind the breakwater
    this.traffic = new Traffic(def.traffic)
    this.ships = def.jobs.filter(j => j.kind === 'ship').map(j => new Ship(j))
    this.sea.wakes.push(this.wake, ...this.traffic.movers.map(m => m.wake), ...this.ships.map(s => s.wake))
    this.walls = this.land.walls
    this.begin()
  }
  get task(): Job { return this.def.jobs[Math.min(this.job, this.def.jobs.length - 1)] }
  /** The ship that's being moved. */
  get ship() { return this.task.kind === 'ship' ? this.ships[this.def.jobs.slice(0, this.job).filter(j => j.kind === 'ship').length] : undefined }
  get aboard() { return this.souls.filter(s => s.state === 'aboard').length }
  get owed() { return (Object.keys(BILLS) as Bill[]).reduce((sum, b) => sum + this.hits[b] * BILLS[b].cost, 0) }
  get scratches() { return this.hits.paint + this.hits.ducks + this.hits.buffet }
  /** The end of the ship that a line would reach from here, if there is one. */
  get reach() {
    const { ship } = this
    if (!ship || this.done) return
    const [end, d] = [1, -1].map(e => [e, far(hook(this.tug), cleat(ship.hull, e))]).sort((a, b) => a[1] - b[1])[0]
    return d < REACH ? { ship, end, d } : undefined
  }
  /** Where the arrow points. */
  get target(): Point & { kind: TargetKind; r: number } {
    const { ship, tug, float } = this
    if (ship) {
      if (this.rope || far(ship.hull, ship.berth) < 46) return { x: ship.berth.x, z: ship.berth.z, kind: ship.to === 'sea' ? 'sea' : 'berth', r: 14 }
      return { ...ahead(ship.hull, ship.hull.def.length / 2 + 9), kind: 'ship', r: RING }
    }
    const wet = this.souls.filter(s => s.state === 'water').sort((a, b) => far(a, tug) - far(b, tug))[0]
    if (wet) return { x: wet.x, z: wet.z, kind: 'soul', r: 3 }
    if (float && this.souls.some(s => s.state === 'raft')) return { x: float.hull.x, z: float.hull.z, kind: 'raft', r: 9 }
    return { ...STATION, kind: 'station', r: RING }
  }
  private emit(type: EventType, more: Partial<ShiftEvent> = {}) { this.events.push({ type, at: { x: this.tug.x, z: this.tug.z }, ...more }) }
  /** The same, but no more than once in a while. */
  private tell(type: EventType, every = 6) { if (this.sea.time - this.told > every) { this.told = this.sea.time; this.emit(type) } }
  private at(p: Point, r: number, slow = CREEP) { return far(this.tug, p) < r && this.tug.speed < slow }

  /** Every ship but the one being moved is as solid as the quay. */
  private solid() { this.land.walls = [...this.walls, ...this.ships.filter(s => s !== this.ship && s.state !== 'gone' && s.state !== 'leaving').map(s => ({ ...s.hull.wall(), kind: 'ship' }))]; this.land.changed() }
  private begin() {
    const { task } = this
    this.wait = 0; this.souls = []; this.float = undefined; this.health = 1
    if (task.kind === 'ship') this.ship!.state = 'adrift'
    else {
      const { at, kind, souls } = task
      this.float = { kind, hull: new Hull(kind === 'raft' ? RAFT : TURTLE, { ...at, yaw: 0.7 }) }
      for (let i = 0; i < souls; i++) { const a = i / souls * Math.PI * 2 + 0.6, r = 5.5 + (i * 7 % 4) * 1.6; this.souls.push({ id: this.job * 10 + i, look: i, state: kind === 'raft' ? 'raft' : 'water', x: at.x + Math.cos(a) * r, z: at.z + Math.sin(a) * r }) }
    }
    this.solid()
  }
  private finish() {
    this.job++; this.done = this.job === this.def.jobs.length
    if (this.done) { this.float = undefined; this.solid() } else this.begin()
    this.emit(this.done ? 'done' : 'job')
  }
  private charge(bill: Bill, { x, z }: Point) { this.hits[bill]++; this.emit('bill', { bill, at: { x, z } }) }
  /** Throws a line to the ship, or lets it go. */
  toggle() {
    if (this.busy || this.done) return
    if (this.rope) { this.rope = undefined; this.emit('cast'); return }
    const { reach } = this
    if (!reach) { if (this.ship) this.tell('far', 1.5); return }
    this.rope = { line: new Rope(clamp(reach.d, 11, 16), 34), ship: reach.ship, end: reach.end }; this.running = true; this.emit('rope', { ship: reach.ship })
  }

  step(dt: number, input: Drive) {
    const { tug, sea, land, traffic, ship } = this
    if (this.busy || this.done) { input = IDLE; const k = Math.exp(-(this.busy ? 5 : 0.6) * dt); tug.vx *= k; tug.vz *= k; tug.spin *= k }
    else if (input.throttle || input.brake) this.running = true
    if (this.running && !this.done) this.time += dt
    sea.time += dt; this.grace -= dt
    this.edge()
    if (this.rope) {
      const { line, end } = this.rope, from = hook(tug), to = cleat(this.rope.ship.hull, end)
      line.step(tug, from, this.rope.ship.hull, to)
      if (line.tension > PARTS) { this.rope = undefined; this.lost++; this.emit('parted') }
    }
    const walls = land.walls
    const leaving = this.ships.filter(s => s.state === 'leaving').map(s => s.hull.wall())
    land.walls = [...walls, ...leaving, ...traffic.movers.map(m => m.wall)]
    tug.step(dt, input, sea, land, this.wake)
    land.walls = [...walls, ...leaving] // the traffic gets out of a ship's way: see Mover.step
    if (ship) ship.hull.step(dt, IDLE, sea, land, ship.wake)
    land.walls = walls
    this.wake.update(sea.time, { ...ahead(tug, -TUG.length * 0.42), yaw: tug.yaw }, tug.speed, 9.5)
    for (const s of this.ships) { if (s !== ship) this.rest(dt, s); if (s.state !== 'gone') s.wake.update(sea.time, { ...ahead(s.hull, s.hull.def.length * -0.44), yaw: s.hull.yaw }, s.hull.speed, 5) }
    const points = ship ? [-0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42].map(k => ({ ...ahead(ship.hull, ship.hull.def.length * k), yaw: 0, r: ship.hull.def.width / 2 })) : []
    for (const m of traffic.step(dt, sea, [tug, ...points])) this.emit('hoot', { at: { x: m.x, z: m.z } })
    if (this.done) return

    const { shore, wall, post, hit, felled } = tug.knocks, hard = Math.max(shore, wall, post)
    for (const p of felled) this.charge('buoy', p)
    if (hard > 0.8 && !felled.length) this.emit('bump', { power: hard })
    const owner = ({ ship: 'paint', quay: 'quay', boat: 'boat' } as const)[hit?.kind ?? ''], bill = shore > KNOCK ? 'quay' : wall > KNOCK ? owner : undefined // nobody pays for what sails into them
    if (bill && this.grace <= 0) { this.charge(bill, tug); this.grace = 1.2 }
    if (ship) this.move(dt, ship)
    else this.rescue(dt)
  }
  /** Past the edge of the map the tide brings you back. */
  private edge() {
    const { tug } = this, over = (v: number, most: number) => v < 6 ? 6 - v : v > most - 6 ? most - 6 - v : 0, x = over(tug.x, WIDTH), z = over(tug.z, DEPTH)
    if (!x && !z) return
    tug.push(x * tug.mass * 1.1, z * tug.mass * 1.1); this.tell('edge', 8)
  }
  /** Ships that aren't being moved: tied up, at anchor, or on their way. */
  private rest(dt: number, s: Ship) {
    const { hull, berth } = s
    if (s.state === 'leaving') {
      const turn = angle(E - hull.yaw)
      hull.step(dt, { steer: clamp(-turn * 1.5, -1, 1), throttle: Math.abs(turn) < 1 ? 1 : 0.4, brake: 0 }, this.sea)
      if (hull.x > WIDTH + 90) s.state = 'gone'
      return
    }
    if (s.state === 'gone') return
    hull.vx = hull.vz = hull.spin = 0
    if (s.state === 'moored') { // the winches ashore bring it in
      const k = Math.min(1, dt * 0.9), way = Math.abs(angle(berth.yaw - hull.yaw)) < Math.PI / 2 ? berth.yaw : berth.yaw + Math.PI
      hull.step(dt, IDLE, this.sea); hull.x += (berth.x - hull.x) * k; hull.z += (berth.z - hull.z) * k; hull.yaw += angle(way - hull.yaw) * k
    } else hull.step(dt, IDLE, this.sea)
  }
  /** Pulling or pushing the ship, until it's where it should be. */
  private move(dt: number, ship: Ship) {
    const { hull } = ship, met = meet(this.tug, hull, 0.05), { shore, wall, post, felled } = hull.knocks, hard = Math.max(shore, wall, felled.length ? 0 : post)
    for (const p of felled) this.charge('buoy', p)
    if (met > 0.7) this.emit('bump', { power: met })
    if (hard > 0.7) this.emit('bump', { power: hard * 2, at: { x: hull.x, z: hull.z } })
    if (this.grace <= 0 && (met > KNOCK || hard > SCRAPE)) { this.charge(met > KNOCK ? 'paint' : ship.kind === 'cruise' ? 'buffet' : 'ducks', met > KNOCK ? this.tug : hull); if (hard > SCRAPE && ship.kind !== 'cruise') ship.lost++; this.grace = 3 }
    const still = hull.speed < (ship.to === 'sea' ? 9 : CREEP)
    if (ship.fits && !still) this.tell('steady')
    this.wait = ship.fits && still ? this.wait + dt : 0
    if (this.wait < 0.6) return
    this.rope = undefined; ship.state = ship.to === 'sea' ? 'leaving' : 'moored'
    this.emit('home', { at: { x: hull.x, z: hull.z }, ship }); this.finish()
  }
  /** Fishing people out, or off their raft, and taking them to the lifeboat station. */
  private rescue(dt: number) {
    const { tug, float, sea } = this, w = tug.wall()
    if (float) {
      float.hull.step(dt, IDLE, sea, this.land); meet(tug, float.hull, 0.1)
      if (float.kind === 'raft') {
        const riders = this.souls.filter(s => s.state === 'raft')
        riders.forEach((s, i) => Object.assign(s, ahead(float.hull, [0.9, -0.9, 0, 1.2, -1.2][i % 5], [0.9, -0.8, 0, -1.1, 1.1][i % 5])))
        if (riders.length) {
          if (this.running) this.health -= dt / RAFTED + this.wake.height(float.hull.x, float.hull.z, sea.time) * dt * 0.5
          this.wait = this.at(float.hull, 10) ? this.wait + dt : 0
          if (this.wait > 0.5) { this.wait = 0; riders[0].state = 'aboard'; this.emit('pickup', { soul: riders[0], at: { x: riders[0].x, z: riders[0].z } }) }
        }
        if (this.health <= 0) { for (const s of riders) s.state = 'water'; this.emit('breakup', { at: { x: float.hull.x, z: float.hull.z } }); this.float = undefined }
      }
    }
    for (const s of this.souls) if (s.state === 'water') {
      const [p] = closest(w.x0, w.z0, w.x1, w.z1, s.x, s.z, s.x, s.z), dx = s.x - p[0], dz = s.z - p[1], d = Math.hypot(dx, dz) || 1
      if (d < w.r + 1.7) {
        if (tug.speed < SLOW) { s.state = 'aboard'; this.emit('pickup', { soul: s, at: { x: s.x, z: s.z } }); continue }
        s.x += dx / d * dt * 9; s.z += dz / d * dt * 9; this.tell('swamp', 3) // the bow wave carries them out of the way
      } else if (d < 13 && tug.speed < SLOW) { s.x -= dx / d * dt * 0.9; s.z -= dz / d * dt * 0.9 } // they swim for it
    }
    if (this.souls.some(s => s.state === 'water' || s.state === 'raft')) return
    if (!this.busy && this.at(STATION, RING)) { this.busy = true; this.wait = 0.4 }
    if (!this.busy || (this.wait -= dt) > 0) return
    this.wait = 0.42
    const next = this.souls.find(s => s.state === 'aboard')
    if (next) { next.state = 'ashore'; this.emit('ashore', { soul: next }) } else { this.busy = false; this.finish() }
  }
  /** Puts the tug back on clear water near by, pointing at the open sea. A tow is let go. */
  recover() {
    const { tug, land, ship } = this
    let best: Point = START, least = Infinity
    for (let a = 0; a < 16; a++) for (let d = 0; d < 80; d += 4) { const p = ahead({ x: tug.x, z: tug.z, yaw: a / 16 * Math.PI * 2 }, d); if (d < least && land.clear(p) > 5 && (!ship || far(closestTo(ship.hull, p), p) > 14) && p.x > 10 && p.z > 10 && p.x < WIDTH - 10 && p.z < DEPTH - 10) { best = p; least = d } }
    const open = (yaw: number) => { let d = 0; while (d < 50 && land.clear(ahead({ ...best, yaw }, d)) > 3) d += 4; return d - Math.abs(angle(yaw - tug.yaw)) * 6 }
    const ways = Array.from({ length: 12 }, (_, i) => tug.yaw + i / 12 * Math.PI * 2)
    tug.put({ x: best.x, z: best.z, yaw: ways.reduce((a, b) => open(b) > open(a) ? b : a) }); this.rope = undefined; this.wait = 0
  }
}
const closestTo = (h: Hull, p: Point): Point => { const w = h.wall(), [q] = closest(w.x0, w.z0, w.x1, w.z1, p.x, p.z, p.x, p.z); return { x: q[0], z: q[1] } }
const IDLE: Drive = { steer: 0, throttle: 0, brake: 0 }
