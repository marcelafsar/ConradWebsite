// Boots the workspace and joins its parts.
import './fonts.css'
import { S, on, load, undo, reset, play, pause, seek, commit } from './state.js'
import { paint, icon } from './icons.js'
import { controls } from './controls.js'
import { readout } from './readout.js'
import { charts } from './charts.js'
import { runs } from './runs.js'
import { guide } from './guide.js'
import { GROUPS, PARTS } from './components.js'
import { hour } from './state.js'
import { esc } from './params.js'
const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s), body = document.body
const phone = matchMedia('(max-width: 760px)'), tablet = matchMedia('(max-width: 1180px)')
paint(document); load()

let toastT; const toast = t => { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true }, 3200) }
const store = runs({ toast }); controls({ onImport: store.open }); readout(); const chart = charts()

// Header
$('#undo').onclick = undo; $('#reset').onclick = () => { reset(); toast('Reset to the reference test') }
const hist = () => { $('#undo').disabled = !S.undo.length }; on('run', hist); on('runs', hist); hist()
addEventListener('keydown', e => { const field = e.target.matches('input:not([type=range]):not([type=radio]), textarea'); if (field) return; if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo() } else if (e.key === ' ' && !e.target.closest('button, summary, a, input')) { e.preventDefault(); S.playing ? pause() : play() } })
$('#theory2').onclick = () => $('#theoryBtn').click()
$('#theoryBtn').onclick = async () => { $('#theory').showModal(); if (!$('#theoryBody').innerHTML) $('#theoryBody').innerHTML = (await import('./theory.js')).theory }
for (const d of $$('dialog')) d.addEventListener('click', e => { if (e.target === d) d.close() })

// Timeline
$('#play').onclick = () => S.playing ? pause() : play(); $('#toStart').onclick = () => { pause(); seek(0) }; $('#toEnd').onclick = () => { pause(); seek(1) }
$('#speed').onclick = () => { const l = [1, 2, 4, .5]; S.speed = l[(l.indexOf(S.speed) + 1) % l.length]; $('#speed').textContent = S.speed + '×' }
on('play', () => { const b = $('#play'); b.innerHTML = icon(S.playing ? 'pause' : 'play'); b.ariaLabel = S.playing ? 'Pause test' : 'Play test' })

// Panels
const panels = (l, r) => { if (l != null) body.classList.toggle('noL', !l); if (r != null) body.classList.toggle('noR', !r) }
$('#hideL').onclick = () => panels(false); $('#showL').onclick = () => panels(true); $('#hideR').onclick = () => panels(null, false); $('#showR').onclick = () => panels(null, true)
const fold = () => { if (!phone.matches) panels(true, !tablet.matches) }; tablet.addEventListener('change', fold); fold()
$('#max').onclick = () => { const on = body.classList.toggle('max'); $('#max').setAttribute('aria-pressed', on); $('#max').ariaLabel = on ? 'Restore chart' : 'Expand chart' }
const tab = t => { if (!phone.matches) return; body.dataset.tab = t; body.classList.remove('tall'); for (const b of $$('#dock button')) b.setAttribute('aria-pressed', b.dataset.tab === t); store.toggle(t === 'compare'); insets() }
$('#dock').onclick = e => { const b = e.target.closest('button'); if (b) tab(b.dataset.tab) }; $('#grab').onclick = () => body.classList.toggle('tall')
phone.addEventListener('change', () => { store.toggle(false); tab('model') })

// Popovers sit beside the control that opened them.
for (const p of $$('.pop')) p.addEventListener('toggle', e => { const b = $(`[popovertarget=${p.id}]`); b.setAttribute('aria-expanded', e.newState === 'open'); if (e.newState !== 'open') return
  const r = b.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight, up = r.bottom + h + 8 > innerHeight && r.top > innerHeight - r.bottom; p.style.left = Math.max(8, Math.min(innerWidth - w - 8, p.id === 'exportMenu' ? r.right - w : p.id === 'profiles' ? r.left : r.left + r.width / 2 - w / 2)) + 'px'; p.style.top = Math.max(8, up ? r.top - h - 8 : Math.min(r.bottom + 6, innerHeight - h - 8)) + 'px' })

// One tooltip for the whole page.
const tip = $('#tip'); let tipT, tipFor
const showTip = e => { const b = e.target.closest?.('[data-tip]'); if (b === tipFor) return; clearTimeout(tipT); tip.hidden = true; tipFor = b; if (!b || (e.type === 'focusin' && !b.matches(':focus-visible'))) return
  tipT = setTimeout(() => { if (!b.isConnected) return; tip.textContent = b.dataset.tip; (b.closest('dialog, .pop') ?? body).append(tip); tip.hidden = false; const r = b.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = (r.top > 90 ? r.top - h - 7 : r.bottom + 7) + 'px' }, e.type === 'focusin' ? 0 : 320) }
document.addEventListener('pointerover', showTip); document.addEventListener('focusin', showTip); document.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || !e.target.closest('.tipb')) { clearTimeout(tipT); tip.hidden = true } })
document.addEventListener('pointerup', () => commit())

// 3D. Everything above works without it.
let insets = () => {}
let view = Object.fromEntries(['view', 'section', 'explode', 'labels', 'run', 'reset', 'select', 'sync'].map(k => [k, () => {}]))
const LAYERS = [['electrons', 'Electrons in the wire', 'More and faster as current rises'], ['ions', 'Zinc dissolving', 'Metal ions leaving the anode window'], ['oxygen', 'Dissolved oxygen', 'Drawn to the cathode, where it is used up'], ['flow', 'Water circulation', 'Appears when water flow is above zero'], ['activity', 'Ionic current path', 'Charge crossing the water between the windows']]
function card(id) { const e = $('#part'); e.hidden = !id; if (!id) { e.innerHTML = ''; return } const d = GROUPS[id].def ?? GROUPS[id], r = S.run, i = PARTS.indexOf(id), rows = d.data(r, hour()); if (e.dataset.id !== id || !e.innerHTML) { e.dataset.id = id; e.innerHTML = `<div class="head"><h3></h3><button class="ico small" data-n="-1" aria-label="Previous part">${icon('prev')}</button><button class="ico small" data-n="1" aria-label="Next part">${icon('next')}</button><button class="ico small" data-n="0" aria-label="Back to whole model">${icon('close')}</button></div><p></p><dl></dl>` }
  e.querySelector('h3').textContent = d.name(r.p); e.querySelector('p').textContent = d.text(r.p); e.querySelector('dl').innerHTML = rows.map(x => `<div><dt>${x[0]}</dt><dd>${x[1]}</dd></div>`).join(''); e.onclick = ev => { const b = ev.target.closest('[data-n]'); if (b) view.select(+b.dataset.n ? PARTS[(i + +b.dataset.n + PARTS.length) % PARTS.length] : null) } }
const press = (t, on) => $(`[data-t=${t}]`).setAttribute('aria-pressed', on)
async function boot() {
  const { createScene } = await import('./scene.js'); let sel = null
  const sc = await createScene($('#stage'), $('#tags'), { onSelect: id => { sel = id; card(id); body.classList.toggle('picked', !!id) }, onFrame: () => {} }); view = sc
  insets = () => { const v = phone.matches && body.dataset.tab === 'vars', g = body.classList.contains('guided'); sc.inset(phone.matches ? v ? 8 : g ? 12 : 46 : 20, phone.matches ? v || g ? 8 : 58 : g ? 142 : 64) }; insets(); phone.addEventListener('change', () => insets())
  on('run', () => { sc.sync(); if (sel) card(sel) }); on('time', () => { sc.sync(); if (sel) card(sel) })
  const mark = v => { for (const b of $$('#views button')) b.setAttribute('aria-pressed', b.dataset.v === v) }
  const exp = $('#exp'), sep = v => { exp.value = v; exp.style.setProperty('--v', v); $('#sep output').textContent = Math.round(v * 100) + '%'; $('#sep').hidden = !(v > 0) && !exp.matches(':active, :focus'); press('explode', v > 0) }
  const v0 = sc.view.bind(sc); view.view = v => { mark(v); sep(0); v0(v) }
  const s0 = sc.section; view.section = on => { press('section', on); s0(on) }; const l0 = sc.labels; view.labels = on => { press('labels', on); l0(on) }
  $('#views').onclick = e => { const b = e.target.closest('button'); if (b) view.view(b.dataset.v) }
  exp.oninput = () => { sc.explode(+exp.value, true); sep(+exp.value) }
  const act = { section: () => view.section(!sc.state.cut), explode() { const v = sc.state.ex > 0 ? 0 : 1; sc.explode(v); sep(v); mark(v ? '' : sc.state.view) }, labels: () => view.labels(!sc.state.labels), reset: () => { if (sel) sc.select(null); sc.reset() },
    run() { const r = !sc.state.running, b = $('[data-t=run]'); sc.run(r); b.innerHTML = icon(r ? 'pause' : 'play'); b.ariaLabel = b.dataset.tip = r ? 'Pause animation' : 'Resume animation' },
    full() { const on = !body.classList.contains('solo'); body.classList.toggle('solo', on); if (on) document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen(); solo() } }
  const solo = () => { const on = body.classList.contains('solo'), b = $('[data-t=full]'); b.innerHTML = icon(on ? 'exit' : 'full'); b.setAttribute('aria-pressed', on); b.ariaLabel = b.dataset.tip = on ? 'Leave fullscreen' : 'Fullscreen' }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) { body.classList.remove('solo'); solo() } })
  $('#tools').onclick = e => { const b = e.target.closest('[data-t]'); if (b) act[b.dataset.t]() }
  addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector(':popover-open, dialog[open]')) { if (sel) sc.select(null); else if (body.classList.contains('solo')) act.full() } })
  $('#partsMenu').addEventListener('beforetoggle', () => { $('#partsMenu').innerHTML = '<h3>Parts</h3>' + PARTS.map(id => `<button data-p="${id}" ${sel === id ? 'aria-current="true"' : ''}>${esc(GROUPS[id].name(S.p))}</button>`).join('') }); $('#partsMenu').onclick = e => { const b = e.target.closest('button'); if (b) { $('#partsMenu').hidePopover(); sc.select(b.dataset.p) } }
  $('#layersMenu').innerHTML = `<h3>Animation layers</h3>${LAYERS.map(([k, n, d]) => `<label><input type="checkbox" data-k="${k}" ${sc.layers[k] ? 'checked' : ''}><i class="k ${k}"></i><span>${n}<small>${d}</small></span></label>`).join('')}<p class="fine">Illustrative. Amount and speed follow the calculated values, but nothing here is to scale.</p>`; $('#layersMenu').onchange = e => { sc.layers[e.target.dataset.k] = e.target.checked; sc.wake() }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) act.run()
  body.classList.add('live'); sc.fly(undefined, 1100) // the poster fades out as the camera leaves the homepage angle
  if (import.meta.env.DEV) window.lab = sc
}
boot().catch(e => { console.error(e); body.classList.add('flat'); const n = $('#note'); n.hidden = false; n.textContent = 'The 3D view needs WebGL, which is not available here. The controls, results and charts all work.' }).finally(() => guide({ view: { view: v => view.view(v), section: v => view.section(v), labels: v => view.labels(v) }, chart, tab, closeRuns: () => store.toggle(false), onToggle: () => insets() }))
