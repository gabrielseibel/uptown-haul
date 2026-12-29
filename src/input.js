// Keyboard, gamepad and touch, all as gas / brake / steer (+1 = left) / hand brake
const down = new Set(), $ = id => document.getElementById(id), touch = { steer: 0, gas: 0, back: 0, hand: 0 }
export const press = {}        // name -> function, for single presses
const KEYS = { KeyC: 'camera', KeyR: 'respawn', KeyP: 'auto', KeyM: 'sound', Enter: 'start' }
addEventListener('keydown', e => { if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return; down.add(e.code); if (e.code === 'Enter' && e.target.tagName === 'BUTTON') return; press[KEYS[e.code]]?.() })
addEventListener('keyup', e => down.delete(e.code)); addEventListener('blur', () => { down.clear(); Object.assign(touch, { steer: 0, gas: 0, back: 0, hand: 0 }) })
addEventListener('contextmenu', e => e.preventDefault())
for (const [id, key] of [['gas', 'gas'], ['back', 'back'], ['hand', 'hand']]) {
  const b = $(id), set = v => e => { e.preventDefault(); if (v) b.setPointerCapture(e.pointerId); touch[key] = v; b.classList.toggle('on', !!v) }
  b.addEventListener('pointerdown', set(1)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, set(0))
}
{ const pad = $('steer'), knob = $('knob'); let id = null
  const move = e => { const r = pad.getBoundingClientRect(), v = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width * .36))); touch.steer = -v; knob.style.transform = `translateX(${v * r.width * .32}px)` }
  pad.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; pad.setPointerCapture(id); move(e) }); pad.addEventListener('pointermove', e => { if (e.pointerId === id) move(e) })
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, () => { id = null; touch.steer = 0; knob.style.transform = '' }) }
for (const n of ['camera', 'respawn', 'auto', 'sound', 'start']) $(n).addEventListener('click', e => { press[n]?.(); e.currentTarget.blur() })
let last = []
export function read(speed) {
  const k = (...c) => c.some(x => down.has(x)) ? 1 : 0, g = navigator.getGamepads?.().find(p => p?.mapping === 'standard'), b = i => g?.buttons[i]?.value ?? 0
  if (g) { const now = g.buttons.map(b => b.pressed), hit = i => now[i] && !last[i]; if (hit(3)) press.camera?.(); if (hit(8)) press.respawn?.(); if (hit(0) || hit(9)) press.start?.(); last = now }
  const stick = Math.abs(g?.axes[0] ?? 0) > .12 ? g.axes[0] : 0, gas = Math.max(k('KeyW', 'ArrowUp'), b(7), touch.gas), back = Math.max(k('KeyS', 'ArrowDown'), b(6), touch.back), brake = back > 0 && speed > .8
  return { gas: back > 0 && !brake ? -back : gas, brake: brake ? back : 0, steer: Math.max(-1, Math.min(1, k('KeyA', 'ArrowLeft') - k('KeyD', 'ArrowRight') - stick + touch.steer)), hand: k('Space') || b(1) > .5 || touch.hand ? 1 : 0 }
}
