/* The animals of the jungle biome: a model and the habits of each kind. */
import { type Clay, FACE, type V3, under } from '../clay'
import { bird, BLACK, quad, tail } from '../body'
import type { Kind } from '../kind'

const monkey = (c: Clay) => {
  const q = quad(c, {
    hip: 0.12,
    len: 0.12,
    chest: [0.038, 0.044],
    waist: [0.03, 0.034],
    rump: [0.034, 0.038],
    back: [0.012, 0.004, 0],
    coat: under('#5b3f2a', '#8a6a4a', -0.5),
    leg: [0.02, 0.0115],
    limbs: '#54391f',
    paw: 0.017,
    hoof: '#3a271b',
    neck: [0.04, 0.042],
    throat: [0.03, 0.026],
    skull: [0.038, 0.037, 0.037],
    snout: [0.012, 0.019, 0.017],
    face: (a, up, s) => (a > 0.45 && up < 0.55 && Math.abs(s) < 0.95 ? '#e0b48c' : '#4a301f'),
    muzzle: '#dcae86',
    nose: '#5a3b2a',
    tip: 0.1,
    eye: 0.2,
  })
  q.ears(-0.008, 0.036, 0.0, 0.026, 0.017, 1.5, '#e0b48c')
  // The tail is the best part of it.
  tail(
    c,
    q.tail,
    [
      [-0.006, 0, 0.01],
      [0.05, -0.012, 0.0085],
      [0.1, 0.03, 0.008],
      [0.125, 0.1, 0.0075],
      [0.1, 0.155, 0.007],
      [0.062, 0.155, 0.0065],
      [0.055, 0.128, 0.005],
    ],
    '#4d341f',
  )
}
const tapir = (c: Clay) => {
  const q = quad(c, {
    hip: 0.16,
    len: 0.25,
    chest: [0.068, 0.08],
    waist: [0.08, 0.086],
    rump: [0.076, 0.086],
    coat: (a) => (a > 0.18 && a < 0.62 ? '#e9e4da' : '#2b2826'),
    limbs: '#2b2826',
    leg: [0.036, 0.02],
    paw: 0.02,
    hoof: '#141212',
    neck: [0.075, 0.035],
    throat: [0.056, 0.042],
    skull: [0.05, 0.036, 0.042],
    snout: [0.055, 0.02, 0.021],
    face: '#2f2b29',
    nose: '',
    tip: 0.5,
    eye: 0.13,
  })
  q.ears(-0.034, 0.028, 0.028, 0.034, 0.018, 0.5, '#3a3532', '#e9e4da')
  q.face(() =>
    c.horn([q.at(0.09, 0, -0.012), q.at(0.118, 0, -0.018), q.at(0.13, 0, -0.045)], 0.019, 0.012, '#4a4340', 7),
  )
}
const jaguar = (c: Clay) => {
  const q = quad(c, {
    hip: 0.16,
    len: 0.25,
    chest: [0.056, 0.068],
    waist: [0.05, 0.056],
    rump: [0.054, 0.062],
    coat: under('#d99f4a', '#f3e4c4', -0.45),
    mark: { what: 'rings', color: '#241812', fine: 26 },
    all: true,
    leg: [0.034, 0.0185],
    limbs: '#d69c48',
    paw: 0.026,
    neck: [0.062, 0.042],
    throat: [0.05, 0.043],
    skull: [0.048, 0.044, 0.042],
    snout: [0.028, 0.025, 0.023],
    face: '#dba552',
    nose: '#5a2f28',
    tip: 0.25,
    eye: 0.18,
    eyes: '#5a6a14',
  })
  c.marked(null, () => {
    q.ears(-0.026, 0.032, 0.028, 0.024, 0.018, 0.6, '#1f1612', '#e6cfa8')
    q.face(() => c.ball(...q.at(0.066, 0, -0.018), 0.036, 0.05, 0.034, '#f6ead2'))
    tail(
      c,
      q.tail,
      [
        [-0.01, 0, 0.014],
        [0.05, -0.05, 0.0125],
        [0.1, -0.1, 0.012],
        [0.16, -0.1, 0.012],
        [0.2, -0.07, 0.011],
        [0.215, -0.045, 0.004],
      ],
      (a) => (a > 0.55 && Math.sin(a * 40) > 0 ? '#241812' : '#d19a48'),
    )
  })
}
const toucan = (c: Clay) => {
  const b = bird(c, {
    hip: 0.035,
    body: [0.075, 0.04, 0.044],
    up: 0.7,
    coat: '#17171b',
    leg: [0.007, '#5a86b0'],
    neck: [0.02, 0.034],
    throat: [0.034, 0.028],
    collar: (_a, up, s) => (up < 0.35 && Math.abs(s) < 0.95 ? '#f7f2e2' : '#17171b'),
    skull: 0.0275,
    face: '#1b1b20',
    beak: [0.02, 0.01, '#e8862a'],
    wing: [0.17, 0.09, 0.06, '#1d1d22', '#17171b', '#101014'],
    tail: [0.08, 0.024, '#17171b'],
    eyes: '#0c0c0e',
  })
  b.head(() => {
    // It weighs next to nothing. It says so itself.
    const [x, z] = [b.hx + 0.028, b.hz + 0.006]
    c.loft(
      [
        [x - 0.004, 0, z, 0.015, 0.022],
        [x + 0.03, 0, z + 0.004, 0.0145, 0.0235],
        [x + 0.065, 0, z - 0.004, 0.012, 0.019],
        [x + 0.095, 0, z - 0.02, 0.006, 0.01],
        [x + 0.102, 0, z - 0.03, 0.002, 0.004],
      ],
      (a, up) => (a > 0.8 ? '#17130f' : up > 0.45 ? '#f0b23a' : '#e8702a'),
      8,
    )
    c.fine(() =>
      c.both((s) =>
        c
          .ball(b.hx + 0.014, s * 0.0215, b.hz + 0.01, 0.026, 0.008, 0.026, '#3f8fd0', 0, 0)
          .ball(b.hx + 0.016, s * 0.0245, b.hz + 0.011, 0.012, 0.006, 0.012, BLACK, 0, 0),
      ),
    )
  })
}
const macaw = (c: Clay) => {
  bird(c, {
    hip: 0.03,
    body: [0.075, 0.034, 0.038],
    up: 0.75,
    coat: '#cf2f26',
    leg: [0.007, '#4a4440'],
    neck: [0.018, 0.03],
    throat: [0.03, 0.026],
    skull: 0.026,
    face: (a, up) => (a > 0.55 && up < 0.4 ? '#f6efe2' : '#cf2f26'),
    beak: [0.026, 0.0135, '#efe6d2'],
    wing: [0.23, 0.1, 0.07, '#cf2f26', '#e8b92e', '#2560b8'],
    tail: [0.2, 0.014, '#cf2f26'],
  })
}
const treefrog = (c: Clay) => {
  const [g, e] = ['#57b53a', '#2f86c8']
  c.loft(
    [
      [-0.055, 0, 0.026, 0.012, 0.008],
      [-0.03, 0, 0.032, 0.026, 0.018],
      [0.01, 0, 0.037, 0.03, 0.022],
      [0.04, 0, 0.038, 0.026, 0.018],
      [0.062, 0, 0.033, 0.012, 0.009],
    ],
    (_a, up) => (up > -0.05 ? g : up > -0.5 ? e : '#f4f0dc'),
    10,
  )
  // Folded back legs, and hands with orange suckers.
  c.both((s) => {
    c.on(s > 0 ? 3 : 4, [-0.035, 0.03, -0.5, 0], () => {
      c.ball(-0.032, s * 0.034, 0.022, 0.062, 0.018, 0.02, g, 0.25).rod(
        [-0.055, s * 0.04, 0.012],
        [-0.012, s * 0.048, 0.006],
        0.007,
        0.005,
        e,
        5,
      )
      for (const a of [-0.4, 0, 0.4]) {
        c.rod(
          [-0.014, s * 0.048, 0.006],
          [-0.006 + Math.cos(a) * 0.012, s * (0.05 + a * 0.018), 0.004],
          0.0045,
          0.003,
          e,
          4,
        ).ball(-0.004 + Math.cos(a) * 0.012, s * (0.05 + a * 0.019), 0.004, 0.009, 0.009, 0.006, '#e8702a', 0, 0)
      }
    })
    c.on(s > 0 ? 1 : 2, [0.03, 0.03, 0.5, 0.5], () => {
      c.rod([0.03, s * 0.022, 0.03], [0.04, s * 0.042, 0.005], 0.0065, 0.005, g, 5)
      for (const a of [-0.5, 0.1, 0.7]) {
        c.rod(
          [0.04, s * 0.042, 0.005],
          [0.041 + Math.cos(a) * 0.01, s * (0.042 + a * 0.012), 0.004],
          0.004,
          0.003,
          g,
          4,
        ).ball(0.043 + Math.cos(a) * 0.01, s * (0.042 + a * 0.013), 0.004, 0.009, 0.009, 0.006, '#e8702a', 0, 0)
      }
    })
    c.ball(0.042, s * 0.02, 0.055, 0.021, 0.018, 0.021, '#d8261a').fine(() =>
      c.slab(0.0525, s * 0.0215, 0.047, 0.003, 0.004, 0.003, 0.004, 0.016, BLACK),
    )
  })
  c.bones = {
    fore: 0.03,
    hind: -0.035,
    hip: 0.03,
    neck: [0.03, 0.03],
    skull: [0.04, 0.035],
    nose: [0.06, 0.03],
    belly: 0.012,
  }
}
const sloth = (c: Clay) => {
  // Hangs under a branch it brings along.
  c.rod([-0.17, 0, 0.215], [0.17, 0, 0.225], 0.015, 0.013, '#7a5a3a', 7)
    .sheet(
      [
        [0.14, 0, 0.225],
        [0.19, 0.03, 0.25],
        [0.23, 0, 0.24],
        [0.19, -0.03, 0.23],
      ],
      '#5f9a3a',
    )
    .sheet(
      [
        [-0.12, 0, 0.225],
        [-0.16, 0.03, 0.26],
        [-0.21, 0.01, 0.25],
        [-0.17, -0.03, 0.235],
      ],
      '#4f8a34',
    )
  c.loft(
    [
      [-0.08, 0, 0.1, 0.026, 0.03],
      [-0.045, 0, 0.09, 0.044, 0.042],
      [0.015, 0, 0.088, 0.046, 0.044],
      [0.06, 0, 0.1, 0.034, 0.034],
    ],
    (_a, up) => (up < -0.1 ? '#8a7a5c' : '#a3906c'),
    9,
  )
  for (const x of [-0.055, 0.045]) {
    c.both((s) => {
      c.horn(
        [
          [x, s * 0.032, 0.1],
          [x + (x > 0 ? 0.04 : -0.035), s * 0.03, 0.165],
          [x + (x > 0 ? 0.045 : -0.045), s * 0.012, 0.22],
        ],
        0.0165,
        0.012,
        '#92805e',
        6,
      )
      c.fine(() => {
        for (const y of [-0.006, 0.004]) {
          c.rod(
            [x + (x > 0 ? 0.045 : -0.045) + y, s * 0.012, 0.222],
            [x + (x > 0 ? 0.045 : -0.045) + y, -s * 0.012, 0.243],
            0.0036,
            0.001,
            '#e8dcc0',
            4,
          )
        }
      })
    })
  }
  c.on(FACE, [0.07, 0.1, 0.075, 0.105], () => {
    c.ball(0.1, 0, 0.112, 0.066, 0.062, 0.058, '#a3906c').ball(0.116, 0, 0.108, 0.042, 0.05, 0.044, '#e9dcc0')
    c.both((s) =>
      c
        .ball(0.127, s * 0.017, 0.112, 0.022, 0.02, 0.011, '#5a452f', 0, 0)
        .fine(() => c.ball(0.136, s * 0.014, 0.113, 0.008, 0.008, 0.008, BLACK, 0, 0)),
    )
    c.ball(0.138, 0, 0.102, 0.012, 0.016, 0.01, '#2a1f18', 0, 0)
  })
  c.bones = { fore: 0.05, hind: -0.05, hip: 0, neck: [0.07, 0.1], skull: [0.075, 0.105], nose: [0.14, 0.1], belly: 0 }
}
/** Two wings and a wish. Drawn large, or nobody would see it. */
const butterfly = (c: Clay) => {
  c.rod([-0.035, 0, 0.02], [0.035, 0, 0.024], 0.006, 0.007, '#1d1a18', 5)
  c.fine(() => c.both((s) => c.rod([0.035, s * 0.003, 0.026], [0.062, s * 0.016, 0.05], 0.0016, 0.001, '#1d1a18', 3)))
  c.wings([0, 0.022], 0.005, 0.085, 0, () =>
    c.both((s) => {
      const p = (l: Array<[number, number]>, z = 0) => l.map(([x, y]): V3 => [x, s * (0.005 + y), 0.022 + z])
      c.sheet(
        p([
          [0.022, 0],
          [0.056, 0.05],
          [0.05, 0.085],
          [0.012, 0.07],
          [-0.004, 0],
        ]),
        '#1d1a18',
      )
      c.sheet(
        p([
          [0.002, 0],
          [0.006, 0.058],
          [-0.03, 0.062],
          [-0.05, 0.03],
          [-0.02, 0],
        ]),
        '#1d1a18',
      )
      // Colored on both sides.
      for (const z of [0.0014, -0.0014]) {
        c.sheet(
          p(
            [
              [0.02, 0.006],
              [0.046, 0.046],
              [0.041, 0.072],
              [0.013, 0.06],
              [0.001, 0.006],
            ],
            z,
          ),
          '#ffffff',
        ).sheet(
          p(
            [
              [-0.003, 0.006],
              [0, 0.048],
              [-0.028, 0.052],
              [-0.041, 0.028],
              [-0.018, 0.006],
            ],
            z,
          ),
          '#f1ede4',
        )
      }
    }),
  )
  c.bones = { fore: 0, hind: 0, hip: 0, neck: [0, 0], skull: [0, 0], nose: [0, 0], belly: 0 }
}

export const JUNGLE: Array<Kind> = [
  {
    id: 'monkey',
    biome: 'jungle',
    home: 'tree',
    shape: monkey,
    coats: ['#ffffff', '#d8b898', '#a89080'],
    many: [3, 5],
    young: 1,
    walk: 0.3,
    run: 1.4,
    stride: 0.2,
    how: 'hop',
    room: 7,
    likes: { sit: 6, look: 3, wash: 3, play: 2 },
    shy: 1.8,
    trips: [6, 16],
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'A monkey',
      sub: 'Fifth axis, sixth if you count the tail',
      lines: [
        'Give me the wrench. I will put it back. Honest.',
        'Simultaneous five-axis, and I never read the manual.',
      ],
    },
  },
  {
    id: 'tapir',
    biome: 'jungle',
    home: 'wood',
    shape: tapir,
    many: [2, 2],
    young: 1,
    walk: 0.19,
    run: 0.95,
    stride: 0.27,
    room: 5,
    awake: 'night',
    likes: { eat: 5, stand: 3, lie: 4, look: 1 },
    shy: 2,
    trips: [30, 70],
    card: {
      icon: 'paw-print',
      tone: 'rose',
      name: 'A tapir',
      sub: 'Assembled from leftovers, still in spec',
      lines: [
        'Front from one job, back from another. It passed inspection.',
        'Not a pig. Not an anteater. A family of parts.',
      ],
    },
  },
  {
    id: 'jaguar',
    biome: 'jungle',
    home: 'wood',
    shape: jaguar,
    many: [1, 1],
    walk: 0.2,
    run: 1.4,
    stride: 0.32,
    room: 7,
    awake: 'night',
    likes: { lie: 6, sit: 3, look: 3, hunt: 3, sleep: 3, wash: 2 },
    trips: [35, 80],
    card: {
      icon: 'paw-print',
      tone: 'gold',
      name: 'A jaguar',
      sub: 'Ball nose, light passes, no witnesses',
      lines: [
        'You did not hear me coming. That is what balanced tooling does.',
        'Every spot measured. Every spot different. Position tolerance: yes.',
      ],
    },
  },
  {
    id: 'toucan',
    biome: 'jungle',
    home: 'tree',
    shape: toucan,
    many: [2, 3],
    walk: 0.12,
    run: 1.5,
    stride: 0.06,
    how: 'fly',
    room: 9,
    likes: { look: 7, stand: 3, wash: 2 },
    trips: [14, 34],
    card: {
      icon: 'bird',
      tone: 'green',
      name: 'A toucan',
      sub: 'Excessive stickout',
      lines: [
        'It is hollow. Topology optimized. Before it was a menu item.',
        'With this much overhang I take light cuts only. Mostly fruit.',
      ],
    },
  },
  {
    id: 'macaw',
    biome: 'jungle',
    home: 'sky',
    shape: macaw,
    coats: ['#ffffff'],
    many: [3, 4],
    walk: 0.1,
    run: 1.9,
    stride: 0.06,
    how: 'fly',
    room: 12,
    likes: { look: 5, wash: 4 },
    card: {
      icon: 'bird',
      tone: 'green',
      name: 'A macaw',
      sub: 'Repeats what the operator says',
      lines: [
        '“It was like that when I got here.” “It was like that when I got here.”',
        '“Just send it.” Awk. “Just send it.”',
      ],
    },
  },
  {
    id: 'treefrog',
    biome: 'jungle',
    also: ['swamp'],
    home: 'tree',
    shape: treefrog,
    coats: ['#ffffff', '#ffe08a', '#ff9a7a'],
    many: [2, 4],
    size: 1.1,
    walk: 0.3,
    run: 0.9,
    stride: 0.12,
    how: 'hop',
    room: 2.5,
    awake: 'night',
    likes: { stand: 6, look: 2, call: 4 },
    shy: 1.2,
    trips: [10, 26],
    card: {
      icon: 'paw-print',
      tone: 'green',
      name: 'A tree frog',
      sub: 'Vacuum workholding, all four corners',
      lines: ['No clamps. No marks. Holds on anything flat.', 'My colors mean: do not lick the coolant.'],
    },
  },
  {
    id: 'sloth',
    biome: 'jungle',
    home: 'tree',
    shape: sloth,
    many: [1, 1],
    walk: 0.02,
    run: 0.02,
    stride: 0.1,
    room: 0.5,
    likes: { stand: 8, look: 1 },
    card: {
      icon: 'paw-print',
      tone: 'steel',
      name: 'A sloth',
      sub: 'Feed override: 3 percent',
      lines: ['I am… in… cycle…', 'You left the override down. I found it. I like it.'],
    },
  },
  {
    id: 'butterfly',
    biome: 'jungle',
    also: ['blossom', 'downtown'],
    home: 'open',
    shape: butterfly,
    coats: ['#f2a03a', '#5aa0f0', '#f4f0e6', '#f27a9a'],
    many: [3, 4],
    walk: 0.35,
    run: 0.9,
    stride: 0.2,
    how: 'fly',
    room: 3,
    likes: { stand: 1 },
    trips: [3, 9],
    card: {
      icon: 'butterfly',
      tone: 'violet',
      name: 'A butterfly',
      sub: 'If it flaps here, a tool chatters in Ohio',
      lines: ['Sorry about your surface finish.', 'Laser-engraved, both sides.'],
    },
  },
]
