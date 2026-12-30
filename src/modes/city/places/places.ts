/** The sky side of a part: holes and bosses become wells, wheels and fountains, with galleries round deep shafts. The other kinds of ground are laid out in ledges.ts, shores.ts, rails.ts, cliffs.ts, tunnels.ts and underside.ts, and re-exported here. */
import { must } from '../../../core/must'
import { Vector3 } from 'three'
import { raycast } from '../../../core/surface'
import { anchor, GRASS, type Mayor } from '../plan/build'
import type { Feature } from '../plan/features'
import type { P2 } from '../streets/grid'
import { fern, flowers, giantTree, rock } from '../ground/flora'
import { MATTE, METAL, lamp } from '../render/kit'
import { cards, loreCard } from '../plan/lore'
import * as S from './structures'
import { TAU } from '../sim/geom'
export { sizeOf } from '../plan/build'
export { canals, moat, stream } from './shores'
export { land } from './underside'

const ring = (x: number, y: number, r: number, n = 72) =>
  Array.from({ length: n }, (_, i): P2 => [x + Math.cos((i / n) * TAU) * r, y + Math.sin((i / n) * TAU) * r])
/** Every round thing on the sky side gets the job its size and kind are good for. */
export const bores = (m: Mayor) => {
  const { f, level, rng } = m
  const k = level.kit
  const list = m.features
    .filter(
      (q) =>
        q.r !== 0 &&
        q.up.z > 0.999 &&
        ['through hole', 'blind hole', 'counterbore', 'threaded hole'].includes(q.kind) &&
        f.heightAt(q.at.x, q.at.y) < q.at.z - Math.min(1, q.depth * 0.5) &&
        Math.hypot(q.at.x, q.at.y) < 1e5,
    )
    .sort((a, b) => b.r - a.r)
  let falls = 0
  let theatres = 0
  let stadium = false
  let crater = false
  let full = 0
  const kinds = new Map<number, string>()
  const done: Array<{ x: number; y: number; r: number }> = []
  let made = 0
  for (const q of list) {
    const [x, y] = [q.at.x, q.at.y]
    let z = q.at.z
    const wide = q.wide?.r ?? q.r
    if (done.some((d) => Math.hypot(d.x - x, d.y - y) < Math.max(d.r, wide))) {
      continue
    }
    // Level ground round the mouth?
    let ok = 0
    for (let a = 0; a < TAU; a += TAU / 24) {
      const n = f.at(x + Math.cos(a) * (wide + 0.8), y + Math.sin(a) * (wide + 0.8))
      // The Toolpath API knows a counterbore when its mouth is bevelled, too.
      if (n >= 0 && Math.abs(f.height[n]! - z) < (q.real && q.kind === 'counterbore' ? 2 : 0.6)) {
        ok++
      }
    }
    if (ok < 17 || wide < 0.42 || made > 130) {
      continue
    }
    // Of many theatres the last two are given up: a rocket and a big wheel want round ground of their own as well.
    if (q.real && q.kind === 'counterbore' && q.set && q.set.of > 3 && q.set.n >= q.set.of - 2 && m.kinds.length > 1) {
      if (!m.kinds.slice(0, 2).includes(2)) {
        m.kinds = [2, 1, ...m.kinds.filter((v) => v !== 2 && v !== 1)]
      }
      m.place(
        `Ø${m.mm(wide * 2)} counterbore over a Ø${m.mm(q.r * 2)} hole, one of ${q.set.of}`,
        'wanted by the theater company, sold to somebody louder',
        x,
        y,
        z,
        wide,
      )
      continue
    }
    done.push({ x, y, r: wide })
    made++
    const d = `Ø${m.mm(q.r * 2)}`
    const deep = m.mm(q.depth)
    const of = q.set ? `, one of ${q.set.of}${q.set.ring ? ' on a bolt circle' : ''}` : ''
    const est =
      q.real && m.trade
        ? m.trade.est(
            [...new Set(q.real.flatMap((s) => s.ops))]
              .sort((a, b) => a - b)
              .map((o) => must(m.trade, 'trade').shop.ops[o]!),
          )
        : ''
    const put = (what: string, is: string, name: string, h = 1.2, r = wide) =>
      m.spot('landmark', x, y, z - 0.6, r, h + 0.6, name, {
        use: 'landmark',
        place: m.place(what, est ? `${is}. ${est}` : is, x, y, z, r),
      })
    // The members of a set all become the same thing.
    let job = q.set ? kinds.get(q.set.id) : undefined
    if (!job) {
      if (q.kind === 'threaded hole' && q.r > 1.1) {
        job = 'park'
      } else if (
        q.kind === 'counterbore' &&
        wide > 1.7 &&
        wide < 16 &&
        (!q.set || q.set.of < (q.real ? 9 : 5)) &&
        theatres < 4
      ) {
        job = 'theatre'
        theatres += q.set?.of ?? 1
      } else if (q.kind === 'blind hole' && q.r >= 4.6 && q.r < 9 && q.depth < q.r * 1.6 && !stadium && !q.set) {
        job = 'stadium'
        stadium = true
      } else if (q.through && q.r > 3 && falls < 4) {
        job = 'falls'
        falls += q.set?.of ?? 1
      } else if (q.through && q.r > 2.2) {
        job = 'shaft'
      }
      // One hole on its own is hot at the bottom. The biggest is for water.
      else if (!q.through && !q.set && !crater && q.r > 1.7 && q.r < 9 && q.depth > 1.2 && (q.r <= 3.4 || full > 0)) {
        job = 'crater'
        crater = true
      } else if (!q.through && q.r > 3.4) {
        job = 'reservoir'
        full++
      } else if (!q.through && q.r > 1.7) {
        job = 'gas'
      } else if (q.real && q.set && q.set.of > 3 && q.r > 0.85) {
        job = q.depth > 10 ? 'silo' : q.depth > 5 ? 'flag' : 'well'
      } else if (!q.through && q.r > 0.85 && q.set && q.set.of > 3) {
        job = 'silo'
      } else if (q.r > 0.8) {
        job = 'well'
      } else {
        job = 'drain'
      }
      if (q.set) {
        kinds.set(q.set.id, job)
      }
    }
    // Water goes over the inner lip, which is the bottom of the counterbore.
    if (job === 'falls') {
      const lip = Array.from({ length: 24 }, (_, i) =>
        f.heightAt(x + Math.cos((i / 24) * TAU) * (q.r + 0.5), y + Math.sin((i / 24) * TAU) * (q.r + 0.5)),
      )
        .filter(Number.isFinite)
        .sort((a, b) => a - b)
      if (lip.length > 12) {
        z = lip[lip.length >> 1]!
      }
    }
    m.keep(x, y, wide + (job === 'falls' ? 1.35 : job === 'stadium' ? 1.2 : 0.55))
    level.glows.push({ x, y, z, a: Math.min(2, 0.5 + wide * 0.3) })
    if (job === 'stadium') {
      level.islands.push({ x, y, r: q.r + 0.7, z: z + 0.05, kind: 0 })
      m.place(`${d} x ${deep} blind hole`, 'the stadium: the seats were already round', x, y, z, q.r)
      m.kinds = m.kinds.filter((v) => v !== 0)
    } else if (job === 'falls') {
      const low = Math.max(f.heightAt(x, y), z - 34)
      level.shafts.push({ x, y, r: q.r, z, low })
      level.plates.add(
        [ring(x, y, q.r + 1.02), ring(x, y, q.r + 0.86).reverse()],
        z + 0.24,
        '#b9b0a0',
        0.24,
        0,
        '#8f897e',
      )
      level.moats.push({ loops: [ring(x, y, q.r + 0.88), ring(x, y, q.r + 0.02).reverse()], z: z + 0.17 })
      const n = Math.round(q.r * 9)
      for (let i = 0; i < n; i++) {
        const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU]
        const g = (a + b) / 2
        // Round a wide one there is room for people too: then it falls in three places only.
        if (q.r >= 6 && (g + 0.4) % (TAU / 3) > 0.55) {
          continue
        }
        level.falls.push({
          a: [x + Math.cos(a) * (q.r + 0.03), y + Math.sin(a) * (q.r + 0.03)],
          b: [x + Math.cos(b) * (q.r + 0.03), y + Math.sin(b) * (q.r + 0.03)],
          top: z + 0.17,
          bottom: Math.max(low, z - 6 - q.r * 1.6),
          out: [-Math.cos(g), -Math.sin(g)],
        })
      }
      for (let i = 0; i < Math.round(q.r * 2); i++) {
        const a = (i / Math.round(q.r * 2)) * TAU
        m.sticks.push({
          x: x + Math.cos(a) * (q.r + 0.95),
          y: y + Math.sin(a) * (q.r + 0.95),
          z: z + 0.24,
          ball: k.many('ball'),
        })
        k.at(x + Math.cos(a) * (q.r + 0.95), y + Math.sin(a) * (q.r + 0.95), z + 0.24, a, (i * 0.37) % 1).put(
          'ball',
          0,
          0,
          0,
          0.13,
          0.13,
          0.13,
          '#cff6ff',
          lamp(6, 0.1),
        )
      }
      if (q.r >= 6) {
        galleries(m, q)
      }
      put(
        `${d} through hole, ${deep} deep${of}`,
        'a waterfall. Nobody has found the other end',
        'The Great Bore Falls',
        2,
        q.r,
      )
      if (falls === 1 || !level.sights.some((s) => s.id === 'falls')) {
        level.sights.push({
          id: 'falls',
          label: 'Bore Falls',
          icon: 'drop',
          tone: 'sky',
          at: [x, y, z - q.r * 0.7],
          from: [0, 0],
          far: Math.max(14, q.r * 4.2),
          lift: 1.0,
        })
      }
    } else if (job === 'theatre') {
      level.stages.push({
        x,
        y,
        z: S.amphitheatre(k, x, y, z, wide, q.r, must(q.wide, 'wide').depth, rng),
        r: q.r * 0.9,
      })
      m.shows.push({
        x,
        y,
        z,
        r: wide,
        name: q.set ? `Counterbore Theater No. ${q.set.n + 1}` : 'The Counterbore Theater',
      })
      if (q.real && m.trade) {
        cards.set(
          q.set ? `Counterbore Theater No. ${q.set.n + 1}` : 'The Counterbore Theater',
          loreCard('theatre', m.trade.talk),
        )
      }
      put(
        `Ø${m.mm(wide * 2)} counterbore over a ${d} hole${of}`,
        'an amphitheater: the seats were already there',
        q.set ? `Counterbore Theater No. ${q.set.n + 1}` : 'The Counterbore Theater',
        0.8,
      )
      if (!level.sights.some((s) => s.id === 'theatre')) {
        level.sights.push({
          id: 'theatre',
          label: 'Theater',
          icon: 'mask-happy',
          at: [x, y, z],
          from: [0, 0],
          far: Math.max(9, wide * 5),
          lift: 0.9,
        })
      }
    } else if (job === 'park') {
      S.carPark(k, x, y, z, q.r, Math.min(q.depth, 14), rng)
      put(
        `${d} threaded hole, ${deep} deep${of}`,
        'a spiral parking garage. Right-hand thread, so exit is on the left',
        'Helix Parking (full)',
        1.6,
      )
    } else if (job === 'shaft') {
      galleries(m, q)
      put(`${d} through hole${of}`, 'the Shaft: apartments all the way down, view of the sky', 'The Shaft', 1)
    } else if (job === 'reservoir') {
      const wz = z - Math.min(1.1, q.depth * 0.45)
      level.moats.push({ loops: [ring(x, y, q.r)], z: wz })
      // The floor of the hole is under water now, so nothing else is built down there.
      const floor = f.plateaus[f.plateauAt(x, y)]
      if (floor && floor.z < z - 0.5 && floor.area < Math.PI * q.r * q.r * 1.1) {
        level.served.add(floor.id)
      }
      if (q.r > 5 && !level.sights.some((s) => s.id === 'lake')) {
        level.sights.push({
          id: 'lake',
          label: 'Blind Hole Reservoir',
          icon: 'sailboat',
          at: [x, y, wz],
          from: [0, 0],
          far: q.r * 3.2,
          lift: 0.62,
        })
      }
      k.at(x, y, z, 0, 0.5)
      const n = Math.round(q.r * 7)
      for (let i = 0; i < n; i++) {
        const [t, r] = [(i / n) * TAU, q.r + 0.16]
        m.copings.push({
          box: k.many('box') + i,
          x: x + Math.cos(t) * r,
          y: y + Math.sin(t) * r,
          z,
          dx: (-Math.sin(t) * Math.PI * r) / n,
          dy: (Math.cos(t) * Math.PI * r) / n,
        })
      }
      for (let i = 0; i < n; i++) {
        k.put(
          'box',
          Math.cos((i / n) * TAU) * (q.r + 0.16),
          Math.sin((i / n) * TAU) * (q.r + 0.16),
          0,
          0.26,
          (TAU * (q.r + 0.16)) / n + 0.03,
          0.26,
          i % 2 !== 0 ? '#d3c9b5' : '#c2b8a3',
          MATTE,
          (i / n) * TAU,
        )
      }
      anchor(level, x, y, wz, q.r, 2, rng)
      put(
        `${d} x ${deep} blind hole${of}`,
        'the reservoir. Holds water, being blind',
        q.set ? `Reservoir ${q.set.n + 1}` : 'Blind Hole Reservoir',
        0.5,
      )
    } else if (job === 'crater') {
      const lz = z - Math.min(1.3, q.depth * 0.45)
      // It wobbles, so a little of it is in the wall all round.
      level.land.lava.push({ x, y, z: lz, r: q.r * 1.07 })
      const floor = f.plateaus[f.plateauAt(x, y)]
      if (floor && floor.z < z - 0.5 && floor.area < Math.PI * q.r * q.r * 1.1) {
        level.served.add(floor.id)
      }
      // Slag round the mouth, and a few pieces that have not sunk yet.
      const n = Math.round(q.r * 9)
      for (let i = 0; i < n; i++) {
        const [a, out] = [((i + rng.range(-0.25, 0.25)) / n) * TAU, wide + rng.range(0.2, 0.34)]
        rock(k, x + Math.cos(a) * out, y + Math.sin(a) * out, z, rng.range(0.26, 0.46), rng, [
          '#4a4340',
          '#5a504a',
          '#3a3533',
        ])
      }
      for (let i = 0; i < 3 + q.r; i++) {
        const [a, out] = [rng.range(0, TAU), Math.sqrt(rng.next()) * q.r * 0.75]
        rock(k, x + Math.cos(a) * out, y + Math.sin(a) * out, lz, rng.range(0.14, 0.3), rng, ['#2a2422', '#3a302c'])
      }
      put(
        `${d} x ${deep} blind hole`,
        'a crater. Somebody plunged it dry and it never cooled down',
        'Dry Plunge Crater',
        0.8,
      )
      if (!level.sights.some((s) => s.id === 'crater')) {
        level.sights.push({
          id: 'crater',
          label: 'Dry Plunge Crater',
          icon: 'fire',
          tone: 'orange',
          at: [x, y, lz],
          from: [0, 0],
          far: Math.max(7, q.r * 3.4),
          lift: 0.8,
        })
      }
    } else if (job === 'gas') {
      S.gasHolder(k, x, y, z, q.r, rng.range(0.5, 1.4))
      k.put('tube', 0, 0, f.heightAt(x, y) - z, q.r * 1.7, q.r * 1.7, z - f.heightAt(x, y), '#7f8890')
      put(
        `${d} x ${deep} blind hole${of}`,
        'a gas holder',
        q.set ? `Gas Holder ${q.set.n + 1} of ${q.set.of}` : 'The Gas Holder',
        q.r * 1.7,
      )
    } else if (job === 'silo') {
      const h = q.r * rng.range(3, 3.6)
      // All the way down to the bottom of its hole, and up out of it.
      S.silo(k, x, y, z, q.r * 0.95, h, undefined, z - f.heightAt(x, y))
      put(
        `${d} x ${deep} blind hole${of}`,
        'a silo that fits like a pin',
        `Silo ${must(q.set, 'set').n + 1} of ${must(q.set, 'set').of}`,
        h,
      )
    } else if (job === 'flag') {
      // A pole as deep in the ground as its hole, and a third of that above it.
      const [low, h] = [f.heightAt(x, y) - z, q.depth * 0.36]
      k.at(x, y, z, 0, rng.next())
        .put('cyl', 0, 0, low, 0.13, 0.13, h - low, '#e6e2d6')
        .put('ball', 0, 0, h, 0.2, 0.2, 0.2, '#d8b24a', METAL)
        .put('tube', 0, 0, -0.04, q.r * 2, q.r * 2, 0.1, '#b9b0a0')
      put(
        `${d} x ${deep} blind hole${of}`,
        'a flagpole. The hole was the hard part',
        `Flagpole ${must(q.set, 'set').n + 1} of ${must(q.set, 'set').of}`,
        h,
      )
      level.places[level.places.length - 1]!.flag = [
        z + h,
        ['#d1495b', '#2e6f95', '#edae49', '#3f8f5f'][must(q.set, 'set').n % 4]!,
      ]
    } else if (job === 'well') {
      S.well(k, x, y, z, q.r, Math.min(1.4, q.depth * 0.5))
      put(
        `${d} ${q.through ? 'through' : 'blind'} hole, ${deep} deep${of}`,
        q.through ? 'the bottomless well. Bucket came back once' : 'the village well',
        q.real && q.set ? `Well ${q.set.n + 1} of ${q.set.of}` : q.through ? 'The Bottomless Well' : 'The Old Well',
        1.4,
      )
    } else {
      k.at(x, y, z, 0, 0.5)
        .put('tube', 0, 0, -0.06, wide * 2.3, wide * 2.3, 0.1, '#5d6066', METAL)
        .put('tube', 0, 0, 0.04, wide * 1.7, wide * 1.7, 0.012, '#3a3d44')
    }
  }
  // Bosses too small for a district are for towers, and the widest one on its own is for a tree.
  const lone = m.features
    .filter((q) => q.kind === 'boss' && !q.set && q.up.z ** 2 > 0.99 && q.r > 1.6 && q.r <= 5.2)
    .sort((a, b) => b.r - a.r)[0]
  for (const q of m.features) {
    if (q.kind !== 'boss' || q.up.z ** 2 < 0.99 || q.r < 1.2 || q.r > 5.2) {
      continue
    }
    const top = f.heightAt(q.at.x, q.at.y)
    if (!Number.isFinite(top) || top < q.at.z - 0.5 || top > q.at.z + 0.5) {
      continue
    }
    if (
      level.posts.some((o) => Math.hypot(o.x - q.at.x, o.y - q.at.y) < 1) ||
      level.islands.some((i) => Math.hypot(i.x - q.at.x, i.y - q.at.y) < i.r)
    ) {
      continue
    }
    // Its roots reach as far as there is boss.
    const h = Math.min(12, q.r * 3.6)
    if (q === lone && m.roof[f.at(q.at.x, q.at.y)]! > h + 1) {
      const [x, y] = [q.at.x, q.at.y]
      m.wonders.add('giant')
      level.plates.add([ring(x, y, q.r * 0.97)], top + 0.1, GRASS, 0.1)
      giantTree(k, x, y, top + 0.1, h, rng)
      for (let i = 0; i < q.r * 7; i++) {
        const [a, out] = [rng.range(0, TAU), q.r * rng.range(0.62, 0.86)]
        const [u, v] = [x + Math.cos(a) * out, y + Math.sin(a) * out]
        if (i % 3 !== 0) {
          flowers(k, u, v, top + 0.1, rng.range(0.24, 0.36), rng)
        } else {
          fern(k, u, v, top + 0.1, rng.range(0.3, 0.5), rng)
        }
      }
      m.spot('landmark', x, y, top, q.r * 0.8, h, 'The Old Datum', {
        use: 'park',
        place: m.place(
          `Ø${m.mm(q.r * 2)} boss, ${m.mm(q.depth)} tall`,
          'the oldest tree, on a hill of its own. Every distance in the city is measured from it',
          x,
          y,
          top,
          q.r,
        ),
      })
      level.sights.push({
        id: 'giant',
        label: 'The Old Datum',
        icon: 'tree',
        tone: 'green',
        at: [x, y, top + h * 0.45],
        from: [0, 0],
        far: h * 2.7,
        lift: 0.3,
      })
      level.served.add(f.plateauAt(x, y))
      m.keep(x, y, q.r)
      continue
    }
    level.posts.push({ x: q.at.x, y: q.at.y, r: q.r, z: top, kind: q.set ? q.set.id % 5 : undefined })
    const of = q.set ? `, one of ${q.set.of}` : ''
    m.place(
      `Ø${m.mm(q.r * 2)} boss, ${m.mm(q.depth)} tall${of}`,
      'a hill with a tower on it. Obviously',
      q.at.x,
      q.at.y,
      top,
      q.r,
    )
    level.served.add(f.plateauAt(q.at.x, q.at.y))
    m.keep(q.at.x, q.at.y, q.r)
  }
}
/** Windows and walkways round the inside of a wide shaft: rings of upright flats. */
const galleries = (m: Mayor, q: Feature) => {
  const { level, rng, part } = m
  const k = level.kit
  const [x, y, z] = [q.at.x, q.at.y, q.at.z]
  const n = Math.max(8, Math.round((q.r * TAU) / 0.8))
  const rows = Math.min(5, Math.floor((q.depth - 0.6) / 1.5))
  for (let j = 0; j < rows; j++) {
    const h = -1.5 - j * 1.5
    k.at(x, y, z, 0, rng.next())
    for (let i = 0; i < n; i++) {
      const g = ((i + 0.5) / n) * TAU
      if (q.r >= 6 && (g + 0.4) % (TAU / 3) < 0.75) {
        continue
      }
      // Only where the shaft still has its wall: another cut may have opened it, or it may get wider.
      const wall = [-0.05, 0.6].map((up) =>
        raycast(
          part,
          new Vector3(x + Math.cos(g) * (q.r - 0.6), y + Math.sin(g) * (q.r - 0.6), z + h + up),
          new Vector3(Math.cos(g), Math.sin(g), 0),
          1.2,
        ),
      )
      if (wall.some((v) => !v || Math.abs(v.distance - 0.6) > 0.12)) {
        continue
      }
      const lit = rng.chance(0.8)
      const w = (TAU * q.r) / n
      k.put(
        'box',
        Math.cos(g) * (q.r - 0.2),
        Math.sin(g) * (q.r - 0.2),
        h - 0.08,
        0.44,
        w + 0.03,
        0.08,
        '#b5a88f',
        MATTE,
        g,
      )
      k.put('box', Math.cos(g) * (q.r - 0.41), Math.sin(g) * (q.r - 0.41), h, 0.03, w + 0.02, 0.16, '#4d545e', MATTE, g)
      k.put(
        'box',
        Math.cos(g) * (q.r - 0.02),
        Math.sin(g) * (q.r - 0.02),
        h + 0.05,
        0.06,
        0.4,
        0.62,
        '#e6dcc6',
        MATTE,
        g,
      )
      k.put(
        'box',
        Math.cos(g) * (q.r - 0.05),
        Math.sin(g) * (q.r - 0.05),
        h + 0.05,
        0.05,
        0.28,
        0.5,
        lit ? '#a87a44' : '#33414f',
        lamp(lit ? 2.4 : 0, 0.02),
        g,
      )
    }
  }
}
