import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [S, H, M, R, T] } = await modules(['sea/Sea', 'sea/Hull', 'game/Harbour', 'game/Shift', 'game/Traffic'])
after(() => server.close())
const DT = 1 / 120, idle = { steer: 0, throttle: 0, brake: 0 }, { far, ahead } = S, name = p => `${p.x.toFixed(0)},${p.z.toFixed(0)}`
const land = M.harbour(), kinds = s => s.events.splice(0).map(e => e.type)
/** A shift of these jobs and nothing else, on a flat sea with no traffic. */
const shift = (...jobs) => new R.Shift({ id: 'wharf', name: '', jobs, traffic: 0, par: 99, chop: 0 })
const run = (s, seconds, input = idle, until) => { for (let t = 0; t < seconds; t += DT) { s.step(DT, { ...idle, ...input }); if (until?.(s)) return t } return seconds }
const coaster = { kind: 'ship', ship: 'coaster', from: { x: 400, z: 170, yaw: M.W }, to: 'boxes' }, people = kind => ({ kind, at: { x: 400, z: 170 }, souls: 3 })
/** The tug in front of the ship with a line on it, both pointing west. */
const towing = (job = coaster) => { const s = shift(job), b = R.cleat(s.ship.hull, 1); s.tug.put({ x: b.x - 11, z: b.z, yaw: M.W }); s.toggle(); assert(s.rope, 'no line'); return s }

test('harbour: buoys, rocks, moorings and the places to go are all on clear water', () => {
  for (const [i, o] of land.posts.entries()) { assert(land.shore(o.x, o.z) > o.r + 1, `${o.kind} ashore at ${name(o)}`); for (const w of land.walls) assert(H.clearOf(o, w) > o.r, `${o.kind} on a ${w.kind} at ${name(o)}`); for (const p of land.posts.slice(i + 1)) assert(far(o, p) > o.r + p.r - 1.2, `two things at ${name(o)}`) }
  for (const w of land.walls) if (w.kind === 'boat') assert(Math.min(land.shore(w.x0, w.z0), land.shore(w.x1, w.z1)) > w.r + 0.5, `a mooring ashore at ${name({ x: w.x0, z: w.z0 })}`)
  assert(land.clear(M.STATION) > 4 && land.clear(M.START) > 5)
  for (const { jobs } of R.SHIFTS) for (const j of jobs) if (j.at) { assert(land.clear(j.at) > 14, `too tight at ${name(j.at)}`); assert(land.route(M.START, j.at, 5), `no way to ${name(j.at)}`) }
})
test('harbour: every ship starts afloat, and has room in its berth', () => {
  for (const def of R.SHIFTS) for (const { hull, berth, to, kind } of new R.Shift(def).ships) for (const p of [hull, { ...berth }]) for (const k of [-0.42, 0, 0.42]) { const at = ahead(p, hull.def.length * k); assert(land.shore(at.x, at.z) >= hull.def.width / 2 + 0.5, `${def.name}: ${kind} to ${to} touches at ${name(at)}`) }
})
test('traffic: every route keeps off the land, the quays and the buoys', () => {
  for (const [n, r] of T.routes.entries()) {
    const m = new T.Mover(r, 0), sea = new S.Sea(0), half = T.KINDS[r.kind].width / 2
    for (let t = 0; t < 240; t += DT * 2) { m.step(DT * 2, sea, []); const w = m.wall; for (const p of [{ x: w.x0, z: w.z0 }, { x: w.x1, z: w.z1 }]) assert(land.clear(p) > half, `route ${n} (${r.kind}) hits something at ${name(p)}`) }
  }
})
test('rope: it only reaches so far, takes either end, and comes off again', () => {
  const s = shift(coaster); s.toggle(); assert(!s.rope); assert(kinds(s).includes('far'))
  for (const end of [1, -1]) { const b = R.cleat(s.ship.hull, end); s.tug.put({ x: b.x - end * 11, z: b.z, yaw: M.W }); s.toggle(); assert.equal(s.rope.end, end); s.toggle(); assert(!s.rope) }
})
test('towing: a ship is slow to start, follows, and carries on when the tug lets go', () => {
  const s = towing(), { hull } = s.ship, from = hull.x
  run(s, 2, { throttle: 1 }); assert(hull.speed < 2, `${hull.speed.toFixed(1)} m/s already`)
  run(s, 20, { throttle: 1 }); assert(from - hull.x > 40, `only moved ${(from - hull.x).toFixed(0)} m`); assert(hull.speed > 3 && hull.speed < 7)
  const v = hull.speed, x = hull.x; s.toggle(); run(s, 6, { throttle: 1 }); assert(x - hull.x > v * 3, 'it stopped too soon')
})
test('towing: a steady pull holds, and a running start parts the rope', () => {
  const s = towing({ ...coaster, ship: 'cruise' }); run(s, 15, { throttle: 1 }); assert(s.rope && !s.lost)
  // Flat out from right under the bow, with the line slack: too much for a big ship's rope, and never for the little one's.
  for (const [ship, parts] of [['coaster', 0], ['cargo', 1], ['cruise', 1]]) { const f = towing({ ...coaster, ship }), b = R.cleat(f.ship.hull, 1); f.tug.put({ x: b.x - 5, z: b.z, yaw: M.W }); run(f, 6, { throttle: 1 }); assert.equal(f.lost, parts, ship); assert.equal(!f.rope, !!parts) }
})
test('pushing: the tug can lean on a ship and move it sideways', () => {
  const s = shift(coaster), { hull } = s.ship; s.tug.put({ x: 400, z: 180, yaw: M.N }); run(s, 12, { throttle: 1 })
  assert(170 - hull.z > 5, `moved ${(170 - hull.z).toFixed(1)} m`); assert.equal(s.owed, 0, 'a gentle push is free')
})
test('traffic: a ship under way isn’t stopped by a little boat, and moves it aside', () => {
  const s = new R.Shift({ id: 'wharf', name: '', jobs: [coaster], traffic: 2, par: 99, chop: 0 }), { hull } = s.ship, [, boat] = s.traffic.movers
  hull.vx = -5; Object.assign(boat, { x: hull.x - 30, z: hull.z + 1, speed: 0 }) // stopped right in front
  const alone = towing(); alone.rope = undefined; alone.tug.put({ x: 430, z: 230, yaw: 0 }); alone.ship.hull.vx = -5
  run(s, 6); run(alone, 6)
  assert(Math.abs(hull.x - alone.ship.hull.x) < 1, 'the ship was held up'); assert(H.clearOf(boat, hull.wall()) > 0, 'still under the bow'); assert.equal(s.owed, 0)
})
test('berthing: near enough, straight enough and slow enough, either way round', () => {
  const tied = (more, v = 0) => { const s = shift(coaster), { hull, berth } = s.ship; hull.put({ ...berth, ...Object.fromEntries(Object.entries(more).map(([k, d]) => [k, berth[k] + d])) }); hull.vx = v; run(s, 0.7); return s.done }
  assert(tied({})); assert(tied({ x: 7, z: 5, yaw: 0.2 })); assert(tied({ yaw: Math.PI })); assert(!tied({ x: 14 })); assert(!tied({ z: 12 })); assert(!tied({ yaw: 0.5 })); assert(!tied({}, 4))
  const s = shift(coaster); s.ship.hull.put({ ...s.ship.berth, z: s.ship.berth.z + 6 }); const { hull, berth } = s.ship; run(s, 9); assert(far(hull, berth) < 0.5, 'the winches bring it in')
})
test('scratches: a hard landing costs a container of ducks and a star, and a soft one doesn’t', () => {
  for (const [v, hit] of [[0.8, 0], [3.6, 1]]) { const s = shift(coaster), { hull } = s.ship; hull.put({ x: 100, z: 68, yaw: M.N }); hull.vz = -v; run(s, 12); assert.equal(s.hits.ducks, hit, `at ${v} m/s`); assert.equal(s.ships[0].lost, hit); assert.equal(R.starsFor(s.def, 1, s.scratches)[2], !hit) }
})
test('rescue: people are only fished out by a slow tug, and get off at the lifeboat station', () => {
  const s = shift(people('capsized')), by = () => ({ x: s.souls[0].x + 14, z: s.souls[0].z, yaw: M.W })
  s.tug.put(by()); s.tug.vx = -9; run(s, 2, { throttle: 1 }); assert.equal(s.souls[0].state, 'water', 'too fast'); assert(kinds(s).includes('swamp'))
  for (const o of s.souls) { s.tug.put({ x: o.x + 3, z: o.z, yaw: M.W }); run(s, 0.1) }
  assert.equal(s.aboard, 3); assert.equal(s.target.kind, 'station'); s.tug.put({ ...M.STATION, yaw: M.W }); run(s, 3); assert(s.done)
})
test('raft: everybody hops aboard from a tug that has stopped, but it won’t wait for ever', () => {
  const s = shift(people('raft')); s.tug.put({ x: 408, z: 170, yaw: M.N }); run(s, 3); assert.equal(s.aboard, 3)
  const late = shift(people('raft')); late.running = true; run(late, 60); assert(late.float, 'too soon'); run(late, 60); assert(!late.float); assert(late.souls.every(o => o.state === 'water'))
})
test('reset: it always puts the tug on clear water, away from the ship', () => {
  for (const p of [{ x: 200, z: 170 }, { x: 150, z: 20 }, { x: 2, z: 2 }, { x: 400, z: 170 }, { x: 318, z: 60 }]) { const s = shift(coaster); s.tug.put({ ...p, yaw: 0 }); s.recover(); assert(land.clear(s.tug) > 4, name(s.tug)); assert(!s.rope) }
})
