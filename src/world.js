// Everything that stands still, and the models. Shapes and places come from the C++ core, so they match the physics exactly.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { SURFACES, LEAVES } from './surfaces.js'
import { plainMaterial, leafMaterial, groundMaterial, waterMaterial } from './shading.js'

export const HAZE = new THREE.Color(.50, .60, .65), KINDS = ['TreeA', 'TreeB', 'Bush', 'Grass', 'Rock', 'HouseA', 'HouseB', 'HouseC', 'Church', 'Barn', 'Fence', 'Hay', 'Tower', 'Pole', 'Wanted', 'House']
const base = import.meta.env.BASE_URL
const rest = () => new Promise(r => setTimeout(r))

export async function loadModels(renderer, tell) {
  const tex = {}, loader = new THREE.TextureLoader()
  const load = async (file, colour) => { const t = await loader.loadAsync(`${base}tex/${file}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t }
  const scans = [...new Set(Object.values(SURFACES).map(s => s[0]).filter(Boolean)), 'withered_grass']
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [file] = await Promise.all([gltf.loadAsync(base + 'models.glb'), ...scans.map(async s => { [tex[s], tex[s + '_n']] = await Promise.all([load(s, true), load(s + '_n', false)]) })])
  tell(.35)
  const plain = plainMaterial({ name: 'plain' }), leaf = leafMaterial(), photo = {}
  const mat = slug => photo[slug] ??= new THREE.MeshStandardMaterial({ name: slug, vertexColors: true, color: new THREE.Color(2.2, 2.2, 2.2), map: tex[slug], normalMap: tex[slug + '_n'], roughness: .9 })
  const models = {}
  file.scene.updateMatrixWorld(true)
  for (const top of file.scene.children) {
    const groups = new Map()
    top.traverse(m => {
      if (!m.isMesh) return
      const name = m.material.name.replace(/^M_/, ''), g = new THREE.BufferGeometry(), src = m.geometry, n = src.attributes.position.count
      const plainCopy = (a, size) => { const out = new Float32Array(n * size); for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k); return new THREE.BufferAttribute(out, size) }
      g.setAttribute('position', plainCopy(src.attributes.position, 3)); g.setAttribute('normal', plainCopy(src.attributes.normal, 3)); g.setIndex(src.index); g.applyMatrix4(m.matrixWorld)
      const isLeaf = name in LEAVES, [slug, metres, colour, rough, metal] = isLeaf ? [null, 1, LEAVES[name], .7, 0] : SURFACES[name] ?? [null, 1, [.5, .5, .5], .7, 0]
      const fill = (v, size) => { const a = new Float32Array(n * size); for (let i = 0; i < a.length; i++) a[i] = v[i % size]; return new THREE.BufferAttribute(a, size) }
      g.setAttribute('color', fill(colour, 3))
      const key = isLeaf ? leaf : slug ? mat(slug) : plain
      if (slug) { const uv = plainCopy(src.attributes.uv, 2); for (let i = 0; i < uv.array.length; i++) uv.array[i] /= metres; g.setAttribute('uv', uv) }
      if (key === plain) g.setAttribute('look', fill([rough, metal, name === 'LampFront' ? 1.5 : name === 'LampRear' ? 1 : 0], 3))
      if (name === 'CarPaint') g.userData.paint = true
      groups.set(key, [...groups.get(key) ?? [], g])
    })
    models[top.name.replace(/^SM_/, '')] = [...groups].map(([material, list]) => {
      let at = 0; const paint = []; for (const g of list) { const n = g.attributes.position.count; if (g.userData.paint) paint.push([at, at + n]); at += n }
      const geometry = mergeGeometries(list); geometry.userData.paint = paint; geometry.computeBoundingSphere(); return { geometry, material }
    })
  }
  return { models, tex, mat, plain, leaf }
}

function coreMesh(core, what, ...a) {
  const n = core._build(what, ...(a.length ? a : [0, 0, 0, 0, 0, 0])), g = new THREE.BufferGeometry(), F = (k, size) => new THREE.BufferAttribute(core.HEAPF32.slice(core._data(k) >> 2, (core._data(k) >> 2) + n * size), size)
  g.setAttribute('position', F(0, 3)); g.setAttribute('normal', F(1, 3)); g.setAttribute('uv', F(2, 2)); g.setAttribute('color', F(3, 4))
  const i = core._indices() >> 2; g.setIndex(new THREE.BufferAttribute(new Uint32Array(core.HEAP32.slice(i, i + core._index_count())), 1)); return g
}

export async function buildWorld(core, scene, kit, quality, tell) {
  const { tex, mat } = kit, add = (g, m, cast = false) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; scene.add(o); return o }
  tex.withered_grass.repeat.setScalar(1 / 2.5); tex.withered_grass_n.repeat.setScalar(1 / 2.5)
  const ground = groundMaterial(tex.withered_grass, tex.withered_grass_n, tex.rock_face_03)
  const X = [-620, -330, -130, 0, 130, 330, 620], N = quality.fine ? [40, 54, 60, 60, 54, 40] : [26, 36, 44, 44, 36, 26], T = quality.fine ? 60 : 42
  for (let i = 0; i < 6; i++) { for (let j = 0; j < 8; j++) add(coreMesh(core, 0, X[i], X[i + 1], N[i], -Math.PI + j * Math.PI / 4, -Math.PI + (j + 1) * Math.PI / 4, T), ground); tell(.36 + i * .07); await rest() }
  const strip = (what, slug, metres, colour, cast) => {
    const g = coreMesh(core, what), c = new Float32Array(g.attributes.color.count * 3), a = g.attributes.color.array, uv = g.attributes.uv.array
    for (let i = 0; i < c.length / 3; i++) for (let k = 0; k < 3; k++) c[i * 3 + k] = colour.length ? colour[k] : a[i * 4 + k] * colour
    for (let i = 0; i < uv.length; i++) uv[i] /= metres; g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return add(g, mat(slug), cast)
  }
  strip(1, 'asphalt_02', 3, [.115, .113, .110]); strip(3, 'asphalt_02', 3, [.115, .113, .110], true); strip(4, 'castle_brick_07', 4, .42, true)
  const bridge = strip(6, 'weathered_planks', 2, 1, true)
  add(coreMesh(core, 2), new THREE.MeshStandardMaterial({ color: new THREE.Color(.50, .485, .43), roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
  add(coreMesh(core, 5), new THREE.MeshStandardMaterial({ color: new THREE.Color(.12, .12, .12), roughness: .6 }))
  const water = add(coreMesh(core, 7), new THREE.MeshStandardMaterial()); tell(.82); await rest()

  const tube = new THREE.Mesh(new THREE.CylinderGeometry(.8, .8, 1240, 12, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8.4, 7.2), fog: false })); tube.rotation.z = Math.PI / 2; scene.add(tube)
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 1240, 24, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 n, v; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec3 n, v; void main() { gl_FragColor = vec4(vec3(1., .93, .78) * .38 * pow(abs(dot(normalize(n), normalize(v))), 5.), 1.); }' })); glow.rotation.copy(tube.rotation); scene.add(glow)
  for (const s of [-1, 1]) { const end = new THREE.Mesh(new THREE.CircleGeometry(170, 48), new THREE.MeshBasicMaterial({ color: HAZE, side: THREE.DoubleSide, fog: false })); end.rotation.y = Math.PI / 2; end.position.x = s * 621; scene.add(end) }

  const n = core._build(9, 0, 0, 0, 0, 0, 0), props = core.HEAPF32.slice(core._data(0) >> 2, (core._data(0) >> 2) + n * 9); tell(.95); await rest()
  return { bridge, water, waterMaterial, plants: new Plants(scene, kit, props, quality) }
}

// Thousands of trees, bushes and houses: only what the camera can see, and the further away the simpler
class Plants {
  constructor(scene, kit, props, quality) {
    this.quality = quality; this.kinds = []; this.eye = new THREE.Vector3(1e9); this.dir = new THREE.Vector3(); this.wait = 0
    const LOD = { TreeA: [['TreeA', 32], ['TreeA_mid', 80], ['TreeA_low', 2000]], TreeB: [['TreeB', 32], ['TreeB_mid', 80], ['TreeB_low', 2000]], Bush: [['Bush', 18], ['Bush_mid', 50], ['Bush_low', 620]], Grass: [['Grass', 75]], Rock: [['Rock', 380]], Fence: [['Fence', 330]], Hay: [['Hay', 330]], Pole: [['Pole', 420]] }
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), random = (() => { let a = 7; return () => (a = (a * 16807) % 2147483647) / 2147483647 })()
    KINDS.forEach((name, k) => {
      const list = [], tint = []
      for (let i = 0; i < props.length; i += 9) if (props[i] === k) for (let c = 0; c < (name === 'Grass' ? 3 : 1); c++) {
        p.set(props[i + 1], props[i + 2], props[i + 3]); q.set(props[i + 4], props[i + 5], props[i + 6], props[i + 7]); s.setScalar(props[i + 8])
        if (c) { p.add(new THREE.Vector3((random() - .5) * 2.4, (random() - .5) * 2.4, -.05).applyQuaternion(q)); s.multiplyScalar(.6 + random() * .5) }
        list.push(...m.compose(p, q, s).elements); const b = .72 + random() * .5; tint.push(b * (.95 + random() * .15), b, b * .95)
      }
      const nature = ['TreeA', 'TreeB', 'Bush', 'Grass', 'Rock'].includes(name), count = list.length / 16; if (!count) return
      const levels = (LOD[name] ?? [[name, 2000]]).map(([model, far], l) => ({ far, n: 0, meshes: kit.models[model].map(part => {
        const o = new THREE.InstancedMesh(part.geometry, part.material, count); o.frustumCulled = false; o.count = 0; o.receiveShadow = l < 2; o.castShadow = l === 0 && name !== 'Grass'; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        if (nature) { o.setColorAt(0, new THREE.Color()); o.instanceColor.setUsage(THREE.DynamicDrawUsage) } scene.add(o); return o }) }))
      this.kinds.push({ name, count, at: new Float32Array(list), tint: new Float32Array(tint), nature, levels, thin: name === 'Bush' || name.startsWith('Tree') })
    })
  }
  update(camera, dt, force) {
    this.wait -= dt; const e = camera.position, d = camera.getWorldDirection(new THREE.Vector3())
    if (!force && (this.wait > 0 || (this.eye.distanceTo(e) < 5 && this.dir.dot(d) > .99))) return
    this.wait = .2; this.eye.copy(e); this.dir.copy(d)
    const half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.hypot(1, camera.aspect)) + .30, cos = half > 1.5 ? -1 : Math.cos(half)
    for (const k of this.kinds) {
      for (const l of k.levels) l.n = 0
      for (let i = 0; i < k.count; i++) {
        const o = i * 16, x = k.at[o + 12] - e.x, y = k.at[o + 13] - e.y, z = k.at[o + 14] - e.z, r = Math.sqrt(x * x + y * y + z * z)
        if (r > 45 && x * d.x + y * d.y + z * d.z < r * cos) continue
        if (k.thin && r > 130 && (i * 7 % 10) / 10 >= this.quality.plants * (r > 260 ? .6 : 1)) continue
        const reach = r / (this.quality.fine ? 1 : .5), l = k.levels.find(l => reach < l.far) ?? (reach !== r && k.levels.at(-1).far > 600 ? k.levels.at(-1) : null); if (!l) continue
        const n = l.n++
        for (const m of l.meshes) { m.instanceMatrix.array.set(k.at.subarray(o, o + 16), n * 16); if (k.nature) m.instanceColor.array.set(k.tint.subarray(i * 3, i * 3 + 3), n * 3) }
      }
      for (const l of k.levels) for (const m of l.meshes) { m.count = l.n; m.visible = l.n > 0; if (!l.n) continue; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, l.n * 16); m.instanceMatrix.needsUpdate = true; if (k.nature) { m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, l.n * 3); m.instanceColor.needsUpdate = true } }
    }
  }
}
