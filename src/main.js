import * as THREE from 'three'
import './style.css'
import createCore from './core.js'
import { time } from './shading.js'
import { loadModels, buildWorld, HAZE } from './world.js'
import { Sound } from './sound.js'
import { read, press } from './input.js'

const $ = id => document.getElementById(id), V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp
const phone = matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('touch', phone)
const quality = { fine: !phone, plants: phone ? .45 : 1, ratio: Math.min(devicePixelRatio, phone ? 1.5 : 1.75), shadow: phone ? 1024 : 2048 }
const tell = f => { $('bar').style.transform = `scaleX(${f})` }
const [COWS, HOUSE, FREE] = [0, 1, 2]

async function main() {
  const canvas = $('view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(quality.ratio); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .2, 1500); scene.background = HAZE; scene.fog = new THREE.FogExp2(HAZE, .0011); scene.add(camera)
  scene.add(new THREE.HemisphereLight(new THREE.Color(.80, .92, 1), new THREE.Color(.26, .30, .16), 1.15))
  const sun = new THREE.DirectionalLight(new THREE.Color(1, .92, .72), 5.4); sun.castShadow = true; sun.shadow.mapSize.setScalar(quality.shadow); Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 190 }); sun.shadow.normalBias = .06; sun.shadow.bias = -.0006; scene.add(sun, sun.target)

  const [core, kit] = await Promise.all([createCore(), loadModels(renderer, tell)])
  const world = await buildWorld(core, scene, kit, quality, tell), sound = new Sound()

  // ---------------------------------------------------------------- moving things
  const model = (name, cast = true) => { const g = new THREE.Group(); for (const p of kit.models[name]) { const m = new THREE.Mesh(p.geometry, p.material); m.castShadow = cast; m.receiveShadow = true; g.add(m) } scene.add(g); return g }
  const many = (n, name) => Array.from({ length: n }, () => model(name))
  const truck = model('Truck'), hauler = model('Hauler'), house = model('House'), straps = model('HouseStraps'), parked = model('House'), truckWheels = many(4, 'Wheel'), haulerWheels = many(12, 'Wheel'), cows = many(6, 'Cow'), bales = many(7, 'Hay'), cars = many(6, 'Car'); parked.visible = false
  const PAINT = [[.08, .19, .36], [.62, .55, .40], [.05, .17, .11], [.45, .12, .05], [.50, .52, .52], [.03, .03, .035]]
  cars.forEach((c, i) => c.children.forEach(m => { const ranges = m.geometry.userData.paint; if (!ranges.length) return; m.geometry = m.geometry.clone(); const a = m.geometry.attributes.color; for (const [s, e] of ranges) for (let v = s; v < e; v++) a.setXYZ(v, ...PAINT[i]) }))
  const strapGeo = new THREE.BoxGeometry(.17, .02, 1), strapMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(.75, .19, .025), roughness: .6 }), loose = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(strapGeo, strapMat); scene.add(m); return m })
  const TRUCK = [[2.35, .95, 0, 1], [-1.75, .95, 2, 0]], HAULER = [[6.2, 1.12, 0, 1], [4.42, 1.12, 0, 0], [3.35, 1.12, 0, 0], [-4.5, 1.12, 2, 0], [-5.6, 1.12, 2, 0], [-6.7, 1.12, 2, 0]]

  const DUST = 90, dust = { p: new Float32Array(DUST * 3), a: new Float32Array(DUST * 2), v: [], life: new Float32Array(DUST), max: new Float32Array(DUST).fill(1), next: 0, debt: 0 }
  for (let i = 0; i < DUST; i++) dust.v.push(V(0, 0, 0))
  const dustGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dust.p, 3)).setAttribute('a', new THREE.BufferAttribute(dust.a, 2)), dustMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 1 } }, vertexShader: 'attribute vec2 a; varying float f; uniform float k; void main() { f = a.y; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = a.x * k / max(1., -p.z); }', fragmentShader: 'varying float f; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(.60, .55, .46, f * smoothstep(1., .1, d)); }' })
  const dustPoints = new THREE.Points(dustGeo, dustMat); dustPoints.frustumCulled = false; scene.add(dustPoints)
  const puff = (p, v, life, size) => { const i = dust.next; dust.next = (i + 1) % DUST; p.toArray(dust.p, i * 3); dust.v[i].copy(v); dust.life[i] = dust.max[i] = life * (.7 + Math.random() * .6); dust.a[i * 2] = size }
  const any = s => V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(2 * s)

  // ---------------------------------------------------------------- the state that the core hands out each frame
  let S = core._state() >> 2
  const at = i => core.HEAPF32[S + i], vec = i => V(at(i), at(i + 1), at(i + 2)), quat = i => new THREE.Quaternion(at(i), at(i + 1), at(i + 2), at(i + 3)), pose = (o, i) => { o.position.set(at(i), at(i + 1), at(i + 2)); o.quaternion.set(at(i + 3), at(i + 4), at(i + 5), at(i + 6)) }
  const upAt = p => V(0, -p.y, -p.z).normalize(), RX = V(1, 0, 0), RY = V(0, 1, 0), RZ = V(0, 0, 1)
  let title = true, auto = true, view = 0, cut = true, shake = 0, mooIn = 6, clock = 0, message = 0, frozen = false
  const eye = V(0, 0, 0), look = V(0, 0, 0), up = V(0, 0, 1)
  const say = (text, seconds = 3.5) => { $('say').textContent = text; message = seconds }

  Object.assign(press, {
    start() { sound.start(); if (!title) return; title = auto = false; cut = true; core._restart(); parked.visible = false; document.body.classList.remove('title'); say('Siga a estrada: Uptown fica do outro lado do mundo', 5) },
    camera() { view = (view + 1) % 3; cut = true }, respawn() { if (!title) { core._respawn(); cut = true } }, sound() { sound.toggle(); $('sound').classList.toggle('off', !sound.on) },
    auto() { if (title) return; auto = !auto; $('auto').classList.toggle('on', auto); say(auto ? 'Piloto automático' : 'Você dirige', 2) } })
  $('sound').classList.toggle('off', !sound.on)

  function events() {
    const e = core._events() >> 2, n = core.HEAPF32[e]
    for (let i = 0; i < n; i++) {
      const [kind, x, y, z, power] = core.HEAPF32.subarray(e + 1 + i * 5, e + 6 + i * 5), p = V(x, y, z), near = 1 / (1 + p.distanceTo(eye) * .04), r = (a, b) => a + Math.random() * (b - a)
      if (kind === 0) sound.play('thump', clamp(power * .12, .05, .8) * near, r(.8, 1.15))
      if (kind === 1) sound.play('moo', .8 * near, r(.85, 1.2))
      if (kind === 2) { sound.play('moo', near, .75); say('Uma vaca foi embora flutuando') }
      if (kind === 3) { sound.play('creak', near); say('A ponte está cedendo! Contra o giro, mais rápido é mais leve', 1.6) }
      if (kind === 4) { sound.play('crash', 1, .7); say('Pesado demais para a ponte'); shake = 1 }
      if (kind === 5) { sound.play('paid', .8); say(`Entrega feita: ${dollars(power)}`, 5); cut = true; if (at(0) === FREE) { const t = Math.PI + 13 / 160, r = 157.5; parked.position.set(121.5, Math.sin(t) * r, -Math.cos(t) * r); parked.quaternion.setFromAxisAngle(RX, t); parked.visible = true } }
      if (kind === 6) cut = true
      if (kind === 7) { sound.play('crash', clamp(power * .1, .1, 1) * near, r(.9, 1.1)); shake = Math.max(shake, clamp(power * .08, 0, 1)); navigator.vibrate?.(40); for (let k = 0; k < 8; k++) puff(p.clone().add(any(.6)), vec(7).multiplyScalar(.4).add(any(1.6)), 1.1, 1) }
    }
  }
  const dollars = n => (n < 0 ? '-' : '') + 'US$ ' + Math.abs(Math.round(n)).toLocaleString('pt-BR')

  function show(dt) {
    const isHouse = at(0) === HOUSE, P = vec(4), Q = quat(10), speed = at(18), O = isHouse ? hauler : truck
    truck.visible = !isHouse; hauler.visible = house.visible = straps.visible = isHouse; O.position.copy(P); O.quaternion.copy(Q)
    const wheels = (list, axles, on) => list.forEach((o, i) => {
      const [x, y, phys, steers] = axles[i >> 1], s = i % 2 ? -1 : 1, w = 30 + (phys + i % 2) * 7; o.visible = on; if (!on) return
      o.position.set(x, s * y, .52 + (at(w + 3) ? clamp(at(w) - .10, -.05, .22) : -.09)).applyQuaternion(Q).add(P)
      o.quaternion.copy(Q).multiply(new THREE.Quaternion().setFromAxisAngle(RZ, (steers ? at(14) : 0) + (s < 0 ? Math.PI : 0))).multiply(new THREE.Quaternion().setFromAxisAngle(RY, s * at(w + 1)))
    })
    wheels(truckWheels, TRUCK, !isHouse); wheels(haulerWheels, HAULER, isHouse)
    cows.forEach((c, i) => { c.visible = i < at(65); if (c.visible) pose(c, 66 + i * 7) }); bales.forEach((b, i) => pose(b, 108 + i * 7)); cars.forEach((c, i) => pose(c, 157 + i * 8))
    if (isHouse) { pose(house, 58); pose(straps, 58) }
    loose.forEach((m, i) => { m.visible = isHouse; if (!isHouse) return; const s = i % 2 ? -1 : 1, x = [-3.5, -1.42, 1.42, 3.5][i >> 1], a = V(-2.6 + x, s * 1.58, 1.03).applyQuaternion(Q).add(P), b = V(x, s * 2.45, .02).applyQuaternion(house.quaternion).add(house.position), d = b.clone().sub(a), l = d.length(), z = d.divideScalar(l), f = RX.clone().applyQuaternion(Q), y = z.clone().cross(f).normalize(); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); m.position.copy(a).add(b).multiplyScalar(.5); m.scale.z = l })
    world.bridge.visible = !at(24)
    const U = upAt(P), mid = P.clone().addScaledVector(camera.getWorldDirection(V(0, 0, 0)).projectOnPlane(U), 22); sun.target.position.copy(mid); sun.position.copy(mid).addScaledVector(U, 100); sun.position.x += 30        // the shadows travel with you
    kit.plain.envMapRotation.set(Math.atan2(P.y, -P.z), 0, 0); world.water.material.envMapRotation.copy(kit.plain.envMapRotation)

    const v = Math.abs(speed); sound.drive(v, at(15), !at(26)); mooIn -= dt; if (mooIn < 0 && !isHouse && at(23) > 0) { mooIn = 6 + Math.random() * 11; sound.play('moo', .35, .8 + Math.random() * .35) }
    dust.debt += dt * ((at(17) ? 26 : 0) + 14 * Math.max(at(46), at(53)) + (v > 6 ? 5 : 0))
    while (dust.debt > 1) { dust.debt--; const w = 30 + (Math.random() < .5 ? 2 : 3) * 7; if (at(w + 3)) puff(vec(w + 4), vec(7).multiplyScalar(.25).addScaledVector(U, .9).add(any(.35)), .9, .55) }
    for (let i = 0; i < DUST; i++) { if (dust.life[i] <= 0) { dust.a[i * 2 + 1] = 0; continue } dust.life[i] -= dt; const age = 1 - dust.life[i] / dust.max[i]; dust.v[i].multiplyScalar(Math.exp(-1.8 * dt)); for (let k = 0; k < 3; k++) dust.p[i * 3 + k] += dust.v[i].getComponent(k) * dt; dust.a[i * 2] += dt * 1.8; dust.a[i * 2 + 1] = .30 * (1 - age) }
    dustGeo.attributes.position.needsUpdate = dustGeo.attributes.a.needsUpdate = true
  }

  function film(dt) {
    const isHouse = at(0) === HOUSE, P = vec(4), Q = quat(10), vel = vec(7), speed = vel.length(), k = isHouse ? 2 : 1, U = upAt(P), F = RX.clone().applyQuaternion(Q).projectOnPlane(U).normalize(), side = F.clone().cross(U), tall = camera.aspect < 1, add = (o, a, b, c) => o.addScaledVector(F, a).addScaledVector(side, b).addScaledVector(U, c)
    const E = P.clone(), L = P.clone(); let stiff = false
    if (title) { const a = clock * .10 + 2.5; add(E, Math.cos(a) * 13, Math.sin(a) * 13, 3.0); add(L, 0, 0, tall ? 2.6 : -.6) }
    else if (view === 1) { add(E, 0, 11 * k, 2.4 * k); add(L, 0, 0, (tall ? 5 : 3.4) * k) }
    else if (view === 2) { E.add(V(isHouse ? 5.9 : 2.2, 0, isHouse ? 3.1 : 2.75).applyQuaternion(Q)); L.copy(E).add(V(10, 0, 1).applyQuaternion(Q)); stiff = true }
    else { add(E, -((tall ? 11.5 : 10.5) + speed * .07) * k, 0, 4.4 * k); add(L, 9, 0, (tall ? 3.4 : 2.9) * k) }
    const h = 160 - Math.hypot(E.y, E.z), floor = core._floor_at(E.x, E.y, E.z) + 1; if (h < floor) E.addScaledVector(upAt(E), floor - h)
    if (!cut) { eye.addScaledVector(vel, dt); look.addScaledVector(vel, dt) }
    const a = cut || stiff ? 1 : 1 - Math.exp(-dt / .15), b = cut || stiff ? 1 : 1 - Math.exp(-dt / .08); eye.lerp(E, a); look.lerp(L, b); up.lerp(stiff ? RZ.clone().applyQuaternion(Q) : U, a).normalize(); const jump = cut; cut = false
    shake = Math.max(0, shake - dt * 2.5); const rough = (.0007 + .00007 * speed + shake * .02) * eye.distanceTo(look), t = clock, wobble = V(Math.sin(t * 7.1) + Math.sin(t * 11.3), Math.sin(t * 8.3) + Math.sin(t * 12.7), Math.sin(t * 6.7) + Math.sin(t * 10.1)).multiplyScalar(rough * .5)
    camera.position.copy(eye); camera.up.copy(up); camera.lookAt(look.clone().add(wobble))
    const wide = clamp(speed - 8, 0, 24) * .3, fov = tall ? 66 + wide : 2 * Math.atan(Math.tan((78 + wide) * Math.PI / 360) / Math.max(camera.aspect, 1.25)) * 180 / Math.PI; if (Math.abs(fov - camera.fov) > .02 || jump) { camera.fov = fov; camera.updateProjectionMatrix() }
    dustMat.uniforms.k.value = canvas.height / Math.tan(camera.fov * Math.PI / 360) * .5; camera.updateMatrixWorld(); world.plants.update(camera, dt, jump)
  }

  const text = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t }
  function hud(dt) {
    const job = at(0), weight = at(19) * 100, free = job === FREE; text('speed', Math.abs(at(18) * 3.6).toFixed(0)); text('weight', `Peso ${weight.toFixed(0)}%`); $('weight').classList.toggle('warn', weight > 160 || weight < 30)
    text('float', `flutua a ${(at(20) * 3.6).toFixed(0)} km/h contra o giro`); text('goal', free ? 'Passeio livre' : job === COWS ? 'Leve as vacas para Uptown, a cidade acima de você' : 'Leve a casa pelo viaduto até Uptown'); text('far', free ? '' : `${at(21).toFixed(0)} m`)
    text('money', dollars(at(2))); text('cargo', job === HOUSE ? `casa ${(at(3) * 100).toFixed(0)}% inteira` : `${at(23)} de 6 vacas`); $('stop').hidden = !(at(22) && !title); message -= dt; $('say').style.opacity = clamp(message * 2, 0, 1)
  }

  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); cut = true }
  addEventListener('resize', resize); resize()

  // one picture of the real surroundings, for chrome, glass and water to reflect
  show(0); for (const o of [truck, hauler, house, straps, ...truckWheels, ...cows]) o.visible = false
  { const c = new THREE.CubeCamera(1, 1500, new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType })); c.position.set(0, 0, -148); camera.position.copy(c.position); camera.fov = 170; camera.updateMatrixWorld(); world.plants.update(camera, 0, true); c.update(renderer, scene); const env = new THREE.PMREMGenerator(renderer).fromCubemap(c.renderTarget.texture).texture; kit.plain.envMap = env; kit.plain.envMapIntensity = .9; kit.plain.needsUpdate = true; world.water.material = world.waterMaterial(env); c.renderTarget.dispose() }
  film(0); show(0); film(0)

  // slower machines get a simpler picture, never a slide show
  let frames = 0, spent = 0, stepDown = 0
  const watch = dt => { if (document.hidden || title && clock < 2) return; frames++; spent += dt; if (frames < 90) return; const fps = frames / spent; frames = spent = 0; if (fps > 45 || stepDown > 4) return; stepDown++
    if (stepDown === 1) quality.ratio = Math.min(quality.ratio, 1.25); if (stepDown === 2) quality.ratio = 1; if (stepDown === 3) quality.plants *= .5; if (stepDown === 4) { sun.shadow.mapSize.setScalar(1024); sun.shadow.map?.dispose(); sun.shadow.map = null } if (stepDown === 5) quality.ratio = .75
    renderer.setPixelRatio(quality.ratio); resize() }

  let owed = 0        // the physics runs in even steps of 1/240 s, whatever the screen does
  const advance = passed => { owed += Math.max(0, passed); const n = Math.floor(owed * 240 + 1e-6), dt = n / 240; owed -= dt; clock += dt; time.value = clock; const i = read(at(18)); if (n) core._step(dt, i.gas, i.brake, i.steer, i.hand, auto ? 1 : 0); S = core._state() >> 2; if (n) events(); show(dt); film(dt); hud(dt) }
  let then = performance.now()
  renderer.setAnimationLoop(now => { const dt = Math.max(0, now - then) / 1000; then = now; if (frozen) return; watch(dt); advance(Math.min(dt, .05)); renderer.render(scene, camera) })
  document.addEventListener('visibilitychange', () => { sound.quiet(document.hidden); then = performance.now() })
  await renderer.compileAsync(scene, camera); tell(1); document.body.classList.add('ready')
  window.game = { core, at, press, renderer, scene, camera, state: () => ({ title, auto, job: at(0), money: at(2), speed: at(18), weight: at(19), cows: at(23), distance: at(21), house: at(3) }),        // for tests
    freeze(v) { frozen = v }, skip(seconds, view_) { if (view_ !== undefined) view = view_; for (let i = 0; i < seconds * 60; i++) { core._step(1 / 60, 1, 0, 0, 0, auto ? 1 : 0) } S = core._state() >> 2; cut = true; show(0); film(0); hud(0); renderer.render(scene, camera) }, draw() { cut = true; show(0); film(0); hud(0); renderer.render(scene, camera) }, look(v) { view = v } }
}
main().catch(e => { console.error(e); $('fail').hidden = false; $('fail').textContent = 'O jogo não abriu neste aparelho. Ele precisa de um navegador atual com WebGL 2.' })
