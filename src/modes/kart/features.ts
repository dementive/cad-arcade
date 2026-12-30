// The labels written on the part as if by a laser: hole sizes, datums and the part's name.
import type { Vector3 } from 'three'
import type { Part } from '../../core/part'
import type { Round } from '../../core/rounds'
import { raycast } from '../../core/surface'
import { V } from './path'

export interface Label {
  at: Vector3
  normal: Vector3
  right: Vector3
  text: string
  high: number
}

const flush = (part: Part, at: Vector3, normal: Vector3, right: Vector3, w: number, h: number) => {
  const up = V().crossVectors(normal, right)
  for (const x of [-1, -0.5, 0, 0.5, 1]) {
    for (const y of [-1, 1]) {
      const from = at
        .clone()
        .addScaledVector(right, x * w)
        .addScaledVector(up, y * h)
        .addScaledVector(normal, 1)
      const hit = raycast(part, from, normal.clone().negate(), 2)
      if (!hit || Math.abs(hit.distance - 1) > 0.06) {
        return false
      }
    }
  }
  return true
}

/** What is written on the part, as if by a laser: hole sizes, datums, and what it is. */
export const makeLabels = (part: Part, rounds: Array<Round>): Array<Label> => {
  const labels: Array<Label> = []
  const mm = (x: number) => {
    const real = x / part.scale
    return real.toFixed(real < 20 ? 1 : 0).replace(/\.0$/, '')
  }
  const put = (at: Vector3, normal: Vector3, text: string, high: number, spots: Array<[number, number]>) => {
    let right = V().crossVectors(V(0, 0, 1), normal)
    if (right.lengthSq() < 0.1) {
      right = V(1, 0, 0)
    }
    right.normalize()
    const up = V().crossVectors(normal, right)
    const w = high * text.length * 0.34
    for (const [x, y] of spots) {
      const c = at
        .clone()
        .addScaledVector(right, x + Math.sign(x) * w)
        .addScaledVector(up, y)
      if (labels.some((l) => l.at.distanceTo(c) < 7) || !flush(part, c, normal, right, w, high * 0.6)) {
        continue
      }
      labels.push({ at: c, normal, right, text, high })
      return true
    }
    return false
  }
  for (const r of rounds) {
    if (labels.length > 36) {
      break
    }
    if (r.r < 1) {
      continue
    }
    const text = r.hole
      ? `Ø${mm(r.r * 2)}${r.r > 2.5 ? ' H7' : ''}${r.through ? ' THRU' : ` ↧${mm(r.depth)}`}`
      : `Ø${mm(r.r * 2)} h6`
    const high = Math.min(3, 1.5 + r.r * 0.12)
    const gap = r.r + 1.2
    const at = r.hole ? r.mouth : r.mouth.clone().addScaledVector(r.axis, -r.depth)
    put(at, r.axis, text, high, [
      [gap, 0],
      [-gap, 0],
      [0, gap + 1],
      [0, -gap - 1],
      [gap, 4],
      [-gap, 4],
      [gap, -4],
      [-gap, -4],
    ])
  }
  // Datums and sizes on the big flat faces.
  const pos = part.geometry.getAttribute('position').array
  const flats = part.model.regions
    .map((region) => {
      const { start, end } = region.triangles
      const n = V()
      const c = V()
      let area = 0
      for (let k = start; k < end; k++) {
        const a = V().fromArray(pos, k * 9)
        const b = V().fromArray(pos, k * 9 + 3)
        const d = V().fromArray(pos, k * 9 + 6)
        const m = b.clone().sub(a).cross(d.clone().sub(a)).multiplyScalar(0.5)
        n.add(m)
        area += m.length()
        c.addScaledVector(a.add(b).add(d), m.length() / 3)
      }
      return {
        n: n.clone().normalize(),
        area,
        flat: n.length() > area * 0.999,
        c: c.divideScalar(area !== 0 ? area : 1),
      }
    })
    .filter((f) => f.flat && f.area > 150)
    .sort((a, b) => b.area - a.area)
  const real = part.size.clone().divideScalar(part.scale)
  const words = [
    part.name
      .replace(/\.[^.]+$/, '')
      .slice(0, 22)
      .toUpperCase(),
    '◁ A',
    'REV C',
    `${real.x.toFixed(1)} x ${real.y.toFixed(1)}`,
    '◁ B',
    'Ra 0.8',
    '◁ C',
    'DEBURR ALL',
    'Ra 1.6',
    'QC OK',
    'OP 20',
    '◁ D',
  ]
  let k = 0
  for (const f of flats) {
    if (k >= words.length) {
      break
    }
    const spots: Array<[number, number]> = []
    for (const r of [0, 9, 20, 34, 50]) {
      for (let a = 0; a < 8; a++) {
        spots.push([Math.cos(a * 0.785) * r + 0.01, Math.sin(a * 0.785) * r * 0.7])
      }
    }
    const at = f.c.clone()
    if (put(at, f.n, words[k]!, f.area > 1500 ? 4 : 2.4, spots)) {
      k++
    }
  }
  return labels
}
