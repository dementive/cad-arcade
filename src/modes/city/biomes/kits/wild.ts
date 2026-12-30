import { MATTE, STRAW } from '../../render/kit'
import { around, thing, tree, turned } from './parts'

/*
 * What grows in the redwoods, between the rice fields and on the moor. The rest of those three countries is in their own files.
 */

const RED = ['#74503f', '#7d5846', '#6b4838']
const FERN = ['#4f8a38', '#5a9440', '#457c34']

export const REDWOOD = {
  trees: [
    // As tall as the towers in town. Nobody has seen the top and the bottom of one at the same time.
    tree('Coast redwood', 1.35, 12.6, 5, (k, rng) => {
      const h = rng.range(8.6, 12.4)
      k.plant('redwood', 0, 0, -0.1, h, rng.pick(['#3f5f34', '#47683a', '#38562f']), { bark: rng.pick(RED) })
      for (const a of [0.4, 2.3, 4.1]) {
        k.plant(
          'fern',
          Math.cos(a) * h * 0.062,
          Math.sin(a) * h * 0.062,
          -0.04,
          rng.range(0.24, 0.36),
          rng.pick(FERN),
          { turn: a },
        )
      }
    }),
    tree('Young redwood', 0.56, 4.1, 3, (k, rng) => {
      k.plant('redwood', 0, 0, -0.06, rng.range(3, 4.1), rng.pick(['#4a6e3a', '#527840']), {
        bark: rng.pick(RED),
        wide: 1.25,
      })
    }),
    tree('Vine maple', 0.76, 1.4, 3, (k, rng) => {
      k.plant('momiji', 0, 0, -0.03, rng.range(1.1, 1.4), rng.pick(['#7d9a3c', '#8fa53e', '#b0953a']), {
        second: rng.pick(['#c8a03a', '#d8702e']),
        bark: '#74685a',
      })
    }),
    tree('Tanoak', 0.66, 1.85, 2, (k, rng) => {
      k.plant('laurel', 0, 0, -0.03, rng.range(1.5, 1.85), rng.pick(['#4a7338', '#557d3e']), { bark: '#80735f' })
    }),
    // It burned out two hundred years ago. Somebody has lived in it since, but not lately.
    tree(
      'Goose pen',
      0.76,
      1.1,
      1,
      (k, rng) => {
        k.put('stub', 0, 0, -0.16, 0.86, 0.82, 1.2, RED[2]!, STRAW)
          .put('ball', 0, -0.34, 0.22, 0.3, 0.2, 0.52, '#1c1512')
          .plant('fern', 0.34, -0.3, -0.04, 0.3, rng.pick(FERN))
          .plant('fern', 0.02, 0.02, 0.92, 0.26, rng.pick(FERN), { turn: 2 })
      },
      'slope',
      3,
    ),
  ],
  plants: [
    thing('Sword ferns', 'slope', 0.5, 0.46, 6, (k, rng) => {
      k.plant('fern', 0, 0, -0.05, rng.range(0.38, 0.48), rng.pick(FERN))
      if (rng.chance(0.6)) {
        k.plant('fern', 0.24, 0.12, -0.05, 0.28, rng.pick(FERN), { turn: 1.3 })
      }
    }),
    thing('Sorrel carpet', 'slope', 0.62, 0.14, 5, (k, rng) => {
      for (const [x, y] of [
        [0, 0],
        [0.22, 0.1],
        [-0.16, 0.18],
      ] as const) {
        k.plant('sorrel', x, y, -0.05, rng.range(0.15, 0.2), rng.pick(['#5f9440', '#6a9c40', '#558a3c']), {
          turn: x * 9,
        })
      }
    }),
    thing(
      'Nurse log',
      'slope',
      0.72,
      0.52,
      2,
      (k, rng) => {
        k.put('cyl', -0.62, 0, 0.09, 0.3, 0.3, 1.24, RED[2]!, STRAW, turned(0, 0, Math.PI / 2)).put(
          'lumps',
          0.1,
          0,
          0.17,
          0.8,
          0.26,
          0.1,
          '#5f8a3a',
        )
        for (const [x, h] of [
          [-0.4, 0.3],
          [0.02, 0.2],
          [0.36, 0.26],
        ] as const) {
          k.plant('fern', x, 0.02, 0.19, h, rng.pick(FERN), { turn: x * 9 })
        }
        k.plant('spruce', 0.2, 0, 0.18, 0.34, '#4a6e3a', { wide: 1.3 })
      },
      { most: 5 },
    ),
    thing('Rhododendron', 'slope', 0.56, 0.66, 2, (k, rng) => {
      k.plant('bush', 0, 0, -0.06, 0.74, '#3f6a38', { bark: '#6a5a4a' }).plant('azalea', 0, 0, 0.14, 0.54, '#3f6a38', {
        second: rng.pick(['#e080b0', '#c86aa8', '#f0c0d4']),
        wide: 1.05,
        turn: 1,
      })
    }),
    thing('Huckleberry', 'slope', 0.42, 0.44, 3, (k, rng) => {
      k.plant('bramble', 0, 0, -0.08, 0.5, rng.pick(['#4f7a3a', '#6a7a34']), { second: '#2f3458', wide: 0.95 })
    }),
    thing('Trilliums', 'slope', 0.28, 0.2, 2, (k) => {
      k.plant('sorrel', 0, 0, -0.05, 0.13, '#4f8a3c').plant('daisies', 0, 0, -0.04, 0.25, '#4f8a3c', {
        second: '#f8f4f0',
        bark: '#e0c050',
      })
    }),
    thing('Fern wall', 'cliff', 0.42, 0.5, 4, (k, rng) => {
      k.put('ball', 0, 0.05, 0, 0.66, 0.2, 0.56, '#5a7f3a')
      for (const [x, z, h] of [
        [0, 0.1, 0.32],
        [0.2, -0.06, 0.26],
        [-0.2, -0.02, 0.28],
        [0.06, -0.22, 0.22],
      ] as const) {
        k.plant('fern', x, -0.03, z, h, rng.pick(FERN), { turn: x * 9 })
      }
    }),
  ],
}

const GOLD = ['#c9b04a', '#d4b850', '#bda244']
const GREEN = ['#6fa838', '#7ab042', '#66a034']
const sheaf = (name: string, colors: ReadonlyArray<string>, ear: string) =>
  thing(name, 'slope', 0.42, 0.42, 5, (k, rng) => {
    for (const [x, y] of [
      [0, 0],
      [0.22, 0.12],
      [-0.2, 0.16],
      [0.04, -0.22],
    ] as const) {
      k.plant('rice', x, y, -0.07, rng.range(0.38, 0.46), rng.pick(colors), { second: ear, turn: x * 11, wide: 0.7 })
    }
  })

export const RICE = {
  trees: [
    tree('Bamboo grove', 0.86, 2.35, 5, (k, rng) => {
      k.plant('bamboo', 0, 0, -0.03, rng.range(1.8, 2.35), rng.pick(['#7aa040', '#86a848', '#6f983c']), {
        second: '#b4b850',
        bark: rng.pick(['#8fae4a', '#a3b658', '#c0b052']),
      })
    }),
    tree('Areca palm', 0.62, 1.15, 4, (k, rng) => {
      k.plant('areca', 0, 0, -0.03, rng.range(0.95, 1.15), rng.pick(['#74a040', '#82aa48']), {
        second: '#b0a048',
        bark: '#9aa850',
      })
    }),
    tree('Banana plant', 0.72, 1.4, 4, (k, rng) => {
      k.plant('banana', 0, 0, -0.03, rng.range(1.15, 1.4), rng.pick(['#6fa03a', '#64983a']), {
        second: '#a08a4a',
        bark: '#8a9a55',
      })
    }),
    tree('Coconut palm', 1.15, 2.2, 2, (k, rng) => {
      k.plant('coconut', 0, 0, -0.03, rng.range(1.8, 2.2), rng.pick(['#5a9a44', '#6a9a48']), {
        second: '#a98d58',
        bark: '#a8947a',
      })
    }),
    // Under it somebody has put a small stone house for the spirits. They pay no rent.
    tree(
      'Banyan with a shrine',
      1.05,
      2.1,
      1,
      (k, rng) => {
        k.plant('fig', 0, 0, -0.03, rng.range(1.8, 2.1), '#3b7a38', { bark: '#8d8271' })
          .put('box', 0.1, -0.4, -0.1, 0.2, 0.18, 0.26, '#8f8c84')
          .put('roof', 0.1, -0.4, 0.16, 0.3, 0.26, 0.12, '#6f624e')
          .put('ball', 0.1, -0.5, 0.05, 0.05, 0.05, 0.05, '#f0a03a')
      },
      'slope',
      2,
    ),
  ],
  plants: [
    sheaf('Rice, green', GREEN, '#a8b84c'),
    sheaf('Rice, ready', GOLD, '#dcbc50'),
    thing('Taro', 'shore', 0.42, 0.5, 3, (k, rng) => {
      k.put('banana', 0, 0, -0.1, 0.76, 0.76, 0.58, rng.pick(['#4f8a48', '#5a9450'])).put(
        'banana',
        0.1,
        0.06,
        -0.1,
        0.46,
        0.46,
        0.46,
        '#6aa454',
        MATTE,
        1.7,
      )
    }),
    thing('Hibiscus', 'slope', 0.46, 0.5, 3, (k, rng) => {
      k.plant('azalea', 0, 0, -0.08, rng.range(0.44, 0.56), '#4a8a3c', {
        second: rng.pick(['#d8342e', '#f0a03a', '#e86a90']),
        wide: 0.95,
      })
    }),
    thing('Lemongrass', 'slope', 0.34, 0.5, 4, (k, rng) => {
      k.plant('grass', 0, 0, -0.05, rng.range(0.42, 0.54), rng.pick(['#8fae50', '#9ab458']), { wide: 0.8 })
    }),
    thing('Fern bank', 'cliff', 0.42, 0.46, 3, (k) => {
      k.put('ball', 0, 0.05, 0, 0.6, 0.2, 0.5, '#5f8a3a')
      for (const [x, z, h] of [
        [0, 0.08, 0.3],
        [0.2, -0.08, 0.24],
        [-0.2, -0.04, 0.26],
      ] as const) {
        k.plant('fern', x, -0.03, z, h, '#5f9a40', { turn: x * 9 })
      }
    }),
  ],
}

export const HIGHLAND = {
  trees: [
    tree('Scots pine', 0.72, 2.35, 5, (k, rng) => {
      k.plant('scots', 0, 0, -0.03, rng.range(1.9, 2.35), rng.pick(['#4a6f48', '#547a50', '#42643f']), {
        bark: rng.pick(['#a87050', '#9a664a']),
      })
    }),
    tree('Rowan', 0.52, 1.45, 4, (k, rng) => {
      k.plant('rowan', 0, 0, -0.03, rng.range(1.2, 1.45), rng.pick(['#5a7f3c', '#6a8840', '#8f8a38']), {
        second: '#d43a22',
        bark: '#7d7268',
      })
    }),
    tree('Silver birch', 0.42, 1.75, 3, (k, rng) => {
      k.plant('birch', 0, 0, -0.03, rng.range(1.45, 1.75), rng.pick(['#86a048', '#94a84a', '#b8a03e']), {
        bark: '#ece8dc',
      })
    }),
    tree('Hawthorn in the wind', 0.76, 1.1, 2, (k, rng) => {
      k.plant('windpine', 0, 0, -0.03, rng.range(0.95, 1.1), '#5f7f44', { bark: '#7d7264' })
    }),
    tree(
      'Old snag',
      0.4,
      1.7,
      1,
      (k) => {
        k.plant('snag', 0, 0, -0.03, 1.7, '#9a9084', { bark: '#aca294' })
      },
      'slope',
      3,
    ),
  ],
  plants: [
    thing('Heather', 'slope', 0.5, 0.26, 7, (k, rng) => {
      const [a, b] = rng.pick([
        ['#5f6a40', '#a8649e'],
        ['#66704a', '#b878ac'],
        ['#5a5f3e', '#8f5a92'],
      ])
      for (const [x, y] of [
        [0, 0],
        [0.24, 0.12],
        [-0.22, 0.14],
      ] as const) {
        k.plant('heather', x, y, -0.05, rng.range(0.22, 0.3), a, { second: b, turn: x * 9 })
      }
    }),
    thing('Gorse', 'slope', 0.48, 0.5, 5, (k, rng) => {
      k.plant('gorse', 0, 0, -0.08, rng.range(0.46, 0.6), '#4f7038', { second: rng.pick(['#f0c020', '#e8b428']) })
    }),
    thing('Bracken', 'slope', 0.44, 0.52, 6, (k, rng) => {
      const c = rng.pick(['#6f9440', '#7f9a40', '#a8803a', '#96702e'])
      k.plant('bracken', 0, 0, -0.04, rng.range(0.42, 0.54), c)
      if (rng.chance(0.6)) {
        k.plant('bracken', 0.2, 0.1, -0.04, 0.34, c, { turn: 2 })
      }
    }),
    thing('Cotton grass', 'slope', 0.32, 0.44, 3, (k, rng) => {
      k.plant('cotton', 0, 0, -0.06, rng.range(0.4, 0.5), '#a0a070', { second: '#fbfaf4' })
    }),
    thing('Thistles', 'slope', 0.3, 0.6, 3, (k, rng) => {
      k.put('agave', 0, 0, -0.06, 0.46, 0.46, 0.2, '#7f9a72')
      for (let i = 0; i < 5; i++) {
        const [a, r, h] = [i * 2.4, 0.03 + i * 0.03, rng.range(0.34, 0.54)]
        const [x, y] = [Math.cos(a) * r, Math.sin(a) * r]
        k.bar('cyl', [x * 0.4, y * 0.4, -0.03], [x, y, h], 0.014, '#7a9068')
          .put('ball', x, y, h, 0.055, 0.055, 0.06, '#6f8560')
          .put('tuft', x, y, h + 0.012, 0.09, 0.09, 0.07, '#a04ab8')
      }
    }),
    thing('Juniper', 'slope', 0.46, 0.38, 3, (k, rng) => {
      k.plant('juniper', 0, 0, -0.07, rng.range(0.4, 0.5), rng.pick(['#4a6a50', '#527258']))
    }),
    thing('Ferns on the crag', 'cliff', 0.36, 0.36, 3, (k) => {
      around(3, 0.14, (x, y, a) => k.plant('fern', x, -0.03 - Math.abs(y) * 0.1, y, 0.24, '#5f8a3e', { turn: a }))
      k.plant('heather', 0, -0.04, 0.02, 0.17, '#5f6a40', { second: '#a8649e' })
    }),
  ],
}
