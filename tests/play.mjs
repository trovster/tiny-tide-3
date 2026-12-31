// Lets the bot work whole shifts and prints how it got on: node tests/play.mjs [shift number]
import { modules } from './harness.mjs'
const { server, result: [{ Shift, SHIFTS }, { Bot }] } = await modules(['game/Shift', 'game/Bot'])
const DT = 1 / 120, only = process.argv[2]
for (const def of only ? [SHIFTS[only - 1]] : SHIFTS) {
  const s = new Shift(def), bot = new Bot(s), log = {}
  let pull = 0, wall = performance.now(), last = 0
  while (!s.done && s.time < 500) {
    s.step(DT, bot.input(DT)); pull = Math.max(pull, s.rope?.line.tension ?? 0)
    for (const e of s.events.splice(0)) { log[e.type] = (log[e.type] ?? 0) + 1; if (process.env.V && !['hoot', 'bump'].includes(e.type)) console.log(s.time.toFixed(1), e.type, e.bill ?? '', e.at.x.toFixed(0), e.at.z.toFixed(0)) }
    if (process.env.V && s.time - last > 6) { last = s.time; const h = s.ship?.hull; console.log('  ', s.time.toFixed(0), `tug ${s.tug.x.toFixed(0)},${s.tug.z.toFixed(0)} ${s.tug.speed.toFixed(1)}`, h ? `ship ${h.x.toFixed(0)},${h.z.toFixed(0)} yaw ${h.yaw.toFixed(2)} ${h.speed.toFixed(1)} out ${Object.values(s.ship.out).map(v => v.toFixed(1))}` : '', s.rope ? s.rope.line.tension.toFixed(0) : '-') }
  }
  console.log(def.name.padEnd(15), s.done ? 'done' : `STUCK at ${s.tug.x.toFixed(0)},${s.tug.z.toFixed(0)} job ${s.job}`, `${s.time.toFixed(1)}s of ${def.par}`, `parted ${s.lost}`, `owed £${s.owed}`, `pull ${pull.toFixed(0)}`, JSON.stringify(s.hits), JSON.stringify(log), `${((performance.now() - wall) / 1000).toFixed(1)}s to run`)
}
await server.close()
process.exit(0)
