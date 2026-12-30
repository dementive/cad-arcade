/** What lies under the city: where water lands, what holds the overhangs up, and what hangs below. */
import { must } from '../../../core/must'
import { Vector3 } from 'three'
import { raycast } from '../../../core/surface'
import type { Mayor } from '../plan/build'
import { cards, loreCard } from '../plan/lore'
import { say } from '../plan/trade'
import { along } from '../streets/mapper'
import type { Pt } from '../streets/streetmap'
import * as S from './structures'

/** Water lands on whatever is under it: no fall goes through a ledge. The way it takes is the one the mesh in world.ts draws. */
export const land = (m: Mayor) => {
  const [from, to, dir] = [new Vector3(), new Vector3(), new Vector3()]
  for (const w of m.level.falls) {
    if (!w.out || !(w.bottom < w.top - 1)) {
      continue
    }
    for (let again = 0; again < 2; again++) {
      const high = w.top - w.bottom
      let hit = -Infinity
      for (const u of [0.03, 0.35, 0.65, 0.97]) {
        const at = (t: number, v: Vector3) =>
          v.set(
            w.a[0] + (w.b[0] - w.a[0]) * u + must(w.out, 'out')[0] * (0.06 + 0.75 * Math.sqrt(t)),
            w.a[1] + (w.b[1] - w.a[1]) * u + must(w.out, 'out')[1] * (0.06 + 0.75 * Math.sqrt(t)),
            w.top + 0.03 - high * t,
          )
        for (let i = 0; i < 9; i++) {
          at(i / 9, from)
          const far = dir.subVectors(at((i + 1) / 9, to), from).length()
          const q = raycast(m.part, from, dir.divideScalar(far), far)
          if (q && q.normal.z > 0.2) {
            hit = Math.max(hit, q.point.z)
            break
          }
        }
      }
      if (!(hit > w.bottom + 0.05)) {
        break
      }
      w.bottom = Math.min(hit, w.top - 0.4)
    }
  }
}
/** Once everything stands: every corbel as deep as what is below allows, and in nobody's way. */
export const holdUp = (m: Mayor) => {
  const { level, map } = m
  const cell = (x: number, y: number) => Math.floor(x / 4) * 10007 + Math.floor(y / 4)
  const feet = new Map<number, Array<Pt>>()
  for (const r of map.rails) {
    if (!r.dead && r.kind !== 'lift') {
      for (let s = 0; s <= r.path.length; s += 0.3) {
        const o = along(r.path, s)
        const c = cell(o.x, o.y)
        const here = feet.get(c)
        if (here) {
          here.push([o.x, o.y, o.z])
        } else {
          feet.set(c, [[o.x, o.y, o.z]])
        }
      }
    }
  }
  level.kit.corbels((x, y, z, nx, ny, out, wide, deep) => {
    const under = (px: number, py: number, slack: number) =>
      Math.abs((px - x) * nx + (py - y) * ny) < out / 2 + slack &&
      Math.abs((py - y) * nx - (px - x) * ny) < wide / 2 + slack
    let d = deep
    for (const q of level.lifts) {
      if (q.low < z - 0.3 && q.high > z - deep && under(q.x + q.nx * 0.75, q.y + q.ny * 0.75, 0.42)) {
        d = 0
      }
    }
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        for (const q of feet.get(cell(x + i * 4, y + j * 4)) ?? []) {
          if (q[2] < z - 0.05 && q[2] + 0.5 > z - deep && under(q[0], q[1], 0.25)) {
            d = Math.min(d, z - q[2] - 0.6)
          }
        }
      }
    }
    for (const b of map.buildings) {
      if (
        b.z < z - 0.1 &&
        b.z + b.height > z - deep &&
        b.footprint.some((q, i) => {
          const o = b.footprint[(i + 1) % b.footprint.length]!
          return [0, 0.25, 0.5, 0.75].some((t) => under(q[0] + (o[0] - q[0]) * t, q[1] + (o[1] - q[1]) * t, 0.12))
        })
      ) {
        d = Math.min(d, z - b.z - b.height - 0.2)
      }
    }
    return d
  })
}
/** Under the city there is no town. Things hang there, the right way up. */
export const underside = (m: Mayor) => {
  const { level, rng, part } = m
  const k = level.kit
  const up = new Vector3(0, 0, 1)
  const roofs: Array<{ x: number; y: number; z: number }> = []
  const { min, size } = part
  for (let i = 0; i < 900 && roofs.length < 90; i++) {
    const o = new Vector3(min.x + rng.next() * size.x, min.y + rng.next() * size.y, min.z - 5)
    const hit = raycast(part, o, up)
    if (!hit || hit.normal.z > -0.96) {
      continue
    }
    if (roofs.some((r) => Math.hypot(r.x - o.x, r.y - o.y) < 6)) {
      continue
    }
    // Room to hang something: nothing close to the side.
    if (
      (
        [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const
      ).some(([x, y]) => {
        const q = raycast(part, new Vector3(o.x + x * 1.2, o.y + y * 1.2, min.z - 5), up)
        return !q || Math.abs(q.point.z - hit.point.z) > 0.4
      })
    ) {
      continue
    }
    roofs.push({ x: o.x, y: o.y, z: hit.point.z })
  }
  if (roofs.length === 0) {
    return
  }
  const place = m.place(
    'underside',
    'left alone, on advice from gravity. Only things that like to hang',
    roofs[0]!.x,
    roofs[0]!.y,
    min.z,
    20,
  )
  // An airship calls at the lowest edge, and nothing else hangs where its dock goes.
  const e = roofs.reduce((a, b) =>
    Math.hypot(b.x - part.center.x, b.y - part.center.y) > Math.hypot(a.x - part.center.x, a.y - part.center.y) ? b : a,
  )
  const angle = Math.atan2(e.y - part.center.y, e.x - part.center.x)
  const docked = (r: { x: number; y: number }, wide: number) => {
    const along = (r.x - e.x) * Math.cos(angle) + (r.y - e.y) * Math.sin(angle)
    // The ship itself, moored at the end of it, is wider and swings a little.
    return (
      along > -wide - 1 &&
      along < wide + 20 &&
      Math.abs((r.y - e.y) * Math.cos(angle) - (r.x - e.x) * Math.sin(angle)) < wide + (along > 8 - wide ? 2.6 : 0.8)
    )
  }
  /** What hangs where, and how far out it reaches. */
  const hung: Array<{ x: number; y: number; r: number }> = []
  let gardens = 0
  roofs.forEach((r, i) => {
    if (i % 5 === 0 && gardens < 9) {
      const [most, drop] = [rng.range(4.4, 7), 1.2 + rng.range(4, 9) * 0.5]
      if (docked(r, most * 0.61)) {
        return
      }
      // Every post has to come out of the rock with all of its head, whatever shape the rock is there. If not this way round, then another, or smaller.
      const rock =
        (turn: number) =>
        (u: number, v: number, wide = 0) => {
          let [low, high] = [Infinity, -Infinity]
          for (const [a = 0, b = 0] of wide !== 0
            ? [
                [0, 0],
                [1, 1],
                [1, -1],
                [-1, 1],
                [-1, -1],
              ]
            : [[0, 0]]) {
            const [p, q] = [u + a * wide, v + b * wide]
            const hit = raycast(
              part,
              new Vector3(
                r.x + p * Math.cos(turn) - q * Math.sin(turn),
                r.y + p * Math.sin(turn) + q * Math.cos(turn),
                min.z - 5,
              ),
              up,
            )
            if (!hit || hit.normal.z > -0.6) {
              return null
            }
            low = Math.min(low, hit.point.z - r.z)
            high = Math.max(high, hit.point.z - r.z)
          }
          return high - low < 0.4 ? high : null
        }
      const from = rng.range(0, 1.5)
      const fits = (w: number, turn: number) => {
        const { t, u, v } = S.gardenPosts(w)
        const over = rock(turn)
        return (
          [-u, u].every((a) =>
            [-v, v].every((b) => {
              const h = over(a, b, t * 1.05)
              return h !== null && Math.abs(h) < 1.6
            }),
          ) && [-0.5, 0, 0.5].every((a) => [-0.35, 0, 0.35].every((b) => (over(a * w, b * w) ?? 0) > 2.2 - drop))
        )
      }
      let [w, turn] = [0, from]
      for (const e of [most, most * 0.8, 4, 3.4]) {
        for (let j = 0; j < 9 && w === 0; j++) {
          if (fits(e, from + j * 0.35)) {
            w = e
            turn = from + j * 0.35
          }
        }
      }
      if (w === 0) {
        return
      }
      gardens++
      hung.push({ ...r, r: w * 0.61 })
      const { t } = S.gardenPosts(w)
      S.hangingGarden(k, r.x, r.y, r.z, drop, w, turn, (u, v) => rock(turn)(u, v, v !== 0 ? t * 1.05 : 0), rng)
      const below = m.trade && raycast(part, new Vector3(r.x, r.y, r.z - 1), up)
      const cut = below ? must(m.trade, 'trade').under(must(m.trade, 'trade').regionAt(below.triangle)) : null
      const croft = !!cut && r.z > min.z + 2
      if (croft && m.trade) {
        cards.set('The Undercroft', loreCard('undercroft', m.trade.talk))
      }
      m.spot(
        'landmark',
        r.x,
        r.y,
        r.z - drop - 0.4,
        w / 2,
        1.4,
        croft ? 'The Undercroft' : 'The Hanging Gardens of Datum A',
        {
          bracket: true,
          use: 'cliff',
          place: croft
            ? m.place(
                `${cut.type.replace(/_/g, ' ').replace('tslot', 'T-slot')}${(cut.undercut ?? 0) !== 0 ? `, ${say(cut.undercut ?? 0)} mm under` : ''}${cut.dir.z > 0.9 ? '' : ', seen from the side'}`,
                'the undercroft: a garden for people who burn easily',
                r.x,
                r.y,
                r.z,
                w / 2,
              )
            : place,
        },
      )
      level.glows.push({ x: r.x, y: r.y, z: r.z - drop, a: 0.8 })
    } else if (docked(r, 0.4)) {
      return
    } else if (i % 5 === 1 || i % 5 === 2) {
      S.lanterns(k, r.x, r.y, r.z, rng.range(3.5, 9), rng)
      hung.push({ ...r, r: 0.4 })
    } else if (i % 5 === 3) {
      const [mark, len] = [k.mark(), rng.range(3, 7)]
      S.roots(k, r.x, r.y, r.z, len, rng)
      hung.push({ ...r, r: 0.9 })
      // Not down somebody's chimney.
      if (
        m.map.buildings.some(
          (b) =>
            b.z < r.z &&
            b.z + b.height > r.z - len - 0.5 &&
            b.footprint.some((q) => Math.hypot(q[0] - r.x, q[1] - r.y) < 2.2),
        )
      ) {
        k.undo(mark)
      }
    } else if (level.bats.length < 4) {
      level.bats.push({ x: r.x, y: r.y, z: r.z - 3.5, room: 6, roost: 3.3 })
    }
  })
  for (const b of level.bats) {
    for (const h of hung) {
      b.room = Math.min(b.room, Math.hypot(h.x - b.x, h.y - b.y) - h.r - 0.5)
    }
    for (let a = 0; a < 6.2; a += 0.262) {
      for (const u of [-1.4, 0, 1.4]) {
        b.room = Math.min(
          b.room,
          (raycast(part, new Vector3(b.x, b.y, b.z + u), new Vector3(Math.cos(a), Math.sin(a), 0), 8)?.distance ?? 8) -
            0.5,
        )
      }
    }
    b.room = Math.max(0.5, b.room)
    // The ceiling may slope: the lowest of it above any of them.
    for (let a = 0; a < 6.2; a += 0.524) {
      for (const u of [0.55, 1.15]) {
        b.roost = Math.min(
          b.roost,
          (raycast(part, new Vector3(b.x + Math.cos(a) * u, b.y + Math.sin(a) * u, b.z), new Vector3(0, 0, 1), 5)
            ?.distance ?? 5) - 0.2,
        )
      }
    }
  }
  const flown = level.bats.map((b) => ({ x: b.x, y: b.y, r: 2.4 }))
  const taken = [...flown, ...hung]
  m.nursery.hang(
    roofs,
    taken,
    (at, r) =>
      !docked(at, r) &&
      !m.map.buildings.some(
        (b) => b.z < min.z + 0.5 && Math.hypot(b.footprint[0]![0] - at.x, b.footprint[0]![1] - at.y) < 3 + r,
      ),
  )
  // The inspection cradle runs along the longest clear stretch, if there is one: bats get out of the way, houses do not.
  const solid = taken.slice(flown.length)
  for (const b of level.bats) {
    for (const h of solid) {
      b.room = Math.max(0.5, Math.min(b.room, Math.hypot(h.x - b.x, h.y - b.y) - h.r - 0.5))
    }
  }
  let best: { a: [number, number, number]; b: [number, number, number]; l: number } | null = null
  for (let t = 0; t < 120; t++) {
    const r = rng.pick(roofs)
    const [dx, dy] = rng.pick([
      [1, 0],
      [0, 1],
    ])
    let l = 0
    for (; l < 60; l += 2) {
      const q = raycast(part, new Vector3(r.x + dx * (l + 2), r.y + dy * (l + 2), min.z - 5), up)
      if (!q || Math.abs(q.point.z - r.z) > 0.1 || q.normal.z > -0.98) {
        break
      }
    }
    if (l <= 12) {
      continue
    }
    // The longest piece of it with nothing hanging in the way.
    let [s0, s1] = [0, 0]
    for (let s = 0, from = 0; s <= l; s += 0.5) {
      if (solid.some((h) => Math.hypot(h.x - r.x - dx * s, h.y - r.y - dy * s) < h.r + 1.3)) {
        from = s + 0.5
      } else if (s - from > s1 - s0) {
        ;[s0, s1] = [from, s]
      }
    }
    const worth = s1 - s0
    if (worth > 7 && (!best || worth > best.l)) {
      best = { a: [r.x + dx * s0, r.y + dy * s0, r.z], b: [r.x + dx * s1, r.y + dy * s1, r.z], l: worth }
    }
  }
  const g = best
  if (g) {
    S.gantryRails(k, g.a, g.b)
    level.gantry = { a: g.a, b: g.b }
  }
  S.airshipDock(k, e.x, e.y, e.z, angle, 10)
  level.dock = { x: e.x + Math.cos(angle) * 10, y: e.y + Math.sin(angle) * 10, z: e.z - 1.5, angle }
  m.spot('landmark', e.x, e.y, e.z - 1.5, 0.9, 1.2, 'Airship Dock (mind the everything)', {
    bracket: true,
    use: 'cliff',
    place,
  })
  level.sights.push({
    id: 'under',
    label: 'Below',
    icon: 'arrow-fat-line-down',
    tone: 'violet',
    at: [part.center.x, part.center.y, min.z + 1],
    from: [0.5, -0.85],
    far: Math.max(size.x, size.y) * 1.05,
    lift: -0.34,
  })
}
