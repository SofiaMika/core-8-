export const ids = ['surface', 'deep', 'string', 'drums', 'space']
export const names = ['Surface Synth', 'Deep Synth', 'String Synth', 'Drums', 'Space Atmosphere']
export const waves = { sine: 'Синус', triangle: 'Треуг.', saw: 'Пила', square: 'Меандр', bow: 'Wave' }
export const limit = (value, low, high) => Math.max(low, Math.min(high, value))

const strip = (volume, wave, detune = 0, pan = 0) => ({ volume, wave, detune, pan, octave: 0 })
export function defaults() {
  return {
    channels: [strip(46, 'sine'), strip(46, 'sine'), strip(46, 'bow'), strip(46), strip(46)],
    fx: { filter: 46, master: 36, delay: 46, bitcrush: 36 },
    auto: false, parts: ids.map(() => true), muted: false, preset: null, variation: 0,
  }
}

// Timbres are independent of the section clock, transport, octaver and master level.
export const presets = {
  Orbit: {
    waves: ['triangle', 'sine', 'bow'], volumes: [54, 49, 41, 51, 38],
    pans: [12, 0, -21], tuning: [3, 0, -4, 32], effects: [61, 34, 29], variation: 0,
  },
  Nebula: {
    waves: ['sine', 'triangle', 'bow'], volumes: [39, 42, 58, 32, 69],
    pans: [-24, 0, 18], tuning: [-5, 0, 4, -185], effects: [33, 72, 8], variation: 1,
  },
  Supernova: {
    waves: ['square', 'saw', 'bow'], volumes: [48, 51, 52, 58, 39],
    pans: [13, 0, -12], tuning: [4, -2, -3, 106], effects: [83, 29, 53], variation: 2,
  },
}

export function applyPatch(settings, name, random = Math.random) {
  const pick = (min, max) => min + Math.floor(random() * (max - min + 1))
  const patch = presets[name] ?? {
    waves: [['sine', 'triangle', 'square', 'saw'][pick(0, 3)], pick(0, 1) ? 'sine' : 'triangle', 'bow'],
    volumes: [pick(36, 56), pick(39, 54), pick(35, 59), pick(38, 57), pick(34, 63)],
    pans: [pick(-33, 33), pick(-5, 5), pick(-32, 32)],
    tuning: [pick(-7, 7), pick(-3, 3), pick(-6, 6), pick(-155, 155)],
    effects: [pick(29, 82), pick(18, 64), pick(5, 51)],
    variation: pick(0, 2),
  }
  const [filter, delay, bitcrush] = patch.effects
  const channels = settings.channels.map(({ octave }, i) => ({
    ...strip(patch.volumes[i], patch.waves[i], patch.tuning[i], patch.pans[i]), octave,
  }))
  return { ...settings, channels, fx: { ...settings.fx, filter, delay, bitcrush },
    variation: patch.variation, preset: presets[name] ? name : null }
}
