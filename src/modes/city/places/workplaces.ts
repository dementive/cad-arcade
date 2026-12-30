/** Buildings for work, worship and storage: offices, churches, warehouses, factories and building sites, and the landmark buildings on the postcards. */
import type { Rng } from '../streets/grid'
import { BLOCKS, GREENS, type Kit, type Style, lamp, METAL, PLANKS, RIBS, SLATES, SMOOTH } from '../render/kit'
import { type Tower, type Built, face, helipad, mast, TRIM, LEAVES, TOWERS, NEON, ROOF, roofJunk } from './houses'

/** The ones on the postcards. */
const special = (
  k: Kit,
  w: number,
  d: number,
  h: number,
  rng: Rng,
  shape: number,
  { color, stone, trim, glass, share }: Tower,
): Built => {
  const r = Math.min(w, d)
  const base = (hh: number, c = '#4b545b') => {
    k.put('house', 0, 0, 0, w, d, hh, c, face(1, 4, hh, 0.4, 0.95))
    k.put('box', 0, 0, hh, w * 1.02, d * 1.02, 0.05, trim, SMOOTH)
    k.put('box', 0, -d / 2 - 0.12, hh * 0.8, Math.min(0.9, w * 0.5), 0.26, 0.03, '#3b4147', METAL)
  }
  if (shape === 0) {
    // Turns as it goes up.
    base(0.5)
    const n = Math.max(4, Math.round((h - 0.55) / 0.66))
    const each = (h - 0.55) / n
    for (let i = 0; i < n; i++) {
      const a = i * 0.1
      k.put('house', 0, 0, 0.55 + i * each, r * 0.72, r * 0.72, each - 0.05, color, glass, a).put(
        'box',
        0,
        0,
        0.55 + (i + 1) * each - 0.05,
        r * 0.79,
        r * 0.79,
        0.05,
        trim,
        SMOOTH,
        a,
      )
    }
    k.put('box', 0, 0, h, r * 0.4, r * 0.4, 0.3, '#8a9399', RIBS, n * 0.1)
  } else if (shape === 1) {
    // Glass in a net of steel.
    base(0.5)
    const [z0, a, b] = [0.55, w * 0.42, d * 0.42]
    k.put('house', 0, 0, z0, a * 2, b * 2, h - z0, color, glass)
    const n = Math.max(2, Math.round((h - z0) / (a * 1.7)))
    const s = (h - z0) / n
    for (let i = 0; i < n; i++) {
      for (const q of [-1, 1]) {
        for (const t of [-1, 1]) {
          const [z, y] = [z0 + i * s, z0 + (i + 1) * s]
          k.bar('box', [-a * q, t * (b + 0.03), z], [a * q, t * (b + 0.03), y], 0.055, trim, SMOOTH).bar(
            'box',
            [t * (a + 0.03), -b * q, z],
            [t * (a + 0.03), b * q, y],
            0.055,
            trim,
            SMOOTH,
          )
        }
      }
    }
    for (let i = 0; i <= n; i++) {
      k.put('box', 0, 0, z0 + i * s - 0.02, a * 2 + 0.1, b * 2 + 0.1, 0.05, trim, SMOOTH)
    }
    helipad(k, h + 0.02, r * 0.6)
  } else if (shape === 2) {
    // Two of them, holding hands.
    base(0.6, stone)
    for (const s of [-1, 1]) {
      const hh = s > 0 ? h : h * 0.93
      k.put('drum', s * w * 0.27, 0, 0.65, w * 0.42, w * 0.42, hh - 0.65, color, [-41, 0.44, 0.3, share])
      for (const t of [0.4, 0.7, 1]) {
        k.put('tube', s * w * 0.27, 0, 0.65 + (hh - 0.65) * t - 0.03, w * 0.45, w * 0.45, 0.05, trim, SMOOTH)
      }
      k.put('dome', s * w * 0.27, 0, hh + 0.02, w * 0.38, w * 0.38, w * 0.3, trim, [0, 0, 0.4, 0.4])
      mast(k, s * w * 0.27, 0, hh + w * 0.28, 0.8)
    }
    k.put('house', 0, 0, h * 0.56, w * 0.24, d * 0.18, 0.36, '#cfd6d4', face(1, 4, 0.36, 0.2, 0.9)).put(
      'box',
      0,
      0,
      h * 0.56 + 0.36,
      w * 0.26,
      d * 0.2,
      0.04,
      trim,
    )
  } else if (shape === 3) {
    // Brick and brass, with a crown of shrinking arches.
    const brick = stone
    let [z, a] = [0, 1]
    for (const [t, g] of [
      [0.36, 0.84],
      [0.3, 0.8],
      [0.16, 0.78],
    ] as const) {
      k.put('house', 0, 0, z, w * a, d * a, h * t, brick, face(3, 2, 0.88, 0.26, share))
      for (let i = 0; i < 5; i++) {
        for (const s of [-1, 1]) {
          k.put(
            'box',
            (i / 4 - 0.5) * w * a * 0.94,
            s * (d * a * 0.5 + 0.02),
            z,
            0.05,
            0.05,
            h * t + 0.12,
            trim,
            SMOOTH,
          ).put(
            'box',
            s * (w * a * 0.5 + 0.02),
            (i / 4 - 0.5) * d * a * 0.94,
            z,
            0.05,
            0.05,
            h * t + 0.12,
            trim,
            SMOOTH,
          )
        }
      }
      z += h * t
      a *= g
    }
    const steel: Style = [0, 0, 0.3, 0.75]
    for (let i = 0; i < 5; i++) {
      k.put('dome', 0, 0, z, r * a, r * a, h * 0.075, '#b4b0a0', steel)
      for (let q = 0; q < 4; q++) {
        k.put(
          'box',
          Math.cos(q * 1.57) * r * a * 0.36,
          Math.sin(q * 1.57) * r * a * 0.36,
          z + h * 0.02,
          0.08,
          0.08,
          h * 0.03,
          '#ffd890',
          lamp(3.5, 0.02),
        )
      }
      z += h * 0.034
      a *= 0.8
    }
    k.put('spire', 0, 0, z, r * a * 0.9, r * a * 0.9, h * 0.16, '#b4b0a0', steel)
    k.put('box', 0, -d / 2 - 0.1, 0, w * 0.4, 0.22, 0.6, trim, SMOOTH)
  } else if (shape === 4) {
    // Terraces, all planted.
    const n = Math.max(4, Math.min(9, Math.round(h / 1.1)))
    for (let i = 0; i < n; i++) {
      const [z, s, hh] = [(h * i) / n, 1 - (i / n) * 0.62, h / n]
      const [x, y] = [(w * (1 - s)) / 2 - w * (1 - s) * ((i % 3) / 2), d * (1 - s) * 0.4]
      k.put('house', x, y, z, w * s, d * s, hh - 0.04, '#d3cec2', face(2, 4, 0.42, 0.4, share)).put(
        'box',
        x,
        y,
        z + hh - 0.05,
        w * s + 0.08,
        d * s + 0.08,
        0.05,
        TRIM,
        SMOOTH,
      )
      if (i < n - 1) {
        for (let q = 0; q < 5; q++) {
          k.put(
            'leaf',
            x + (q / 4 - 0.5) * w * s * 0.92,
            y - (d * s) / 2 + 0.05,
            z + hh - 0.02,
            0.26,
            0.2,
            rng.range(0.16, 0.36),
            rng.pick(LEAVES),
          )
        }
      }
    }
    k.put('oak', 0, d * 0.2, h - 0.02, 0.5, 0.5, 0.5, rng.pick(LEAVES))
  } else if (shape === 5) {
    // A slab with a round top and a stripe of light down the edge.
    base(0.55, stone)
    k.put('house', 0, 0, 0.6, w * 0.84, d * 0.5, h - 0.6, color, glass)
    k.put('vault', 0, 0, h - 0.02, w * 0.84, d * 0.5, d * 0.36, '#8fa3ab', [0, 0, 0.2, 0.4])
    for (const s of [-1, 1]) {
      k.put('box', s * (w * 0.42 + 0.04), 0, 0.6, 0.09, d * 0.54, h - 0.5, trim, SMOOTH).put(
        'box',
        s * (w * 0.42 + 0.04),
        -d * 0.28,
        0.8,
        0.05,
        0.02,
        h - 0.9,
        '#ffe6b8',
        lamp(1.6, 0.02),
      )
    }
    k.put('box', 0, d * 0.36, 0.6, w * 0.5, d * 0.24, (h - 0.6) * 0.7, stone, SMOOTH)
  } else {
    // Dark steel, leaning in as it climbs, crossed by great braces.
    const dark = '#33393d'
    const n = Math.max(3, Math.round(h / 2.6))
    let z = 0
    for (let i = 0; i < n; i++) {
      const [a, b, hh] = [w * (1 - (i / n) * 0.34) * 0.5, d * (1 - (i / n) * 0.34) * 0.5, h / n]
      k.put('house', 0, 0, z, a * 2, b * 2, hh, '#4a4f50', face(1, 5, 0.44, 0.3, share))
      for (const t of [-1, 1]) {
        for (const q of [-1, 1]) {
          k.bar('box', [-a * q, t * (b + 0.02), z], [a * q, t * (b + 0.02), z + hh], 0.07, dark, SMOOTH)
            .bar('box', [t * (a + 0.02), -b * q, z], [t * (a + 0.02), b * q, z + hh], 0.07, dark, SMOOTH)
            .put('box', t * a, q * b, z, 0.1, 0.1, hh, dark, SMOOTH)
        }
      }
      z += hh
      k.put('box', 0, 0, z - 0.05, a * 2 + 0.06, b * 2 + 0.06, 0.08, dark, SMOOTH)
    }
    for (const s of [-1, 1]) {
      k.put('box', s * w * 0.14, 0, h, 0.1, 0.1, 0.4, '#d8d6cf')
        .put('cyl', s * w * 0.14, 0, h + 0.4, 0.04, 0.04, 1.7, s > 0 ? '#d8d6cf' : '#b8504a')
        .put('ball', s * w * 0.14, 0, h + 2.1, 0.07, 0.07, 0.07, '#ff3b30', lamp(9, 0.2))
    }
  }
  return { h }
}
/** Offices: eight silhouettes, and seven more. */
export const tower = (k: Kit, w: number, d: number, h: number, rng: Rng): Built => {
  const color = rng.pick(TOWERS)
  const stone = rng.pick(['#c2a578', '#a89a86', '#96705a', '#d0c6b2', '#7f8890', '#b58d62', '#8a5546'])
  const share = rng.range(0.45, 0.85)
  // From dice already thrown: one more would move everything built after it.
  const trim = [TRIM, stone, '#59626a', '#8f8474'][Math.floor(share * 997) % 4]!
  const glass = face(1, 4, 0.44, 0.34, share)
  const punched = face(rng.pick([0, 3]), rng.pick([3, 4]), 0.44, 0.3, share)
  const kind = rng.next()
  const neon = rng.chance(0.3) ? rng.pick(NEON) : null
  /** Glass doors, a canopy and a step. */
  const lobby = (ww: number, dd: number) => {
    k.put('box', 0, -dd / 2 - 0.12, 0.4, Math.min(0.9, ww * 0.6), 0.26, 0.03, '#3b4147', METAL)
    k.put('box', 0, -dd / 2 - 0.1, 0, Math.min(1, ww * 0.7), 0.22, 0.03, '#c4beb2')
  }
  // From the same dice again: half of them are something you see once.
  const rare = (share * 9973) % 1
  const shape = Math.floor(((share * 7919) % 1) * 7)
  if (h > 5 && rare < 0.46) {
    return special(k, w, d, h, rng, shape, { color, stone, trim, glass, share })
  }
  if (kind < 0.2) {
    // Stone setbacks, a crown and a spire.
    let [z, ww, dd] = [0, w, d]
    const steps = h > 9 ? 4 : 3
    const cut = h > 9 ? [0.42, 0.26, 0.19, 0.13] : [0.5, 0.3, 0.2]
    for (let i = 0; i < steps; i++) {
      const hh = h * cut[i]!
      k.put('house', 0, 0, z, ww, dd, hh, stone, [punched[0], 0.44, 0.27, share])
      // Piers up the corners.
      for (const s of [-1, 1]) {
        for (const t of [-1, 1]) {
          k.put('box', (s * ww) / 2, (t * dd) / 2, z, 0.12, 0.12, hh + 0.1, stone, SMOOTH)
        }
      }
      z += hh
      k.put('box', 0, 0, z - 0.03, ww * 1.03, dd * 1.03, 0.07, trim)
      ww *= 0.76
      dd *= 0.76
    }
    const crown = rng.next()
    const metal = rng.pick(['#5d7f76', '#6b6f73', '#8b7350', '#55606a'])
    if (crown < 0.45) {
      k.put('taper', 0, 0, z + 0.04, ww, dd, ww * 0.6, metal, ROOF)
      k.put('spire', 0, 0, z + ww * 0.6, ww * 0.62, dd * 0.62, ww * 1.1, metal, ROOF)
      mast(k, 0, 0, z + ww * 1.5, rng.range(0.7, 1.6))
    } else if (crown < 0.72) {
      // A lantern: a lit glass box under a flat hat.
      k.put('house', 0, 0, z + 0.04, ww * 0.8, dd * 0.8, 0.5, '#cfd6d4', face(1, 4, 0.5, 0.24, 1.2))
      k.put('box', 0, 0, z + 0.54, ww, dd, 0.06, metal, ROOF)
      mast(k, 0, 0, z + 0.6, rng.range(0.5, 1.2))
    } else {
      k.put('box', 0, 0, z + 0.04, ww * 0.94, dd * 0.94, 0.12, stone, SMOOTH)
      roofJunk(k, z + 0.16, ww * 0.9, dd * 0.9, rng)
    }
    lobby(w, d)
  } else if (kind < 0.38) {
    // A glass cylinder with thin sun shades.
    const r = Math.min(w, d)
    k.put('drum', 0, 0, 0.42, r * 0.96, r * 0.96, h - 0.42, color, [-41, 0.44, 0.34, share])
    k.put('drum', 0, 0, 0, r * 0.8, r * 0.8, 0.44, '#4b545b', [-41, 0.44, 0.34, 0.9])
    for (let z = 0.44; z < h; z += 0.88) {
      k.put('tube', 0, 0, z - 0.02, r * 1.02, r * 1.02, 0.035, trim)
    }
    k.put('tube', 0, 0, h, r, r, 0.08, trim)
    k.put('tube', 0, 0, h + 0.08, r * 0.72, r * 0.72, 0.3, '#8a9399', RIBS)
    if (rng.chance(0.45)) {
      helipad(k, h + 0.38, r * 0.74)
    } else if (rng.chance(0.5)) {
      k.put('dome', 0, 0, h + 0.38, r * 0.7, r * 0.7, r * 0.34, '#7f949c', [0, 0, 0.3, 0.4])
    } else {
      mast(k, 0, 0, h + 0.38, 1.3)
    }
  } else if (kind < 0.52) {
    // Two slabs that slip past each other round a core.
    k.put('house', -w * 0.23, d * 0.06, 0, w * 0.44, d * 0.84, h, color, glass)
    k.put('house', w * 0.23, -d * 0.06, 0, w * 0.44, d * 0.84, h * 0.84, color, glass)
    k.put('box', 0, 0, 0, w * 0.1, d * 0.7, h + 0.25, '#575f66', SMOOTH)
    k.put('box', -w * 0.23, d * 0.06, h, w * 0.46, d * 0.86, 0.07, '#4b545b')
    k.put('box', w * 0.23, -d * 0.06, h * 0.84, w * 0.46, d * 0.86, 0.07, '#4b545b')
    mast(k, -w * 0.23, 0, h, 1.2)
    lobby(w, d * 0.96)
  } else if (kind < 0.64) {
    // A glass shaft that narrows in three easy steps, slanted at the top.
    const parts = 3
    for (let i = 0; i < parts; i++) {
      k.put(
        'house',
        0,
        (d * i * 0.06) / 1,
        (h * i) / parts,
        w * (1 - i * 0.12),
        d * (1 - i * 0.12),
        h / parts,
        color,
        glass,
      )
    }
    const [ww, dd] = [w * 0.76, d * 0.76]
    k.put('wedge', 0, d * 0.12, h, ww, dd, dd * 0.75, '#6d8592', [0, 0, 0.14, 0.2])
    if (neon) {
      k.put('box', 0, d * 0.12 - dd * 0.5 - 0.01, h - 0.1, ww, 0.02, 0.05, neon, lamp(1.6, 0.04))
    }
    lobby(w, d)
  } else if (kind < 0.78) {
    // A slab on a podium, with fins up the front.
    const p = Math.min(0.9, h * 0.25)
    k.put('house', 0, 0, 0, w, d, p, stone, face(1, 4, 0.45, 0.45, 0.95))
    k.put('box', 0, 0, p, w * 0.98, d * 0.98, 0.03, '#66803a', GREENS)
    k.put('house', w * 0.04, d * 0.05, p, w * 0.72, d * 0.66, h - p, color, glass)
    const n = Math.max(3, Math.round((w * 0.72) / 0.28))
    for (let i = 0; i <= n; i++) {
      for (const s of [-1, 1]) {
        k.put(
          'box',
          w * 0.04 + w * 0.72 * (i / n - 0.5),
          d * 0.05 + s * (d * 0.33 + 0.03),
          p,
          0.035,
          0.08,
          h - p + 0.16,
          trim,
          SMOOTH,
        )
      }
    }
    roofJunk(k, h, w * 0.6, d * 0.55, rng)
    k.put('leaf', -w * 0.42, -d * 0.4, p, 0.26, 0.26, 0.3, rng.pick(LEAVES))
    k.put('leaf', w * 0.44, -d * 0.4, p, 0.22, 0.22, 0.26, rng.pick(LEAVES))
  } else if (kind < 0.9) {
    // A plain honest office block: stone grid, cornice, plant on the roof.
    k.put('house', 0, 0, 0, w, d, h, stone, punched)
    k.put('box', 0, 0, h, w * 1.05, d * 1.05, 0.1, trim)
    k.put('house', 0, d * 0.05, h + 0.1, w * 0.7, d * 0.6, 0.44, '#6a7278', face(5, 5, 0.4, 0.4, 0))
    if (neon) {
      k.put('box', 0, -d * 0.5 + 0.02, h + 0.08, w * 0.72, 0.03, 0.4, '#2a2e34')
      k.put('box', 0, -d * 0.5, h + 0.2, w * 0.62, 0.02, 0.2, neon, lamp(1.8, 0.06))
    }
    lobby(w, d)
  } else {
    // Stacked boxes, each turned a little out of line, with gardens on the ledges.
    const n = Math.max(3, Math.round(h / 1.7))
    for (let i = 0; i < n; i++) {
      const [a, b] = [((i % 2) - 0.5) * w * 0.16, (((i >> 1) % 2) - 0.5) * d * 0.16]
      k.put(
        'house',
        a,
        b,
        (h * i) / n,
        w * 0.84,
        d * 0.84,
        h / n - 0.05,
        i % 2 !== 0 ? stone : color,
        i % 2 !== 0 ? punched : glass,
      )
      k.put('box', a, b, (h * (i + 1)) / n - 0.05, w * 0.88, d * 0.88, 0.06, trim)
      if (i < n - 1) {
        k.put('leaf', -a * 4.2, -b * 3.6, (h * (i + 1)) / n, 0.2, 0.2, 0.2, rng.pick(LEAVES))
      }
    }
    roofJunk(k, h, w * 0.7, d * 0.7, rng)
  }
  return { h }
}
export const church = (k: Kit, _rng: Rng): Built => {
  const [c, roof] = ['#ddd0b8', '#5c6470']
  k.put('box', 0.1, 0, 0, 3.1, 1.5, 0.08, '#b9b0a0', BLOCKS)
  k.put('house', 0.35, 0, 0.06, 2.1, 0.92, 1.34, c, face(3, 3, 1.2, 0.42, 0.54))
  k.put('roof', 0.35, 0, 1.4, 2.16, 1.06, 0.9, roof)
  k.put('roof', 0.35, 0, 1.4, 2.2, 0.92, 0.84, c, SMOOTH)
  // Side aisles, buttresses and a round end.
  for (const s of [-1, 1]) {
    k.put('wedge', 0.35, s * 0.6, 0.7, 2, 0.34, 0.24, roof, SLATES, s > 0 ? Math.PI : 0)
    k.put('house', 0.35, s * 0.58, 0.06, 1.98, 0.28, 0.66, c, face(3, 3, 0.64, 0.42, 0.54))
    for (let i = 0; i < 5; i++) {
      k.put('box', -0.6 + i * 0.47, s * 0.74, 0.06, 0.07, 0.12, 0.62, '#cdbfa6', SMOOTH)
    }
  }
  k.put('drum', 1.4, 0, 0.06, 0.86, 0.86, 1.1, c, [-33, 1.0, 0.36, 0.54])
  k.put('cone', 1.4, 0, 1.16, 0.96, 0.96, 0.5, roof, SLATES)
  // The west tower.
  k.put('house', -0.95, 0, 0, 0.78, 0.78, 1.5, c, face(3, 3, 1.4, 0.6, 0.54))
  k.put('box', -0.95, 0, 1.5, 0.86, 0.86, 0.07, TRIM)
  k.put('house', -0.95, 0, 1.57, 0.7, 0.7, 1, c, face(3, 3, 0.9, 0.35, 0.54))
  k.put('box', -0.95, 0, 2.56, 0.8, 0.8, 0.06, TRIM)
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      k.put('spire', -0.95 + x * 0.32, y * 0.32, 2.6, 0.14, 0.14, 0.4, c, SMOOTH)
    }
  }
  k.put('box', -1.34, 0, 1.68, 0.04, 0.32, 0.32, '#f1e6c8', lamp(1.6, 0.05))
  k.put('spire', -0.95, 0, 2.6, 0.7, 0.7, 1.9, '#4f8577', ROOF)
  k.put('box', -0.95, 0, 4.45, 0.04, 0.04, 0.34, '#d6b25e', METAL)
  k.put('box', -0.95, 0, 4.62, 0.04, 0.18, 0.04, '#d6b25e', METAL)
  k.put('box', -1.36, 0, 0, 0.03, 0.3, 0.5, '#4d3526', PLANKS)
  return { h: 4.5, name: 'Our Lady of Perpetual Rework' }
}
/** Storage and light industry: sawtooth, barrel vault, or low pitched steel. */
export const warehouse = (k: Kit, w: number, d: number, rng: Rng): Built => {
  const kind = rng.next()
  if (w > 1.6 && kind > 0.82) {
    return factory(k, w, d, rng)
  }
  const h = rng.range(0.85, 1.25)
  const n = Math.max(1, Math.round(w / 0.9))
  let top: number
  if (kind < 0.36) {
    const c = rng.pick(['#8f5a47', '#9a6a52', '#87513f'])
    k.put('house', 0, 0, 0, w, d, h, c, face(4, 2, 0.8, 0.6, 0.5))
    for (let i = 0; i < n; i++) {
      k.put('wedge', (-0.5 + (i + 0.5) / n) * w, 0, h, d * 0.98, w / n, 0.4, '#59646d', SLATES, Math.PI / 2)
    }
    top = 0.4
  } else if (kind < 0.62) {
    const c = rng.pick(['#8b979c', '#6f8a91', '#a7a595'])
    k.put('house', 0, 0, 0, w, d, h, c, face(5, 5, 0.8, 0.8, 0))
    const m = Math.max(1, Math.round(d / 1.5))
    for (let i = 0; i < m; i++) {
      k.put('vault', 0, (-0.5 + (i + 0.5) / m) * d, h - 0.01, w * 1.02, d / m, (d / m) * 0.3, '#a3adb0', RIBS)
    }
    top = (d / m) * 0.3
  } else {
    const c = rng.pick(['#7f8d92', '#9a8f7c', '#5f7f86', '#a2564a'])
    k.put('house', 0, 0, 0, w, d, h, c, face(5, 5, 0.8, 0.8, 0))
    k.put('box', 0, -d / 2 + 0.01, h * 0.72, w * 0.94, 0.03, 0.14, '#cfe0e4', lamp(0.9))
    k.put('roof', 0, 0, h, w * 1.04, d * 1.06, d * 0.16, '#6d777d', RIBS)
    top = d * 0.16
  }
  // Roller doors on a loading dock.
  k.put('box', 0, -d / 2 - 0.1, 0, w * 0.94, 0.2, 0.07, '#8f8d86')
  for (let i = 0; i < n; i++) {
    k.put(
      'box',
      (-0.5 + (i + 0.5) / n) * w,
      -d * 0.5 - 0.012,
      0.07,
      0.4,
      0.03,
      0.42,
      i % 3 === 1 ? '#c5803a' : '#c9c6bc',
      RIBS,
    )
    k.put('box', (-0.5 + (i + 0.5) / n) * w, -d * 0.5 - 0.08, 0.52, 0.5, 0.18, 0.02, '#53595e')
  }
  return { h: h + top }
}
/** A works: brick hall, sawtooth roof, stacks, tanks and pipes. */
const factory = (k: Kit, w: number, d: number, rng: Rng): Built => {
  const c = rng.pick(['#8f5a47', '#9a6a52'])
  const h = 1.1
  k.put('house', w * 0.12, 0, 0, w * 0.76, d, h, c, face(4, 2, 1, 0.6, 0.6))
  const n = Math.max(2, Math.round((w * 0.76) / 0.6))
  for (let i = 0; i < n; i++) {
    k.put(
      'wedge',
      w * 0.12 + (-0.5 + (i + 0.5) / n) * w * 0.76,
      0,
      h,
      d * 0.98,
      (w * 0.76) / n,
      0.36,
      '#59646d',
      SLATES,
      Math.PI / 2,
    )
  }
  k.put('house', -w * 0.38, d * 0.12, 0, w * 0.24, d * 0.7, 1.9, c, face(0, 2, 0.46, 0.34, 0.5))
  k.put('box', -w * 0.38, d * 0.12, 1.9, w * 0.26, d * 0.74, 0.06, TRIM)
  for (const [x, hh] of [
    [-0.46, 3.4],
    [-0.3, 2.9],
  ] as const) {
    k.put('cyl', x * w, d * 0.32, 0, 0.3, 0.3, hh, '#9c6650', BLOCKS)
    for (const t of [0.86, 0.94]) {
      k.put('cyl', x * w, d * 0.32, hh * t, 0.315, 0.315, hh * 0.04, '#e4ded0')
    }
    k.put('ball', x * w, d * 0.32, hh, 0.07, 0.07, 0.07, '#ff3b30', lamp(8, 0.1))
  }
  for (const s of [-1, 1]) {
    k.put('tube', -w * 0.38 + s * 0.2, -d * 0.38, 0, 0.36, 0.36, 0.7, '#c3c7c6', METAL)
    k.put('dome', -w * 0.38 + s * 0.2, -d * 0.38, 0.7, 0.36, 0.36, 0.08, '#c3c7c6', METAL)
  }
  k.bar('cyl', [-w * 0.38, -d * 0.38, 0.62], [w * 0.1, -d * 0.52, 0.62], 0.05, '#b9803f', METAL)
  return { h: 3.4 }
}
/** A tower crane; the jib is drawn by whoever makes it turn. */
export const craneMast = (k: Kit, h: number) => {
  k.put('box', 0, 0, 0, 0.7, 0.7, 0.12, '#a5a29a')
  for (const [x, y] of [
    [-0.12, -0.12],
    [0.12, -0.12],
    [0.12, 0.12],
    [-0.12, 0.12],
  ] as const) {
    k.put('box', x, y, 0, 0.035, 0.035, h, '#c79a3c')
  }
  for (let z = 0; z < h - 0.4; z += 0.42) {
    k.bar('box', [-0.12, -0.12, z], [0.12, -0.12, z + 0.4], 0.02, '#c79a3c')
    k.bar('box', [0.12, 0.12, z], [-0.12, 0.12, z + 0.4], 0.02, '#c79a3c')
    k.bar('box', [-0.12, 0.12, z], [-0.12, -0.12, z + 0.4], 0.02, '#c79a3c')
    k.bar('box', [0.12, -0.12, z], [0.12, 0.12, z + 0.4], 0.02, '#c79a3c')
  }
}
export const buildingSite = (k: Kit, w: number, d: number, floors: number, rng: Rng) => {
  k.put('box', 0, 0, 0, w * 0.34, d * 0.34, floors * 0.5 + 0.5, '#a9a59b', SMOOTH)
  for (let i = 0; i <= floors; i++) {
    k.put('box', 0, 0, i * 0.5, w, d, 0.06, '#b3aea4', SMOOTH)
    if (i === floors) {
      break
    }
    for (const x of [-0.45, 0, 0.45]) {
      for (const y of [-0.45, 0.45]) {
        k.put('box', x * w, y * d, i * 0.5, 0.08, 0.08, 0.5, '#a29d94', SMOOTH)
      }
    }
    if (rng.chance(0.4)) {
      k.put(
        'box',
        rng.range(-0.3, 0.3) * w,
        -d * 0.36,
        i * 0.5 + 0.06,
        0.3,
        0.2,
        0.12,
        rng.pick(['#a5673f', '#c5a062']),
        PLANKS,
      )
    }
    k.put('ball', w * 0.4, -d * 0.45, i * 0.5 + 0.455, 0.05, 0.05, 0.05, '#ffd890', lamp(6))
    // The lower floors already have their glass.
    if (i < floors * 0.45) {
      k.put('house', 0, 0, i * 0.5 + 0.06, w * 0.95, d * 0.95, 0.44, '#7f97a6', face(1, 4, 0.44, 0.34, 0.1))
    }
  }
  // Scaffolding up one side.
  const high = floors * 0.5 + 0.3
  for (let i = 0; i <= 4; i++) {
    k.put('box', (i / 4 - 0.5) * w, -d * 0.5 - 0.16, 0, 0.018, 0.018, high, '#8d9296', METAL)
  }
  for (let z = 0.45; z < high; z += 0.5) {
    k.put('box', 0, -d * 0.5 - 0.1, z, w, 0.13, 0.015, '#a88a5c', PLANKS)
  }
  for (const x of [-0.45, 0, 0.45]) {
    for (const y of [-0.45, 0.45]) {
      k.put('box', x * w, y * d, floors * 0.5, 0.02, 0.02, 0.26, '#8a4b32')
    }
  }
}
