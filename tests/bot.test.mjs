import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ Shift, SHIFTS }, { Bot }] } = await modules(['game/Shift', 'game/Bot'])
after(() => server.close())
const DT = 1 / 120
for (const def of SHIFTS) test(`the bot finishes ${def.name} inside the time to beat`, () => {
  const shift = new Shift(def), bot = new Bot(shift)
  while (!shift.done && shift.time < def.par * 1.5) shift.step(DT, bot.input(DT))
  assert(shift.done, 'not finished'); assert(shift.time <= def.par, `${shift.time.toFixed(1)} s`); assert(shift.time > def.par * 0.8, `par is too kind: ${shift.time.toFixed(1)} s`)
  assert(shift.owed < 1000, `owes £${shift.owed}`)
})
