// Right panel: whole-test results first, then the reading at the playhead.
import { PAIRS, at, sample, rng } from './model.js'
import { S, on, hour } from './state.js'
import { sig, fix, dur, outputs, totalLoss, rateSeries, limiting, percent, signed, changes, whyChanged, sameTime, esc } from './params.js'
import { icon } from './icons.js'
const $ = s => document.querySelector(s)
const W = 84, H = 30
const M = [['current', 'µA', 'Average current'], ['loss', 'mg', 'metal loss'], ['rate', 'mm/year', 'Penetration rate']]
export const unitHtml = u => `<span class="u">${u}</span>`

export function readout() {
  $('#values').innerHTML = `<div id="big">${M.map(([k]) => `<div class="big" id="b-${k}"><p class="lab"></p><div><output></output><svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><path/><circle r="2.5"/></svg></div><p class="delta"></p></div>`).join('')}</div>
<p id="clip" hidden></p><section id="why"></section><section id="now"><h3></h3><dl></dl></section>
<details id="chem"><summary>Electrochemistry${icon('chev')}</summary><dl></dl></details><section id="band"><h3>Relative rate</h3><div class="scale"><i></i></div><div class="ends"><span>Low</span><span>Medium</span><span>High</span></div><p></p></section>
<p class="fine">Modelled from textbook values. A real cell could read two or three times higher or lower. <button class="link" id="theory2">Model &amp; assumptions</button></p>`
  $('#strip').innerHTML = M.map(([k]) => `<div id="s-${k}"><output></output><p></p></div>`).join('')
  let series
  const spark = (id, y, t) => { const m = Math.max(...y) * 1.05 || 1, X = h => 2 + h / S.p.hours * (W - 6), Y = v => H - 3 - v / m * (H - 7); $(`#b-${id} path`).setAttribute('d', t.map((h, i) => i % 4 && i !== t.length - 1 ? '' : (i ? 'L' : 'M') + X(h).toFixed(1) + ' ' + Y(y[i]).toFixed(1)).join('')); return h => { const c = $(`#b-${id} circle`); c.setAttribute('cx', X(h)); c.setAttribute('cy', Y(at(S.run, y, h))) } }
  function run() {
    const r = S.run, o = outputs(r), an = PAIRS[r.p.pair].an, base = S.baseline && outputs(S.baseline.run), diff = base && S.baseline && changes(S.baseline, S)
    const labs = { current: 'Average galvanic current', loss: `Estimated ${an.toLowerCase()} loss in ${dur(r.p.hours)}`, rate: 'Estimated penetration rate' }
    for (const [k, u, short] of M) { const e = $('#b-' + k); e.querySelector('.lab').textContent = labs[k]; e.querySelector('output').innerHTML = sig(o[k]) + unitHtml(u); $(`#s-${k} output`).innerHTML = sig(o[k]) + unitHtml(u)
      let t = ''; if (base && diff.length) { const p = percent(base[k], o[k]); t = k === 'loss' && !sameTime(S.baseline.p.hours, r.p.hours) ? `${sig(base[k])} mg in ${dur(S.baseline.p.hours)} for the baseline` : p === null ? `Baseline ${sig(base[k])} ${u}` : `<b>${signed(p)}</b> from baseline` }
      e.querySelector('.delta').innerHTML = t; $(`#s-${k} p`).innerHTML = t && t.startsWith('<b') ? t.replace(' from baseline', ' ' + (k === 'loss' ? 'loss' : k === 'rate' ? 'rate' : 'current')) : k === 'loss' ? an + ' loss' : short }
    series = [spark('current', r.I, r.t), spark('loss', totalLoss(r), r.t), spark('rate', rateSeries(r), r.t)]
    const c = $('#clip'); c.hidden = !r.clipped; if (r.clipped) c.innerHTML = `<b>Sensor range exceeded.</b> The current peaks at ${fix(r.max)} µA and the ${r.p.rf / 1000} kΩ resistor reads up to ${fix(r.lim)} µA. ${r.p.rf > 1e4 ? 'Switch to 10 kΩ.' : 'Use a smaller exposed surface or slower flow.'}`
    const [h, t] = limiting(r); $('#why').innerHTML = base && diff.length ? `<h3>Compared with ${esc(S.baseline.name)}</h3><ul>${diff.slice(0, 4).map(d => `<li><span>${d[0]}</span><span>${d[1]} → ${d[2]}</span></li>`).join('')}${diff.length > 4 ? `<li><span>${diff.length - 4} more changes</span></li>` : ''}</ul><p>${whyChanged(S.baseline.run, r)}</p>` : `<h3>${h}</h3><p>${t}</p>`
    const s = r.start, q = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`
    $('#chem dl').innerHTML = q('Water resistance', s.Rs >= 1e3 ? sig(s.Rs / 1e3) + ' kΩ' : fix(s.Rs) + ' Ω') + q('Conductivity, 25 °C', fix(r.k25) + ' µS/cm') + q('Oxygen supply limit', sig(s.lim) + ' µA') + q('Dissolved oxygen', sig(s.tr.mg) + ' mg/L') + q('Anode potential', fix(s.Ea, 3) + ' V') + q('Cathode potential', fix(s.Ec, 3) + ' V') + q('Self-corrosion, average', sig(r.avgS) + ' µA') + q('Open metal at end', fix(r.end.g * 100) + '%')
    const a = Math.log10(Math.max(r.rate, 1)), l = Math.log10(S.K.low), g = Math.log10(S.K.high); $('#band i').style.left = 100 * Math.min(.985, r.rate < S.K.low ? a / l / 3 : r.rate < S.K.high ? 1 / 3 + (a - l) / (g - l) / 3 : 2 / 3 + (a - g) / 3) + '%'
    $('#band p').textContent = `${fix(r.rate)} µm/year. Low is under ${S.K.low} and high is over ${fix(S.K.high)}. The team chose these bands. They are not a safety standard.`
    time()
  }
  function time() {
    const r = S.run, h = hour(), s = sample(r, h, rng(Math.round(h * 60) + 5)); series.forEach(f => f(h))
    $('#now h3').innerHTML = `At ${dur(h)} <span class="src">Simulated log row</span>`
    $('#now dl').innerHTML = [['Logged current', s.i.toFixed(1) + ' µA' + (s.clip ? ' (limit)' : '')], ['Loss so far', sig(at(r, totalLoss(r), h)) + ' mg'], ['Dissolved solids', fix(s.tds) + ' ppm' + (r.tds > 1000 ? ' (limit)' : '')], ['pH (entered by hand)', s.pH.toFixed(2)], ['Temperature', s.T.toFixed(1) + ' °C']].map(x => `<div><dt>${x[0]}</dt><dd>${x[1]}</dd></div>`).join('')
  }
  on('run', run); on('runs', run); on('time', time); run()
}
