/** What the features of the part mean to the town: which place each becomes, and the notices it wants written down. */
import { must, or } from '../../../core/must'
import { Vector3 } from 'three'
import type { ShopFeature } from '../../../core/shop'
import { raycast } from '../../../core/surface'
import type { Mayor, Spot } from './build'
import { drape, snap } from '../places/climb'
import { BLOCKS, lamp, METAL } from '../render/kit'
import { cards, loreCard } from './lore'
import type { Region } from '../streets/regions'
import { Rng } from '../streets/grid'
import type { Building } from '../streets/streetmap'
import * as S from '../places/structures'
import { intent, rpm, say, toolName, type Trade } from './trade'

/** Something the town wants written down. `signs.ts` finds it a place near (x, y), or hangs it on the wall if `wall` says which way that looks. */
export interface Notice {
  x: number
  y: number
  z: number
  head: string
  line: string
  paint: [string, string]
  /** How wide the board is. */
  w: number
  /** A list instead of a line. */
  rows?: Array<string> | undefined
  wall?: [number, number] | undefined
}
const BRONZE: [string, string] = ['#3b2a1a', '#f0cf8a']
const YELLOW: [string, string] = ['#ffc21a', '#17181c']

/** When and with what a piece of ground was cut, for its card and for a plaque. */
const cutBy = (m: Mayor, t: Trade, x: number, y: number) => {
  const c = m.f.at(x, y)
  return c >= 0 && m.f.tri[c]! >= 0 ? t.opsAt(t.regionAt(m.f.tri[c]!)) : []
}

/** The street that runs through the tightest spot gets the name for it, before the houses are numbered. */
export const nameAlley = (m: Mayor, t: Trade) => {
  if (!t.alley) {
    return
  }
  const { at, d } = t.alley
  let best: { e: (typeof m.streets.edges)[number]; far: number } | null = null
  for (const e of m.streets.edges) {
    if (!e.tunnel && Math.abs(e.zs[0]! - at.z) < 0.6) {
      for (const [x, y] of e.path) {
        const far = Math.hypot(x - at.x, y - at.y)
        if (far < Math.max(5, d * m.part.scale) && (!best || far < best.far)) {
          best = { e, far }
        }
      }
    }
  }
  if (best) {
    best.e.name = 'Pinch Alley'
  }
}

/** What the features and the plan mean for a town that is already standing: names, plaques, gardens and a museum. Nothing here moves a street or a house. */
export const meaning = (m: Mayor, t: Trade, regions: Array<Region>, seed: number) => {
  const { level, part, f, map } = m
  const { talk, shop } = t
  const k = level.kit
  const rng = new Rng(seed ^ 0x51ab)
  const mm = (v: number) => v * part.scale
  const card = (name: string, key: string) => {
    const lines = loreCard(key, talk)
    if (lines.length !== 0) {
      cards.set(name, lines)
    }
  }
  const landmark = (
    name: string,
    key: string,
    what: string,
    is: string,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    more: Partial<Spot> = {},
  ) => {
    card(name, key)
    return m.spot('landmark', x, y, z, r, h, name, { use: 'landmark', place: m.place(what, is, x, y, z, r), ...more })
  }
  const centre = (g: ShopFeature) => {
    const [lo, hi] = [new Vector3(Infinity, Infinity, Infinity), new Vector3(-Infinity, -Infinity, -Infinity)]
    const pos = part.geometry.getAttribute('position').array
    const v = new Vector3()
    for (const r of g.faces) {
      for (let i = part.model.regions[r]!.triangles.start * 9; i < part.model.regions[r]!.triangles.end * 9; i += 3) {
        v.fromArray(pos, i)
        lo.min(v)
        hi.max(v)
      }
    }
    return { c: lo.clone().add(hi).multiplyScalar(0.5), lo, hi }
  }

  // ---- when every bit of ground was founded, on its own card
  const said = level.places.length
  for (let i = 0; i < said; i++) {
    const p = level.places[i]!
    if (!/face|floor|step|ledge|rim|slope|flat|channel/.test(p.what)) {
      continue
    }
    const n = f.at(p.x, p.y)
    if (n < 0 || Math.abs(f.height[n]! - p.z) > 0.4) {
      continue
    }
    const ops = cutBy(m, t, p.x, p.y)
    if (ops.length !== 0) {
      p.is += `. ${t.est(ops)}${ops.length > 1 ? `. Finished Op ${ops[ops.length - 1]!.n}` : ''}`
    }
  }
  const below = shop.features.filter((q) => q.dir.z < -0.9 && q.ops.length !== 0).flatMap((q) => q.ops)
  if (below.length !== 0) {
    for (const p of level.places) {
      if (p.what === 'underside') {
        p.is += `. ${t.est([shop.ops[Math.min(...below)]!])}, once the part had been turned over`
      }
    }
  }
  for (const r of regions) {
    const ops = cutBy(m, t, ...r.core)
    if (ops.length === 0 || r.empty) {
      continue
    }
    const [a, b] = [ops[0]!, ops[ops.length - 1]!]
    const rev = rpm(a)
    level.notices.push({
      x: r.core[0],
      y: r.core[1],
      z: r.z + 0.11,
      head: `ESTABLISHED OP ${a.n}`,
      line: `Founded with a ${toolName(a.tool)}${rev === undefined ? '' : ` at ${rev}`}${b !== a ? `. Finished Op ${b.n}` : ''}`,
      paint: BRONZE,
      w: 0.8,
    })
  }

  // ---- what was already built gets another name: the ids, the doors and the walls stay
  const used = new Set<number>()
  const rename = (b: Building, name: string, use: Building['use'], key: string, what: string, is: string) => {
    const s = level.spots.find(
      (q) => q.name === b.name && q.door && Math.hypot(q.door[0] - b.door.x, q.door[1] - b.door.y) < 0.02,
    )
    used.add(b.id)
    level.titled.set(b.id, name)
    b.name = name
    b.use = use
    card(name, key)
    if (s) {
      Object.assign(s, { name, kind: s.bracket ? s.kind : 'landmark', place: m.place(what, is, s.x, s.y, s.z, s.r) })
    }
  }
  const size = (b: Building) => {
    const [p, q, r] = [b.footprint[0]!, b.footprint[1]!, b.footprint[2]!]
    return Math.hypot(q[0] - p[0], q[1] - p[1]) * Math.hypot(r[0] - q[0], r[1] - q[1])
  }
  const near = (x: number, y: number, z: number | null, uses: Array<string>, far: number) =>
    map.buildings
      .filter(
        (b) =>
          !used.has(b.id) &&
          uses.includes(b.use) &&
          (z === null || Math.abs(b.z - z) < 1) &&
          Math.hypot(b.door.x - x, b.door.y - y) < far &&
          !/Hall|School|Theatre|G54/.test(b.name),
      )
      .sort(
        (a, b) =>
          Math.hypot(a.door.x - x, a.door.y - y) -
          size(a) * 0.8 -
          Math.hypot(b.door.x - x, b.door.y - y) +
          size(b) * 0.8,
      )
  const top = regions[0]!
  /** Free ground for something small, the nearest first. */
  const plot = (x: number, y: number, z: number, w: number, d: number, far: number) => {
    for (let i = 0; i < 1400; i++) {
      const [r, g] = [1 + far * Math.sqrt(i / 1400), i * 2.4]
      const [px, py] = [x + Math.cos(g) * r, y + Math.sin(g) * r]
      const p = f.plateaus[f.plateauAt(px, py)]
      if (!p || Math.abs(p.z + 0.11 - z) > 0.6 || !regions.some((q) => q.ps.includes(p) && !q.empty)) {
        continue
      }
      for (const a of [top.angle, top.angle + Math.PI / 2]) {
        if (m.claim(px, py, a, w, d, p, 0.12)) {
          return { x: px, y: py, a, z: p.z + 0.11 }
        }
      }
    }
    return null
  }

  // ---- the plan is the town's history: a museum, a walk past every operation, and the billet it all came from
  if (shop.ops.length !== 0) {
    const house = near(...top.core, top.z + 0.11, ['office', 'shop', 'cafe', 'home'], 150)[0]
    const name = 'The Museum of Removed Metal'
    let [mx, my, mz] = [...top.core, top.z + 0.11]
    if (house) {
      const { door } = house
      ;[mx, my, mz] = [door.x, door.y, house.z]
      rename(
        house,
        name,
        'civic',
        'museum',
        `${shop.ops.length} operations, ${shop.setups.length} setups, ${shop.tools.length === 1 ? 'one tool' : `${shop.tools.length} tools`}`,
        'the town museum. Everything in it was here before the town',
      )
      level.sights.push({
        id: 'museum',
        label: 'Museum',
        icon: 'gear',
        at: [door.x, door.y, door.z + 0.8],
        from: out(house),
        far: 9,
        lift: 0.4,
      })
      level.notices.push({
        x: door.x + out(house)[0] * 0.6,
        y: door.y + out(house)[1] * 0.6,
        z: house.z,
        head: 'TOOLS THAT MADE THIS TOWN',
        line: '',
        rows: shop.tools.slice(0, 7).map((q) => {
          const n = shop.ops.filter(
            (o) => `${o.tool.kind}${o.tool.diameter?.toFixed(3) ?? ''}` === `${q.kind}${q.diameter?.toFixed(3) ?? ''}`,
          ).length
          return `${toolName(q)}${(q.flutes ?? 0) !== 0 ? `, ${q.flutes ?? 0} flutes` : ''} · ${n} op${n > 1 ? 's' : ''}`
        }),
        paint: BRONZE,
        w: 1,
      })
    }
    const per = Math.ceil(shop.ops.length / (shop.ops.length > 10 ? 2 : 1))
    const [w, d] = [per * 0.46 + 0.4, shop.ops.length > per ? 1.9 : 1]
    const walk = plot(mx, my, mz, w, d, 40)
    if (walk) {
      const [c, s] = [Math.cos(walk.a), Math.sin(walk.a)]
      k.at(walk.x, walk.y, walk.z, walk.a, 0.5).put('box', 0, 0, 0, w, d, 0.05, '#cfc6b4', BLOCKS)
      shop.ops.forEach((o, i) => {
        // Out along one side, back along the other, as one walks it.
        const [row, col] = [Math.floor(i / per), i % per]
        const [u, v] = [
          (row !== 0 ? per - 1 - col : col) * 0.46 - ((per - 1) * 0.46) / 2,
          shop.ops.length > per ? (row !== 0 ? 0.62 : -0.62) : 0,
        ]
        const h = 0.16 + 0.24 * Math.min(1, (o.tool.diameter ?? 1) / (shop.tools[0]!.diameter ?? 1))
        k.put('box', u, v, 0.05, 0.36, 0.13, h, o.setup !== 0 ? '#8d8577' : '#b5ab99', BLOCKS)
        const side = row !== 0 ? 1 : -1
        level.notices.push({
          x: walk.x + u * c - (v + side * 0.07) * s,
          y: walk.y + u * s + (v + side * 0.07) * c,
          z: walk.z + 0.05 + h - 0.15,
          head: `OP ${o.n}`,
          line: `${intent(o)}, ${toolName(o.tool)}`,
          paint: o.setup !== 0 ? ['#4c5560', '#f4f1e6'] : BRONZE,
          w: 0.3,
          wall: [-side * s, side * c],
        })
      })
      landmark(
        'Founders’ Walk',
        'founders',
        `the plan: ${shop.ops.length} operations`,
        'a stone for each, in the order they happened. The taller the stone, the bigger the cutter',
        walk.x,
        walk.y,
        walk.z,
        w * 0.4,
        0.5,
      )
    }
    if (shop.stock) {
      const [a, b, c] = shop.stock.toArray().sort((i, j) => j - i)
      const [p = 0, q = 0, r = 0] = part.size
        .toArray()
        .map((v) => v / part.scale)
        .sort((i, j) => j - i)
      const g = 1.5 / a
      const at = plot(mx, my, mz, 2.3, 2, 40)
      if (at) {
        k.at(at.x, at.y, at.z, at.a, 0.5).put('box', 0, 0, 0, a * g + 0.4, b * g + 0.4, 0.22, '#cfc6b4', BLOCKS)
        k.put('box', 0, 0, 0.215, p * g, q * g, r * g + 0.005, '#c9cdd2', METAL)
        const [x, y, z0, z1] = [(a * g) / 2, (b * g) / 2, 0.22, 0.22 + c * g]
        for (const [i, j] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ] as const) {
          k.bar('box', [i * x, j * y, z0], [i * x, j * y, z1], 0.035, '#d9a441', METAL)
        }
        for (const z of [z0 + 0.02, z1]) {
          for (const i of [-1, 1]) {
            k.bar('box', [-x, i * y, z], [x, i * y, z], 0.035, '#d9a441', METAL).bar(
              'box',
              [i * x, -y, z],
              [i * x, y, z],
              0.035,
              '#d9a441',
              METAL,
            )
          }
        }
        // What was cut away lies where it fell.
        for (let i = 0; i < 46; i++) {
          const e = rng.range(0, 6.28)
          const l = rng.range(0.92, 1.12)
          k.put(
            'ball',
            Math.cos(e) * l * (x + 0.12),
            Math.sin(e) * l * (y + 0.12),
            0.0,
            0.09,
            0.05,
            0.05,
            rng.pick(['#d8dcdf', '#b9bec4', '#e5e1d2']),
            METAL,
            e,
          )
        }
        landmark(
          'Monument to the Billet',
          'billet',
          `billet, ${say(a)} × ${say(b)} × ${say(c)} mm`,
          `where the town came from, to scale. ${talk.binned ?? ''}% of it became chips`,
          at.x,
          at.y,
          at.z,
          1,
          1.4,
        )
        const [u, v] = [-Math.sin(at.a), Math.cos(at.a)]
        for (const side of [-1, 1]) {
          level.notices.push({
            x: at.x + u * side * ((q * g) / 2 + 0.02),
            y: at.y + v * side * ((q * g) / 2 + 0.02),
            z: at.z + 0.22 + Math.max(0.02, (r * g - 0.4) / 2),
            head: `BILLET ${say(a)} × ${say(b)} × ${say(c)}`,
            line: `${talk.binned ?? ''}% of it became chips. We are the rest`,
            paint: BRONZE,
            w: Math.min(0.8, r * g * 1.8, p * g * 0.8),
            wall: [u * side, v * side],
          })
        }
      }
    }
  }

  // ---- the tightest spot in town
  if (t.alley) {
    const { at, d } = t.alley
    const fits = talk.alleytool
      ? `Largest tool in the crib that fits: Ø${talk.alleytool}`
      : `Cutters up to ${talk.alleyshelf ?? ''} mm. Single file`
    level.notices.push({
      x: at.x,
      y: at.y,
      z: at.z + 0.11,
      head: `NARROWEST ALLEY: ${say(d)} mm`,
      line: fits,
      paint: YELLOW,
      w: 0.8,
    })
    landmark(
      'Pinch Alley',
      'alley',
      `tightest gap between two walls, seen from above, ${say(d)} mm`,
      talk.alleytool
        ? `the narrowest alley in town. A Ø${talk.alleytool} cutter fits`
        : `the narrowest alley in town. A ${talk.alleyshelf ?? ''} mm cutter fits`,
      at.x,
      at.y,
      at.z,
      0.7,
      0.9,
    )
  }

  // ---- corners nobody could have cut, and somebody whose job that is
  const sharp = shop.main.filter((q) => q.sharp).sort((a, b) => b.area - a.area)
  for (const q of sharp) {
    const { c } = centre(q)
    const b = near(c.x, c.y, null, ['office', 'shop', 'home'], 70)[0]
    if (!b) {
      continue
    }
    rename(
      b,
      'Building Inspector, Corners Dept.',
      'office',
      'inspector',
      `${q.type.replace(/_/g, ' ')} with a sharp corner, one of ${sharp.length} such features`,
      'why the inspector took an office round here',
    )
    level.notices.push({
      x: b.door.x,
      y: b.door.y,
      z: b.z,
      head: 'BUILDING INSPECTOR',
      line: `${sharp.length} features with sharp corners. Line up here`,
      paint: YELLOW,
      w: 0.7,
    })
    break
  }

  // ---- faces only a ball nose can finish: painters like them
  const balls = shop.main.filter((q) => q.ballOnly).map((q) => ({ q, ...centre(q) }))
  let studios = 0
  for (const { q, c, lo, hi } of balls) {
    const what = `${q.type.replace(/_/g, ' ')}${q.radius !== undefined && q.radius !== 0 ? ` R${say(q.radius)}` : ''}, ball nose only`
    let shown = 0
    for (let x = lo.x + 1; x < hi.x - 0.8 && shown < 7; x += 2.6) {
      const p = snap(m, x, lo.y + q.dir.y * 6, hi.z + 0.4, 0, -q.dir.y, 9)
      if (Math.abs(q.dir.y) < 0.9 || !p || p.nx * q.dir.x + p.ny * q.dir.y < 0.9) {
        continue
      }
      shown++
      // A picture on the wall, a lamp over it.
      k.at(p.x + p.nx * 0.04, p.y + p.ny * 0.04, hi.z + 0.2, Math.atan2(p.ny, p.nx) + Math.PI / 2, rng.next())
        .put('box', 0, 0, 0, 1.15, 0.07, 0.85, '#e8dcc0')
        .put('box', 0, -0.04, 0.08, 0.98, 0.03, 0.69, rng.pick(['#d1495b', '#2e6f95', '#edae49', '#3f8f5f']))
      for (let i = 0; i < 4; i++) {
        k.put(
          'ball',
          rng.range(-0.36, 0.36),
          -0.055,
          rng.range(0.16, 0.55),
          rng.range(0.1, 0.32),
          0.03,
          rng.range(0.1, 0.22),
          rng.pick(['#f7f2ea', '#22272c', '#edae49', '#d1495b', '#66a182']),
        )
      }
      k.put('box', 0, -0.12, 0.9, 0.3, 0.1, 0.05, '#ffe2b0', lamp(5, 0.05))
      level.glows.push({ x: p.x + p.nx, y: p.y + p.ny, z: hi.z + 0.4, a: 0.9 })
    }
    if (shown !== 0) {
      landmark(
        'The Ball-Nose Gallery',
        'art',
        what,
        'the artists’ quarter. Nothing straight survives here',
        c.x,
        c.y + q.dir.y,
        lo.z,
        Math.min(6, (hi.x - lo.x) / 2),
        2,
        { bracket: true, use: 'cliff' },
      )
    }
    const b = near(c.x, c.y, null, ['home'], 42)[0]
    if (b && studios < 3) {
      rename(b, `Atelier ${++studios} (scalloped)`, 'home', 'art', what, 'a studio near the only curves in town')
    }
  }

  // ---- steps on the bevels, gardens on the rounds
  const leaning = new Map<ShopFeature, Array<number>>()
  for (let y = 0; y < f.ny; y += 2) {
    for (let x = 0; x < f.nx; x += 2) {
      const n = x + f.nx * y
      if (f.tri[n]! < 0 || m.occ[n] === 1 || (f.comp[n] ?? 0) !== 0) {
        continue
      }
      const q = shop.of[t.regionAt(f.tri[n]!)]
      if (!q || !(q.type === 'chamfer' || q.type === 'outer_fillet' || q.type === 'inner_fillet')) {
        continue
      }
      const list = leaning.get(q)
      if (list) {
        list.push(n)
      } else {
        leaning.set(q, [n])
      }
    }
  }
  let beds = 0
  const steps = [...leaning].filter(([, c]) => c.length > 14).sort((a, b) => b[1].length - a[1].length)
  for (const [q, cells] of steps) {
    const bevel = q.type === 'chamfer'
    const low = Math.min(...cells.map((n) => f.height[n]!))
    const mates = steps.filter(([o]) => o.type === q.type && Math.abs(o.depth - q.depth) < 0.02).map(([o]) => o)
    for (const n of cells) {
      const [x, y] = [f.px(n % f.nx), f.py(Math.floor(n / f.nx))]
      const h = f.height[n]!
      const [gx, gy] = [
        f.heightAt(x + 0.25, y) - f.heightAt(x - 0.25, y),
        f.heightAt(x, y + 0.25) - f.heightAt(x, y - 0.25),
      ]
      const lean = Math.hypot(gx, gy)
      if (!Number.isFinite(lean) || lean > 1.6 || lean < 0.12) {
        continue
      }
      if (bevel) {
        // Level beds, one above the other, each behind its own little wall.
        const row = Math.floor((h - low) / 0.4)
        k.at(x, y, low + row * 0.4 + 0.3, Math.atan2(gy, gx) - Math.PI / 2, rng.next())
          .put('box', 0, 0, -0.5, 0.74, 0.5, 0.5, ['#a89a80', '#b8aa8e', '#9c8f77'][row % 3]!, BLOCKS)
          .put('box', 0, 0.02, 0, 0.7, 0.38, 0.012, '#6d4f36')
        // One crop to a bed, whoever's bed it is.
        const crop = (Math.round(Math.atan2(gy, gx) * 5) * 7 + row * 3 + 700) % 5
        if (crop < 4) {
          for (const u of [-0.24, 0, 0.24]) {
            k.put(
              'ball',
              u,
              0.02,
              0,
              0.17,
              0.24,
              [0.1, 0.16, 0.12, 0.2][crop]!,
              ['#6f9a3c', '#86ad4a', '#b9a23f', '#4f7d3a'][crop]!,
            )
          }
        }
      } else if (rng.chance(0.4)) {
        k.at(x, y, h - 0.03, rng.range(0, 6), rng.next())
        if (rng.chance(0.4)) {
          k.put('ball', 0, 0, 0, 0.34, 0.34, 0.26, rng.pick(['#5c7d3c', '#6f9a3c', '#48693a']))
        } else {
          for (let i = 0; i < 3; i++) {
            k.put(
              'ball',
              rng.range(-0.18, 0.18),
              rng.range(-0.18, 0.18),
              0.02,
              0.1,
              0.1,
              0.12,
              rng.pick(['#e2674a', '#f0c04f', '#d77fb0', '#f7f2ea', '#8e6fae']),
            )
          }
        }
      }
    }
    const n = cells[cells.length >> 1]!
    const [x, y] = [f.px(n % f.nx), f.py(Math.floor(n / f.nx))]
    if (beds++ > 24) {
      continue
    }
    if (bevel) {
      landmark(
        mates.length > 1
          ? `The ${say(q.angle ?? 45)}° Allotments, No. ${mates.indexOf(q) + 1} of ${mates.length}`
          : `The ${say(q.angle ?? 45)}° Allotments`,
        'allotments',
        `chamfer, ${say(q.depth)} mm at ${say(q.angle ?? 45)}°${mates.length > 1 ? `, one of ${mates.length}` : ''}`,
        'terraced allotments. The edge was broken anyway',
        x,
        y,
        f.height[n]! - 0.1,
        Math.min(1.3, Math.sqrt(cells.length) * 0.2),
        1,
      )
    } else {
      landmark(
        `Fillet Gardens (R${say(q.radius ?? 0)})`,
        'slope',
        `${q.type.replace(/_/g, ' ')}, R${say(q.radius ?? 0)}`,
        'a garden on a slope nobody can fall off properly',
        x,
        y,
        f.height[n]! - 0.2,
        Math.min(2.5, Math.sqrt(cells.length) * 0.22),
        0.8,
      )
    }
  }
  // Rounds that stand upright grow roses instead.
  let climbing = 0
  for (const q of shop.main) {
    if (q.type !== 'outer_fillet' || leaning.has(q) || climbing > 11) {
      continue
    }
    const { c, lo, hi } = centre(q)
    if (hi.z - lo.z < 4) {
      continue
    }
    const from = new Vector3(c.x - part.center.x, c.y - part.center.y, 0).normalize()
    let grown = 0
    for (const u of [-0.5, 0, 0.5]) {
      const p = snap(
        m,
        c.x + from.x * 3 - from.y * u * mm(q.radius ?? 1),
        c.y + from.y * 3 + from.x * u * mm(q.radius ?? 1),
        hi.z - 0.8,
        -from.x,
        -from.y,
        6,
      )
      if (
        !p ||
        !raycast(
          part,
          new Vector3(p.x + p.nx, p.y + p.ny, hi.z - 0.8 - Math.min(9, (hi.z - lo.z) * 0.5)),
          new Vector3(-p.nx, -p.ny, 0),
          1.6,
        )
      ) {
        continue
      }
      if (drape(m, p, hi.z - 0.05, Math.min(9, (hi.z - lo.z) * 0.5), rng)) {
        grown++
      }
    }
    if (grown === 0) {
      continue
    }
    climbing++
    landmark(
      `Rose Corner (R${say(q.radius ?? 0)})`,
      'slope',
      `fillet, R${say(q.radius ?? 0)}, standing up`,
      'a corner that roses can climb without snagging',
      c.x,
      c.y,
      hi.z - 3,
      0.8,
      3,
      { bracket: true, use: 'cliff' },
    )
  }

  // ---- a set of equal round things on the underside: the same house number over and over
  const studs = shop.main.filter((q) => q.type === 'circular_wall' && q.dir.z < -0.9 && (q.diameter ?? 0) !== 0)
  const rows = new Map<string, Array<ShopFeature>>()
  for (const q of studs) {
    const key = must(q.diameter, 'diameter').toFixed(2)
    rows.set(key, [...(rows.get(key) ?? []), q])
  }
  for (const row of rows.values()) {
    if (row.length > 2) {
      row
        .sort((a, b) => or(centre(a).c.x - centre(b).c.x, centre(a).c.y - centre(b).c.y))
        .forEach((q, i) => {
          const { c, lo } = centre(q)
          const r = mm(must(q.diameter, 'diameter') / 2)
          for (let j = 0; j < 6; j++) {
            S.lanterns(k, c.x + Math.cos(j * 1.047) * r * 0.75, c.y + Math.sin(j * 1.047) * r * 0.75, lo.z, 2.6, rng)
          }
          m.spot('landmark', c.x, c.y, lo.z - 2.6, r * 0.8, 2.6, `Downstairs ${i + 1} of ${row.length}`, {
            bracket: true,
            use: 'cliff',
            place: m.place(
              `Ø${say(must(q.diameter, 'diameter'))} boss, ${say(q.depth)} tall, one of ${row.length}`,
              'a lantern club. All alike; people have gone home to the wrong one',
              c.x,
              c.y,
              lo.z,
              r,
            ),
          })
        })
    }
  }

  /** The way a building looks. */
  function out(b: Building): [number, number] {
    const [cx, cy] = [
      b.footprint.reduce((n, q) => n + q[0], 0) / b.footprint.length,
      b.footprint.reduce((n, q) => n + q[1], 0) / b.footprint.length,
    ]
    const l = or(Math.hypot(b.door.x - cx, b.door.y - cy), 1)
    return [(b.door.x - cx) / l, (b.door.y - cy) / l]
  }
}
