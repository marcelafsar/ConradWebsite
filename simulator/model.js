// Corrosion cell model. Units: uA, cm2, cm, V vs SHE, mg/L, deg C, hours.
const F = 96485, RG = 8.314;
const PAIRS = {
  'zn-cu': { an: 'Zinc', ca: 'Copper', M: 65.38, rho: 7.14, Eeq: -0.911, ba: 0.040, i0a: 0.020, orr: 6.5e-6, her: 0.10, anColor: 0x9aa6b1, caColor: 0xc8733a },
  'fe-cu': { an: 'Steel', ca: 'Copper', M: 55.85, rho: 7.87, Eeq: -0.617, ba: 0.060, i0a: 0.0045, orr: 6.5e-6, her: 0.10, anColor: 0x6b737b, caColor: 0xc8733a },
  'zn-fe': { an: 'Zinc', ca: 'Steel', M: 65.38, rho: 7.14, Eeq: -0.911, ba: 0.040, i0a: 0.020, orr: 2.0e-6, her: 1.0, anColor: 0x9aa6b1, caColor: 0x6b737b },
};
// Constants that the advanced panel can change.
const CONST = { delta: 0.05, filmFloor: 0.55, filmTau: 10, selfFrac: 0.4, low: 100, high: 1000 };
const DEF = { pair: 'zn-cu', salt: 500, minerals: 0, pH: 7, temp: 22, oxygen: 100, flow: 0, area: 1, gap: 30, rf: 10000, hours: 24 };

const visc = T => 2.414e-5 * Math.pow(10, 247.8 / (T + 273.15 - 140)); // Pa s
const o2sat = T => 14.6 - 0.41 * T + 0.00799 * T * T - 0.0000778 * T * T * T; // mg/L in air
const dO2 = T => 2.1e-5 * (T + 273.15) / 298.15 * visc(25) / visc(T); // cm2/s

function conductivity25(p) { // uS/cm at 25 C
  const c = p.salt / 58440, lam = 126.45 - 89.2 * Math.sqrt(c); // Kohlrausch-Onsager, NaCl
  return lam * c * 1000 + 1.5 * p.minerals + 350 * Math.pow(10, -p.pH) * 1000 + 1;
}
function transport(p, k) { // oxygen supply to the copper
  const D = dO2(p.temp), nu = visc(p.temp) / 0.998 * 10, x = Math.sqrt(p.area); // nu in cm2/s
  const kn = D / k.delta;
  const Re = p.flow * x / nu, kf = 0.664 * Math.sqrt(Re) * Math.cbrt(nu / D) * D / x; // laminar flat plate
  const km = Math.cbrt(kn ** 3 + kf ** 3);
  const mg = o2sat(p.temp) * p.oxygen / 100;
  return { D, km, mg, layer: D / km, ilim: 4 * F * km * mg / 32000 / 1000 * 1e6 };
}
function filmFactor(p, k, h) { // share of metal still open; an estimate, not a textbook law
  const acid = 1 / (1 + Math.pow(10, 1.5 * (p.pH - 5.5)));
  const cl = p.salt / (p.salt + 400);
  const alk = 1 / (1 + Math.pow(10, 1.2 * (9 - p.pH)));
  let f = k.filmFloor + (0.95 - k.filmFloor) * Math.min(1, acid + 0.45 * cl) - 0.25 * alk - 0.1 * p.minerals / (p.minerals + 200);
  f = Math.max(0.12, Math.min(1, f));
  return f + (1 - f) * Math.exp(-h / k.filmTau);
}
function solve(p, k, h) {
  const m = PAIRS[p.pair], T = p.temp + 273.15, tr = transport(p, k), g = filmFactor(p, k, h);
  const arr = Math.exp(-40000 / RG * (1 / T - 1 / 298.15)), sT = T / 298.15;
  const kap = conductivity25(p) * (1 + 0.02 * (p.temp - 25)) * 1e-6; // S/cm
  const L = p.gap / 10, r = Math.sqrt(p.area / Math.PI);
  const Rs = 1 / (kap * (p.area / L + 2 * r)); // between a straight column and two spreading disks
  const H = Math.pow(10, -p.pH), ilH = F * 9.3e-5 / k.delta * H / 1000 * 1e6 * (tr.km / (tr.D / k.delta));
  const lim = tr.ilim * g, selfC = tr.ilim * g * k.selfFrac + 0.3 * ilH * g;
  const nern = 0.0591 * sT;
  const cath = E => { // reduction on the cathode, uA/cm2
    const ik = m.orr * arr * p.oxygen / 100 * Math.pow(10, (1.229 - nern * p.pH - E) / (0.12 * sT));
    const o = lim > 0 ? ik * lim / (ik + lim) : 0;
    const hk = m.her * arr * Math.pow(10, -0.25 * p.pH) * Math.pow(10, (-nern * p.pH - E) / (0.12 * sT));
    const water = Math.min(hk, 0.02 * hk + 0.5); // slow reduction of water itself
    return { o, h: hk * ilH / (hk + ilH + 1e-12) + water };
  };
  const Ec = i => { let a = -3, b = 1.3; for (let n = 0; n < 34; n++) { const e = (a + b) / 2, c = cath(e); if (c.o + c.h > i) a = e; else b = e; } return (a + b) / 2; };
  const Ea = i => m.Eeq + m.ba * sT * Math.log10((i + selfC) / g / (m.i0a * arr) + 1);
  let a = 0, b = 1e4; // uA/cm2
  for (let n = 0; n < 40; n++) { const i = (a + b) / 2; if (Ec(i) - Ea(i) - i * p.area * 1e-6 * Rs > 0) a = i; else b = i; }
  const i = (a + b) / 2, E = Ec(i), c = cath(E);
  return { I: i * p.area, i, self: selfC * p.area, Rs, ir: i * p.area * 1e-6 * Rs, Ea: Ea(i), Ec: E, lim: tr.ilim * p.area, limNow: lim * p.area, o2: c.o / (c.o + c.h || 1), g, tr };
}
function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const range = rf => 1.6e6 / rf; // uA that the op-amp can read each way
function simulate(p, k, n = 240) {
  const m = PAIRS[p.pair], t = [], I = [], self = [], loss = [], lossSelf = [];
  let q = 0, qs = 0;
  for (let j = 0; j <= n; j++) {
    const h = p.hours * Math.pow(j / n, 1.6), s = solve(p, k, h); // finer steps at the start
    if (j) { const dt = (h - t[j - 1]) * 3600; q += (s.I + I[j - 1]) / 2 * dt * 1e-6; qs += (s.self + self[j - 1]) / 2 * dt * 1e-6; }
    t.push(h); I.push(s.I); self.push(s.self); loss.push(q * m.M / (2 * F) * 1000); lossSelf.push(qs * m.M / (2 * F) * 1000);
  }
  const avg = q / (p.hours * 3600) * 1e6, avgS = qs / (p.hours * 3600) * 1e6;
  const rate = 0.00327 * 1000 * (avg + avgS) / p.area * m.M / 2 / m.rho; // um per year (ASTM G102)
  const k25 = conductivity25(p), max = Math.max(...I), lim = range(p.rf);
  return { p: { ...p }, t, I, self, loss, lossSelf, avg, avgS, rate, start: solve(p, k, 0), end: solve(p, k, p.hours), k25, tds: k25 / 2, max, lim, clipped: max > lim, level: rate < k.low ? 0 : rate < k.high ? 1 : 2 };
}
function at(run, arr, h) { const t = run.t; if (h <= 0) return arr[0]; for (let j = 1; j < t.length; j++) if (t[j] >= h) { const f = (h - t[j - 1]) / (t[j] - t[j - 1]); return arr[j - 1] + f * (arr[j] - arr[j - 1]); } return arr[arr.length - 1]; }
function sample(run, h, R) { // one line of what the ESP32 would write
  const p = run.p, lim = range(p.rf), g = () => (R() + R() + R() + R() + R() + R() - 3) / 0.707;
  const sd = 0.02 + 0.004 * at(run, run.I, h) + (p.flow > 0 ? 0.015 * at(run, run.I, h) : 0);
  let v = at(run, run.I, h) + sd * g() * 0.4; const step = 62.5 / p.rf; // 62.5 uV per count
  const clip = Math.abs(v) >= lim; v = Math.max(-lim, Math.min(lim, v)); v = Math.round(v / step) * step;
  return { i: v, sd: clip ? 0 : sd, pH: p.pH + 0.012 * g(), tds: Math.min(1000, run.tds) * (1 + 0.008 * g()), T: p.temp + 0.06 * g(), clip };
}
function csv(run, id, start) {
  const R = rng(7 + Math.round(run.avg * 100)), out = ['run_id,timestamp_utc,current_uA,current_sd_uA,ph,tds_ppm,temp_c,pump_on,rf_ohms,fw_version,source'];
  const n = Math.round(run.p.hours * 60);
  for (let j = 0; j < n; j++) { const s = sample(run, j / 60, R); out.push([id, new Date(start + j * 60000).toISOString().replace('.000', ''), s.i.toFixed(3), s.sd.toFixed(3), s.pH.toFixed(2), Math.round(s.tds), s.T.toFixed(1), run.p.flow > 0 ? 1 : 0, run.p.rf, 'SIM', 'simulated'].join(',')); }
  return out.join('\n');
}
function parseCsv(txt) {
  const L = txt.trim().split(/\r?\n/).filter(Boolean); if (L.length < 4) throw Error('Paste a header row and at least 3 rows.');
  const sep = L[0].includes('\t') ? '\t' : ',', H = L[0].split(sep).map(s => s.trim().toLowerCase()), c = n => H.indexOf(n);
  const ct = c('timestamp_utc'), ci = c('current_ua'), cs = c('source'), cr = c('run_id');
  if (ct < 0 || ci < 0) throw Error('The header row needs timestamp_utc and current_uA.');
  const rows = [], sim = cs >= 0, ids = new Set(); let simN = 0, bad = 0;
  for (const l of L.slice(1)) { const v = l.split(sep), t = Date.parse(v[ct]), i = parseFloat(v[ci]); if (cr >= 0) ids.add(v[cr]); if (!isFinite(t) || !isFinite(i)) { bad++; continue; } if (sim && /sim/i.test(v[cs])) simN++; rows.push([t, i, v]); }
  if (ids.size > 1) throw Error('This has ' + ids.size + ' different run_id values. Paste one run at a time.');
  if (rows.length < 3) throw Error('Fewer than 3 rows have a time and a current that can be read.');
  rows.sort((a, b) => a[0] - b[0]); const t0 = rows[0][0], hrs = (rows[rows.length - 1][0] - t0) / 36e5;
  if (hrs <= 0) throw Error('All rows have the same time.');
  const med = n => { const k = c(n); if (k < 0) return null; const a = rows.map(r => parseFloat(r[2][k])).filter(isFinite).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null; };
  const every = Math.max(1, Math.ceil(rows.length / 400));
  return { t: rows.filter((_, j) => j % every === 0).map(r => (r[0] - t0) / 36e5), I: rows.filter((_, j) => j % every === 0).map(r => r[1]), hours: hrs, n: rows.length, bad, simulated: simN > 0, id: [...ids][0] || 'your run', ph: med('ph'), tds: med('tds_ppm'), temp: med('temp_c'), rf: med('rf_ohms') };
}
function fit(p, k, d) { // finds the water layer and film strength that best match a measured run
  const err = q => { let e = 0, n = 0; const S = 40, ts = [], is = []; for (let j = 0; j <= S; j++) { const h = d.hours * j / S; ts.push(h); is.push(solve(p, q, h).I); }
    for (let j = 0; j < d.t.length; j++) { const f = Math.min(S - 1e-6, d.t[j] / d.hours * S), a = Math.floor(f); const v = is[a] + (f - a) * (is[a + 1] - is[a]); e += (v - d.I[j]) ** 2; n++; } return Math.sqrt(e / n); };
  let best = { ...k }, be = err(best);
  for (let pass = 0, w = 1; pass < 5; pass++, w /= 3) { const c = { ...best };
    for (let a = -4; a <= 4; a++) for (let b = -3; b <= 3; b++) { const q = { ...c, delta: Math.min(0.4, Math.max(0.003, c.delta * Math.pow(10, a * 0.25 * w))), filmFloor: Math.min(0.95, Math.max(0.05, c.filmFloor + b * 0.15 * w)) }; const e = err(q); if (e < be) { be = e; best = q; } } }
  return { k: best, rmse: be, before: err(k), mean: d.I.reduce((a, b) => a + b, 0) / d.I.length };
}
const SWEEP = { salt: [50, 1000], pH: [5, 9], temp: [5, 40], oxygen: [20, 100], flow: [0, 10], area: [0.5, 2], gap: [20, 36] };
function sensitivity(p, k) { return Object.entries(SWEEP).map(([id, [a, b]]) => ({ id, a, b, lo: simulate({ ...p, [id]: a }, k, 24).avg, hi: simulate({ ...p, [id]: b }, k, 24).avg })); }
export { PAIRS, CONST, DEF, solve, simulate, sensitivity, csv, parseCsv, fit, conductivity25, o2sat, dO2, visc, transport, range, sample, rng, at };
