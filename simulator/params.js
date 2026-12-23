// What the interface knows about each parameter, preset and output. The physics is in model.js.
import { PAIRS, DEF, CONST } from './model.js'

export const WATER = [
  { id: 'temp', n: 'Temperature', u: '°C', min: 2, max: 45, step: 1, d: 0, tip: 'Warmer water carries oxygen faster but holds less of it.' },
  { id: 'pH', n: 'pH', u: '', min: 4, max: 10, step: 0.1, d: 1, tip: 'Below about pH 5.5, acid attacks the metal even without oxygen.' },
  { id: 'salt', n: 'Salinity', u: 'mg/L', min: 0, max: 2000, step: 10, d: 0, tip: 'Sodium chloride. Salt makes water conduct and weakens the protective film.' },
  { id: 'minerals', n: 'Dissolved minerals', u: 'mg/L', min: 0, max: 400, step: 10, d: 0, tip: 'Other dissolved solids, such as hardness. They add conductivity and help a film form.' },
  { id: 'oxygen', n: 'Dissolved oxygen', u: '% sat', min: 0, max: 120, step: 5, d: 0, tip: 'Percent of what the water holds in air at this temperature. Oxygen takes up the electrons at the cathode.' },
  { id: 'flow', n: 'Water flow', u: 'cm/s', min: 0, max: 10, step: 0.5, d: 1, tip: 'Speed past the electrodes. Zero is still water with the pump off.' },
]
export const CELL = [
  { id: 'area', n: 'Exposed surface', u: 'cm²', min: 0.25, max: 2, step: 0.25, d: 2, tip: 'Bare metal window on each coupon. The rest is coated.' },
  { id: 'gap', n: 'Electrode separation', s: 'Separation', u: 'mm', min: 20, max: 36, step: 1, d: 0, tip: 'Distance between the two metal faces.' },
]
export const MODEL = [
  { id: 'delta', n: 'Still water layer', u: 'mm', min: 0.005, max: 0.2, step: 0.005, d: 2, scale: 10, tip: 'Thickness of the unstirred layer oxygen must cross. A rough estimate.' },
  { id: 'filmFloor', n: 'Metal left open by film', u: '%', min: 0.05, max: 0.95, step: 0.05, d: 0, scale: 100, tip: 'Share of the surface that stays active once a corrosion film has formed.' },
  { id: 'filmTau', n: 'Film formation time', u: 'h', min: 1, max: 72, step: 1, d: 0, tip: 'Time constant for the film to form.' },
  { id: 'selfFrac', n: 'Self-corrosion', u: '% of limit', min: 0, max: 1, step: 0.05, d: 0, scale: 100, tip: 'Corrosion of the anode on its own. It removes metal but never appears in the wire current.' },
]
export const FIELDS = Object.fromEntries([...WATER, ...CELL, ...MODEL].map(f => [f.id, f]))
export const HOURS = [[1, '1 h'], [6, '6 h'], [24, '1 d'], [72, '3 d'], [168, '7 d']]
export const METALS = [['zn-cu', 'Zinc', 'Copper'], ['fe-cu', 'Steel', 'Copper'], ['zn-fe', 'Zinc', 'Steel']]
export const RESISTORS = [[10000, '10 kΩ', '±160 µA'], [100000, '100 kΩ', '±16 µA']]

// Same six configurations as the original simulator, with their experiment identifiers.
export const PRESETS = [
  { id: 'R001', name: 'Still water', note: 'Reference test, pump off', p: { salt: 500 } },
  { id: 'R002', name: 'Low salinity', note: 'One fifth of the reference salt', p: { salt: 100 } },
  { id: 'R003', name: 'High salinity', note: 'Twice the reference salt', p: { salt: 1000 } },
  { id: 'R004', name: 'Circulating water', note: 'Reference water, pump on', p: { salt: 500, flow: 3 } },
  { id: 'TAP', name: 'Tap water', note: 'Low salt, some hardness', p: { salt: 40, minerals: 150, pH: 7.6, temp: 18 } },
  { id: 'CREEK', name: 'Creek water', note: 'Cold, moving and aerated', p: { salt: 60, minerals: 120, pH: 7.2, temp: 8, oxygen: 95, flow: 5 } },
].map(s => ({ ...s, p: { ...DEF, ...s.p } }))

const FREE = new Set(['hours', 'rf']) // changing these does not make it different water
export const samePreset = (a, b) => Object.keys(DEF).every(k => FREE.has(k) || a[k] === b[k])
export const presetOf = p => PRESETS.find(s => samePreset(s.p, p))

// Formatting. Three significant figures is already generous for this model.
export const fix = (v, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−')
export const sig = v => { const a = Math.abs(v); return fix(v, a >= 100 ? 0 : a >= 10 ? 1 : 2) }
export const dur = h => h < 1 ? Math.round(h * 60) + ' min' : h <= 48 ? +h.toFixed(1) + ' h' : +(h / 24).toFixed(1) + ' d'
export const show = (f, v) => fix(v * (f.scale || 1), f.d)
export const withUnit = (f, v) => show(f, v) + (f.u ? (f.u[0] === '%' ? '' : ' ') + f.u : '')
export const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')

// Series derived from a finished run, using the engine's own ASTM G102 factor.
export const totalLoss = r => r.loss.map((v, i) => v + r.lossSelf[i])
export const rateSeries = r => { const m = PAIRS[r.p.pair]; return r.I.map((v, i) => 0.00327 * (v + r.self[i]) / r.p.area * m.M / 2 / m.rho) } // mm per year
export const outputs = r => ({ current: r.avg, loss: r.loss.at(-1) + r.lossSelf.at(-1), rate: r.rate / 1000 })

// What limits the current. The thresholds are those of the original simulator.
export function limiting(run) {
  const { p, start: s } = run, an = PAIRS[p.pair].an.toLowerCase(), ca = PAIRS[p.pair].ca.toLowerCase()
  if (s.I < 2 && p.oxygen < 5) return ['Almost no oxygen', `Nothing takes up the electrons at the ${ca}, so the current nearly stops.`]
  if (s.ir > 0.45 && s.I < 0.9 * s.lim) return ['Limited by water resistance', `This water barely conducts. Adding salt would speed up the ${an} loss.`]
  if (s.o2 < 0.8) return ['Driven by acid', 'At low pH the water attacks the metal even without the help of oxygen.']
  return ['Limited by oxygen supply', `Oxygen reaches the ${ca} only so fast, so extra salt changes little. ${p.flow ? 'Moving water is already bringing it faster.' : 'Moving the water would raise the current sharply.'}`]
}

export const sameTime = (a, b) => Math.abs(a - b) < 0.02 * Math.max(a, b) // a logged day can end a minute short
// Parameters that differ between two configurations.
export function changes(a, b) {
  const out = []
  for (const f of [...WATER, ...CELL]) if (a.p[f.id] !== b.p[f.id]) out.push([f.n, withUnit(f, a.p[f.id]), withUnit(f, b.p[f.id])])
  const pair = p => PAIRS[p].an + ' / ' + PAIRS[p].ca
  if (a.p.pair !== b.p.pair) out.push(['Metal pair', pair(a.p.pair), pair(b.p.pair)])
  if (!sameTime(a.p.hours, b.p.hours)) out.push(['Duration', dur(a.p.hours), dur(b.p.hours)])
  if (a.p.rf !== b.p.rf) out.push(['Sensor resistor', a.p.rf / 1000 + ' kΩ', b.p.rf / 1000 + ' kΩ'])
  for (const f of MODEL) if (a.K[f.id] !== b.K[f.id]) out.push([f.n, withUnit(f, a.K[f.id]), withUnit(f, b.K[f.id])])
  return out
}
// Percent change, or null when the baseline is too close to zero for a percentage to mean anything.
export const percent = (from, to) => Math.abs(from) < 0.05 ? null : (to / from - 1) * 100
export const signed = v => (Math.abs(v) < 0.05 ? '±0.0' : (v > 0 ? '+' : '−') + (Math.abs(v) >= 100 ? fix(Math.abs(v)) : Math.abs(v).toFixed(1))) + '%'

// One sentence on why the current moved, from quantities the engine calculated for both runs.
export function whyChanged(base, run) {
  const d = percent(base.avg, run.avg), a = base.start, b = run.start
  if (d === null) return 'The baseline current is close to zero, so a percentage would not mean much.'
  const lim = b.lim / a.lim, rs = b.Rs / a.Rs, open = run.end.g / base.end.g, up = d > 0
  if (Math.abs(d) < 1) return 'These two runs give almost the same average current.'
  const ohms = r => r >= 1000 ? sig(r / 1000) + ' kΩ' : fix(r) + ' Ω'
  const drivers = [
    [Math.abs(Math.log(lim)), (lim > 1) === up, `The oxygen supply limit went from ${sig(a.lim)} to ${sig(b.lim)} µA, and the current followed it.`],
    [Math.abs(Math.log(open)), (open > 1) === up, `The film leaves ${fix(run.end.g * 100)}% of the metal open at the end, against ${fix(base.end.g * 100)}% in the baseline.`],
    [Math.min(Math.abs(Math.log(rs)), Math.abs(b.ir - a.ir) * 1.5), (rs < 1) === up, `Resistance through the water went from ${ohms(a.Rs)} to ${ohms(b.Rs)}.`],
  ].filter(x => x[1] && x[0] > 0.02).sort((x, y) => y[0] - x[0])
  let t = drivers[0]?.[2] ?? 'Several small effects add up to this change.'
  if (rs < 0.5 && Math.abs(d) < 25) t += ` Water resistance fell from ${ohms(a.Rs)} to ${ohms(b.Rs)}, but oxygen still sets the pace.`
  return t
}
export { PAIRS, DEF, CONST }
