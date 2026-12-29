const base = import.meta.env.BASE_URL
export class Sound {
  constructor() { this.on = localStorage.getItem('uptown-sound') !== '0'; this.buffers = {} }
  async start() {        // browsers allow sound only after a touch or a key
    if (this.ctx) return void this.ctx.resume()
    this.ctx = new AudioContext(); this.master = this.ctx.createGain(); this.master.gain.value = this.on ? .5 : 0; this.master.connect(this.ctx.destination)
    await Promise.all(['engine', 'wind', 'thump', 'moo', 'crash', 'creak', 'paid'].map(async n => { this.buffers[n] = await this.ctx.decodeAudioData(await (await fetch(`${base}sounds/${n}.wav`)).arrayBuffer()) }))
    this.engine = this.loop('engine'); this.wind = this.loop('wind')
  }
  loop(n) { const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.buffers[n]; s.loop = true; g.gain.value = 0; s.connect(g).connect(this.master); s.start(); return { s, g } }
  play(n, volume, rate = 1) { if (!this.buffers[n]) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.buffers[n]; s.playbackRate.value = rate; g.gain.value = volume; s.connect(g).connect(this.master); s.start() }
  drive(speed, throttle, air) {
    if (!this.wind) return; const t = this.ctx.currentTime, to = (p, v) => p.setTargetAtTime(v, t, .12), gas = Math.abs(throttle), gear = Math.min(speed, 27.9) / 7 % 1
    to(this.engine.s.playbackRate, .65 + .55 * gear + .25 * gas + (air ? .45 * gas : 0)); to(this.engine.g.gain, .22 + .35 * gas); to(this.wind.g.gain, .1 + (Math.min(speed, 35) / 35) ** 2 * .9); to(this.wind.s.playbackRate, .8 + speed * .015)
  }
  toggle() { this.on = !this.on; localStorage.setItem('uptown-sound', this.on ? '1' : '0'); if (this.master) this.master.gain.value = this.on ? .5 : 0 }
  quiet(yes) { if (this.ctx) yes ? this.ctx.suspend() : this.ctx.resume() }
}
