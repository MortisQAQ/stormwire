import score from '../../assets/nightwatch.mp3'
import keyboard from '../../assets/keybed.wav'
import weather from '../../assets/weather.mp3'

/** Three independently mixed buses. Sample offsets are in seconds, not frames.
 * The first user gesture enables Web Audio. The game still works with audio blocked.
 */
export class RadioAudio {
  private ctx?: AudioContext
  private output?: GainNode
  private rain?: GainNode
  private music?: GainNode
  private noise?: AudioBuffer
  private keys?: AudioBuffer
  private previous = -1
  private muted = false
  private level = 0.68
  private wind = 0.44
  private score = 0.36
  private playing = false
  private finalHeat = false
  private closed = false
  set(muted: boolean, level: number, wind: number, music: number, closed = document.hidden) {
    this.muted = muted
    this.level = level
    this.wind = wind
    this.score = music
    this.closed = closed
    const t = this.ctx?.currentTime || 0
    this.output?.gain.setTargetAtTime(muted || closed ? 0 : level, t, 0.023)
    this.mix()
  }
  play(active: boolean, finalHeat = false) {
    if (this.playing === active && this.finalHeat === finalHeat) return
    this.playing = active
    this.finalHeat = finalHeat
    this.mix()
  }
  private mix() {
    const t = this.ctx?.currentTime || 0
    const weight = !this.playing ? 0.68 : this.finalHeat ? 1.14 : 1
    this.music?.gain.setTargetAtTime(this.score * weight, t, 0.32)
    this.rain?.gain.setTargetAtTime(this.wind * (this.playing ? 6.4 : 8), t, 0.24)
  }
  unlock() {
    if (this.muted || this.closed || !window.AudioContext) return
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
      return
    }
    try {
      const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }))
      const out = (this.output = ctx.createGain())
      out.gain.value = this.level
      out.connect(ctx.destination)
      const noise = (this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate))
      const a = noise.getChannelData(0)
      for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1
      const decode = async (url: string) => ctx.decodeAudioData(await (await fetch(url)).arrayBuffer())
      const loop = (url: string, offset = 0) => {
        const gain = ctx.createGain()
        gain.gain.value = 0
        gain.connect(out)
        void decode(url)
          .then((buffer) => {
            if (ctx.state === 'closed') return
            const source = ctx.createBufferSource()
            source.buffer = buffer
            source.loop = true
            source.connect(gain)
            gain.gain.cancelScheduledValues(ctx.currentTime)
            gain.gain.setValueAtTime(0, ctx.currentTime)
            this.mix()
            source.start(ctx.currentTime, offset % buffer.duration)
          })
          .catch(() => {})
        return gain
      }
      void decode(keyboard)
        .then((buffer) => (this.keys = buffer))
        .catch(() => {})
      this.rain = loop(weather)
      // Start just before the first audible swell. The full track plays on
      // subsequent loops, including its quieter interlude.
      this.music = loop(score, 7.8)
      this.mix()
      void ctx.resume().catch(() => {})
    } catch {
      /* A locked audio device must never prevent typing. */
    }
  }
  dispose() {
    if (this.ctx) void this.ctx.close().catch(() => {})
  }
  private envelope(delay: number, volume: number, duration: number) {
    const ctx = this.ctx!
    const g = ctx.createGain(),
      at = ctx.currentTime + delay
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(volume, at + 0.003)
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    g.connect(this.output!)
    return { g, at }
  }
  private thunk(
    hz: number,
    end: number,
    delay: number,
    volume: number,
    length: number,
    type: OscillatorType = 'sine',
  ) {
    if (!this.ctx || !this.output || this.muted) return
    const { g, at } = this.envelope(delay, volume, length)
    const osc = this.ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(hz, at)
    osc.frequency.exponentialRampToValueAtTime(end, at + length)
    osc.connect(g)
    osc.start(at)
    osc.stop(at + length + 0.01)
  }
  private hiss(hz: number, delay: number, volume: number, length: number) {
    if (!this.ctx || !this.output || !this.noise || this.muted) return
    const { g, at } = this.envelope(delay, volume, length)
    const burst = this.ctx.createBufferSource()
    burst.buffer = this.noise
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = hz
    burst.connect(filter)
    filter.connect(g)
    burst.start(at, Math.random() * 0.5)
    burst.stop(at + length + 0.01)
  }
  key(space: boolean) {
    if (!this.ctx || this.muted || !this.output || this.closed) return
    if (this.keys) {
      const buffer = this.ctx.createBufferSource(),
        gain = this.ctx.createGain()
      // Six non-repeating strikes plus one deeper sample for the space bar.
      const index = space ? 6 : (this.previous + 1 + Math.floor(Math.random() * 5)) % 6
      if (!space) this.previous = index
      buffer.buffer = this.keys
      buffer.playbackRate.value = 0.975 + Math.random() * 0.05
      gain.gain.value = space ? 0.47 : 0.39
      buffer.connect(gain).connect(this.output)
      buffer.start(this.ctx.currentTime, index * 0.22, 0.22)
      return
    }
    const variation = 0.93 + Math.random() * 0.14
    this.hiss((space ? 1030 : 2180) * variation, 0, 0.31, 0.052)
    this.thunk((space ? 242 : 442) * variation, 111, 0, 0.135, 0.066, 'triangle')
    this.hiss(4780 * variation, 0.033, 0.105, 0.052)
    this.thunk(1190 * variation, 590, 0.032, 0.033, 0.06)
  }
  click() {
    this.hiss(2800, 0, 0.32, 0.072)
    this.thunk(500, 223, 0, 0.135, 0.093, 'triangle')
  }
  miss() {
    this.hiss(810, 0, 0.22, 0.17)
    this.thunk(178, 118, 0, 0.123, 0.21, 'square')
  }
  count(last = false) {
    this.thunk(last ? 1170 : 685, last ? 1170 : 685, 0, 0.12, last ? 0.39 : 0.135)
  }
  dropout() {
    this.hiss(1450, 0, 0.12, 0.12)
    this.thunk(370, 100, 0.01, 0.06, 0.13)
  }
  danger() {
    this.thunk(98, 71, 0.03, 0.09, 0.28)
    this.thunk(94, 62, 0.23, 0.068, 0.24)
  }
  ended(success: boolean) {
    this.hiss(1670, 0, 0.24, 0.28)
    this.thunk(success ? 390 : 265, success ? 1250 : 43, 0, 0.145, 0.52, 'triangle')
    this.hiss(320, 0.11, 0.28, 0.39)
  }
}
