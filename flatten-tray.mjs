// Removes the "CORROSION LOGGER" engraving from the front of the spill tray in public/station.dat.
// The pocket floors sit 0.6 mm behind the wall, so moving them level with it leaves a plain face.
// The Solinas wordmark is printed on that face by wordmark.js. Safe to run again after convert.cjs.
import fs from 'node:fs'
import zlib from 'node:zlib'
const file = new URL('./public/station.dat', import.meta.url), parts = JSON.parse(fs.readFileSync(new URL('./parts.json', import.meta.url)))
const raw = Uint8Array.from(zlib.gunzipSync(fs.readFileSync(file))), p = new Float32Array(raw.buffer, 0, parts[0][0])
let moved = 0
for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i]) < 52 && p[i + 2] > 9 && p[i + 2] < 18 && p[i + 1] > -67.9 && p[i + 1] < -67.3) { p[i + 1] = -68; moved++ }
if (moved) fs.writeFileSync(file, zlib.gzipSync(raw, { level: 9 }))
console.log(moved ? `Flattened ${moved} vertices` : 'Already flat')
