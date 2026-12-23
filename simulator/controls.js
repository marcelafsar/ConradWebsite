// Left panel: every parameter as a label, an exact value and a thin slider.
import { WATER, CELL, MODEL, FIELDS, HOURS, METALS, RESISTORS, PRESETS, withUnit, esc, samePreset } from './params.js'
import { S, on, edit, commit, apply, modified, title, setMeasured } from './state.js'
import { CONST, range } from './model.js'
import { icon } from './icons.js'
const $ = s => document.querySelector(s)
const val = id => id in S.K ? S.K[id] : S.p[id], ref = id => id in S.K ? S.ref.K[id] : S.ref.p[id]
const text = f => String(+(val(f.id) * (f.scale || 1)).toFixed(Math.max(f.d, 3)))

const row = f => `<div class="ctl" data-id="${f.id}"><label for="n-${f.id}">${f.s ?? f.n}</label><button class="tipb" data-tip="${esc(f.tip)}" aria-label="About ${f.n.toLowerCase()}">${icon('info')}</button><button class="back" aria-label="Restore ${f.n.toLowerCase()}" data-tip="Restore">${icon('reset')}</button>
<span class="num"><input id="n-${f.id}" inputmode="decimal" autocomplete="off" aria-describedby="u-${f.id}"><span id="u-${f.id}">${f.u}</span></span>
<div class="track"><input type="range" id="r-${f.id}" min="${f.min}" max="${f.max}" step="${f.step}" aria-label="${f.n}"><i></i></div><div class="ends" aria-hidden="true"><span>${+(f.min * (f.scale || 1)).toFixed(3)}</span><span>${(+(f.max * (f.scale || 1)).toFixed(3)).toLocaleString('en-US')}</span></div></div>`
const choice = (id, name, opts) => `<fieldset class="pick" id="g-${id}"><legend>${name}</legend>${opts}</fieldset>`

export function controls({ onImport }) {
  $('#params').innerHTML = `<section><h3>Water conditions</h3>${WATER.map(row).join('')}</section>
<section><h3>Electrodes</h3>${choice('pair', 'Metal pair', METALS.map(([v, a, c]) => `<label><input type="radio" name="pair" value="${v}"><span><i class="m ${a.toLowerCase()}"></i><i class="m ${c.toLowerCase()}"></i>${a} / ${c}</span></label>`).join(''))}${CELL.map(row).join('')}</section>
<section><h3>Experiment</h3>${choice('hours', 'Test duration', '')}${choice('rf', 'Sensor resistor', RESISTORS.map(([v, n, r]) => `<label><input type="radio" name="rf" value="${v}"><span>${n}<small>${r}</small></span></label>`).join(''))}
<button class="link" id="openImport">${icon('import')}<span>Import logger data</span></button></section>
<details><summary>Advanced${icon('chev')}</summary><p>These constants carry most of the uncertainty. Fitting a measured run adjusts the first two.</p>${MODEL.map(row).join('')}<button class="link" id="kreset">Restore textbook values</button></details>`
  $('#openImport').onclick = onImport
  $('#kreset').onclick = () => apply({ K: CONST })

  $('#params').addEventListener('input', e => { const t = e.target
    if (t.type === 'range') edit(t.closest('.ctl').dataset.id, +t.value)
    else if (t.type === 'radio') { edit(t.name, t.name === 'pair' ? t.value : +t.value); commit() }
    else { const f = FIELDS[t.closest('.ctl').dataset.id], v = parseFloat(t.value.replace(/,/g, '.')) / (f.scale || 1), ok = v >= f.min && v <= f.max; t.classList.toggle('bad', !ok); if (ok) edit(f.id, v) } })
  $('#params').addEventListener('change', e => { const t = e.target; if (t.type === 'range') return commit()
    if (t.inputMode === 'decimal') { const f = FIELDS[t.closest('.ctl').dataset.id], v = parseFloat(t.value.replace(/,/g, '.')) / (f.scale || 1); if (isFinite(v)) edit(f.id, Math.min(f.max, Math.max(f.min, v))); commit(); t.classList.remove('bad'); t.value = text(f) } })
  $('#params').addEventListener('keydown', e => { const t = e.target; if (t.inputMode !== 'decimal') return; if (e.key === 'Enter') t.blur()
    const d = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); const f = FIELDS[t.closest('.ctl').dataset.id], v = +(val(f.id) + d * f.step * (e.shiftKey ? 10 : 1)).toFixed(6); edit(f.id, Math.min(f.max, Math.max(f.min, v))); commit(); t.value = text(f); t.select() } })
  $('#params').addEventListener('focusin', e => { if (e.target.inputMode === 'decimal') e.target.select() })
  $('#params').addEventListener('click', e => { const b = e.target.closest('.back'); if (b) { const id = b.closest('.ctl').dataset.id; edit(id, ref(id)); commit() } })

  const pop = $('#profiles')
  const line = (s, sel, kind) => `<button data-${kind}="${s.id}" ${sel ? 'aria-current="true"' : ''}><span>${esc(s.name)}<small>${kind === 'preset' ? s.note : 'Saved run'}</small></span><code>${kind === 'preset' ? s.id : ''}</code><dl>${[['Salt', s.p.salt], ['pH', s.p.pH.toFixed(1)], ['Temp', s.p.temp + ' °C'], ['Flow', s.p.flow || 'off']].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></button>`
  pop.addEventListener('beforetoggle', e => { if (e.newState !== 'open') return; const m = modified()
    pop.innerHTML = `<h3>Water profiles</h3>${PRESETS.map(s => line(s, !m && S.ref.id === s.id, 'preset')).join('')}${S.runs.length ? `<h3>Saved on this device</h3>${S.runs.map(s => line(s, !m && S.ref.id === s.id, 'run')).join('')}` : ''}${m ? `<hr><button data-restore>${icon('reset')}<span>Restore ${esc(S.ref.name)}</span></button>` : ''}` })
  pop.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; pop.hidePopover()
    if ('restore' in b.dataset) return apply({ p: { ...S.ref.p, hours: S.p.hours, rf: S.p.rf }, K: S.ref.K })
    if (b.dataset.preset) return usePreset(b.dataset.preset)
    const r = S.runs.find(r => r.id === b.dataset.run); if (r) restore(r) })

  function sync() {
    for (const f of Object.values(FIELDS)) { const c = $(`.ctl[data-id=${f.id}]`), r = $('#r-' + f.id), n = $('#n-' + f.id), v = val(f.id), q = (v - f.min) / (f.max - f.min), d = (ref(f.id) - f.min) / (f.max - f.min)
      if (document.activeElement !== n) n.value = text(f); r.value = v; r.setAttribute('aria-valuetext', withUnit(f, v)); c.style.setProperty('--v', q); c.style.setProperty('--d', d); c.classList.toggle('mod', Math.abs(v - ref(f.id)) > 1e-9) }
    const hs = HOURS.some(h => h[0] === S.p.hours) ? HOURS : [...HOURS, [S.p.hours, 'Data']], g = $('#g-hours')
    if (g.dataset.k !== String(hs)) { g.dataset.k = String(hs); g.innerHTML = '<legend>Test duration</legend>' + hs.map(([v, n]) => `<label><input type="radio" name="hours" value="${v}"><span>${n}</span></label>`).join('') }
    for (const id of ['pair', 'hours', 'rf']) for (const i of document.querySelectorAll(`#g-${id} input`)) i.checked = i.value === String(S.p[id])
    const same = !modified(), q = PRESETS.find(s => samePreset(s.p, S.p)); $('#profile b').textContent = title(); $('#profile small').textContent = same ? (S.ref.note ?? PRESETS.find(s => s.id === S.ref.id)?.note ?? 'Saved run') : q ? q.note : 'Custom conditions'; $('#profile').classList.toggle('mod', !same)
  }
  on('run', sync); on('runs', sync); sync()
}
// A preset changes the water and the cell, and keeps the test duration and the sensor range.
export function usePreset(id) { const s = PRESETS.find(s => s.id === id); if (S.measured) setMeasured(null); apply({ p: { ...s.p, hours: HOURS.some(h => h[0] === S.p.hours) ? S.p.hours : 24, rf: S.p.rf }, K: CONST, ref: { id: s.id, name: s.name, note: s.note, p: s.p, K: { ...CONST } } }) }
export const restore = r => apply({ p: r.p, K: r.K, ref: { id: r.id, name: r.name, p: r.p, K: r.K } })
export const fullScale = () => range(S.p.rf)
