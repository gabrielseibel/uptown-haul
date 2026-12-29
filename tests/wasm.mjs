// The compiled core that the browser really runs: delivers the cattle and then the house by autopilot
import assert from 'node:assert'
import create from '../src/core.js'

const core = await create()
const at = i => core.HEAPF32[(core._state() >> 2) + i]
const run = job => { let t = 0; while (at(0) === job && t < 400) { core._step(1 / 60, 0, 0, 0, 0, 1); t += 1 / 60 } return t }

let t = run(0)
assert.equal(at(0), 1, 'cattle delivered')
assert.equal(at(2), 4800)
console.log(`ok    6 cows delivered in ${t.toFixed(0)} s, $${at(2)}`)
t = run(1)
assert.equal(at(0), 2, 'house delivered')
assert.ok(at(2) > 450000)
console.log(`ok    house delivered in ${t.toFixed(0)} s, $${at(2)}`)
