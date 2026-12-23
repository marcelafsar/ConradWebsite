// One store for the workspace. Physics runs at most once per frame, and only when an input changed.
import { simulate, DEF, CONST } from './model.js'
import { PRESETS, presetOf, samePreset } from './params.js'

const subs = { run: [], time: [], runs: [], play: [] }
export const on = (type, fn) => subs[type].push(fn)
const emit = type => subs[type].forEach(f => f())

export const S = { p: { ...DEF }, K: { ...CONST }, run: null, ref: null, baseline: null, measured: null, runs: [], undo: [], frac: 1, playing: false, speed: 1 }
S.ref = { id: 'R001', name: PRESETS[0].name, p: PRESETS[0].p, K: { ...CONST } }
S.run = simulate(S.p, S.K)

let queued = 0
export function recompute() { cancelAnimationFrame(queued); queued = 0; S.run = simulate(S.p, S.K); emit('run') }
const queue = () => { queued ||= requestAnimationFrame(recompute) }

// A drag is one undo step: hold() before the first change, commit() when it ends.
let held = null
const snap = () => ({ p: { ...S.p }, K: { ...S.K }, ref: S.ref })
export const hold = () => { held ||= snap() }
export const commit = () => { if (held) { S.undo.push(held); if (S.undo.length > 60) S.undo.shift(); held = null; emit('runs') } }
export function edit(id, v) { hold(); if (id in S.K) S.K = { ...S.K, [id]: v }; else S.p = { ...S.p, [id]: v }; queue() }
export function apply({ p, K, ref }) { hold(); if (p) S.p = { ...S.p, ...p }; if (K) S.K = { ...K }; if (ref) S.ref = ref; commit(); recompute() }
export function undo() { const u = S.undo.pop(); if (u) { Object.assign(S, u); recompute(); emit('runs') } }
export const reset = () => apply({ p: { ...DEF }, K: CONST, ref: { id: 'R001', name: PRESETS[0].name, p: PRESETS[0].p, K: { ...CONST } } })
export const modified = () => !samePreset(S.p, S.ref.p) || Object.keys(CONST).some(k => S.K[k] !== S.ref.K[k])
export const title = () => { const q = presetOf(S.p), plain = Object.keys(CONST).every(k => S.K[k] === CONST[k]); return !modified() ? S.ref.name : q && plain ? q.name : S.ref.name + ', modified' }
export const runId = () => 'SIM-' + (presetOf(S.p)?.id ?? 'CUSTOM')

// Time in the run. Playback covers the whole test in 12 seconds at 1×.
export const hour = () => S.frac * S.p.hours
export function seek(f) { S.frac = Math.max(0, Math.min(1, f)); emit('time') }
let raf = 0
export function pause() { cancelAnimationFrame(raf); S.playing = false; emit('play') }
export function play() {
  if (S.frac > 0.995) S.frac = 0
  let last = performance.now(); S.playing = true; emit('play')
  const go = t => { seek(S.frac + Math.max(0, t - last) / 12000 * S.speed); last = t; if (S.frac < 1) raf = requestAnimationFrame(go); else pause() }
  raf = requestAnimationFrame(go)
}

// Saved runs keep only their inputs. Results are always recalculated by the engine.
const KEY = 'aquatrace.runs.v1'
export const MAX = 8
const known = (o, like) => Object.fromEntries(Object.keys(like).map(k => [k, typeof o?.[k] === typeof like[k] ? o[k] : like[k]]))
export const makeRun = (name, p, K, id = crypto.randomUUID?.() ?? String(Date.now() + Math.random())) => ({ id, name, p: { ...p }, K: { ...K }, run: simulate(p, K) })
function store() {
  try { localStorage.setItem(KEY, JSON.stringify({ runs: S.runs.map(({ id, name, p, K }) => ({ id, name, p, K })), base: S.baseline?.id })); return true } catch { return false }
}
export function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY)); if (!Array.isArray(d?.runs)) return
    S.runs = d.runs.slice(0, MAX).map(r => makeRun(String(r.name).slice(0, 48), known(r.p, DEF), known(r.K, CONST), String(r.id)))
    S.baseline = S.runs.find(r => r.id === d.base) ?? null
  } catch { /* blocked or damaged storage: start with an empty list */ }
}
export function saveRun(name) {
  if (S.runs.length >= MAX) return { error: `You can keep ${MAX} runs. Delete one to make room.` }
  let n = name || title(), k = 2; while (S.runs.some(r => r.name === n)) n = `${name || title()} ${k++}`
  const r = makeRun(n, S.p, S.K); S.runs.push(r); if (!S.baseline) S.baseline = r
  const ok = store(); emit('runs'); return { run: r, stored: ok }
}
export function setBaseline(r) { S.baseline = r; store(); emit('runs') }
export function rename(r, name) { r.name = name.trim().slice(0, 48) || r.name; store(); emit('runs') }
export function remove(r) { S.runs = S.runs.filter(x => x !== r); if (S.baseline === r) S.baseline = null; store(); emit('runs') }
export function setMeasured(d) { S.measured = d; emit('runs') }
