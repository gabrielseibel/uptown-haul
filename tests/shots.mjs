// Pictures of the running game: node tests/shots.mjs [wide|phone]
import { preview } from 'vite'
import { createRequire } from 'module'
const { chromium } = createRequire('/')('playwright')
const phone = process.argv[2] === 'phone', server = await preview({ preview: { port: phone ? 4611 : 4612 } }), browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 } })
page.on('console', m => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 600)) }); page.on('pageerror', e => { console.log('PAGE', e.stack); process.exit(1) })
const t = Date.now(); await page.goto(server.resolvedUrls.local[0]); await page.waitForFunction(() => window.game || !document.getElementById('fail').hidden, null, { timeout: 60000 }); console.log('ready after', Date.now() - t, 'ms')
const snap = async n => { await page.evaluate(() => { game.freeze(true); game.draw() }); const info = await page.evaluate(() => { const r = game.renderer.info.render; return [r.calls, r.triangles] }); await page.screenshot({ path: `tests/output/${phone ? 'phone' : 'wide'}-${n}.png` }); console.log(n, ...info, JSON.stringify(await page.evaluate(() => game.state()))) }
await snap('title'); await page.click('#start'); await page.waitForTimeout(100)
await page.evaluate(() => { game.freeze(true); game.press.auto(); game.skip(6, 0) }); await snap('drive')
await page.evaluate(() => { game.core._put_at(.30, 34.5); game.press.auto(); game.look(1); game.skip(1.35, 1) }); await snap('float')
if (!phone) { await page.evaluate(() => { game.press.auto(); game.core._put_at(-1.42, 11); game.skip(.4, 0) }); await snap('bridge'); await page.evaluate(() => { game.core._job(1); for (let t = 0; t < 12000 && game.at(25) < 114; t++) game.core._step(1 / 60, 0, 0, 0, 0, 1); game.skip(.1, 1) }); await snap('house') }
await browser.close(); await server.close(); process.exit(0)
