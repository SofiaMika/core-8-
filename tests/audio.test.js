import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Synth } from '../src/audio/synth.js'
import { applyPatch, defaults, names, presets } from '../src/audio/settings.js'
import { BARS, STEP, DURATION, sections } from '../src/music/arrangement.js'
import { score } from '../src/music/score.js'

const rate = 48000
function solo(i) {
  const state = defaults()
  state.channels.forEach((ch, n) => { if (n !== i) ch.volume = 0 })
  return state
}
function unit(settings = defaults(), sr = rate) {
  return new Synth(sr, { score, step: STEP, settings })
}
function render(synth, duration = 2) {
  const left = new Float32Array(Math.round(synth.rate * duration))
  const right = new Float32Array(left.length)
  synth.render(left, right)
  return left
}
function rms(source) {
  let sum = 0
  for (let i = 0; i < source.length; i++) sum += source[i] ** 2
  return Math.sqrt(sum / source.length)
}
const diff = (a, b) => rms(a.map((value, i) => value - b[i]))

test('five sections, valid gates and all voice families in the score', () => {
  assert.equal(score.length, BARS * 16)
  assert.equal(DURATION, 128)
  assert.deepEqual(sections.map(s => s.name), ['LAUNCH', 'ORBIT', 'DEEP SPACE', 'SUPERNOVA', 'HOMEBOUND'])
  const kinds = new Set()
  for (const cell of score) for (const event of cell) {
    assert.ok(event.gate > 0 && event.velocity > 0 && Math.abs(event.pan) <= 1)
    assert.ok(Number.isFinite(event.pitch) && Number.isFinite(event.alt))
    kinds.add(event.kind)
  }
  assert.equal(kinds.size, 10)
  assert.equal(score.filter(cell => cell.some(e => e.kind === 'pad')).length, BARS)
})

for (const sr of [44100, 48000]) {
  test('complete stereo loop at ' + sr + ' Hz, continuous seam, no clipping or drift', () => {
    const synth = unit(defaults(), sr)
    const left = new Float32Array(sr * DURATION)
    const right = new Float32Array(left.length)
    synth.render(left, right)
    assert.equal(synth.clock, 0)
    assert.equal(synth.cursor, 0)
    assert.ok(synth.voices.some(v => v.active && v.kind === 'pad'))
    const next = new Float32Array(128)
    const other = new Float32Array(128)
    synth.render(next, other)
    for (const [channel, after] of [[left, next], [right, other]]) {
      assert.ok(Math.abs(channel.at(-1) - after[0]) < .015)
      let peak = 0
      for (let i = 0; i < channel.length; i++) peak = Math.max(peak, Math.abs(channel[i]))
      assert.ok(peak > .3 && peak < .97)
      for (const s of sections) {
        const audio = channel.subarray(sr * 16 * STEP * s.start, sr * 16 * STEP * s.end)
        assert.ok(rms(audio) > .045)
      }
    }
    assert.ok(rms(next) > .001)
    assert.equal(synth.clock, 128)
  })
}

for (const [i, name] of names.entries()) {
  test(name + ' stays audible and unchanged when excluded, participates when selected', () => {
    const s = solo(i)
    const manual = render(unit(s))
    assert.ok(rms(manual) > .008)
    s.auto = true
    s.parts[i] = false
    const excluded = render(unit(s))
    assert.equal(diff(manual, excluded), 0)
    s.parts[i] = true
    const active = render(unit(s))
    assert.ok(diff(active, manual) > .0007)
    s.channels[i].volume = 0
    assert.equal(rms(render(unit(s))), 0)
  })
}

test('automation respects manual edits and returns to the new base value', () => {
  const s = defaults()
  const synth = unit(s)
  s.auto = true
  render(synth, .7)
  s.channels[1].volume = 23
  s.channels[1].pan = -45
  s.channels[1].detune = 34
  render(synth, .35)
  assert.ok(Math.abs(synth.tracks[1].volume - .23) < .04)
  s.parts[1] = false
  render(synth, .6)
  const values = synth.status().modulation[1]
  assert.ok(Math.abs(values.pan + 45) < .001)
  assert.ok(Math.abs(values.detune - 34) < .001)
  assert.ok(Math.abs(values.volume - 23) < .001)
  s.auto = false
  render(synth, .5)
  s.auto = true
  render(synth, .5)
  assert.deepEqual(s.parts, [true, false, true, true, true])
  assert.equal(s.channels[1].volume, 23)
})

test('mute gates audio only, with no change to the underlying playhead', () => {
  const synth = unit()
  render(synth, .5)
  synth.settings.muted = true
  const muted = render(synth, 1)
  assert.ok(rms(muted.subarray(8000)) < 1e-9)
  assert.equal(synth.clock, 1.5 * rate)
  synth.settings.muted = false
  const resumed = render(synth, .5)
  const reference = render(unit(), 2)
  assert.deepEqual(resumed.slice(-3000), reference.slice(-3000))
})

test('each FX slider modifies the rendered samples', () => {
  const plain = render(unit())
  for (const key of ['master', 'filter', 'delay', 'bitcrush']) {
    const s = defaults()
    s.fx[key] = key === 'bitcrush' ? 90 : 0
    const changed = render(unit(s))
    assert.ok(diff(plain, changed) > .002, key)
    if (key === 'master') assert.equal(rms(changed), 0)
  }
})

test('octaves act on the three melodic layers, ignoring drums and space', () => {
  for (let i = 0; i < 5; i++) {
    const s = solo(i)
    const reference = render(unit(s))
    for (const octave of [-2, -1, 1, 2]) {
      s.channels[i].octave = octave
      const result = diff(reference, render(unit(s)))
      if (i < 3) assert.ok(result > .01)
      else assert.equal(result, 0)
    }
  }
})

test('detune, pan and oscillator switches change the intended signal', () => {
  for (let i = 0; i < 4; i++) {
    const reference = render(unit(solo(i)))
    const entries = [['detune', 40], ['pan', 90], ['wave', 'square']]
    for (const [key, value] of entries.slice(0, i === 3 ? 1 : 3)) {
      const s = solo(i)
      s.channels[i][key] = value
      assert.ok(diff(reference, render(unit(s))) > .0005)
    }
  }
})

test('bounded variations and presets retain transport-independent choices', () => {
  const s = defaults()
  s.parts[2] = false
  s.channels[1].octave = -1
  s.fx.master = 21
  s.auto = s.muted = true
  for (const name of [...Object.keys(presets), 'random']) {
    for (const seed of [0, .45, .999999]) {
      const changed = applyPatch(s, name, () => seed)
      assert.equal(changed.fx.master, 21)
      assert.equal(changed.channels[1].octave, -1)
      assert.deepEqual(changed.parts, s.parts)
      assert.ok(changed.muted && changed.auto)
      assert.ok(changed.channels.every(ch => ch.volume >= 30 && ch.volume <= 70))
      assert.ok(changed.channels.slice(0, 3).every(ch => Math.abs(ch.detune) <= 7))
      assert.ok(changed.variation >= 0 && changed.variation <= 2)
    }
  }
})
