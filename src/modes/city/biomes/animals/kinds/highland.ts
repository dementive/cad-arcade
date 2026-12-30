import { or } from '../../../../../core/must'
import { type Clay, FACE, type V3, under } from '../clay'
import { bird, BLACK, blend, quad, tail, wave } from '../body'
import type { Kind } from '../kind'

/* The Highlands: everybody here is dressed for the weather, and the weather is always the same. */

/**
 * Locks that hang from a line of places, flat and pointed and lying over each other: `n` of them, `long`, ending `out` away from the body.
 * `thick`: how wide one is, over what it would take to leave no gap.
 */
const fringe = (
  c: Clay,
  at: (t: number) => V3,
  n: number,
  long: (t: number) => number,
  thick: number,
  colors: ReadonlyArray<string>,
  out: (t: number) => [number, number] = () => [0, 0],
) => {
  if (c.far) {
    n = Math.ceil(n / 3)
  }
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0.5
    const r = (k: number) => ((i * 0.618 * k + k * 0.37) % 1) - 0.5
    const [p, q, e] = [at(t), at(Math.max(0, t - 0.02)), at(Math.min(1, t + 0.02))]
    const [u, v] = out(t)
    const d = or(Math.hypot(e[0] - q[0], e[1] - q[1]), 1)
    const w = thick * (c.far ? 2.2 : 1.15 + r(3) * 0.5)
    const [dx, dy] = [((e[0] - q[0]) / d) * w, ((e[1] - q[1]) / d) * w]
    const l = long(t) * (1 + r(1) * 0.5)
    // Every second one a little farther out, or they would be one sheet.
    const lift = 1 + (i % 2) * 0.35 + r(2) * 0.3
    const [ou, ov] = [u * lift + dx * r(5) * 1.4, v * lift + dy * r(5) * 1.4]
    const f = (k: number, x: number): V3 => [p[0] + dx * x + ou * k, p[1] + dy * x + ov * k, p[2] - l * k]
    c.sheet(
      [f(-0.06, -0.8), f(0.4, -1), f(0.75, -0.55), f(1, 0.1 + r(4) * 0.6), f(0.7, 0.62), f(0.4, 1), f(-0.06, 0.8)],
      colors[i % colors.length]!,
    )
  }
}

/** A haystack with opinions. */
const coo = (c: Clay) => {
  const [red, dark, light] = ['#90592c', '#673d1f', '#b48249']
  const hair = { what: 'hair', color: light, fine: 120 } as const
  const q = quad(c, {
    hip: 0.17,
    len: 0.34,
    chest: [0.096, 0.118],
    waist: [0.1, 0.112],
    rump: [0.092, 0.108],
    back: [0.01, 0, 0.004],
    coat: red,
    mark: hair,
    all: true,
    leg: [0.052, 0.026],
    limbs: '#824f28',
    socks: '#764823',
    hoof: '#241a14',
    neck: [0.095, 0.03],
    throat: [0.086, 0.062],
    skull: [0.06, 0.05, 0.05],
    snout: [0.052, 0.032, 0.03],
    face: '#935f30',
    nose: '',
    tip: 0.56,
    eye: 0.01,
  })
  c.marked(hair, () => {
    // The coat reaches down to the knees. It was let out twice.
    c.both((s) => {
      fringe(
        c,
        (t) => [-0.2 + t * 0.4, s * (0.092 + 0.008 * Math.sin(t * 3.1)), 0.16 + 0.012 * Math.sin(t * 9)],
        26,
        () => 0.108,
        0.0165,
        [red, dark, red],
        () => [-0.012, s * 0.008],
      )
      fringe(
        c,
        (t) => [-0.19 + t * 0.37, s * 0.1, 0.225 + 0.01 * Math.sin(t * 7)],
        24,
        () => 0.12,
        0.017,
        [red, '#9c6734', red, '#824f28'],
        () => [-0.016, s * 0.014],
      )
      fringe(
        c,
        (t) => [-0.18 + t * 0.36, s * (0.082 + 0.006 * Math.sin(t * 5)), 0.268 + 0.008 * Math.sin(t * 13)],
        20,
        () => 0.1,
        0.018,
        ['#9c6734', red, red],
        () => [-0.02, s * 0.022],
      )
      for (const [i, x, w, o] of [
        [s > 0 ? 1 : 2, 0.17, 0.0576, s > 0 ? 0.25 : 0.75],
        [s > 0 ? 3 : 4, -0.17, 0.0552, s > 0 ? 0 : 0.5],
      ] as const) {
        c.on(i, [x, 0.17, i < 3 ? 0.8 : -1, o], () =>
          fringe(
            c,
            (t) => [x + Math.cos(t * 5.4) * 0.03, s * (w + Math.sin(t * 5.4) * 0.028), 0.086],
            12,
            () => 0.066,
            0.013,
            ['#764823', red, dark],
            (t) => [Math.cos(t * 5.4) * 0.008, s * Math.sin(t * 5.4) * 0.008],
          ),
        )
      }
    })
    fringe(
      c,
      (t) => [0.232, (t - 0.5) * 0.13, 0.19],
      11,
      () => 0.11,
      0.0165,
      [red, dark, red],
    )
    fringe(
      c,
      (t) => [-0.262, (t - 0.5) * 0.13, 0.22],
      10,
      () => 0.13,
      0.018,
      [red, dark, red],
      () => [-0.01, 0],
    )
    q.neck(() => {
      const [a, b] = [c.bones.neck, c.bones.skull]
      c.both((s) =>
        fringe(
          c,
          (t) => [a[0] + (b[0] - a[0]) * t - 0.008, s * 0.056, a[1] + (b[1] - a[1]) * t - 0.02],
          11,
          (t) => 0.12 - t * 0.03,
          0.017,
          [red, '#9c6734', dark],
          () => [0, s * 0.008],
        ),
      )
      fringe(
        c,
        (t) => [a[0] + (b[0] - a[0]) * t - 0.03, 0.012 * Math.sin(t * 20), a[1] + (b[1] - a[1]) * t + 0.074],
        9,
        () => 0.055,
        0.02,
        ['#9c6734', red],
        (t) => [-0.03, 0.05 * Math.sin(t * 20)],
      )
    })
    q.ears(-0.024, 0.048, 0.006, 0.066, 0.024, 1.8, '#824f28')
    q.face(() => {
      // Nobody has seen its eyes. It says they are fine.
      c.ball(...q.at(-0.008, 0, 0.038), 0.08, 0.09, 0.05, light, -0.4)
      const n = c.far ? 3 : 15
      for (let i = 0; i < n; i++) {
        const u = (i / (n - 1) - 0.5) * 2
        const [k, w] = [(i * 0.618) % 1, c.far ? 0.024 : 0.0105]
        const [p, m, e] = [
          q.at(-0.004, u * 0.034, 0.06),
          q.at(0.05 - Math.abs(u) * 0.014, u * 0.046, 0.052 - Math.abs(u) * 0.012),
          q.at(0.07 + k * 0.026 - Math.abs(u) * 0.02, u * 0.05 + (k - 0.5) * 0.012, 0.01 - Math.abs(u) * 0.036),
        ]
        const at = (o: V3, x: number): V3 => [o[0], o[1] + x, o[2]]
        c.sheet([at(p, -w * 0.8), at(m, -w), at(e, 0), at(m, w), at(p, w * 0.8)], ['#9c6734', red, light][i % 3]!)
      }
    })
  })
  c.marked(null, () => {
    q.face(() => {
      c.ball(...q.at(0.106, 0, -0.018), 0.036, 0.062, 0.05, '#c99484').fine(() =>
        c.both((s) => c.ball(...q.at(0.1235, s * 0.0155, -0.012), 0.006, 0.0125, 0.0095, '#6a3a34', 0, 0)),
      )
      // Wide enough that doors are measured in coos.
      c.both((s) =>
        c.horn(
          [
            q.at(-0.022, s * 0.034, 0.03),
            q.at(-0.02, s * 0.094, 0.026),
            q.at(-0.002, s * 0.15, 0.034),
            q.at(0.014, s * 0.186, 0.066),
            q.at(0.004, s * 0.202, 0.112),
          ],
          0.0155,
          0.003,
          (a) => (a > 0.82 ? '#3a2f28' : blend('#d8c8a4', '#efe4c8', a)),
          7,
        ),
      )
    })
  })
  c.marked(hair, () =>
    tail(
      c,
      q.tail,
      [
        [-0.01, 0, 0.018],
        [0.026, -0.03, 0.013],
        [0.032, -0.11, 0.014],
        [0.03, -0.17, 0.026],
        [0.026, -0.225, 0.004],
      ],
      (a) => (a > 0.55 ? light : red),
    ),
  )
  // Lying down it is as high as its skirt allows.
  c.bones.belly = 0.09
}

/** Black face, black knees, white everything else, and somebody's blue paint. */
const blackface = (c: Clay) => {
  const [w, b] = ['#e9e3d4', '#262224']
  const q = quad(c, {
    hip: 0.125,
    len: 0.19,
    chest: [0.068, 0.074],
    waist: [0.074, 0.078],
    rump: [0.072, 0.076],
    coat: '#d9d1c0',
    leg: [0.021, 0.0128],
    limbs: b,
    hoof: '#141113',
    neck: [0.06, 0.044],
    throat: [0.054, 0.036],
    skull: [0.041, 0.028, 0.031],
    snout: [0.042, 0.0185, 0.02],
    face: (a, up, s) => (a > 0.8 || (up > 0.55 && a > 0.35 && Math.abs(s) < 0.5) ? '#efe8dc' : b),
    nose: '#3a3032',
    tip: 0.44,
    eye: 0.17,
    eyes: '#e2c070',
  })
  c.marked({ what: 'wool', color: '#fbf7ec', fine: 62 }, () => {
    const n = c.far ? 7 : 26
    for (let i = 0; i < n; i++) {
      const z = 1 - (1.42 * (i + 0.5)) / n
      const r = Math.sqrt(Math.max(0, 1 - z * z))
      const a = i * 2.4
      c.ball(
        Math.cos(a) * r * 0.118,
        Math.sin(a) * r * 0.062,
        0.155 + z * 0.06,
        0.08,
        0.062,
        0.066,
        i % 4 !== 0 ? '#cfc6b2' : '#c2b8a2',
        0,
        c.far ? 0 : 1,
      )
    }
    // Long wool: it hangs in ropes and drags through the heather.
    c.both((s) => {
      fringe(
        c,
        (t) => [-0.13 + t * 0.26, s * (0.078 + 0.012 * Math.sin(t * 3.1)), 0.14 + 0.01 * Math.sin(t * 11)],
        24,
        () => 0.09,
        0.0125,
        [w, '#d2c8b4', '#dfd7c6'],
        () => [0, s * 0.006],
      )
      fringe(
        c,
        (t) => [-0.125 + t * 0.25, s * (0.086 + 0.01 * Math.sin(t * 3.1)), 0.178 + 0.008 * Math.sin(t * 13)],
        20,
        () => 0.085,
        0.014,
        ['#dfd7c6', w, w],
        () => [0, s * 0.012],
      )
    })
    fringe(
      c,
      (t) => [-0.146, (t - 0.5) * 0.11, 0.15],
      11,
      () => 0.085,
      0.013,
      [w, '#d2c8b4'],
      () => [-0.008, 0],
    )
    fringe(
      c,
      (t) => [0.142, (t - 0.5) * 0.1, 0.16],
      10,
      () => 0.08,
      0.013,
      [w, '#d2c8b4'],
      () => [0.006, 0],
    )
    q.neck(() => {
      const [a, e] = [c.bones.neck, c.bones.skull]
      c.ball((a[0] + e[0]) / 2 - 0.006, 0, (a[1] + e[1]) / 2 - 0.004, 0.1, 0.092, 0.096, w, 0.6)
    })
  })
  // The farmer's mark. It means yours, or this end up.
  c.fine(() => c.ball(-0.085, 0.036, 0.216, 0.05, 0.044, 0.03, '#4a78b0', 0, 1))
  q.ears(-0.02, 0.026, 0.006, 0.042, 0.014, 1.75, b)
  q.face(() =>
    c.both((s) => {
      // Once round and out: a left-hand and a right-hand helix.
      const n = c.far ? 5 : 11
      const way = Array.from({ length: n }, (_, i): V3 => {
        const t = i / (n - 1)
        const a = 1.9 - t * 6
        const r = 0.036 - t * 0.008
        return q.at(-0.02 + Math.cos(a) * r, s * (0.02 + t * 0.052), 0.004 + Math.sin(a) * r)
      })
      c.horn(way, 0.0118, 0.0034, (a) => blend('#a8987a', '#d8caa8', a), 6)
    }),
  )
  tail(
    c,
    q.tail,
    [
      [-0.012, 0, 0.018],
      [0.014, -0.022, 0.018],
      [0.02, -0.074, 0.008],
    ],
    w,
  )
}

/** Paid in biscuits. Works the whole shift on eye contact. */
const collie = (c: Clay) => {
  const [b, w] = ['#1d1b20', '#f4efe6']
  const q = quad(c, {
    hip: 0.13,
    len: 0.17,
    chest: [0.04, 0.052],
    waist: [0.035, 0.041],
    rump: [0.037, 0.045],
    coat: (a, up) => (a > 0.8 || up < -0.62 ? w : b),
    mark: { what: 'hair', color: '#4a454c', fine: 230 },
    leg: [0.0245, 0.0108],
    limbs: b,
    socks: w,
    paw: 0.0155,
    hoof: '#e8e0d4',
    neck: [0.054, 0.05],
    throat: [0.042, 0.032],
    skull: [0.039, 0.0335, 0.0325],
    snout: [0.04, 0.0135, 0.0135],
    face: (_a, up, s) => (Math.abs(s) < 0.24 && up > 0 ? w : b),
    muzzle: w,
    nose: BLACK,
    tip: 0.22,
    eye: 0.19,
    eyes: '#7a4a1c',
    gait: 'trot',
  })
  q.ears(-0.018, 0.024, 0.017, 0.031, 0.0165, 0.75, b, '#6a5a58')
  q.face(() =>
    c.fine(() =>
      c.both((s) => {
        c.loft(
          [
            [...q.at(-0.022, s * 0.034, 0.043), 0.006, 0.011],
            [...q.at(-0.013, s * 0.045, 0.037), 0.005, 0.009],
            [...q.at(-0.004, s * 0.051, 0.025), 0.0012, 0.0012],
          ],
          b,
          5,
        )
        c.ball(...q.at(0.03, s * 0.023, 0.017), 0.009, 0.007, 0.006, '#b8703a', 0, 0)
      }),
    ),
  )
  q.neck(() => {
    const [a, e] = [c.bones.neck, c.bones.skull]
    c.ball((a[0] + e[0]) / 2, 0, (a[1] + e[1]) / 2 - 0.01, 0.086, 0.076, 0.09, w, 0.75)
    fringe(
      c,
      (t) => [a[0] + 0.036 + Math.sin(t * 3.1) * 0.012, (t - 0.5) * 0.06, a[1] - 0.008],
      12,
      () => 0.07,
      0.0085,
      [w, '#e4dccf'],
    )
  })
  c.fine(() =>
    c.both((s) => {
      fringe(
        c,
        (t) => [-0.05 + t * 0.09, s * 0.03, 0.115],
        13,
        () => 0.034,
        0.0085,
        [b, '#2c292f'],
      )
      for (const i of [3, 4] as const) {
        if ((i === 3) === s > 0) {
          c.on(i, [-0.085, 0.13, -1, i === 3 ? 0.5 : 0], () =>
            fringe(
              c,
              (t) => [-0.106, s * 0.024, 0.14 - t * 0.04],
              3,
              () => 0.045,
              0.0095,
              [b, '#2c292f'],
              () => [-0.008, 0.004],
            ),
          )
        }
      }
    }),
  )
  tail(
    c,
    q.tail,
    [
      [-0.006, 0, 0.012],
      [0.032, -0.036, 0.02],
      [0.064, -0.074, 0.026],
      [0.1, -0.088, 0.022],
      [0.128, -0.078, 0.004],
    ],
    (a) => (a > 0.72 ? w : b),
    8,
  )
}

/** `royal`: twelve points, which is a rank and not a compliment. */
const reddeer = (c: Clay, royal: boolean) => {
  const [coat, dark] = royal ? ['#6c4a34', '#3f2a1e'] : ['#7c5a42', '#5a3f2d']
  const q = quad(c, {
    hip: 0.25,
    len: 0.29,
    chest: [0.066, 0.09],
    waist: [0.06, 0.074],
    rump: [0.06, 0.078],
    back: [0.008, 0, 0],
    coat: (a, up) => (a < 0.14 ? '#dcb98a' : blend('#b08a68', blend(coat, dark, (a - 0.72) * 3), (up + 0.72) * 3)),
    mark: { what: 'hair', color: royal ? '#8a6648' : '#957054', fine: 200 },
    leg: [0.038, 0.0135],
    limbs: '#64452f',
    socks: '#5c4636',
    hoof: '#17110e',
    neck: [0.092, 0.126],
    throat: [royal ? 0.07 : 0.05, 0.037],
    skull: [0.05, 0.0325, 0.0365],
    snout: [0.064, 0.0175, 0.0195],
    face: '#6e4c36',
    muzzle: '#50382a',
    nose: BLACK,
    tip: 0.42,
    eye: 0.17,
  })
  q.ears(-0.026, 0.028, 0.02, 0.066, 0.021, 1.12, '#66462f', '#d2bba4')
  if (royal) {
    c.marked({ what: 'hair', color: '#6e5038', fine: 150 }, () =>
      q.neck(() => {
        const [a, b] = [c.bones.neck, c.bones.skull]
        const at = (t: number, d: number): V3 => [
          a[0] + (b[0] - a[0]) * t + d * 0.8,
          0,
          a[1] + (b[1] - a[1]) * t - d * 0.6,
        ]
        c.loft(
          [
            [...at(-0.2, 0.012), 0.052, 0.066],
            [...at(0.15, 0.022), 0.062, 0.07],
            [...at(0.55, 0.018), 0.052, 0.058],
            [...at(0.95, 0.002), 0.036, 0.04],
          ],
          dark,
          10,
        )
        c.both((s) =>
          fringe(
            c,
            (t) => {
              const p = at(t * 0.95 - 0.15, 0.058 - t * 0.02)
              return [p[0], s * (0.012 + 0.018 * ((t * 7) % 1)), p[2] + 0.012]
            },
            14,
            (t) => 0.08 - t * 0.03,
            0.0125,
            [dark, '#503626', '#34221a'],
            () => [0.004, 0],
          ),
        )
      }),
    )
    q.face(() =>
      c.both((s) => {
        // Brow, bay, tray, and three on top: the crown.
        const way: Array<V3> = [
          q.at(-0.008, s * 0.016, 0.03),
          q.at(-0.036, s * 0.056, 0.082),
          q.at(-0.068, s * 0.106, 0.142),
          q.at(-0.084, s * 0.134, 0.206),
          q.at(-0.082, s * 0.134, 0.258),
        ]
        c.horn(way, 0.0122, 0.0062, '#8a6a4a', 7)
        const on = (k: number, t: number): V3 => {
          const [a, b] = [way[k]!, way[k + 1]!]
          return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
        }
        for (const [from, l, y, h] of [
          [on(0, 0.2), 0.062, 0.052, 0.064],
          [on(0, 0.7), 0.038, 0.09, 0.106],
          [on(2, 0.1), 0.0, 0.158, 0.174],
          [way[4]!, -0.052, 0.126, 0.326],
          [way[4]!, -0.09, 0.176, 0.316],
          [way[4]!, -0.128, 0.118, 0.31],
        ] as const) {
          const to = q.at(l, s * y, h)
          c.horn(
            [
              from,
              [(from[0] + to[0]) / 2 + 0.004, (from[1] + to[1]) / 2 + s * 0.006, (from[2] + to[2]) / 2 - 0.008],
              to,
            ],
            0.0086,
            0.0018,
            (k) => (k > 0.55 ? '#efe0c0' : '#8a6a4a'),
            5,
          )
        }
        c.ball(...q.at(-0.008, s * 0.016, 0.03), 0.03, 0.03, 0.02, '#74583c', -0.4, 0)
      }),
    )
  }
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.013],
      [0.02, -0.012, 0.0145],
      [0.032, -0.044, 0.005],
    ],
    '#c89a68',
  )
}

/** Mostly mane. The horse is in there somewhere. */
const pony = (c: Clay) => {
  const [coat, mane] = ['#5c4434', '#2a201a']
  const q = quad(c, {
    hip: 0.165,
    len: 0.25,
    chest: [0.076, 0.092],
    waist: [0.082, 0.094],
    rump: [0.08, 0.092],
    coat,
    mark: { what: 'hair', color: '#785c46', fine: 220 },
    all: true,
    leg: [0.043, 0.0205],
    limbs: '#503a2b',
    socks: '#3a271c',
    hoof: '#17120f',
    neck: [0.085, 0.092],
    throat: [0.066, 0.046],
    skull: [0.05, 0.036, 0.041],
    snout: [0.054, 0.0235, 0.025],
    face: '#584233',
    muzzle: '#4a342a',
    nose: '',
    tip: 0.62,
    eye: 0.16,
  })
  c.marked(null, () => q.ears(-0.026, 0.02, 0.032, 0.034, 0.013, 0.28, '#5a3c2a', '#3a271c'))
  c.marked({ what: 'hair', color: '#5c463a', fine: 150 }, () => {
    q.neck(() => {
      const [a, b] = [c.bones.neck, c.bones.skull]
      const top = (t: number): V3 => [
        a[0] + (b[0] - a[0]) * t - 0.056 + t * 0.026,
        0,
        a[1] + (b[1] - a[1]) * t + 0.034 + t * 0.008,
      ]
      c.loft(
        [-0.05, 0.25, 0.5, 0.75, 1].map((t): [number, number, number, number, number] => [...top(t), 0.022, 0.034]),
        mane,
        8,
      )
      c.both((s) =>
        fringe(
          c,
          (t) => {
            const p = top(t)
            return [p[0] + 0.004, s * 0.014, p[2] + 0.014]
          },
          16,
          (t) => 0.145 - t * 0.03,
          0.0165,
          [mane, '#3d2c22', '#241a14'],
          () => [0.026, s * 0.056],
        ),
      )
    })
    q.face(() => {
      const n = c.far ? 2 : 7
      for (let i = 0; i < n; i++) {
        const u = (i / (n - 1) - 0.5) * 2
        const [p, m, e] = [
          q.at(-0.03, u * 0.016, 0.044),
          q.at(0.022, u * 0.03, 0.044),
          q.at(0.05 + (i % 2) * 0.014, u * 0.036, 0.008),
        ]
        c.loft(
          [
            [...p, 0.012, 0.01],
            [...m, 0.0145, 0.008],
            [...e, 0.0012, 0.0012],
          ],
          [mane, '#3d2c22'][i % 2]!,
          5,
        )
      }
    })
    // Feathers at the heels: it is from here and would like that noted.
    c.fine(() =>
      c.both((s) => {
        for (const [i, x, w, o] of [
          [s > 0 ? 1 : 2, 0.125, 0.0456, s > 0 ? 0.25 : 0.75],
          [s > 0 ? 3 : 4, -0.125, 0.048, s > 0 ? 0 : 0.5],
        ] as const) {
          c.on(i, [x, 0.165, i < 3 ? 0.8 : -1, o], () =>
            fringe(
              c,
              (t) => [x + Math.cos(t * 5.4) * 0.016, s * w + Math.sin(t * 5.4) * 0.016, 0.046],
              10,
              () => 0.038,
              0.009,
              [mane, '#4a3527'],
              (t) => [Math.cos(t * 5.4) * 0.01, Math.sin(t * 5.4) * 0.01],
            ),
          )
        }
      }),
    )
    tail(
      c,
      q.tail,
      [
        [-0.012, 0.004, 0.018],
        [0.03, -0.008, 0.026],
        [0.056, -0.08, 0.034],
        [0.052, -0.17, 0.03],
        [0.044, -0.212, 0.004],
      ],
      mane,
      8,
    )
    fringe(
      c,
      (t) => [q.tail[0] - 0.045 - 0.012 * Math.sin(t * 9), (t - 0.5) * 0.05, q.tail[1] - 0.03],
      11,
      () => 0.15,
      0.014,
      [mane, '#3d2c22'],
      () => [-0.012, 0],
    )
  })
}

/** In the water, head up, the rest of it follows. */
const lochotter = (c: Clay) => {
  const [fur, pale] = ['#5a4130', '#cbb595']
  c.marked({ what: 'hair', color: '#7d5d45', fine: 240 }, () => {
    wave(
      c,
      0.02,
      0.32,
      0.02,
      () => {
        c.loft(
          [
            [0.12, 0, 0.012, 0.032, 0.032],
            [0.07, 0, 0.004, 0.041, 0.039],
            [-0.02, 0, 0, 0.045, 0.041],
            [-0.1, 0, 0.001, 0.04, 0.036],
            [-0.16, 0, 0.001, 0.026, 0.022],
            [-0.24, 0, 0.001, 0.016, 0.012],
            [-0.34, 0, 0.002, 0.005, 0.004],
          ],
          under(fur, pale, -0.5),
          11,
        )
      },
      true,
    )
    for (const [i, x, y, o] of [
      [1, 0.075, 0.034, 0],
      [2, 0.075, 0.034, 0.5],
      [3, -0.11, 0.032, 0.5],
      [4, -0.11, 0.032, 0],
    ] as const) {
      c.on(i, [x, -0.006, 0.3, o], () => {
        const s = i % 2 !== 0 ? 1 : -1
        c.loft(
          [
            [x, s * y, 0, 0.015, 0.018],
            [x - 0.012, s * (y + 0.02), -0.022, 0.011, 0.014],
            [x - 0.03, s * (y + 0.026), -0.034, 0.019, 0.006],
            [x - 0.046, s * (y + 0.027), -0.036, 0.013, 0.003],
          ],
          '#46321f',
          6,
        )
      })
    }
    c.on(FACE, [0.1, 0.012, 0.135, 0.03], () => {
      c.loft(
        [
          [0.09, 0, 0.008, 0.032, 0.032],
          [0.125, 0, 0.022, 0.03, 0.03],
          [0.148, 0, 0.032, 0.033, 0.0285],
          [0.176, 0, 0.032, 0.0305, 0.0245],
          [0.197, 0, 0.0275, 0.022, 0.0165],
          [0.207, 0, 0.0265, 0.011, 0.009],
        ],
        under('#5f4634', pale, -0.25),
        11,
      )
    })
  })
  c.on(FACE, [0.1, 0.012, 0.135, 0.03], () => {
    c.ball(0.206, 0, 0.0335, 0.012, 0.018, 0.0105, '#17110f', 0, 1)
    c.both((s) => {
      c.ball(0.183, s * 0.0195, 0.0475, 0.0095, 0.0085, 0.0095, BLACK, 0, 1).ball(
        0.147,
        s * 0.0315,
        0.0435,
        0.013,
        0.007,
        0.014,
        '#46321f',
        0,
        1,
      )
      c.fine(() => {
        for (let i = 0; i < 4; i++) {
          c.rod(
            [0.199, s * 0.013, 0.0265 - i * 0.003],
            [0.194 - i * 0.004, s * (0.046 - i * 0.003), 0.024 - i * 0.007],
            0.001,
            0.0005,
            '#efe6d2',
            3,
          )
        }
      })
    })
  })
  c.bones = { fore: 0.075, hind: -0.11, hip: 0, neck: [0.1, 0.012], skull: [0.135, 0.03], nose: [0.21, 0.03], belly: 0 }
}

/** Formal wear, and a face that has been painted by somebody with a new set of paints. */
const puffin = (c: Clay) => {
  const b = bird(c, {
    hip: 0.03,
    body: [0.066, 0.036, 0.038],
    up: 1.12,
    coat: (_a, up, s) => (up < -0.05 || (up < 0.2 && Math.abs(s) < 0.8) ? '#fbf8f0' : '#17161a'),
    leg: [0.0062, '#ee6a1e'],
    neck: [0.006, 0.034],
    throat: [0.034, 0.03],
    collar: '#17161a',
    skull: 0.026,
    face: '#17161a',
    beak: [0.001, 0.001, '#17161a'],
    wing: [0.15, 0.056, 0.03, '#1b1a1f', '#17161a', '#121115'],
    tail: [0.024, 0.018, '#17161a'],
    eyes: BLACK,
  })
  b.head(() => {
    c.both((s) => {
      c.ball(b.hx + 0.012, s * 0.0135, b.hz + 0.002, 0.034, 0.02, 0.038, '#f6f2e8', 0, 2)
      c.ball(b.hx + 0.0205, s * 0.0212, b.hz + 0.0095, 0.0068, 0.0045, 0.0084, '#c8342a', 0, 1).ball(
        b.hx + 0.021,
        s * 0.0226,
        b.hz + 0.0095,
        0.0052,
        0.0034,
        0.0062,
        BLACK,
        0,
        0,
      )
      c.fine(() =>
        c
          .sheet(
            [
              [b.hx + 0.016, s * 0.0222, b.hz + 0.014],
              [b.hx + 0.026, s * 0.021, b.hz + 0.014],
              [b.hx + 0.021, s * 0.0215, b.hz + 0.0225],
            ],
            '#4a5668',
          )
          .rod(
            [b.hx + 0.004, s * 0.0232, b.hz + 0.006],
            [b.hx - 0.012, s * 0.0216, b.hz - 0.002],
            0.002,
            0.0012,
            '#8d99a8',
            4,
          ),
      )
    })
    // Slate, yellow, orange, yellow, red. The order is on the print.
    const [x, z] = [b.hx + 0.025, b.hz - 0.001]
    c.loft(
      [
        [x, 0, z, 0.0105, 0.0195],
        [x + 0.009, 0, z + 0.0005, 0.0092, 0.0205],
        [x + 0.0095, 0, z + 0.0005, 0.0094, 0.0207],
        [x + 0.0125, 0, z, 0.0088, 0.0198],
        [x + 0.013, 0, z, 0.0086, 0.0196],
        [x + 0.0225, 0, z - 0.003, 0.0066, 0.0155],
        [x + 0.023, 0, z - 0.003, 0.0065, 0.0153],
        [x + 0.0345, 0, z - 0.009, 0.0034, 0.0075],
        [x + 0.039, 0, z - 0.0125, 0.001, 0.0022],
      ],
      (a) => (a < 0.2 ? '#5a6a80' : a < 0.42 ? '#f2cc4a' : a < 0.7 ? '#ee7a22' : '#e0401c'),
      9,
    )
    c.fine(() => c.both((s) => c.ball(b.hx + 0.027, s * 0.0118, b.hz - 0.0135, 0.0085, 0.005, 0.0085, '#f2b83a', 0, 1)))
  })
}

/** Round, hairy, and one inch lower on the left. */
const haggis = (c: Clay) => {
  const [hip, drop] = [0.054, 0.0125]
  const [fur, dark, light] = ['#655039', '#433225', '#98785a']
  c.marked({ what: 'hair', color: light, fine: 150 }, () => {
    c.loft(
      [
        [-0.098, 0, 0.082, 0.022, 0.024],
        [-0.078, 0, 0.088, 0.05, 0.05],
        [-0.03, 0, 0.093, 0.066, 0.064],
        [0.025, 0, 0.092, 0.063, 0.061],
        [0.068, 0, 0.087, 0.045, 0.044],
        [0.09, 0, 0.083, 0.024, 0.024],
      ],
      fur,
      13,
    )
    // All of it hair. What is under it is a family recipe.
    for (let k = 0; k < (c.far ? 2 : 5); k++) {
      c.both((s) =>
        fringe(
          c,
          (t) => [
            -0.088 + t * 0.156,
            s * (0.03 + k * 0.0095) * (1 - 0.35 * Math.abs(t - 0.45)),
            0.15 - k * 0.018 - Math.abs(t - 0.45) * 0.03,
          ],
          17,
          () => 0.062,
          0.0105,
          [fur, '#735a42', fur, '#53402f'],
          () => [-0.014, s * (0.026 - k * 0.003)],
        ),
      )
    }
    fringe(
      c,
      (t) => [-0.09, (t - 0.5) * 0.07, 0.112],
      13,
      () => 0.065,
      0.0105,
      [fur, dark, '#735a42'],
      (t) => [-0.03, (t - 0.5) * 0.03],
    )
  })
  // Left legs short, right legs long: level on any hill, as long as it goes round the right way.
  for (const [i, x, s, o] of [
    [1, 0.046, 1, 0],
    [2, 0.046, -1, 0.5],
    [3, -0.046, 1, 0.5],
    [4, -0.046, -1, 0],
  ] as const) {
    const foot = s * drop
    c.on(i, [x, hip, i < 3 ? 0.5 : -0.5, o], () => {
      c.loft(
        [
          [x, s * 0.03, hip + 0.012, 0.017, 0.019],
          [x, s * 0.037, (hip + foot) * 0.5, 0.0115, 0.0125],
          [x, s * 0.038, foot + 0.007, 0.0095, 0.0105],
        ],
        dark,
        7,
      ).ball(x + 0.008, s * 0.038, foot + 0.0055, 0.031, 0.022, 0.0125, '#33221a', 0, 1)
      c.marked({ what: 'hair', color: light, fine: 150 }, () =>
        fringe(
          c,
          (t) => [
            x - 0.006 + Math.cos(t * 5.5) * 0.015,
            s * 0.036 + Math.sin(t * 5.5) * 0.015,
            (hip + foot) * 0.5 + 0.022,
          ],
          8,
          () => 0.032,
          0.0095,
          [fur, dark],
          (t) => [Math.cos(t * 5.5) * 0.006, Math.sin(t * 5.5) * 0.006],
        ),
      )
    })
  }
  c.on(FACE, [0.062, 0.086, 0.084, 0.086], () => {
    c.marked({ what: 'hair', color: light, fine: 170 }, () => c.ball(0.086, 0, 0.09, 0.062, 0.064, 0.058, fur, 0, 2))
    c.loft(
      [
        [0.1, 0, 0.083, 0.02, 0.018],
        [0.124, 0, 0.079, 0.013, 0.0125],
        [0.138, 0, 0.079, 0.0085, 0.0085],
      ],
      '#b08a64',
      8,
    ).ball(0.14, 0, 0.083, 0.0125, 0.0165, 0.0115, '#1c1414', 0, 1)
    c.both((s) => {
      c.ball(0.107, s * 0.0195, 0.098, 0.0115, 0.0095, 0.0115, BLACK, 0, 1).fine(() =>
        c.ball(0.1115, s * 0.0205, 0.1015, 0.0034, 0.0032, 0.0034, '#ffffff', 0, 0),
      )
      c.ball(0.076, s * 0.027, 0.116, 0.012, 0.017, 0.02, dark, 0, 1)
    })
    c.marked({ what: 'hair', color: '#b89468', fine: 170 }, () => {
      for (let i = 0; i < (c.far ? 2 : 7); i++) {
        const u = (i / 6 - 0.5) * 2
        c.loft(
          [
            [0.084, u * 0.012, 0.116, 0.008, 0.007],
            [0.104, u * 0.021, 0.122 - Math.abs(u) * 0.004, 0.009, 0.006],
            [0.117, u * 0.026, 0.104 - Math.abs(u) * 0.006, 0.001, 0.001],
          ],
          [light, fur][i % 2]!,
          5,
        )
      }
    })
  })
  c.bones = {
    fore: 0.046,
    hind: -0.046,
    hip,
    neck: [0.062, 0.086],
    skull: [0.084, 0.086],
    nose: [0.145, 0.08],
    belly: 0.034,
  }
}
/** How much steeper than flat its legs are made for. */
export const TILT = Math.atan(0.0125 / 0.038)

/** They come with the sheep. */
export const SHEEPDOG: Kind = {
  id: 'sheepdog',
  biome: 'highland',
  home: 'open',
  shape: collie,
  coats: ['#ffffff', '#ffffff', '#ffd8b8'],
  many: [1, 1],
  walk: 0.34,
  run: 1.7,
  stride: 0.29,
  room: 9,
  likes: { lie: 5, look: 4, sit: 4 },
  habit: 'herd',
  hardy: true,
  card: {
    icon: 'dog',
    tone: 'orange',
    name: 'A sheepdog',
    sub: 'Cell controller',
    lines: [
      'Six loose parts, no fixture, one operator. Zero scrap.',
      'I do not chase. I offset.',
      'Come by means clockwise. It is just G02 with a whistle.',
      'That one at the back is always out of position. I have a file on him.',
    ],
  },
}

export const HIGHLAND: Array<Kind> = [
  {
    id: 'coo',
    biome: 'highland',
    home: 'open',
    shape: coo,
    coats: ['#ffffff', '#ffffff', '#ffe0a8', '#5a4a48', '#e8c8b8'],
    many: [2, 3],
    young: 1,
    walk: 0.12,
    run: 0.5,
    stride: 0.32,
    room: 6,
    likes: { eat: 7, lie: 4, stand: 4, look: 1 },
    trips: [45, 95],
    hardy: true,
    card: {
      icon: 'cow',
      tone: 'orange',
      name: 'A Highland coo',
      sub: 'Needs a deburr. Will not get one',
      lines: [
        'I can see perfectly well. I can see hair.',
        'Horn to horn: 5 feet. Go/no-go gauge for every gate in the glen.',
        'The fringe is a chip guard.',
      ],
    },
  },
  {
    id: 'blackface',
    biome: 'highland',
    home: 'open',
    shape: blackface,
    coats: ['#ffffff', '#f4ece0'],
    many: [4, 5],
    young: 1,
    walk: 0.17,
    run: 0.95,
    stride: 0.22,
    room: 7,
    apart: 1.15,
    likes: { eat: 8, lie: 3, stand: 2, look: 2 },
    shy: 1.4,
    trips: [26, 60],
    habit: 'flock',
    pal: 'sheepdog',
    hardy: true,
    card: {
      icon: 'paw-print',
      tone: 'white',
      name: 'A blackface sheep',
      sub: 'Steel wool, unhardened',
      lines: [
        'We are standing in the road because it is warm. Also because you are in a hurry.',
        'My horns are a left-hand and a right-hand helix. Matched set.',
        'Baa code: scanned.',
      ],
    },
  },
  {
    id: 'reddeer',
    biome: 'highland',
    home: 'open',
    shape: (c) => reddeer(c, false),
    first: (c) => reddeer(c, true),
    coats: ['#ffffff', '#f0dccc', '#e4d0c0'],
    many: [3, 4],
    walk: 0.21,
    run: 1.65,
    stride: 0.42,
    room: 9,
    likes: { eat: 5, look: 5, lie: 3, stand: 3, call: 1 },
    shy: 3,
    trips: [30, 75],
    hardy: true,
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'A red deer',
      sub: 'Monarch of the Glen, rev C',
      lines: [
        'Twelve points. All of them in tolerance. I asked.',
        'I roar in October. The rest of the year I send emails.',
        'They painted me once. Oil, not powder coat.',
      ],
    },
  },
  {
    id: 'pony',
    biome: 'highland',
    home: 'open',
    shape: pony,
    coats: ['#ffffff', '#e8d8d0', '#ffd0a0', '#c8c0bc', '#6a605c'],
    many: [2, 3],
    walk: 0.16,
    run: 1.1,
    stride: 0.29,
    room: 7,
    likes: { eat: 6, stand: 5, look: 2, lie: 1, play: 1 },
    trips: [35, 80],
    hardy: true,
    card: {
      icon: 'horse',
      tone: 'orange',
      name: 'A shaggy pony',
      sub: 'Half scale. Full attitude',
      lines: [
        '0.5 horsepower, at 3 times the torque.',
        'I stand with my back to the wind. It is called part orientation.',
        'Do not call me a small horse. The horse is a large pony.',
      ],
    },
  },
  {
    id: 'lochotter',
    biome: 'highland',
    home: 'water',
    shape: lochotter,
    many: [1, 2],
    walk: 0.26,
    run: 0.8,
    stride: 0.4,
    how: 'swim',
    room: 7,
    apart: 1.6,
    likes: { look: 4, stand: 2, hide: 5, play: 2 },
    shy: 0.8,
    trips: [8, 20],
    habit: 'dive',
    hardy: true,
    card: {
      icon: 'paw-print',
      tone: 'sky',
      name: 'A loch otter',
      sub: 'Through-hole specialist',
      lines: [
        'Enters here, exits there. No witness marks.',
        'I run submerged for 30 seconds. Then I need air. Coolant is not air.',
        'No, I have not seen a monster. Yes, I have seen Kevin.',
      ],
    },
  },
  {
    id: 'puffin',
    biome: 'highland',
    also: ['coast'],
    home: 'shore',
    shape: puffin,
    many: [3, 5],
    walk: 0.11,
    run: 1.7,
    stride: 0.09,
    how: 'fly',
    wades: false,
    dry: true,
    room: 6,
    apart: 1.7,
    likes: { stand: 5, look: 5, wash: 2, call: 1, sit: 1 },
    shy: 1.3,
    trips: [18, 45],
    steep: true,
    hardy: true,
    card: {
      icon: 'bird',
      tone: 'steel',
      name: 'A puffin',
      sub: 'Color-coded insert',
      lines: [
        'Slate, yellow, orange. The coating sequence is in the manual.',
        'I beat my wings 400 times a minute and get about this far.',
        'Eight fish across, side by side. That is a gang tool.',
      ],
    },
  },
  {
    id: 'haggis',
    biome: 'highland',
    home: 'hill',
    shape: haggis,
    coats: ['#ffffff', '#ffd8a8', '#d8c8c0'],
    many: [2, 3],
    walk: 0.2,
    run: 0.7,
    stride: 0.11,
    room: 6,
    apart: 3.5,
    likes: { eat: 5, look: 3, stand: 2, tall: 0.4 },
    shy: 1.4,
    trips: [7, 18],
    habit: 'round',
    hardy: true,
    card: {
      icon: 'circle',
      tone: 'orange',
      name: 'A wild haggis',
      sub: 'Climb milling only',
      lines: [
        'Left legs shorter than the right. Built for a constant draft angle.',
        'I only go round the hill one way. Conventional is the other species. We do not speak.',
        'On the flat I fall over. Kindly do not face mill my hill.',
        'Yes, I am real. Ask the bear that is not Bigfoot.',
      ],
    },
  },
]
