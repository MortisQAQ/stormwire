import rescue from '../../assets/rescue.mp3'
import mechanism from '../../assets/mechanism.mp3'
import breaker from '../../assets/breaker.wav'
import relays from '../../assets/switches.wav'
import surge from '../../assets/surge.mp3'
import score from '../../assets/nightwatch.mp3'
import keyboard from '../../assets/keybed.wav'
import interior from '../../assets/bell.mp3'

/** Three independently mixed buses. Sample offsets are in seconds, not frames.
 * The first user gesture enables Web Audio. The game still works with audio blocked.
 */
export class RadioAudio {
  private ctx?: AudioContext
  private output?: GainNode
  private bed?: GainNode
  private duckUntil = 0
  private cabin?: GainNode
  private music?: GainNode
  private action?: GainNode
  private answer?: AudioBuffer
  private relief?: AudioBufferSourceNode | false
  private mechanics?: AudioBuffer
  private breaker?: AudioBuffer
  private relays?: AudioBuffer
  private pressure = 0
  private nextBeat = 0
  private noise?: AudioBuffer
  private keys?: AudioBuffer
  private previous = -1
  private muted = false
  private level = 0.68
  private ambience = 0.44
  private score = 0.36
  private playing = false
  private finalHeat = false
  private closed = false
  set(muted: boolean, level: number, ambience: number, music: number, closed = document.hidden) {
    this.muted = muted
    this.level = level
    this.ambience = ambience
    this.score = music
    this.closed = closed
    const t = this.ctx?.currentTime || 0
    this.output?.gain.setTargetAtTime(muted || closed ? 0 : level, t, 0.023)
    this.mix()
  }
  play(active: boolean, finalHeat = false, pressure = 0) {
    const ctx = this.ctx
    if (
      ctx &&
      active &&
      pressure >= 0.55 &&
      !this.muted &&
      !this.closed &&
      ctx.currentTime >= this.nextBeat
    ) {
      this.nextBeat = ctx.currentTime + 1.08 - 0.62 * pressure
      this.thunk(115, 54, 0, 0.078 * pressure, 0.22)
      this.thunk(98, 51, 0.125, 0.047 * pressure, 0.16)
    }
    if (
      this.playing === active &&
      this.finalHeat === finalHeat &&
      Math.abs(this.pressure - pressure) < 0.04
    )
      return
    this.pressure = pressure
    this.playing = active
    this.finalHeat = finalHeat
    this.mix()
  }
  private mix() {
    const t = this.ctx?.currentTime || 0
    const weight = 0.52 + this.pressure * 0.6 + (this.finalHeat ? 0.16 : 0)
    this.music?.gain.setTargetAtTime(this.playing ? 0 : this.score * 0.68, t, 0.38)
    this.action?.gain.setTargetAtTime(this.playing ? this.score * weight : 0, t, 0.23)
    this.cabin?.gain.setTargetAtTime(
      this.ambience * (this.relief ? 1.2 : this.playing ? 4.45 : 5.4),
      t,
      this.relief ? 0.83 : 0.24,
    )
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
      const bed = (this.bed = ctx.createGain())
      bed.connect(out)
      const noise = (this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate))
      const a = noise.getChannelData(0)
      for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1
      const decode = async (url: string) => ctx.decodeAudioData(await (await fetch(url)).arrayBuffer())
      const loop = (url: string, offset = 0) => {
        const gain = ctx.createGain()
        gain.gain.value = 0
        gain.connect(bed)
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
      void decode(breaker)
        .then((b) => (this.breaker = b))
        .catch(() => {})
      void decode(rescue)
        .then((b) => (this.answer = b))
        .catch(() => {})
      void decode(mechanism)
        .then((b) => (this.mechanics = b))
        .catch(() => {})
      void decode(relays)
        .then((b) => (this.relays = b))
        .catch(() => {})
      this.action = loop(surge)
      this.cabin = loop(interior)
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
      gain.gain.value = (space ? 0.47 : 0.39) * (this.ctx.currentTime < this.duckUntil ? 0.68 : 1)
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
  /** Position short samples in the cabin. Use an upper bound on the
   * number of rival keys in RaceSignals, independently of room size. */
  private sample(
    clip: AudioBuffer | undefined,
    gain: number,
    pan = 0,
    delay = 0,
    rate = 1,
    start = 0,
    length?: number,
    lowpass = 0,
  ) {
    const ctx = this.ctx
    if (!ctx || !clip || !this.output || this.muted || this.closed) return false
    const src = ctx.createBufferSource(),
      volume = ctx.createGain()
    src.buffer = clip
    src.playbackRate.value = rate
    volume.gain.value = gain
    let output: AudioNode = src
    if (lowpass) {
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = lowpass
      output = src.connect(filter)
    }
    if (pan && ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner()
      stereo.pan.value = pan
      output = output.connect(stereo)
    }
    output.connect(volume).connect(this.output)
    src.start(ctx.currentTime + delay, start, length ?? clip.duration - start)
    return src
  }
  resetEnd() {
    if (this.relief) this.relief.stop()
    this.relief = undefined
    this.mix()
  }
  carriage() {
    if ((this.ctx?.currentTime ?? 0) < this.duckUntil) return
    this.sample(this.mechanics, 0.22, 0.42, 0, 1.09 + Math.random() * 0.11, 0, 0.9)
  }
  vent(surfacing = false) {
    this.sample(
      this.mechanics,
      surfacing ? 0.42 : 0.29,
      0.46,
      surfacing ? 0.21 : 0.41,
      surfacing ? 0.86 : 1,
      0.9,
      1.6,
    )
    if (surfacing) {
      this.relief = this.sample(this.answer, 0.65, 0, 0.68)
      this.mix()
    }
  }
  rival(pan: number, distance: number) {
    if ((this.ctx?.currentTime ?? 0) < this.duckUntil) return
    const weight = Math.max(0, 1 - distance / 48)
    this.sample(
      this.keys,
      0.023 + 0.063 * weight,
      pan,
      0,
      0.79 + Math.random() * 0.17,
      Math.floor(Math.random() * 6) * 0.22,
      0.22,
      1400 + weight * 1600,
    )
  }
  relay(index: number, gain: number, rate = 1, delay = 0) {
    return this.sample(this.relays, gain, 0, delay, rate, index * 0.6, 0.6)
  }
  click() {
    if (this.relay(0, 0.32)) return
    this.hiss(2800, 0, 0.32, 0.072)
    this.thunk(500, 223, 0, 0.135, 0.093, 'triangle')
  }
  miss() {
    if (!this.relay(2, 0.42, 0.79)) this.hiss(810, 0, 0.22, 0.17)
    this.thunk(162, 63, 0.008, 0.13, 0.23, 'triangle')
  }
  count(last = false) {
    this.relay(last ? 1 : 0, 0.39, last ? 1 : 0.82)
    this.thunk(last ? 1100 : 550, last ? 1100 : 550, 0, 0.07, last ? 0.34 : 0.135)
  }
  dropout(pan: number, delay: number, self: boolean) {
    const ctx = this.ctx
    if (!ctx || this.muted || this.closed) return
    // Clear a brief window for both reports. The local keyboard still
    // responds through the cut, and the pump and score return gradually.
    if (this.bed) {
      const t = ctx.currentTime
      const gain = this.bed.gain
      this.duckUntil = t + delay + 0.29
      gain.cancelScheduledValues(t)
      gain.setTargetAtTime(0.3, t, 0.014)
      gain.setTargetAtTime(1, this.duckUntil, 0.14)
    }
    const strength = self ? 0.82 : 0.7
    const rate = self ? 0.87 : 0.96 + pan * 0.08
    if (!this.sample(this.breaker, strength, pan, delay, rate)) {
      this.hiss(1450, delay, 0.42, 0.23)
      this.hiss(370, delay + 0.04, 0.19, 0.75)
    }
    this.thunk(133, 46, delay + 0.007, 0.125, 0.33)
  }
  overload() {
    this.relay(2, 0.66, 0.73)
    this.relay(1, 0.4, 0.89, 0.15)
    this.thunk(218, 60, 0.03, 0.12, 0.42, 'triangle')
  }
  lead(ahead: boolean) {
    this.relay(0, 0.24, ahead ? 1.16 : 0.82)
    this.thunk(ahead ? 320 : 525, ahead ? 630 : 250, 0.023, 0.05, 0.18)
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
