// Smoke test and previews for the built site. Run npm run build, then npm run preview, then node check.mjs.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert'
const base = process.argv[2] ?? 'http://127.0.0.1:4173/', errors = []
fs.mkdirSync('previews', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--enable-unsafe-swiftshader'] })
async function at(w, h, mobile, fn) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: mobile ? 2 : 1, hasTouch: mobile, isMobile: mobile }), page = await ctx.newPage()
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  const snap = async (name, wait = 1500) => { await page.waitForTimeout(wait); await page.screenshot({ path: `previews/${name}.jpg`, type: 'jpeg', quality: 90 }) }
  const lab = async () => { await page.goto(base + 'simulator/index.html'); await page.waitForSelector('body.live') }
  await fn(page, snap, lab); await ctx.close()
}
const current = async page => parseFloat(await page.locator('#b-current output').innerText())
await Promise.all([
  at(1440, 900, false, async (page, snap) => {
    await page.goto(base); await page.waitForSelector('#viewer canvas'); await snap('home', 600)
    // Only refresh the poster on request: the homepage and the simulator both show it while the model loads.
    if (process.argv.includes('--poster')) fs.writeFileSync('public/poster.webp', Buffer.from(await page.locator('#viewer canvas').evaluate(c => c.toDataURL('image/webp', .96).split(',')[1]), 'base64'))
    await page.locator('#explode').click(); await snap('expanded', 700)
    await page.evaluate(() => scrollTo({ top: 2700, behavior: 'instant' })); await snap('inside', 700)
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await page.locator('header .cta').click(); await page.waitForSelector('body.live'); await snap('lab-station', 1900)
    assert.equal(await current(page), 32.1); await page.locator('.brand').click(); await page.waitForSelector('#viewer canvas')
  }),
  at(1440, 900, false, async (page, snap, lab) => { await lab(); await page.locator('#save').click(); await page.fill('#n-flow', '2'); await page.keyboard.press('Enter'); await page.locator('[data-v=cell]').click(); await snap('lab-cell-compared', 3600); assert.equal(await current(page), 121)
    await page.locator('[data-v=electronics]').click(); await snap('lab-electronics') }),
  at(1920, 1080, false, async (page, snap, lab) => { await lab(); await page.locator('[data-t=explode]').click(); await snap('lab-exploded', 2400); await page.locator('[data-t=explode]').click(); await page.locator('[data-t=section]').click(); await snap('lab-cutaway', 2400) }),
  at(1366, 768, false, async (page, snap, lab) => { await lab(); await page.locator('#guideBtn').click(); await snap('lab-guide') }),
  at(768, 1024, false, async (page, snap, lab) => { await lab(); await snap('lab-tablet') }),
  at(390, 844, true, async (page, snap, lab) => { await lab(); await snap('phone-model'); for (const t of ['vars', 'results']) { await page.locator(`#dock [data-tab=${t}]`).tap(); await snap('phone-' + t, 700) } }),
])
await browser.close()
assert.deepEqual(errors, [])
console.log('ok: pages load, results match and no console errors. Screenshots are in previews/.')
