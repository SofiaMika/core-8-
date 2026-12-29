// The same module runs in an AudioWorklet, the compatibility path and Node tests.
// No DOM, React, timers, filesystem access or dependencies in the audio thread.
const TAU = Math.PI * 2
const N = 2048
const MASK = N - 1
const BLOCK = 64
const channelOf = { lead: 0, arp: 0, bass: 1, bow: 2, kick: 3, snare: 3, hat: 3, pad: 4, star: 4, sweep: 4 }
const level = { lead: .235, arp: .138, bass: .32, bow: .235, kick: .64, snare: .29, hat: .14,
  pad: .112, star: .088, sweep: .18 }
const attack = { lead: .005, arp: .0025, bass: .008, bow: .093, pad: .64, star: .009 }
const tail = { lead: .055, arp: .064, bass: .045, bow: .23, pad: .79, star: .7, sweep: .24 }
const hz = pitch => 440 * 2 ** ((pitch - 69) / 12)
const clamp = x => Math.max(-1, Math.min(x, 1))
const sine = Float32Array.from({ length: N }, (_, i) => Math.sin(i * TAU / N))
const read = (table, index) => table[index & MASK] +
  (table[(index + 1) & MASK] - table[index & MASK]) * (index - Math.floor(index))

// A bank of band-limited periodic waves, with fewer partials in high registers.
function buildTables() {
  const bank = {}
  const bowed = [0, 1, .61, .54, .33, .23, .28, .34, .12, .19, .11, .07, .07, .04, .03, .05]
  for (const shape of ['sine', 'square', 'saw', 'triangle', 'bow']) {
    bank[shape] = [1, 3, 7, 15, 31].map(count => {
      if (count === 1 || shape === 'sine') return sine
      const wave = new Float32Array(N)
      for (let h = 1; h <= count; h++) {
        let amp = 1 / h
        if (shape === 'square' && h % 2 === 0) continue
        if (shape === 'triangle') amp = Math.sin(h * Math.PI / 2) / (h * h)
        if (shape === 'bow') amp = bowed[h] ?? .022
        const phase = shape === 'bow' ? (h * h * 39) : 0
        for (let i = 0; i < N; i++) wave[i] += amp * sine[(i * h + phase) & MASK]
      }
      let power = 0
      for (const sample of wave) power += sample * sample
      const scale = Math.sqrt(.47 * N / power)
      for (let i = 0; i < N; i++) wave[i] *= scale
      return wave
    })
  }
  return bank
}
const tables = buildTables()
function waveFor(shape, frequency, rate) {
  const harmonics = rate * .46 / frequency
  const index = harmonics > 31 ? 4 : harmonics > 15 ? 3 : harmonics > 7 ? 2 : harmonics > 3 ? 1 : 0
  return tables[shape][index]
}

// A modulation is a temporary offset around the user's settings. Nothing
// here writes into the patch. Zero volume stays silent even with AUTO on.
function track() {
  return { gain: 0, pan: 0, cents: 0, volume: 0, wave: null, octave: 0 }
}
const periods = [8, 4, 16, 8, 16]
const depth = [.21, .13, .29, .16, .4]
const width = [.29, .035, .24, 0, .46]
const detune = [6, 2, 8, 103, 0]

function newVoice() {
  return { active: false, kind: '', channel: 0, age: 0, gate: 0, end: 0, phase: 0, phase2: 0,
    inc: 0, frequency: 0, gain: 0, pan: 0, noise: 0, noise2: 0, env: 0,
    primary: null, harmonic: null, previous: null, previousHarmonic: null, fade: 1 }
}
function envelope(v, t) {
  const kind = v.kind
  if (t >= v.end) return 0
  const held = Math.min(t, v.gate)
  let env = Math.min(1, held / attack[kind])
  switch (kind) {
    case 'lead': env *= .48 + .52 * Math.exp(-held * 9); break
    case 'arp': env *= Math.exp(-held * 12); break
    case 'bass': env *= .76 + .24 * Math.exp(-held * 11); break
    case 'star': env *= Math.exp(-held * 3.8); break
    case 'bow': env *= .75 + .25 * Math.sin(Math.PI * held / v.gate); break
    case 'pad': env *= .87 + .13 * Math.sin(4 * held + v.pan); break
  }
  if (t > v.gate) env *= ((v.end - t) / (v.end - v.gate)) ** 2
  return env
}

function echoLine(seconds, rate) {
  return { data: new Float32Array(Math.round(seconds * rate)), pos: 0, low: 0 }
}
function echo(line, input, feedback) {
  const sample = line.data[line.pos]
  line.low += .33 * (sample - line.low)
  line.data[line.pos] = input + line.low * feedback
  if (++line.pos === line.data.length) line.pos = 0
  return sample
}
function softClip(sample) {
  const magnitude = Math.abs(sample)
  if (magnitude < .73) return sample
  return Math.sign(sample) * (.73 + .26 * Math.tanh((magnitude - .73) / .26))
}

export class Synth {
  constructor(rate, { score, step, settings }) {
    this.rate = rate
    this.seconds = 1 / rate
    this.clock = 0
    this.score = score
    this.step = step
    this.settings = settings
    this.stepFrames = rate * step
    this.length = Math.round(score.length * this.stepFrames)
    this.cursor = 0
    this.next = 0
    this.tracks = Array.from({ length: 5 }, track)
    this.voices = Array.from({ length: 44 }, newVoice)
    this.left = new Float32Array(BLOCK)
    this.right = new Float32Array(BLOCK)
    this.seed = 59325
    this.duck = 0
    this.delayL = echoLine(3 * step, rate)
    this.delayR = echoLine(4 * step, rate)
    this.roomL = echoLine(.0719, rate)
    this.roomR = echoLine(.0911, rate)
    this.l1 = this.l2 = this.r1 = this.r2 = 0
    this.hold = this.heldL = this.heldR = 0
    this.cut = this.wet = this.crush = this.master = this.gate = 0
    this.smooth(BLOCK, true)
    this.gate = 0
  }

  random() {
    let r = this.seed
    r ^= r << 13
    r ^= r >>> 17
    r ^= r << 5
    this.seed = r
    return r / 2147483648
  }

  smooth(frames, init = false) {
    const s = this.settings
    const a = init ? 1 : 1 - Math.exp(-frames / (this.rate * .023))
    const beat = this.clock / (4 * this.stepFrames)
    for (let i = 0; i < 5; i++) {
      const ch = s.channels[i]
      const tr = this.tracks[i]
      const active = s.auto && s.parts[i]
      const phase = TAU * beat / periods[i] + 1.23 * i
      const motion = active ? Math.sin(phase) : 0
      const sway = active ? Math.sin(phase * .5 + 1.7) : 0
      const volume = Math.min(1, ch.volume * .01 * (1 + depth[i] * motion))
      const pan = ch.pan * .01
      // At the edges of the dial the user retains the full stereo position.
      tr.pan += a * (pan + width[i] * sway * (1 - Math.abs(pan)) - tr.pan)
      tr.volume += a * (volume - tr.volume)
      tr.gain = tr.volume * 1.67
      tr.cents += a * (ch.detune + detune[i] * motion - tr.cents)
      tr.wave = ch.wave
      tr.octave = i < 3 ? ch.octave : 0
    }
    const fx = s.fx
    const cutoff = 115 + 17100 * (fx.filter * .01) ** 1.62
    this.cut += a * (1 - Math.exp(-TAU * cutoff / this.rate) - this.cut)
    this.wet += a * (fx.delay * .01 - this.wet)
    this.crush += a * (fx.bitcrush * .01 - this.crush)
    this.master += a * (fx.master * .025 - this.master)
    this.gate += (1 - Math.exp(-frames / (this.rate * .003))) * (Number(!s.muted) - this.gate)
    this.duck *= Math.exp(-frames / (this.rate * .088))
  }

  trigger(event) {
    let v
    for (const candidate of this.voices) {
      if (!candidate.active) { v = candidate; break }
    }
    if (!v) return
    const kind = event.kind
    v.active = true
    v.kind = kind
    v.channel = channelOf[kind]
    v.age = v.phase = v.phase2 = v.inc = v.env = v.noise = v.noise2 = 0
    v.primary = v.harmonic = v.previous = v.previousHarmonic = null
    v.fade = 1
    v.gate = event.gate * this.step
    v.end = v.gate + (tail[kind] ?? 0)
    const variant = this.settings.variation
    const flip = variant === 1 || (variant === 2 && this.cursor % 4 > 1)
    v.frequency = hz(flip ? event.alt : event.pitch)
    v.pan = event.pan
    v.gain = event.velocity * level[kind]
    if (kind === 'kick') this.duck = event.velocity * this.tracks[3].volume
  }

  tone(v, size) {
    const tr = this.tracks[v.channel]
    const kind = v.kind
    const t = v.age * this.seconds
    const env = envelope(v, t + size * this.seconds)
    const slope = (env - v.env) / size
    let bend = tr.cents
    let wave = tr.wave || 'sine'
    let mix = .12
    let ratio = 2
    let second = 'triangle'
    if (kind === 'bow') {
      bend += 19 * Math.min(1, t * 4) * Math.sin(34 * t + .26 * Math.sin(7 * t)) - 22 * Math.exp(-26 * t)
      mix = .27
      ratio = 1.0044
      second = wave
    } else if (kind === 'pad') {
      bend += 7 * Math.sin(2.2 * t + 4 * v.pan)
      mix = .47
      ratio = .994
      second = 'triangle'
    } else if (kind === 'arp') {
      mix = .32
      ratio = 1
      second = 'square'
    } else if (kind === 'bass') {
      mix = .26
      second = 'saw'
    } else if (kind === 'star') {
      bend += 500 * Math.exp(-17 * t)
      ratio = 2.008
    } else {
      mix = .23 * Math.exp(-12 * t) + .08
      second = 'square'
    }
    const f = v.frequency * 2 ** (tr.octave + bend / 1200)
    const step = f * N / this.rate
    const primary = waveFor(wave, f, this.rate)
    const harmonic = waveFor(second, f * ratio, this.rate)
    if (f * ratio > this.rate * .44) mix = 0
    // Crossfade from the old waveform at the same phase, also when an
    // octave shift selects a different band-limited table for a held note.
    if (v.primary !== primary || v.harmonic !== harmonic) {
      v.previous = v.primary
      v.previousHarmonic = v.harmonic
      v.fade = v.primary ? 0 : 1
      v.primary = primary
      v.harmonic = harmonic
    }
    const pan = clamp(tr.pan + v.pan * (1 - Math.abs(tr.pan)))
    const pumping = kind === 'bass' ? .88 : kind === 'pad' ? .48 : .18
    const gain = tr.gain * v.gain * (1 - this.duck * pumping)
    const l = gain * Math.sqrt(.5 - .5 * pan)
    const r = gain * Math.sqrt(.5 + .5 * pan)
    let amp = v.env
    // Interpolate frequency at octave changes without a phase discontinuity.
    let inc = v.inc || step
    const delta = (step - inc) / size
    for (let i = 0; i < size; i++) {
      let a = read(primary, v.phase)
      let b = read(harmonic, v.phase2)
      if (v.fade < 1) {
        a += (read(v.previous, v.phase) - a) * (1 - v.fade)
        b += (read(v.previousHarmonic, v.phase2) - b) * (1 - v.fade)
        v.fade += this.seconds / .012
      }
      const sample = (a + mix * (b - a)) * amp
      this.left[i] += sample * l
      this.right[i] += sample * r
      inc += delta
      v.phase += inc
      v.phase2 += inc * ratio
      amp += slope
    }
    v.inc = step
    v.phase %= N
    v.phase2 %= N
    v.env = env
  }

  percussion(v, size) {
    const tr = this.tracks[v.channel]
    const speed = 2 ** (tr.cents / 1200)
    const isKick = v.kind === 'kick'
    const isSnare = v.kind === 'snare'
    const wind = v.kind === 'sweep'
    const pan = clamp(v.pan + tr.pan)
    const l = tr.gain * v.gain * Math.sqrt(.5 - .5 * pan)
    const r = tr.gain * v.gain * Math.sqrt(.5 + .5 * pan)
    const inverse = this.seconds
    const t0 = v.age * inverse
    const pitch = (isKick ? 49 + 139 * Math.exp(-44 * t0) : 172 + 68 * Math.exp(-46 * t0))
    const inc = pitch * speed * N * inverse
    const progress = Math.min(1, t0 / v.gate)
    const alpha = 1 - Math.exp(-TAU * inverse *
      (wind ? 190 + 4300 * progress ** 3 : (isSnare ? 1300 : 7200) * speed))
    const decay = isKick ? 10 : isSnare ? 18 : 5 / v.end
    let env = Math.exp(-decay * t0)
    const fall = Math.exp(-decay * inverse)
    for (let i = 0; i < size; i++) {
      const t = t0 + i * inverse
      const noise = this.random()
      v.noise += alpha * (noise - v.noise)
      v.noise2 += alpha * .34 * (v.noise - v.noise2)
      let sample
      if (isKick) {
        sample = read(sine, v.phase) * env + noise * .14 * Math.max(0, 1 - t * 160)
      } else if (isSnare) {
        const body = read(sine, v.phase) * env * .76
        const clap = t > .012 && t < .027 ? .53 : 0
        sample = (body + (noise - v.noise) * (1.27 + clap)) * env
      } else if (wind) {
        sample = (v.noise - v.noise2) * progress ** 2 * Math.min(1, (v.end - t) * 4)
      } else {
        sample = (noise - v.noise) * env
      }
      sample *= Math.max(0, Math.min(1, t * 1500, (v.end - t) * 90))
      this.left[i] += sample * l
      this.right[i] += sample * r
      v.phase += inc
      env *= fall
    }
    v.phase %= N
  }

  effects(left, right, offset, size) {
    const scale = 2 ** (13 - 10 * this.crush)
    const holdFrames = 1 + Math.round(13 * this.crush ** 2)
    const feedback = .18 + this.wet * .43
    const amp = this.master * this.gate
    for (let i = 0; i < size; i++) {
      const dryL = this.left[i]
      const dryR = this.right[i]
      // Stereo early reflections and tempo-synced, damped cross echoes.
      const roomL = echo(this.roomL, dryR, .59)
      const roomR = echo(this.roomR, dryL, .56)
      const delayL = echo(this.delayL, dryR + this.delayR.low * .14, feedback)
      const delayR = echo(this.delayR, dryL + this.delayL.low * .14, feedback)
      let l = dryL + .128 * roomL + this.wet * .64 * delayL
      let r = dryR + .128 * roomR + this.wet * .64 * delayR
      if (--this.hold <= 0) {
        this.heldL = Math.round(l * scale) / scale
        this.heldR = Math.round(r * scale) / scale
        this.hold = holdFrames
      }
      l += this.crush * (this.heldL - l)
      r += this.crush * (this.heldR - r)
      this.l1 += this.cut * (l - this.l1)
      this.l2 += this.cut * (this.l1 - this.l2)
      this.r1 += this.cut * (r - this.r1)
      this.r2 += this.cut * (this.r1 - this.r2)
      left[offset + i] = softClip(this.l2 * amp)
      right[offset + i] = softClip(this.r2 * amp)
    }
  }

  render(left, right) {
    let offset = 0
    while (offset < left.length) {
      if (this.clock === this.next) {
        const events = this.score[this.cursor]
        for (let i = 0; i < events.length; i++) this.trigger(events[i])
        this.next = Math.round(++this.cursor * this.stepFrames)
      }
      const size = Math.min(BLOCK, left.length - offset, this.next - this.clock)
      this.smooth(size)
      this.left.fill(0)
      this.right.fill(0)
      for (let n = 0; n < this.voices.length; n++) {
        const v = this.voices[n]
        if (!v.active) continue
        if (v.channel === 3 || v.kind === 'sweep') this.percussion(v, size)
        else this.tone(v, size)
        v.age += size
        if (v.age >= v.end * this.rate) v.active = false
      }
      this.effects(left, right, offset, size)
      this.clock += size
      offset += size
      // Never clear voices or delay memory at the wrap.
      if (this.clock === this.length) this.clock = this.next = this.cursor = 0
    }
  }

  status() {
    return {
      seconds: this.clock / this.rate,
      modulation: this.tracks.map(t => ({ volume: t.volume * 100, pan: t.pan * 100, detune: t.cents })),
    }
  }
}

if (typeof registerProcessor === 'function') {
  class CoreProcessor extends AudioWorkletProcessor {
    constructor({ processorOptions }) {
      super()
      this.synth = new Synth(sampleRate, processorOptions)
      this.refresh = 0
      this.port.onmessage = ({ data }) => { this.synth.settings = data }
    }
    process(inputs, outputs) {
      const [left, right] = outputs[0]
      this.synth.render(left, right)
      if ((this.refresh -= left.length) <= 0) {
        this.port.postMessage(this.synth.status())
        this.refresh = sampleRate / 24
      }
      return true
    }
  }
  registerProcessor('core-8', CoreProcessor)
}
