// Saved runs drawer, CSV export and measured-data import.
import { csv, parseCsv, fit, range } from './model.js'
import { S, on, saveRun, setBaseline, rename, remove, setMeasured, apply, runId, title, MAX } from './state.js'
import { outputs, changes, percent, signed, sig, fix, dur, esc, CONST, HOURS, sameTime } from './params.js'
import { icon } from './icons.js'
import { restore } from './controls.js'
const $ = s => document.querySelector(s)

export function runs({ toast }) {
  const box = $('#runs')
  const save = () => { const r = saveRun(); toast(r.error ?? (r.stored ? `Saved as ${r.run.name}` : `Saved as ${r.run.name} until you close this tab. Browser storage is blocked.`)); return r.run }
  $('#save').onclick = save
  function draw() {
    $('#runCount').textContent = S.runs.length || ''; const b = S.baseline, d = b && changes(b, S), o = outputs(S.run), q = b && outputs(b.run)
    if (box.contains(document.activeElement) && document.activeElement.matches('input')) return
    box.innerHTML = `<div class="head"><h2>Runs</h2><button class="ico small" id="closeRuns" aria-label="Close runs">${icon('close')}</button></div><div class="scroll">
<div class="cur"><div><b>${esc(title())}</b><small>This run, ${sig(o.current)} µA average</small></div><button class="line" id="saveIn">Save run</button></div>
${S.runs.length ? `<ul class="list">${S.runs.map(r => `<li data-id="${r.id}" class="${r === b ? 'base' : ''}"><input value="${esc(r.name)}" maxlength="48" aria-label="Run name"><small>${sig(r.run.avg)} µA, ${dur(r.p.hours)}</small><div><button data-a="base" aria-pressed="${r === b}">${r === b ? 'Baseline' : 'Set baseline'}</button><button data-a="load">Restore</button><button data-a="del" class="ico small" aria-label="Delete ${esc(r.name)}" data-tip="Delete">${icon('trash')}</button></div></li>`).join('')}</ul><p class="fine">${S.runs.length} of ${MAX} runs, kept in this browser.</p>` : `<p class="fine pad">Save a run to keep it as a baseline. Then change a variable and both curves appear on the chart.</p>`}
${b ? `<section><h3>Compared with ${esc(b.name)}</h3><table><thead><tr><th></th><th>Baseline</th><th>This run</th></tr></thead><tbody>${[['Average current', 'current', 'µA'], ['Metal loss', 'loss', 'mg'], ['Penetration rate', 'rate', 'mm/year']].map(([n, k, u]) => { const p = percent(q[k], o[k]), ok = p !== null && !(k === 'loss' && !sameTime(b.p.hours, S.p.hours)); return `<tr><th>${n}<small>${u}</small></th><td>${sig(q[k])}</td><td>${sig(o[k])}${ok && d.length ? `<small>${signed(p)}</small>` : ''}</td></tr>` }).join('')}</tbody></table>
<h3>${d.length ? 'What changed' : 'Same inputs as the baseline'}</h3>${d.length ? `<table><tbody>${d.map(x => `<tr><th>${x[0]}</th><td>${x[1]}</td><td>${x[2]}</td></tr>`).join('')}</tbody></table>` : ''}<button class="link" id="clearBase">Clear baseline</button></section>` : ''}</div>`
    $('#saveIn').onclick = save; $('#closeRuns').onclick = () => toggle(false); if (b) $('#clearBase').onclick = () => setBaseline(null)
  }
  box.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; const r = S.runs.find(r => r.id === b.closest('li').dataset.id); if (b.dataset.a === 'base') setBaseline(r === S.baseline ? null : r); else if (b.dataset.a === 'load') { restore(r); toast(`Restored ${r.name}`) } else remove(r) })
  box.addEventListener('change', e => { const li = e.target.closest('li'); if (li) { const r = S.runs.find(r => r.id === li.dataset.id); e.target.blur(); rename(r, e.target.value) } }); box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) e.target.blur() })
  const toggle = open => { box.hidden = !open; document.body.classList.toggle('runs', open); $('#runsBtn').setAttribute('aria-pressed', open); if (open) draw() }
  $('#runsBtn').onclick = () => toggle(box.hidden); on('run', () => { if (!box.hidden) draw() }); on('runs', draw); draw()

  // Export. Every row carries the word "simulated", exactly as in the original simulator.
  const text = () => csv(S.run, runId(), Math.floor(Date.now() / 6e4) * 6e4)
  $('#dl').onclick = () => { const u = URL.createObjectURL(new Blob([text()], { type: 'text/csv' })), a = Object.assign(document.createElement('a'), { href: u, download: runId() + '.csv' }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); $('#exportMenu').hidePopover(); toast('CSV downloaded') }
  $('#cp').onclick = async () => { const t = text(); $('#exportMenu').hidePopover(); try { await navigator.clipboard.writeText(t); toast(`Copied ${fix(t.split('\n').length - 1)} rows`) } catch { toast('The browser blocked copying. Use Download CSV instead.') } }

  // Import and fit. The logic is the original simulator's.
  const dlg = $('#importBox'), msg = $('#fitmsg'), open = () => { $('#exportMenu').hidePopover(); $('#unfit').hidden = !S.measured; dlg.showModal() }
  $('#imp').onclick = open; $('#file').onchange = async e => { const f = e.target.files[0]; if (f) { $('#paste').value = await f.text(); $('.file span').textContent = f.name } }
  $('#fit').onclick = () => { try {
    const d = parseCsv($('#paste').value), p = { ...S.p, hours: d.hours }; if (d.temp != null) p.temp = Math.max(2, Math.min(45, Math.round(d.temp))); if (d.ph != null && d.ph >= 4 && d.ph <= 10) p.pH = +d.ph.toFixed(1); if (d.rf === 10000 || d.rf === 100000) p.rf = d.rf
    const clip = d.I.filter(v => Math.abs(v) >= range(p.rf) * .99).length, f = fit(p, S.K, d); apply({ p, K: f.k }); setMeasured(d); $('#unfit').hidden = false
    const off = f.rmse / Math.max(Math.abs(f.mean), .01) * 100, tds = S.run.tds
    msg.innerHTML = `<b>${d.simulated ? 'These rows are simulated, not a real test.' : off < 15 ? 'Good match.' : 'Weak match.'}</b> Read ${fix(d.n)} rows from ${esc(d.id)} over ${dur(d.hours)}. The model is now off by about ${sig(f.rmse)} µA, or ${fix(off)}%.${d.bad ? ` ${d.bad} rows could not be read.` : ''}${clip ? ' Some rows sit at the sensor limit, so the true current was higher.' : ''}${d.tds != null && Math.abs(d.tds - Math.min(1000, tds)) > .25 * Math.max(d.tds, 50) ? ` Your dissolved solids were ${fix(d.tds)} ppm but the settings give ${fix(tds)}. Set the salinity to match, then try again.` : ''} One run is not proof. Check it against a second one.`
  } catch (e) { msg.textContent = e.message } }
  $('#unfit').onclick = () => { setMeasured(null); apply({ K: CONST, p: { hours: HOURS.some(h => h[0] === S.p.hours) ? S.p.hours : 24 } }); $('#unfit').hidden = true; msg.textContent = '' }
  return { toggle, open }
}
