// Plays the built game in a real browser, with keys and with fingers. Needs Playwright installed globally: npm run build, then node tests/play.mjs
import assert from 'node:assert'
import { createRequire } from 'module'
import { preview } from 'vite'

const { chromium } = createRequire('/')('playwright')
const server = await preview({ preview: { port: 4620 } }), url = server.resolvedUrls.local[0], errors = []
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })

async function open(options) {
  const context = await browser.newContext(options), p = await context.newPage()
  p.on('pageerror', e => errors.push(e.message))
  p.on('console', m => m.type() === 'error' && errors.push(m.text()))
  p.on('response', r => r.status() >= 400 && errors.push(r.status() + ' ' + r.url()))
  await p.goto(url)
  await p.waitForFunction(() => window.game, null, { timeout: 60000 })
  return p
}

async function keyboard() {
  const p = await open({ viewport: { width: 480, height: 270 } })
  await p.keyboard.press('Enter')
  await p.keyboard.down('KeyW')
  await p.waitForFunction(() => game.at(18) > 2, null, { timeout: 30000 })
  await p.keyboard.down('KeyA')
  await p.waitForFunction(() => game.at(14) > .05, null, { timeout: 15000 })
  await p.keyboard.up('KeyA')
  await p.keyboard.up('KeyW')
  await p.keyboard.press('KeyC')
  await p.keyboard.press('KeyR')
  await p.waitForFunction(() => !game.state().title && game.at(2) === -500, null, { timeout: 15000 })
  console.log('ok    keyboard: gas, steering, camera, starting again costs 500')
  await p.context().close()
}

async function touch() {
  const p = await open({ viewport: { width: 300, height: 600 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 })
  await p.tap('#start')
  const c = await p.context().newCDPSession(p)
  const middle = async (s, dx = 0) => { const b = await p.locator(s).boundingBox(); return { x: b.x + b.width / 2 + dx, y: b.y + b.height / 2 } }
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...await middle('#gas'), id: 1 }, { ...await middle('#steer', -40), id: 2 }] })
  await p.waitForFunction(() => game.at(18) > 2 && game.at(14) > .05, null, { timeout: 40000 })
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await p.waitForFunction(() => Math.abs(game.at(14)) < .05 && Math.abs(game.at(15)) < .1, null, { timeout: 20000 })
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits the width')
  console.log('ok    touch: gas and steering at the same time, both let go')
  await p.context().close()
}

await keyboard()
await touch()
assert.deepEqual(errors, [])
console.log('ok    no errors, no missing files')
await browser.close()
await server.close()
process.exit(0)
