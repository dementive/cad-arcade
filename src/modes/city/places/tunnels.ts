/** Holes in walls: tunnels for trains and roads, caves and water coming out of small openings. */
import { must } from '../../../core/must'
import { Vector3 } from 'three'
import { raycast } from '../../../core/surface'
import type { Mayor } from '../plan/build'
import type { Feature } from '../plan/features'
import { BLOCKS, held, METAL, PLANKS, lamp } from '../render/kit'
import { cards, loreCard } from '../plan/lore'
import { say } from '../plan/trade'
import * as S from './structures'

/** Holes in walls: trains go through the long ones, water comes out of the small ones, somebody lives in the rest. */
const HANGAR = [
  'an airship hangar',
  'the airship’s spare room',
  'a hangar. The airship does not know',
  'the wine cellar. It was round and dark already',
]
const CAVE = [
  'a smugglers’ cave. Everyone knows. Nobody says',
  'the other smugglers’ cave. They compete',
  'a hermit. Please knock',
  'where the bats go to be alone',
  'a cheese cave. The cheese also has holes',
]
export const tunnels = (m: Mayor) => {
  const { level, rng, part } = m
  const k = level.kit
  const list = m.features
    .filter(
      (q) =>
        q.r > 0.7 &&
        Math.abs(q.up.z) < 0.05 &&
        ['through hole', 'blind hole', 'counterbore', 'threaded hole'].includes(q.kind),
    )
    .sort((a, b) => b.r * b.depth - a.r * a.depth)
  // The one a tool has to reach furthest for, in its own diameters, is the end of the world.
  const reach = (q: Feature) =>
    Math.max(
      0,
      ...(q.real ?? [])
        .filter((s) => (s.diameter ?? 0) !== 0 && s.reach > (s.diameter ?? 0) * 8)
        .map((s) => s.reach / must(s.diameter, 'diameter')),
    )
  let remote = m.trade ? Math.max(0, ...list.map(reach)) : 0
  let drains = 0
  let hangars = 0
  let caves = 0
  let grotto = false
  let n = 0
  for (const q of list) {
    if (n > 26) {
      break
    }
    const mouth = (sign: number) => {
      const at = q.at.clone().addScaledVector(q.up, sign > 0 ? 0 : -q.depth)
      return { x: at.x, y: at.y, z: at.z, nx: q.up.x * sign, ny: q.up.y * sign }
    }
    const open = (e: ReturnType<typeof mouth>) =>
      !raycast(part, new Vector3(e.x + e.nx * 0.2, e.y + e.ny * 0.2, e.z), new Vector3(e.nx, e.ny, 0), 5)
    const a = mouth(1)
    const b = mouth(-1)
    const oa = open(a)
    const ob = q.through && open(b)
    if (!oa && !ob) {
      continue
    }
    n++
    const d = `Ø${m.mm(q.r * 2)} ${q.through ? 'cross hole, right through' : `cross hole, ${m.mm(q.depth)} deep`}`
    const r = q.wide?.r ?? q.r
    // In a wide bore the line runs along the floor; in a narrow one the track fills it.
    const floors = Array.from(
      { length: 20 },
      (_, i) =>
        raycast(part, q.at.clone().addScaledVector(q.up, -q.depth * ((i + 0.5) / 20)), new Vector3(0, 0, -1), q.r * 1.2)
          ?.distance ?? Infinity,
    )
    // A stepped bore is as wide as its narrowest stretch: the line stays level, on piers where the floor drops away.
    const least = Math.min(...floors)
    const stepped = least < q.r - 0.15
    const snug = stepped ? least : q.r
    const wideBore = snug > 2.4
    const drop = wideBore ? Math.sqrt(snug * snug - 1.7 * 1.7) - 0.04 : snug * 0.62
    // A platform outside needs wall under the mouth for its braces.
    // And no metal where the platform goes: some bores get narrower at the mouth.
    const air = (e: ReturnType<typeof mouth>) =>
      [0.5, 2, 4, 6.5].every(
        (t) =>
          !(
            (raycast(part, new Vector3(e.x + e.nx * t, e.y + e.ny * t, e.z - drop + 0.3), new Vector3(0, 0, 1))?.normal
              .z ?? -1) > 0
          ),
      )
    const braced = (e: ReturnType<typeof mouth>) =>
      air(e) &&
      [0.5, 1].every((t) =>
        raycast(
          part,
          new Vector3(e.x + e.nx * 0.8, e.y + e.ny * 0.8, e.z - drop - 0.1 - 3.75 * t),
          new Vector3(-e.nx, -e.ny, 0),
          1.4,
        ),
      )
    // A ring of stones needs wall behind all of it: not on a round part, not on the end of a pipe.
    const rimmed = (e: ReturnType<typeof mouth>) => {
      let ok = 0
      for (let i = 0; i < 12; i++) {
        const [c, h] = [Math.cos(i * 0.5236) * r * 1.12, Math.sin(i * 0.5236) * r * 1.12]
        if (
          raycast(
            part,
            new Vector3(e.x + e.nx * 0.7 - e.ny * c, e.y + e.ny * 0.7 + e.nx * c, e.z + h),
            new Vector3(-e.nx, -e.ny, 0),
            1.3,
          )
        ) {
          ok++
        }
      }
      return ok > 9
    }
    const solid = floors.filter((d) => d < Infinity).length > 15
    if (
      oa &&
      ob &&
      snug > 1.25 &&
      q.depth < 260 &&
      level.shuttles.length < 2 &&
      (wideBore ? q.depth > 18 : braced(a) && braced(b)) &&
      solid
    ) {
      const outs = [a, b].map((e) => (braced(e) ? 7 : -0.5))
      const p0 = new Vector3(a.x + a.nx * outs[0]!, a.y + a.ny * outs[0]!, a.z - drop)
      const p1 = new Vector3(b.x + b.nx * outs[1]!, b.y + b.ny * outs[1]!, b.z - drop)
      level.shuttles.push({ a: p0, b: p1, into: Math.max(0, outs[0]!), outof: outs[0]! + q.depth, r: snug })
      if (wideBore || stepped) {
        k.at((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2 - drop, Math.atan2(a.ny, a.nx), 0.5).put(
          'box',
          0,
          0,
          -0.16,
          q.depth,
          0.9,
          0.16,
          '#a9a39a',
        )
        for (const s of [-0.18, 0.18]) {
          k.put('box', 0, s, 0, q.depth, 0.05, 0.05, '#c3c7cc', METAL)
        }
        if (stepped) {
          floors.forEach((f, i) => {
            if (i % 2 !== 0 && f < Infinity && f - drop > 0.4) {
              k.put(
                'block',
                q.depth * (0.5 - (i + 0.5) / 20),
                0,
                drop - f - 0.05,
                0.5,
                0.8,
                f - drop - 0.05,
                '#8f867a',
                held(BLOCKS),
              )
            }
          })
        }
      }
      const place = m.place(d, 'the Cross Hole Line. It was the cheapest tunnel ever dug', a.x, a.y, a.z, r)
      for (const [e, out = 0] of [
        [a, outs[0]],
        [b, outs[1]],
      ] as const) {
        if (rimmed(e)) {
          S.portal(k, e, e.z, r)
        }
        if (out < 0) {
          // No wall to hang a platform on: the station is indoors, on the floor of the bore.
          k.at(e.x, e.y, e.z - drop, Math.atan2(e.ny, e.nx), 0.5)
          S.halt(k, -7.2, -1.2)
          m.spot(
            'landmark',
            e.x - e.nx * 4.2,
            e.y - e.ny * 4.2,
            e.z - drop,
            2,
            1.4,
            e === a ? 'Bore Halt (indoors)' : 'Bore Halt (the other end)',
            { bracket: true, use: 'cliff', place },
          )
          level.glows.push({ x: e.x - e.nx * 3, y: e.y - e.ny * 3, z: e.z - drop + 1, a: 1.6 })
          continue
        }
        // Track on a braced pier, and a platform.
        k.at(e.x, e.y, e.z - drop, Math.atan2(e.ny, e.nx), 0.5)
        k.put('block', out / 2, 0, -0.16, out, 0.9, 0.16, '#8f867a', BLOCKS)
        for (const s of [-0.18, 0.18]) {
          k.put('box', out / 2, s, 0, out, 0.05, 0.05, '#c3c7cc', METAL)
        }
        S.halt(k, 1.7, out - 0.1)
        for (let u = 0.3; u < out; u += 0.6) {
          k.put('box', u, 0, -0.02, 0.1, 0.7, 0.04, '#6a5140')
        }
        // Three timber trusses down to stones in the wall, under the track and under the platform.
        for (const v of [-1.2, -0.38, 0.38]) {
          k.bar('box', [out * 0.86, v, -0.2], [0, v, -out * 0.55], 0.26, '#7d6345', held())
            .bar('box', [out * 0.45, v, -0.2], [0, v, -out * 0.28], 0.2, '#7d6345', held())
            .bar('box', [out * 0.43, v, -0.16], [out * 0.43, v, -out * 0.27], 0.16, '#7d6345', held())
          k.put('block', 0.12, v, -out * 0.62, 0.36, 0.46, 0.62, '#8f867a', held(BLOCKS)).put(
            'block',
            out / 2,
            v,
            -0.34,
            out,
            0.2,
            0.2,
            '#7d6345',
            held(),
          )
        }
        for (const t of [0.3, 0.6]) {
          k.put('block', out * t, -0.41, -out * 0.55 * (1 - t / 0.86) - 0.3, 0.16, 1.7, 0.16, '#7d6345', held())
        }
        m.spot(
          'landmark',
          e.x + e.nx * 3.5,
          e.y + e.ny * 3.5,
          e.z - drop,
          2,
          1.4,
          e === a ? 'Portal station (east-ish)' : 'Portal station (the other one)',
          { bracket: true, use: 'cliff', place },
        )
        level.glows.push({ x: e.x + e.nx * 3, y: e.y + e.ny * 3, z: e.z, a: 1.6 })
      }
      if (level.shuttles.length === 1) {
        level.sights.push({
          id: 'tunnel',
          label: 'Cross Hole Line',
          icon: 'subway',
          at: [a.x, a.y, wideBore ? a.z - drop + 1 : a.z],
          from: [a.nx, a.ny],
          far: 20,
          lift: 0.3,
        })
      }
      continue
    }
    for (const [e, ok] of [
      [a, oa],
      [b, ob],
    ] as const) {
      if (!ok || !rimmed(e)) {
        continue
      }
      if (remote !== 0 && reach(q) === remote) {
        const s = must(
          must(q.real, 'real').find((v) => (v.diameter ?? 0) !== 0 && v.reach / (v.diameter ?? 0) === remote),
        )
        remote = 0
        const place = m.place(
          `${d}. A tool needs ${m.mm(s.reach * part.scale)} mm of reach for it, ${reach(q).toFixed(0)} diameters`,
          'the most remote address in town, counted in diameters, and the worst commute',
          e.x,
          e.y,
          e.z,
          r,
        )
        S.portal(k, e, e.z, r, false)
        const a = Math.atan2(e.ny, e.nx)
        // A doorstep, a letter box and a lamp left on.
        S.outrigger(k.at(e.x, e.y, e.z - r * 0.8 - 0.03, a + Math.PI / 2, 0.5), 1.15, 0.9, r * 0.2 + 0.7)
        k.at(e.x, e.y, e.z - r * 0.8, a, 0.5).put('block', 0.55, 0, -0.1, 1.3, 1.3, 0.1, '#a88a62', PLANKS)
        k.put('box', 1.05, 0.45, 0, 0.05, 0.05, 0.42, '#6d5a45')
          .put('box', 1.05, 0.45, 0.42, 0.24, 0.15, 0.16, '#c8462c')
          .put('box', 1.05, -0.5, 0, 0.04, 0.04, 0.75, '#3a3d44')
          .put('ball', 1.05, -0.5, 0.75, 0.16, 0.16, 0.16, '#ffd08a', lamp(8, 0.1))
        cards.set('The Last Address', loreCard('remote', must(m.trade, 'trade').talk))
        m.spot(
          'landmark',
          e.x + e.nx * 0.4,
          e.y + e.ny * 0.4,
          e.z - r,
          Math.max(0.9, r),
          Math.max(1.4, r * 2),
          'The Last Address',
          { bracket: true, use: 'cliff', place },
        )
        level.notices.push({
          x: e.x + e.nx * 0.08 - e.ny * (r + 1.2),
          y: e.y + e.ny * 0.08 + e.nx * (r + 1.2),
          z: e.z - 0.2,
          head: `REACH ${say(s.reach)} mm`,
          line: `Ø${say(must(s.diameter, 'diameter'))}. ${reach(q).toFixed(0)} diameters from anybody`,
          paint: ['#3b2a1a', '#f0cf8a'],
          w: 1,
          wall: [e.nx, e.ny],
        })
        level.sights.push({
          id: 'remote',
          label: 'The Last Address',
          icon: 'mailbox',
          at: [e.x, e.y, e.z],
          from: [e.nx, e.ny],
          far: 9,
          lift: 0.25,
        })
        level.glows.push({ x: e.x + e.nx, y: e.y + e.ny, z: e.z, a: 1 })
        continue
      }
      // The first blind one people can stand up in is the pretty one.
      const glows = !grotto && !q.through && q.depth > 2 && r > 0.9
      if (glows) {
        grotto = true
      }
      const place = m.place(
        d,
        glows
          ? 'a glowing cave. The crystals grew from the coolant nobody blew out'
          : q.r > 2
            ? HANGAR[hangars++ % HANGAR.length]!
            : drains < 5 && q.r < 1.7
              ? 'the storm drain'
              : CAVE[caves++ % CAVE.length]!,
        e.x,
        e.y,
        e.z,
        r,
      )
      S.portal(k, e, e.z, r, false)
      if (!glows && drains < 5 && q.r < 1.7) {
        drains++
        const [tx, ty] = [-e.ny, e.nx]
        const w = q.r * 0.62
        const low = raycast(part, new Vector3(e.x + e.nx * 0.9, e.y + e.ny * 0.9, e.z), new Vector3(0, 0, -1))
        level.falls.push({
          a: [e.x + tx * w, e.y + ty * w],
          b: [e.x - tx * w, e.y - ty * w],
          top: e.z - q.r * 0.55,
          bottom: Math.max(low?.point.z ?? -Infinity, e.z - 22),
          out: [e.nx, e.ny],
        })
        k.at(e.x, e.y, e.z - q.r * 0.6, Math.atan2(e.ny, e.nx), 0.5).put(
          'box',
          -0.4,
          0,
          -0.05,
          1,
          q.r * 1.5,
          0.08,
          '#4aa3a8',
          [0.4, 0.04, 0.1, 0.2],
        )
        m.spot('cliff', e.x, e.y, e.z - r, r, r * 2, 'Storm Drain (do not swim)', {
          bracket: true,
          use: 'cliff',
          place,
        })
      } else {
        // A floor, a lamp and something that fell off a lorry.
        k.at(e.x, e.y, e.z - r * 0.6, Math.atan2(e.ny, e.nx), 0.5)
        const deep = Math.min(q.depth, 4)
        k.put('block', -deep / 2 + 0.7, 0, -0.1, deep + 1.4, r * 1.5, 0.1, '#a88a62', PLANKS)
          .put('box', -0.8, r * 0.7, 0, 0.05, 0.05, 0.62, '#6d5a45')
          .put('box', -0.8, r * 0.7, 0.6, 0.12, 0.12, 0.15, '#ffb765', lamp(9, 0.2))
          .put('pool', 0.3, 0, 0.02, r * 3, r * 3, 1, '#ff9d45', [1.4, 0.05, 0, 0])
        if (!glows) {
          for (let i = 0; i < 4; i++) {
            k.put(
              'box',
              rng.range(-deep + 0.6, 0.3),
              rng.range(-0.5, 0.5) * r,
              0,
              0.34,
              0.3,
              0.28,
              rng.pick(['#9a7a52', '#7d6345', '#5f7a56']),
              PLANKS,
            )
          }
        } else {
          // Crystals, each rooted in the wall of the bore wherever that really is.
          const tints = ['#7fe8ff', '#a08cff', '#ff8fd8', '#8fffd0']
          for (let i = 0; i < 30; i++) {
            // Thickest low on the walls, beside the floor; a few hang from the roof.
            const [u, side] = [rng.range(0.4, Math.min(q.depth - 0.3, 5.5)), rng.chance(0.5) ? 1 : -1]
            const g = i % 4 !== 0 ? Math.PI / 2 - side * rng.range(1.2, 1.95) : Math.PI / 2 - side * rng.range(0, 0.8)
            const [c, s] = [Math.cos(g), Math.sin(g)]
            const wall = raycast(
              part,
              new Vector3(e.x - e.nx * u, e.y - e.ny * u, e.z),
              new Vector3(-e.ny * c, e.nx * c, s),
              r * 1.2,
            )
            if (!wall) {
              continue
            }
            const [w, tint, big] = [
              wall.distance + 0.06,
              tints[Math.floor(u * 0.8) % tints.length]!,
              rng.range(0.28, 0.5) * Math.min(r, 2.2),
            ]
            // A bunch from one root: one long, the others leaning away from it.
            const root = [-u, w * c, w * s + r * 0.6] satisfies [number, number, number]
            k.bar('rock', root, [root[0], root[1] - big * 0.3 * c, root[2] - big * 0.3 * s], big * 0.95, '#77747f')
            for (let j = 0; j < 5; j++) {
              const [turn, len] = [j * 1.257 + i, j !== 0 ? rng.range(0.35, 0.7) : 1]
              const [along, round] = [j !== 0 ? Math.cos(turn) * 0.42 : 0, j !== 0 ? Math.sin(turn) * 0.42 : 0]
              k.bar(
                'spire',
                root,
                [
                  root[0] + along * big,
                  root[1] - big * len * c - round * big * s,
                  root[2] - big * len * s + round * big * c,
                ],
                big * (j !== 0 ? 0.2 : 0.27),
                tint,
                lamp(3, 0.16),
              )
            }
          }
        }
        // One stone under a small floor, three under a wide one.
        for (const v of r > 1.6 ? [-0.5, 0, 0.5] : [0]) {
          S.outrigger(
            k.at(
              e.x - e.ny * v * r,
              e.y + e.nx * v * r,
              e.z - r * 0.6 - 0.03,
              Math.atan2(e.ny, e.nx) + Math.PI / 2,
              0.5,
            ),
            1.3,
            r > 1.6 ? r * 0.26 : r,
            r * 0.4 + 0.8,
          )
        }
        if (glows) {
          level.sights.push({
            id: 'grotto',
            label: 'Glow Grotto',
            icon: 'diamond',
            tone: 'sky',
            at: [e.x, e.y, e.z],
            from: [e.nx, e.ny],
            far: Math.max(5, r * 4.5),
            lift: 0.12,
          })
        }
        m.spot(
          'cliff',
          e.x,
          e.y,
          e.z - r,
          r,
          r * 2,
          glows
            ? 'Glow Grotto (mind the crystals)'
            : q.r > 2
              ? `Hangar ${hangars} (${['nothing in it', 'also nothing in it', 'something in it, under a sheet', 'do not ask'][(hangars - 1) % 4]!})`
              : ['The Smugglers’ Hole', 'The Rival Smugglers’ Hole', 'The Hermitage', 'Bat Row', 'The Cheese Bore'][
                  (caves - 1) % 5
                ],
          { bracket: true, use: 'cliff', place },
        )
      }
      level.glows.push({ x: e.x + e.nx, y: e.y + e.ny, z: e.z, a: 1 })
    }
  }
}
