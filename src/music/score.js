import { arrangement, harmony } from './arrangement.js'

const semitones = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
function midi(note) {
  return 12 * (1 + Number(note.at(-1))) + semitones[note[0]] + Number(note.includes('#'))
}

// Groove lanes contain kick, snare, closed/open hats, bass and arp positions.
const beats = [0, 4, 8, 12]
const backbeat = [4, 12]
const offbeat = [2, 6, 10, 14]
const eighths = [0, 2, 4, 6, 8, 10, 12, 14]
const grooves = {
  pulse: [[0], [], [6, 14], [], [0, 10], offbeat],
  rise: [[0, 6, 8], backbeat, eighths, [14], [0, 3, 6, 8, 11, 14], eighths],
  orbit: [beats, backbeat, eighths, [6, 14], [0, 2, 6, 8, 10, 13, 14], [1, 3, 5, 6, 9, 11, 13, 15]],
  skip: [[0, 4, 7, 10, 12], backbeat, [...eighths, 3, 11, 15], [2, 10],
    [0, 3, 5, 7, 8, 10, 14], eighths],
  float: [[0, 10], [8], [2, 6, 10, 14], [], [0, 7, 10], [0, 6, 9, 14]],
  drift: [[0], [8], [4, 12, 14], [], [0, 12], [2, 4, 6, 10, 12, 14]],
  drive: [beats, backbeat, [...eighths, 1, 7, 9, 15], offbeat,
    [0, 2, 3, 6, 8, 10, 11, 14], [1, 2, 3, 5, 7, 9, 10, 11, 13, 15]],
  rush: [[...beats, 11], [...backbeat, 15], [...eighths, 3, 5, 7, 11, 13, 15], [2, 6, 14],
    [0, 2, 5, 6, 8, 10, 13, 14], Array.from({ length: 16 }, (_, i) => i)],
  return: [[0], [], [6, 14], [], [0], [2, 8, 12]],
}

const contours = [
  [1, 2, 3, 2, 4, 3, 2, 0], [2, 1, 3, 4, 3, 1, 2, 3],
  [1, 3, 2, 1, 4, 2, 3, 2], [3, 2, 1, 0, 1, 2, 4, 2],
]
const weights = [.85, .54, .69, .5]

function makeBar(key, lead, strings, groove, intensity, index, section, last) {
  const cells = Array.from({ length: 16 }, () => [])
  const add = (step, kind, pitch, gate, velocity, pan = 0, alt = pitch) =>
    cells[step].push({ kind, pitch, gate, velocity, pan, alt })
  const [bottom, upper] = harmony[key]
  const root = midi(bottom)
  const chord = upper.split(' ').map(midi)
  const [kick, snare, hat, open, bass, arp] = grooves[groove]
  const sparse = ['pulse', 'float', 'drift', 'return'].includes(groove)
  const outro = groove === 'return' && index === 3
  const fill = index === 3 && !sparse
  const space = section === 2
  function line(phrase, kind, level) {
    if (!phrase) return
    for (const token of phrase.split(' ')) {
      const [step, note, gate] = token.replace('!', '').split(':')
      add(+step, kind, midi(note), +gate, level * (token.endsWith('!') ? 1.12 : 1))
    }
  }
  line(lead, 'lead', intensity)
  line(strings, 'bow', space ? 1.23 : intensity * .81)

  // Different inversions keep RANDOM diatonic and leave the tune intact.
  const pattern = contours[(section + index) % 4]
  arp.forEach((step, i) => {
    if (outro && step > 7) return
    const note = chord[pattern[i % 8]]
    const alt = chord[pattern[(i + 3) % 8]]
    add(step, 'arp', note, sparse ? 1.9 : .89, intensity * weights[i % 4],
      i % 2 ? .36 : -.36, alt)
  })
  bass.forEach((step, i) => {
    const distance = (bass[i + 1] ?? 16) - step
    const octave = (i % 3 === 1 && !sparse) || step === 14
    const pitch = root + (octave ? 12 : step === 11 ? 7 : 0)
    add(step, 'bass', pitch, distance * (sparse ? .92 : .8),
      intensity * (step % 4 ? .79 : 1))
  })

  if (!outro) {
    for (const step of kick) add(step, 'kick', 0, 3, intensity * (step % 4 ? .76 : 1))
    for (const step of snare) add(step, 'snare', 0, 2, intensity * (step === 15 ? .38 : 1))
    for (const step of hat) {
      const long = open.includes(step)
      add(step, 'hat', 0, long ? 1.72 : .55, intensity * (step % 2 ? .42 : long ? .88 : .64),
        step % 4 ? .24 : -.18)
    }
    if (fill) {
      for (const step of (last ? [9, 10, 11, 13, 14, 15] : [11, 14])) {
        if (!snare.includes(step)) add(step, 'snare', 0, 1, .25 + .055 * (step - 9), (step - 12) / 9)
      }
    }
  }
  // The pad's release overlaps the next harmony, including at the loop seam.
  for (let n = 0; n < 4; n++) {
    add(0, 'pad', chord[n] - (n > 1 ? 12 : 0), 15.5, (space ? 1.15 : .85) - n * .085,
      [-.51, .41, .65, -.28][n])
  }
  if (last) add(0, 'sweep', 0, 16, outro ? .44 : .96, .12)
  if (index % 2 === 0) add(11, 'star', chord[4] + 12, 5, space ? 1 : .62, .62 - index * .6)
  return cells
}

export const score = arrangement.flatMap(([, phrases], section) =>
  phrases.flatMap(([keys, lead, bow, groove, level], p) =>
    [...keys].flatMap((key, i) => makeBar(key, lead[i], bow[i], groove, level, i, section,
      p === phrases.length - 1 && i === 3))))
