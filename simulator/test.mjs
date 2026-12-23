// The redesigned simulator must give the same numbers as the original engine in source/.
import assert from 'node:assert'
import fs from 'node:fs'
import * as now from './model.js'
import { PRESETS, rateSeries, whyChanged, percent } from './params.js'
const old = { exports: {} }; new Function('module', fs.readFileSync(new URL('../source/simulator/model.js', import.meta.url), 'utf8'))(old)
const was = old.exports, { DEF, CONST } = now
const same = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m)
const cases = [...PRESETS.map(s => s.p), ...['zn-cu', 'fe-cu', 'zn-fe'].flatMap(pair => [{ salt: 0, oxygen: 0 }, { pH: 4, temp: 45, flow: 10, hours: 168 }, { salt: 2000, area: 2, gap: 36, rf: 100000, hours: 1 }].map(q => ({ ...DEF, pair, ...q })))]
for (const p of cases) {
  const a = now.simulate(p, CONST), b = was.simulate(p, CONST)
  same(a, b, JSON.stringify(p)); same(now.csv(a, 'X', 0), was.csv(b, 'X', 0)); same(now.sensitivity(p, CONST), was.sensitivity(p, CONST))
  const r = rateSeries(a); let s = 0; for (let j = 1; j < r.length; j++) s += (r[j] + r[j - 1]) / 2 * (a.t[j] - a.t[j - 1])
  assert(Math.abs(s / p.hours * 1000 - a.rate) < 1e-6 * a.rate, 'the rate curve must average to the reported rate')
}
const d = now.parseCsv(now.csv(now.simulate({ ...DEF, flow: 2 }, { ...CONST, delta: 0.03 }), 'T1', 0))
same(now.fit({ ...DEF, flow: 2 }, CONST, d), was.fit({ ...DEF, flow: 2 }, CONST, d))
assert.throws(() => now.parseCsv('a,b\n1,2')); assert.equal(percent(0, 5), null)
const R = q => now.simulate({ ...PRESETS[4].p, ...q }, CONST)
assert.match(whyChanged(R({}), R({ flow: 3 })), /oxygen supply limit/)
console.log(`ok: ${cases.length} configurations match the original engine exactly`)
