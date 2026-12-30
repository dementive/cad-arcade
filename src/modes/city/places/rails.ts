/** The railway round the outside of the ground and its stations. */
import { borderCells, distanceTo, flood, GRASS, type Mayor, quad } from '../plan/build'
import { contours, type P2, pathLength, type Plateau, resample, signedArea, smoothLoop } from '../streets/grid'
import { BLOCKS, METAL, lamp } from '../render/kit'
import { pathTo } from './climb'
import { enrol } from '../streets/registry'
import { cumulative, lineSample } from '../streets/roads'
import type { Pt } from '../streets/streetmap'
import * as S from './structures'

/** The railway round the outside of the ground, with a station or three on the town side. */
export const railway = (m: Mayor, p: Plateau) => {
  const { f, level } = m
  if (level.rail) {
    return false
  }
  const outside = flood(f, borderCells(f), (n) => f.height[n]! < p.z - 0.1)
  const away = distanceTo(f, (n) => !((outside[n] ?? 0) === 0))
  const loops = contours(f, (n) => away[n]!, 1.02).sort((a, b) => signedArea(b) - signedArea(a))
  if (!loops[0] || pathLength(loops[0], true) < 90) {
    return false
  }
  const loop = smoothLoop(resample(loops[0], 0.4, true), 30)
  if (loop.filter(([x, y]) => Math.abs(f.heightAt(x, y) - p.z) > 0.6).length > loop.length * 0.01) {
    return false
  }
  level.rail = loop
  level.railZ = p.z
  // The country goes on under the sleepers, right to the brink.
  level.plates.add(
    contours(
      f,
      m.laid((n) => (f.comp[n] === p.id + 1 ? 2.3 - away[n]! : -1)),
      0,
      m.round(p),
    ),
    p.z + 0.014,
    GRASS,
  )
  level.plates.strip(loop, p.z + 0.05, 0.42, 0.05, '#8d8272', true)
  const k = level.kit
  const n = loop.length
  for (let i = 0; i < n; i++) {
    const [ax, ay] = loop[i]!
    const [bx, by] = loop[(i + 1) % n]!
    const a = Math.atan2(by - ay, bx - ax)
    const l = Math.hypot(bx - ax, by - ay)
    k.at(ax, ay, p.z + 0.05, a, 0.6)
    k.put('box', 0, 0, 0, 0.09, 0.66, 0.03, '#6a5140')
    // Rails in longer lengths.
    if (i % 2 === 0) {
      for (const y of [-0.2, 0.2]) {
        k.put('box', l, y, 0.03, l * 2 + 0.03, 0.045, 0.05, '#c3c7cc', METAL)
      }
    }
    if (i % 14 === 0) {
      k.put('box', 0, 0.5, -0.05, 0.05, 0.05, 1.25, '#5d6570').put('box', 0, 0.24, 1.14, 0.035, 0.55, 0.035, '#5d6570')
      if (i % 42 === 0) {
        k.put('ball', 0, 0.5, 1.2, 0.12, 0.12, 0.12, '#ffd9a0', lamp(6, 0.1)).put(
          'pool',
          0,
          0.2,
          0.09,
          2.4,
          2.4,
          1,
          '#ff9d45',
          [0.5, 0, 0, 0],
        )
        level.glows.push({ x: ax, y: ay, z: p.z, a: 0.7 })
      }
    }
  }
  for (const [x, y] of loop) {
    for (let i = -3; i <= 3; i++) {
      for (let j = -3; j <= 3; j++) {
        const q = f.at(x + i * 0.2, y + j * 0.2)
        if (q >= 0) {
          m.occ[q] = 1
        }
      }
    }
  }
  // Nor is there room for anything between the line and the brink.
  for (let y = p.y0; y <= p.y1; y++) {
    for (let x = p.x0; x <= p.x1; x++) {
      const q = x + f.nx * y
      if (f.comp[q] === p.id + 1 && away[q]! < 1.02) {
        m.occ[q] = 1
      }
    }
  }
  return true
}
/** Stations go where the line is straight and the town is close, and where there is a way in. Called once the streets are down. */
export const stations = (m: Mayor, p: Plateau, core: P2) => {
  const { level, map } = m
  const loop = level.rail
  if (!loop) {
    return
  }
  const path = [...loop, loop[0]!]
  const at = cumulative(path)
  const len = at[at.length - 1]!
  const o = { x: 0, y: 0, dx: 0, dy: 0 }
  const o2 = { x: 0, y: 0, dx: 0, dy: 0 }
  const want = Math.max(2, Math.min(4, Math.round(len / 170)))
  const names = ['Datum Central', 'Runout Road', 'Swarf Junction', 'Edge End']
  const spots: Array<{ s: number; v: number }> = []
  for (let s = 0; s < len; s += 2) {
    lineSample(path, at, s, o)
    let bent = 0
    for (const d of [-4.5, -2.2, 2.2, 4.5]) {
      lineSample(path, at, (s + d + len) % len, o2)
      bent = Math.max(bent, Math.abs((o2.x - o.x) * -o.dy + (o2.y - o.y) * o.dx))
    }
    if (bent > 0.35) {
      continue
    }
    // The town is on the left of the line.
    const [x, y] = [o.x - o.dy * 1.3, o.y + o.dx * 1.3]
    if (!m.claim(x, y, Math.atan2(o.dy, o.dx), 10.6, 0.9, p, 0.05, false)) {
      continue
    }
    spots.push({ s, v: -Math.hypot(o.x - core[0], o.y - core[1]) })
  }
  spots.sort((a, b) => b.v - a.v)
  const stops: Array<{ stop: number; s: number }> = []
  for (const q of spots) {
    if (level.stations.length >= want) {
      break
    }
    if (
      level.stations.some((t) => {
        const d = Math.abs(t.s - q.s)
        return Math.min(d, len - d) < len / (want + 0.7)
      })
    ) {
      continue
    }
    lineSample(path, at, q.s, o)
    const [ox, oy, dx, dy] = [o.x, o.y, o.dx, o.dy]
    const angle = Math.atan2(dy, dx)
    const from = (u: number, v: number): P2 => [ox + dx * u - dy * v, oy + dy * u + dx * v]
    const inside = m.claim(...from(0, 2.25), angle, 3.7, 1.7, p, 0.05, false)
    // A way in at one end of the platform at least.
    const ends = [-1, 1].map((s) => map.walkNode(...from(s * 5.15, 1.25), p.z + 0.13))
    const avoid = [
      quad(...from(0, 1.05), angle, 9.4, 1.1),
      ...(inside ? [quad(...from(0, 2.25), angle, 3.7, 1.6)] : []),
    ]
    const ok = ends.map((n) => pathTo(m, n, { dry: true, own: 0.3, avoid }) !== null)
    if (!ok.some(Boolean)) {
      ends.reverse().forEach((n) => map.drop(n))
      continue
    }
    const [x, y] = from(0, 1.0)
    const z = p.z + 0.27
    S.station(level.kit, x, y, p.z + 0.05, angle, 9.2, inside)
    const [a = 0, b = 0] = [-1, 1].map((s) => map.walkNode(...from(s * 4.4, 0.9), z))
    const deck = map.rail(
      a,
      b,
      Array.from({ length: 10 }, (_, i): Pt => [...from(-4.4 + (8.8 * i) / 9, 0.9), z]),
      'platform',
      0.6,
    )
    ;[a, b].forEach((n, i) => {
      if (!ok[i]) {
        return
      }
      const s = i !== 0 ? 1 : -1
      if (pathTo(m, ends[i]!, { own: 0.3, avoid, from: (t) => t !== deck }) === null) {
        return
      }
      map.rail(
        n,
        ends[i]!,
        [
          [0, 0, 0],
          [...from(s * 4.65, 1), z],
          [0, 0, 0],
        ],
        'path',
        0.5,
      )
      level.kit
        .at(...from(s * 4.85, 1), p.z + 0.05, angle + (s > 0 ? 0 : Math.PI), 0.5)
        .put('wedge', 0, 0, 0, 0.8, 0.5, 0.21, '#a39c8e', BLOCKS, -Math.PI / 2)
    })
    for (const q of avoid) {
      m.take(q, p.z)
    }
    const name = names[level.stations.length]!
    level.stations.push({ x, y, z, s: q.s, angle, name })
    const stop = { id: map.stops.length, kind: 'train' as const, name, link: -1, linkS: 0, lane: -1, s: q.s }
    map.stops.push(stop)
    deck.pins.push({
      s: 4.4,
      set: (link, v) => {
        stop.link = link
        stop.linkS = v
      },
    })
    stops.push({ stop: stop.id, s: q.s })
    m.spot('landmark', ...from(0, 1.7), p.z, 2, 2.4, `${name} station`, { use: 'square' })
    if (inside) {
      enrol(m, {
        use: 'station',
        name: `${name} station`,
        poly: quad(...from(0, 2.25), angle, 3.56, 1.54),
        z: p.z + 0.05,
        height: 2.4,
        room: 80,
        door: from(0, 1.4),
        rail: deck,
      })
    }
    level.glows.push({ x, y, z: p.z, a: 2.4 })
  }
  map.trains.push({ loop: path.map(([x, y]) => [x, y, p.z + 0.12]), stops })
  const c = level.stations[0]
  if (c) {
    level.sights.push({
      id: 'station',
      label: c.name,
      icon: 'train-regional',
      at: [c.x, c.y, c.z],
      from: [Math.sin(c.angle), -Math.cos(c.angle)],
      far: 15,
      lift: 0.5,
    })
  }
}
