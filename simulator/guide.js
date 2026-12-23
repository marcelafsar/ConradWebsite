// Optional six-step demonstration. Every figure it quotes is read from the engine at that moment.
import { S, on, apply, setBaseline, makeRun, edit, commit, seek, play, pause } from './state.js'
import { usePreset } from './controls.js'
import { outputs, percent, sig, fix, FIELDS } from './params.js'
import { icon } from './icons.js'
const $ = s => document.querySelector(s), calm = matchMedia('(prefers-reduced-motion: reduce)')

export function guide({ view, chart, tab, closeRuns, onToggle }) {
  const box = $('#guide'); let n = -1, before = null, timer = 0, base = null, salted = null, anim = 0
  const pct = (a, b) => { const p = percent(a, b); return p === null ? '' : (p < 0 ? 'down ' : 'up ') + Math.abs(p).toFixed(0) + '%' }
  const glide = (id, to) => { cancelAnimationFrame(anim); const from = S.p[id], t0 = performance.now(), f = FIELDS[id]; const go = t => { const k = calm.matches ? 1 : Math.min(1, (t - t0) / 1400), e = k * k * (3 - 2 * k), v = from + (to - from) * e; edit(id, k === 1 ? to : Math.round(v / f.step) * f.step); if (k < 1) anim = requestAnimationFrame(go); else commit() }; anim = requestAnimationFrame(go) }
  const spot = s => { document.querySelectorAll('.spot').forEach(e => e.classList.remove('spot')); if (s) { const e = $(s); e?.classList.add('spot'); e?.closest('.scroll') && e.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }) } }
  const tap = () => { usePreset('TAP'); apply({ p: { hours: 24, rf: 10000 } }); setBaseline(base = makeRun('Tap water', S.p, S.K)) } // also runs when someone jumps ahead
  const STEPS = [
    { t: 'The apparatus', d: 'A glass chamber holds the water sample. Two metal strips sit inside it, joined by a wire. The enclosure is designed to record the small current that flows as one of them corrodes.', secs: 9, go() { closeRuns(); view.section(false); view.view('station'); view.labels(true); tab('model') } },
    { t: 'A baseline: tap water', d: () => `With tap water, the model gives an average of ${sig(S.run.avg)} µA over 24 hours and ${sig(outputs(S.run).loss)} mg of zinc lost.`, secs: 9, go() { tap(); view.view('cell'); chart.pick('current'); if (calm.matches) seek(1); else { seek(0); play() } spot('#b-current') } },
    { t: 'Add salt', d: 'Road salt can reach water supplies in winter. Drag Salinity towards 1,000 mg/L, or let the guide do it.', act: ['Set to 1,000 mg/L', () => glide('salt', 1000)], wait: () => S.p.salt !== 40, go() { pause(); seek(1); apply({ p: { ...base.p } }); tab('vars'); spot('.ctl[data-id=salt]') } },
    { t: 'The response is small', d: () => { const o = outputs(S.run), b = outputs(base.run); return `Salinity is now ${fix(S.p.salt / base.p.salt, S.p.salt / base.p.salt < 10 ? 1 : 0)} times the baseline, yet average current is ${pct(b.current, o.current)} and zinc loss is ${pct(b.loss, o.loss)}. Oxygen, not salt, is setting the pace.` }, secs: 11, go() { if (S.p.salt === 40) apply({ p: { salt: 1000 } }); salted = S.p.salt; tab('results'); chart.pick('current'); view.view('cell'); spot('#why') } },
    { t: 'Now move the water', d: () => S.p.flow ? `At ${fix(S.p.flow, 1)} cm/s the average reaches ${sig(S.run.avg)} µA, ${fix(S.run.avg / base.run.avg, 1)} times the baseline. Moving water carries oxygen to the copper faster. Both runs are on the chart.` : 'Turn on the pump and compare both runs on the same chart.', act: ['Start the pump', () => glide('flow', 2)], wait: () => S.p.flow > 0, go() { apply({ p: { ...base.p, salt: salted ?? 1000, flow: 0 } }); tab('results'); chart.pick('current'); spot('#analysis') } },
    { t: 'Why log it continuously', d: 'The same water can corrode metal at very different rates as conditions change. A single sample could miss that. A logged trend could show when to investigate. It does not measure lead or show whether water is safe to drink.', go() { if (!S.p.flow) apply({ p: { flow: 2 } }); tab('model'); view.view('station'); spot(null) } },
  ]
  function text() { const s = STEPS[n], d = box.querySelector('p'); if (d) d.textContent = typeof s.d === 'function' ? s.d() : s.d; const next = box.querySelector('[data-g=next]'), done = !s.wait || s.wait(); if (next) next.className = done ? 'solid' : 'line'; const a = box.querySelector('[data-g=act]'); if (a) a.hidden = done }
  function go(k) {
    clearTimeout(timer); cancelAnimationFrame(anim); if (k > 1 && !base) tap(); n = k; const s = STEPS[k], end = k === STEPS.length - 1; s.go()
    box.innerHTML = `<div class="prog">${STEPS.map((x, i) => `<button data-to="${i}" aria-label="Step ${i + 1}: ${x.t}" ${i === k ? 'aria-current="step"' : ''} class="${i < k ? 'done' : ''}"><i></i></button>`).join('')}</div><button class="ico small" data-g="exit" aria-label="Exit guide">${icon('close')}</button><h3 tabindex="-1">${s.t}</h3><p aria-live="polite"></p><div class="row">${k ? '<button class="txt" data-g="back">Back</button>' : ''}${end ? '<button class="txt" data-g="again">Restart</button>' : ''}${s.act ? `<button class="solid" data-g="act">${s.act[0]}</button>` : ''}<button data-g="next" class="solid">${end ? 'Keep exploring' : 'Next'}</button></div>`
    text(); if (s.secs && !calm.matches) { const i = box.querySelector('[aria-current] i'); i.style.animation = `fill ${s.secs}s linear forwards`; i.onanimationend = () => go(n + 1) } // hover or focus pauses it, see style.css
    document.body.dataset.step = k
  }
  function start() { before ??= { p: { ...S.p }, K: { ...S.K }, ref: S.ref, b: S.baseline }; box.hidden = false; document.body.classList.add('guided'); onToggle(); go(0); box.querySelector('h3').focus({ preventScroll: true }) }
  function stop(restore) { cancelAnimationFrame(anim); pause(); spot(null); box.hidden = true; box.innerHTML = ''; n = -1; document.body.classList.remove('guided'); onToggle(); delete document.body.dataset.step; if (restore && before) { apply(before); setBaseline(before.b) } before = base = salted = null; $('#guideBtn').focus() }
  box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.to) return go(+b.dataset.to); const a = b.dataset.g; if (a === 'exit') stop(true); else if (a === 'back') go(n - 1); else if (a === 'again') go(0); else if (a === 'act') STEPS[n].act[1](); else if (a === 'next') n === STEPS.length - 1 ? stop(false) : go(n + 1) })
  on('run', () => { if (n >= 0) text() }); addEventListener('keydown', e => { if (e.key === 'Escape' && n >= 0 && !document.querySelector(':popover-open, dialog[open]')) stop(true) })
  $('#guideBtn').onclick = () => n < 0 ? start() : stop(true)
}
