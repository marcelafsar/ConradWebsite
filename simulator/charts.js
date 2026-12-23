// Analysis panel. The x axis of a time chart is also the timeline scrubber.
import { PAIRS, at, sample, rng, sensitivity } from './model.js'
import { S, on, hour, seek, pause } from './state.js'
import { sig, fix, dur, totalLoss, rateSeries, outputs, FIELDS, withUnit, esc } from './params.js'
import { title as runTitle } from './state.js'
import { icon } from './icons.js'
const $ = s => document.querySelector(s), clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const C = { run: 'var(--blue)', base: 'var(--pink)', meas: 'var(--meas)' }
const sampled = r => r._log ??= (() => { const R = rng(7 + Math.round(r.avg * 100)), t = [], s = []; for (let i = 0; i <= 160; i++) { t.push(r.p.hours * i / 160); s.push(sample(r, t[i], R)) } return { t, s } })() // same generator as the CSV export
const CH = { i: ['Logged current', 'µA', s => s.i], tds: ['Dissolved solids', 'ppm', s => s.tds], pH: ['pH', '', s => s.pH], T: ['Temperature', '°C', s => s.T] }
const TABS = { current: ['Current', 'Galvanic current', 'µA'], loss: ['Metal loss', 'Estimated cumulative metal loss', 'mg'], rate: ['Rate', 'Penetration rate', 'mm/year'], sensor: ['Sensors', 'Sensor response', ''], sens: ['Sensitivity', 'Effect of each parameter on average current', 'µA'], compare: ['Compare', 'Saved runs', ''] }
let tab = 'current', chan = 'i', zoom = [0, 1], geo = null, sens = null, sensT = 0, table = false

const ticks = (lo, hi, n) => { const r = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(r)), s = [1, 2, 2.5, 5, 10].find(k => k * p >= r * .999) * p, o = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) o.push(+v.toPrecision(8)); return o }
function timeTicks(a, b, n) { const span = b - a, u = span > 72 ? 24 : span <= 2.01 ? 1 / 60 : 1; const list = u === 1 ? [.25, .5, 1, 2, 3, 4, 6, 12, 24] : u === 24 ? [.25, .5, 1, 2] : [1, 2, 5, 10, 15, 20, 30]; const s = list.find(k => span / (k * u) <= n) ?? list.at(-1), o = []; for (let v = Math.ceil(a / u / s - 1e-9) * s; v * u <= b * 1.0001; v += s) o.push([v * u, String(+v.toFixed(2))]); return [o, u === 1 ? 'hours' : u === 24 ? 'days' : 'minutes'] }

function series() {
  const r = S.run, b = S.baseline?.run, y = { current: r => r.I, loss: totalLoss, rate: rateSeries }[tab], out = []
  if (tab === 'sensor') { const { t, s } = sampled(r); out.push({ n: 'Logger reading', c: C.run, t, y: s.map(CH[chan][2]), w: 1.25 }); if (chan === 'i') out.unshift({ n: 'Modelled current', c: 'var(--mute2)', t: r.t, y: r.I, w: 1.5 }); return out }
  if (b) out.push({ n: S.baseline.name + ' (baseline)', tag: 'Baseline', c: C.base, t: b.t, y: y(b), w: 1.75 })
  out.push({ n: runTitle(), tag: 'This run', c: C.run, t: r.t, y: y(r), w: 2 })
  if (S.measured && tab === 'current') out.unshift({ n: S.measured.simulated ? 'Imported (simulated)' : 'Measured data', tag: S.measured.simulated ? 'Imported' : 'Measured', c: C.meas, t: S.measured.t, y: S.measured.I, dots: 1 })
  return out
}
const unit = () => tab === 'sensor' ? CH[chan][1] : TABS[tab][2]
const val = v => unit() === 'mm/year' || unit() === 'mg' ? sig(v) : chan === 'pH' && tab === 'sensor' ? v.toFixed(2) : Math.abs(v) >= 1000 ? fix(v) : v.toFixed(1)

export function charts() {
  const svg = $('#chart'), time = $('#time'), tip = $('#ctip'), alt = $('#alt')
  $('#tabs').innerHTML = Object.entries(TABS).map(([k, t]) => `<button role="tab" data-k="${k}" id="tab-${k}" aria-controls="plot">${t[0]}</button>`).join('')
  const isTime = () => tab !== 'sens' && tab !== 'compare'
  function draw() {
    for (const b of $('#tabs').children) { const on = b.dataset.k === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1 }
    const t = isTime(); time.hidden = !t || table; svg.style.display = t && !table ? '' : 'none'; alt.hidden = t && !table; $('#zin').hidden = $('#zout').hidden = !t || table; $('#tbl').hidden = !t; $('#analysis').classList.toggle('still', !t); $('#hint').textContent = tab === 'sensor' ? 'Noise and rounding follow the logger design' : ''; legend()
    if (!t) return tab === 'sens' ? drawSens() : drawCompare()
    if (table) return drawTable()
    const W = $('#plot').clientWidth, H = $('#plot').clientHeight; if (W < 60 || H < 60) return
    const L = 52, Rr = 20, T = 16, B = 30, S_ = series(), hm = S.p.hours, all = Math.max(...S_.map(s => s.t.at(-1)), hm), full = tab === 'sensor' ? hm : all, x0 = zoom[0] * full, x1 = zoom[1] * full
    let lo = 0, hi = 0; for (const s of S_) for (let i = 0; i < s.t.length; i++) if (s.t[i] >= x0 - 1e-9 && s.t[i] <= x1 + 1e-9) { hi = Math.max(hi, s.y[i]); lo = Math.min(lo, s.y[i]) }
    if (tab === 'sensor' && chan !== 'i') { const ys = S_[0].y, m = ys.reduce((a, b) => a + b) / ys.length, w = Math.max(...ys.map(v => Math.abs(v - m)), { tds: 5, pH: .1, T: .3 }[chan]) * 1.6; lo = Math.max(0, m - w); hi = m + w }
    const lim = S.run.lim, showLim = (tab === 'current' || (tab === 'sensor' && chan === 'i')) && hi > lim * .55; if (showLim) hi = Math.max(hi, lim * 1.06); hi = hi || 1; const base0 = lo === 0; const ny = H > 260 ? 6 : 4, ty = ticks(lo, hi * (base0 ? 1.06 : 1), ny); if (base0) hi = Math.max(hi * 1.06, ty.at(-1))
    const X = h => L + (h - x0) / (x1 - x0) * (W - L - Rr), Y = v => H - B - (v - lo) / (hi - lo) * (H - B - T), [tx, tu] = timeTicks(x0, x1, Math.max(3, W / 90)), dY = Math.max(0, ...ty.map(v => (String(+v.toPrecision(5)).split('.')[1] ?? '').length))
    let o = `<defs><clipPath id="pc"><rect x="${L}" y="0" width="${W - L - Rr}" height="${H - B + 1}"/></clipPath></defs>` + ty.map(v => `<line class="g" x1="${L}" x2="${W - Rr}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 10}" y="${Y(v) + 3.5}" text-anchor="end">${v.toFixed(dY)}</text>`).join('') + tx.map(([h, n]) => `<line class="t" x1="${X(h)}" x2="${X(h)}" y1="${H - B + 6}" y2="${H - B + 10}"/><text x="${X(h)}" y="${H - 8}" text-anchor="${X(h) > W - Rr - 8 ? 'end' : 'middle'}">${n}${h === tx.at(-1)[0] ? ' ' + tu.replace('hours', 'h').replace('minutes', 'min').replace('days', 'd') : ''}</text>`).join('')
    if (showLim) o += `<line class="lim" x1="${L}" x2="${W - Rr}" y1="${Y(lim)}" y2="${Y(lim)}"/><text class="limt" x="${W - Rr - 8}" y="${Y(lim) - 5}" text-anchor="end">Sensor limit ${fix(lim)} µA</text>`
    o += '<g clip-path="url(#pc)">'; for (const s of S_) { if (s.dots) { const k = Math.ceil(s.t.length / 110); o += s.t.map((h, i) => i % k ? '' : `<circle cx="${X(h).toFixed(1)}" cy="${Y(s.y[i]).toFixed(1)}" r="3" fill="${s.c}" fill-opacity=".55"/>`).join('') } else o += `<path d="${s.t.map((h, i) => (i ? 'L' : 'M') + X(h).toFixed(1) + ' ' + Y(s.y[i]).toFixed(1)).join('')}" stroke="${s.c}" stroke-width="${s.w}"/>` }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('aria-label', `${TABS[tab][1]} over ${dur(S.p.hours)}${unit() ? ', in ' + unit() : ''}`); svg.innerHTML = o + '</g><g id="cur"></g>'
    geo = { X, Y, L, Rr, W, H, B, T, x0, x1, full, S: S_ }; time.min = x0 / hm; time.max = Math.min(1, x1 / hm); const wpx = (Math.min(x1, hm) - x0) / (x1 - x0) * (W - L - Rr); time.style.cssText = `left:${L - 8}px;width:${Math.max(0, wpx) + 16}px;top:${H - B - 11}px`; time.hidden = wpx <= 0; cursor()
  }
  function legend() {
    if (tab === 'sensor') { $('#legend').innerHTML = `<div class="seg mini" role="group" aria-label="Sensor">${Object.entries(CH).map(([k, c]) => `<button data-c="${k}" aria-pressed="${k === chan}">${c[0].replace('Logged current', 'Current').replace('Dissolved solids', 'Solids')}</button>`).join('')}</div>`; return }
    const s = isTime() ? series() : [], u = TABS[tab]; $('#legend').innerHTML = !isTime() ? `<span>${tab === 'compare' ? 'Modelled results' : 'Average current, µA'}</span>` : (s.length > 1 ? s.slice().reverse().map(x => `<span><i class="${x.dots ? 'dot' : ''}" style="background:${x.c}"></i><b>${esc(s.length > 2 ? x.tag : x.n)}</b></span>`).join('') : `<span>${u[1]}, ${u[2]}</span>`)
  }
  function cursor(hover) {
    const f = S.p.hours; $('#clock').innerHTML = `<b>${dur(hour())}</b> / ${dur(f)}`; if (!isTime() || table || !geo) return
    time.value = S.frac; time.setAttribute('aria-valuetext', dur(hour())); time.style.setProperty('--v', (S.frac - time.min) / (time.max - time.min || 1))
    const g = geo, mark = (h, cls) => { if (h < g.x0 - 1e-9 || h > g.x1 + 1e-9) return ''; const x = g.X(h); let o = `<line class="${cls}" x1="${x}" x2="${x}" y1="${g.T - 6}" y2="${g.H - g.B}"/>`; for (const s of g.S) if (!s.dots && h <= s.t.at(-1) * 1.0001) o += `<circle cx="${x}" cy="${g.Y(at({ t: s.t }, s.y, h))}" r="4" fill="${s.c}" stroke="var(--panel)" stroke-width="2"/>`; return o }
    $('#cur').innerHTML = mark(hour(), 'head') + (hover == null ? '' : mark(hover, 'hair')); tip.hidden = hover == null
    if (hover != null) { tip.innerHTML = `<b>${dur(hover)}</b>` + g.S.slice().reverse().filter(s => hover <= s.t.at(-1) * 1.0001).map(s => { let v = s.dots ? s.y[s.t.reduce((b, t, i) => Math.abs(t - hover) < Math.abs(s.t[b] - hover) ? i : b, 0)] : at({ t: s.t }, s.y, hover); return `<div><i style="background:${s.c}"></i><span>${esc(s.tag ?? s.n)}</span><em>${val(v)} ${unit()}</em></div>` }).join(''); const x = g.X(hover), w = tip.offsetWidth; tip.style.transform = `translate(${clamp(x + 14 + w > g.W ? x - 14 - w : x + 14, 0, g.W - w)}px,${g.T}px)` }
  }
  function drawTable() { const s = series().filter(x => !x.dots), n = 13; alt.innerHTML = `<table><thead><tr><th>Time</th>${s.map(x => `<th>${esc(x.tag ?? x.n)}${unit() ? ', ' + unit() : ''}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: n }, (_, i) => S.p.hours * i / (n - 1)).map(h => `<tr><td>${dur(h)}</td>${s.map(x => `<td>${h <= x.t.at(-1) * 1.0001 ? val(at({ t: x.t }, x.y, h)) : '–'}</td>`).join('')}</tr>`).join('')}</tbody></table>` }
  function drawSens() {
    if (!sens) { const now = sensitivity(S.p, S.K); sens = now.map(r => ({ ...r, w: Math.abs(r.hi - r.lo) })).sort((a, b) => b.w - a.w) }
    const m = Math.max(S.run.avg, ...sens.flatMap(r => [r.lo, r.hi])) * 1.02 || 1, pc = v => (v / m * 100).toFixed(2) + '%'
    alt.innerHTML = `<div class="torn" style="--now:${pc(S.run.avg)}">${sens.map(r => { const f = FIELDS[r.id], a = Math.min(r.lo, r.hi), b = Math.max(r.lo, r.hi); return `<div data-tip="${f.n} from ${withUnit(f, r.a)} to ${withUnit(f, r.b)}: ${sig(r.lo)} to ${sig(r.hi)} µA"><span>${f.n}<small>${withUnit(f, r.a)} – ${withUnit(f, r.b)}</small></span><div><i style="left:${pc(a)};width:${pc(b - a)}"></i><u></u></div><em>${sig(a)} – ${sig(b)}</em></div>` }).join('')}</div><p class="cap">Each bar moves one parameter through its range and holds the rest. The upright line is this run, ${sig(S.run.avg)} µA. <b>${FIELDS[sens[0].id].n}</b> has the largest effect in this water and <b>${FIELDS[sens.at(-1).id].n.toLowerCase()}</b> the smallest.</p>`
  }
  function drawCompare() {
    const rows = [{ name: runTitle(), run: S.run, now: 1 }, ...S.runs, ...(S.baseline && !S.runs.includes(S.baseline) ? [S.baseline] : [])], o = rows.map(r => outputs(r.run)), K = [['current', 'Average current', 'µA'], ['loss', 'Metal loss', 'mg'], ['rate', 'Penetration rate', 'mm/year']]
    if (rows.length < 2) { alt.innerHTML = `<div class="empty"><p>Save this run, change one variable, then compare the two here.</p><button class="line" id="saveHere">Save run</button></div>`; $('#saveHere').onclick = () => $('#save').click(); return }
    alt.innerHTML = `<div class="cmp"><div class="h"><span></span>${K.map(k => `<span>${k[1]}, ${k[2]}</span>`).join('')}</div>${rows.map((r, i) => `<div><span><i style="background:${r.now ? C.run : r === S.baseline ? C.base : 'var(--mute2)'}"></i><b>${esc(r.name)}</b><small>${r.now ? 'This run' : r === S.baseline ? 'Baseline' : ''} ${dur(r.run.p.hours)}</small></span>${K.map(([k]) => { const m = Math.max(...o.map(x => x[k])) || 1; return `<span class="cell"><i style="width:${(o[i][k] / m * 68).toFixed(1)}%;background:${r.now ? C.run : r === S.baseline ? C.base : 'var(--mute2)'}"></i><em>${sig(o[i][k])}</em></span>` }).join('')}</div>`).join('')}</div>`
  }
  const setZoom = (a, b) => { const w = clamp(b - a, .04, 1); a = clamp(a, 0, 1 - w); zoom = [a, a + w]; draw() }
  const zoomAt = (k, c = null) => { const [a, b] = zoom; c ??= clamp(S.frac * S.p.hours / (geo?.full ?? 1), a, b); setZoom(c - (c - a) * k, c + (b - c) * k) }
  const hAt = e => { const r = svg.getBoundingClientRect(); return clamp(geo.x0 + (e.clientX - r.left - geo.L) / (geo.W - geo.L - geo.Rr) * (geo.x1 - geo.x0), geo.x0, geo.x1) }
  let drag = null, lastUp = 0
  svg.addEventListener('pointerdown', e => { svg.setPointerCapture(e.pointerId); drag = { x: e.clientX, z: zoom, pan: zoom[1] - zoom[0] < .999 && e.pointerType === 'mouse' }; if (!drag.pan) { pause(); seek(hAt(e) / S.p.hours) } })
  svg.addEventListener('pointermove', e => { if (drag?.pan) { const d = (drag.x - e.clientX) / (geo.W - geo.L - geo.Rr) * (drag.z[1] - drag.z[0]); if (Math.abs(drag.x - e.clientX) > 3) { drag.moved = 1; setZoom(drag.z[0] + d, drag.z[1] + d) } } else if (drag) seek(hAt(e) / S.p.hours); else cursor(hAt(e)) })
  svg.addEventListener('pointerup', e => { if (drag?.pan && !drag.moved) { pause(); seek(hAt(e) / S.p.hours) } const quick = e.timeStamp - lastUp < 350; lastUp = e.timeStamp; if (quick && !drag?.moved) setZoom(0, 1); drag = null }); svg.addEventListener('pointercancel', () => { drag = null }); svg.addEventListener('pointerleave', () => cursor())
  svg.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.deltaY > 0 ? 1.18 : .85, hAt(e) / geo.full) }, { passive: false })
  $('#zin').onclick = () => zoomAt(.6); $('#zout').onclick = () => zoomAt(1.7)
  time.oninput = () => { pause(); seek(+time.value) }
  $('#tbl').onclick = () => { table = !table; $('#tbl').setAttribute('aria-pressed', table); draw() }
  const pick = k => { tab = k; if (k === 'sens' || k === 'compare') table = false; $('#tbl').setAttribute('aria-pressed', table); draw() }
  $('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) pick(b.dataset.k) }
  $('#tabs').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const k = Object.keys(TABS), n = k[(k.indexOf(tab) + d + k.length) % k.length]; pick(n); $('#tab-' + n).focus() }
  $('#legend').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { chan = b.dataset.c; draw() } }
  on('run', () => { sens = null; if (tab === 'sens') { clearTimeout(sensT); sensT = setTimeout(draw, 140) } else draw() }); on('runs', draw); on('time', () => cursor()); new ResizeObserver(draw).observe($('#plot')); draw()
  return { pick, get tab() { return tab } }
}
