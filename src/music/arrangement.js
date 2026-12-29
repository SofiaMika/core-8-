// NEO-8BIT: SPACE JOURNEY. One measure = 16 sixteenths in 4/4.
// Pitches are in scientific pitch notation. Each phrase row lasts one bar.
// Tokens: sixteenth:pitch:gate, optionally followed by an accent (!).
export const TITLE = 'NEO-8BIT: SPACE JOURNEY'
export const BPM = 120
export const STEP = 60 / BPM / 4

// The bass is separate from the open upper voicings. Index 0 of a voicing
// is the lowest arp note. Repeated notes in different octaves are intentional.
export const harmony = {
  f: ['F#2', 'F#3 C#4 A4 C#5 G#5'],    // F#m(add9)
  d: ['D2',  'D3 A3 F#4 C#5 E5'],      // Dmaj9
  a: ['A1',  'A3 E4 B4 C#5 E5'],
  e: ['E2',  'E3 B3 G#4 B4 F#5'],
  s: ['E2',  'E3 B3 A4 B4 E5'],
  b: ['B1',  'B3 F#4 A4 D5 F#5'],
  c: ['C#2', 'C#3 G#3 E4 B4 E5'],
  i: ['C#2', 'A3 E4 A4 C#5 E5'],     // A/C#
  m: ['F#2', 'D3 A3 F#4 A4 E5'],
  x: ['C#2', 'C#3 G#3 F#4 B4 C#5'],  // C#7sus4, resolves across the loop
}

const beacon = [
  '0:C#5:3! 6:G#4:1 8:A4:4 14:C#5:1',
  '0:E5:3 4:C#5:2 10:A4:3',
  '2:B4:2 5:C#5:1 6:E5:4! 12:C#5:2',
  '0:B4:6 10:G#4:2 14:B4:1',
]
const ascent = [
  '0:C#5:2 3:F#5:4! 8:E5:2 11:C#5:1 12:A4:2',
  '0:A4:2 3:C#5:2 6:D5:2 8:E5:4! 14:F#5:1',
  '0:E5:4 6:C#5:1 8:B4:2 11:A4:1 12:B4:2',
  '0:C#5:3 4:B4:4 10:E5:1 12:F#5:1 14:G#5:1',
]
const orbit = [
  '0:A5:3! 4:G#5:1 6:F#5:2 9:C#5:2 12:E5:1 14:F#5:1',
  '0:E5:3 3:C#5:2 6:A4:3! 10:C#5:1 12:E5:2',
  '0:B4:1 2:C#5:1 3:E5:3! 7:C#5:1 8:B4:2 12:A4:3',
  '0:G#4:2 4:B4:2 7:E5:3 11:B4:1 12:C#5:3',
]
const answer = [
  '2:F#5:2 5:G#5:1 6:A5:3 10:G#5:1 12:F#5:3!',
  '0:D5:3 4:A4:1 6:F#4:2 9:A4:2 12:C#5:2',
  '0:E5:3 3:C#5:1 6:B4:2 9:G#4:2 12:B4:1 14:C#5:1',
  '0:B4:6 7:A4:1 8:G#4:2 11:B4:1 12:E5:1 14:G#5:1',
]
const eclipse = [
  '2:F#5:2 8:A5:2 14:F#5:1',
  '0:E5:6 10:C#5:3',
  '6:B4:2 12:C#5:2',
  '0:G#4:5 12:B4:1',
]
const silence = ['', '', '', '']
const sparks = [
  '0:A4:3 6:C#5:1 12:E5:1',
  '0:F#5:3 8:D5:2 14:A4:1',
  '2:B4:2 5:E5:2 8:F#5:2 12:E5:2',
  '0:B4:3 4:C#5:3 8:F#5:2 11:G#5:1 14:B5:1',
]
const nova = [
  '0:A5:4! 5:G#5:1 6:F#5:2 8:E5:2 11:F#5:3 15:A5:1',
  '0:B5:2 3:A5:2 6:G#5:2 9:E5:1 10:C#5:2 14:E5:2',
  '0:F#5:3 4:C#5:2 7:A4:1 8:C#5:3 12:E5:1 14:F#5:1',
  '0:G#5:4! 6:E5:1 8:B4:2 11:E5:2 14:G#5:1',
]
const flare = [
  '0:A5:3 3:F#5:1 6:A5:2 8:B5:1 10:A5:2 13:F#5:2',
  '0:E5:2 3:C#5:2 6:E5:1 8:G#5:3 12:E5:1 14:B4:1',
  '0:D5:2 3:B4:1 4:F#5:3 8:A5:2 11:F#5:1 12:D5:2',
  '0:C#5:4 6:B4:1 8:C#5:1 10:E5:1 12:F#5:1 14:G#5:1',
]
const landing = [
  '0:A5:4 6:F#5:3 12:E5:2',
  '2:E5:2 6:C#5:4 12:A4:2',
  '0:B4:2 4:E5:3 10:C#5:2',
  '0:B4:6 12:G#4:2',
]
const coda = ['0:A4:5 10:C#5:1', '2:A4:3 8:F#4:4', '4:B4:4 12:A4:1', '0:G#4:5 10:F#4:2']

// Independent bowed line. Long held notes, small pickups and answers to
// the surface line, moving up to the foreground in the middle section.
const dawn = ['2:F#4:12', '0:A4:10 12:F#4:4', '0:E4:12', '0:B3:8 9:E4:6']
const sail = ['0:F#4:10 11:A4:5', '0:F#4:7 8:E4:7', '0:C#4:13', '0:E4:6 7:B3:5 12:E4:4']
const turn = ['0:A4:15', '0:B4:7 8:F#4:7', '0:G#4:8 9:E4:7', '0:B3:12 12:E4:4']
const soloA = ['0:B4:7 8:D5:7', '0:C#5:11 12:A4:4', '0:E5:10 11:C#5:5', '0:B4:7 8:G#4:6']
const soloB = [
  '0:A4:5 6:C#5:5 11:F#5:5', '0:A5:9 10:F#5:3 13:E5:3',
  '0:C#5:6 7:B4:4 11:A4:5', '0:G#4:10 11:B4:5',
]
const crescendo = ['0:C#5:14', '0:B4:9 10:A4:6', '0:E4:6 7:A4:9', '0:G#4:10 10:B4:6']
const lift = ['0:F#4:7 8:A4:7', '0:E4:11 12:G#4:4', '0:A4:8 9:C#5:7', '0:B4:11 12:G#4:4']
const arc = ['0:A4:7 8:C#5:8', '0:B4:7 8:G#4:8', '0:F#4:10 11:D4:5', '0:G#4:7 8:B4:6']
const fall = ['0:F#4:9 10:A4:6', '0:F#4:13', '0:E4:10 11:B3:5', '0:C#4:14']

// Each entry couples a harmonic phrase, two lines, a groove and dynamics.
// Density and intensity are score decisions, independent of the AUTO control.
export const arrangement = [
  ['LAUNCH', [
    ['fdae', beacon, dawn, 'pulse', .72],
    ['fdis', ascent, sail, 'rise', .87],
  ]],
  ['ORBIT', [
    ['fdae', orbit, sail, 'orbit', .94],
    ['fbce', answer, turn, 'skip', .96],
    ['fdae', orbit, dawn, 'skip', 1],
    ['fbce', answer, turn, 'orbit', .94],
  ]],
  ['DEEP SPACE', [
    ['bdie', eclipse, soloA, 'float', .72],
    ['fdae', silence, soloB, 'drift', .77],
    ['fbse', sparks, crescendo, 'rise', .88],
  ]],
  ['SUPERNOVA', [
    ['dafe', nova, lift, 'drive', 1],
    ['fcbe', flare, arc, 'rush', 1],
    ['dafe', nova, lift, 'rush', 1.03],
    ['fcbe', flare, arc, 'drive', 1.02],
  ]],
  ['HOMEBOUND', [
    ['fdae', landing, sail, 'orbit', .92],
    ['fiae', beacon, dawn, 'float', .82],
    ['mdsx', coda, fall, 'return', .71],
  ]],
]

let bar = 0
export const sections = arrangement.map(([name, phrases]) => {
  const start = bar
  bar += phrases.length * 4
  return { name, start, end: bar }
})
export const BARS = bar
export const DURATION = bar * 16 * STEP
