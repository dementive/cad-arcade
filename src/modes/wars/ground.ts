import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Part } from '../../core/part'
import { makeProps, type Prop, type Skin } from '../kart/props'
import { type Arena, heightAt, PAD } from './route'

/** The road as things you can see: floor, kerbs, sides, legs, rails, and what somebody left lying about. */

const KERB = 1.1
const paintAll = (g: BufferGeometry, color: string) => {
  const c = new Color(color)
  const n = g.getAttribute('position').count
  const out = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    out.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new BufferAttribute(out, 3))
  g.deleteAttribute('uv')
  return g.index ? g.toNonIndexed() : g
}
/** Quads along the road between two profiles, each (t, height) relative to the floor. */
const strip = (
  a: Arena,
  from: (i: number) => [number, number],
  to: (i: number) => [number, number],
  color?: (i: number) => string,
  uv = false,
) => {
  const pos: Array<number> = []
  const col: Array<number> = []
  const map: Array<number> = []
  const c = new Color()
  const p = (i: number, [t, z]: [number, number]) => [
    a.C[i]!.x + a.N[i]!.x * t,
    a.C[i]!.y + a.N[i]!.y * t,
    a.C[i]!.z + z,
  ]
  for (let i = 0; i < a.n - 1; i++) {
    const [q0, q1, q2, q3] = [p(i, from(i)), p(i + 1, from(i + 1)), p(i + 1, to(i + 1)), p(i, to(i))]
    pos.push(...q0, ...q1, ...q2, ...q0, ...q2, ...q3)
    if (color) {
      c.set(color(i))
      for (let k = 0; k < 6; k++) {
        col.push(c.r, c.g, c.b)
      }
    }
    if (uv) {
      map.push(
        i / (a.n - 1),
        0,
        (i + 1) / (a.n - 1),
        0,
        (i + 1) / (a.n - 1),
        1,
        i / (a.n - 1),
        0,
        (i + 1) / (a.n - 1),
        1,
        i / (a.n - 1),
        1,
      )
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(Float32Array.from(pos), 3))
  if (color) {
    g.setAttribute('color', new BufferAttribute(Float32Array.from(col), 3))
  }
  if (uv) {
    g.setAttribute('uv', new BufferAttribute(Float32Array.from(map), 2))
  }
  g.computeVertexNormals()
  return g
}
const between = (p: Vector3, q: Vector3, r: number, color: string, sides = 8) => {
  const d = q.clone().sub(p)
  const g = new CylinderGeometry(r, r, d.length(), sides)
  g.applyMatrix4(
    new Matrix4().compose(
      p.clone().add(q).multiplyScalar(0.5),
      new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()),
      new Vector3(1, 1, 1),
    ),
  )
  return paintAll(g, color)
}

export interface Ground {
  floor: BufferGeometry
  /** Painted steel: kerbs, sides, legs, rails. */
  steel: BufferGeometry
  skins: Array<Skin>
  legs: number
}

export const buildGround = (part: Part, a: Arena, colors: [string, string]): Ground => {
  const { heights: h, bench } = a
  const under = (x: number, y: number) => Math.max(bench, heightAt(h, h.top, x, y))
  // From -half (camera side, v = 0) to +half.
  const floor = strip(
    a,
    (i) => [-a.half[i]!, 0],
    (i) => [a.half[i]!, 0],
    undefined,
    true,
  )
  const s = (i: number) => i * a.ds - PAD
  const steel: Array<BufferGeometry> = []
  const kerb = (i: number) => {
    const at = s(i)
    if (at < 26) {
      return colors[0]
    }
    if (at > a.L - 26) {
      return colors[1]
    }
    return '#e9b02f'
  }
  const gap = [-1, 1].map((side) =>
    a.C.map((c, i) => {
      // The lowest metal under this edge, and nothing thinner than a foot.
      let low = -1e9
      for (const w of [0.2, 0.9]) {
        low = Math.max(low, under(c.x + a.N[i]!.x * side * (a.half[i]! + w), c.y + a.N[i]!.y * side * (a.half[i]! + w)))
      }
      return Math.max(0, c.z - low)
    }),
  )
  for (const [k, side] of [-1, 1].entries()) {
    const flip = side < 0
    const add = (
      from: (i: number) => [number, number],
      to: (i: number) => [number, number],
      color: (i: number) => string,
    ) => steel.push(flip ? strip(a, to, from, color) : strip(a, from, to, color))
    const deep = (i: number) => (gap[k]![i]! < 5 ? gap[k]![i]! + 0.6 : 1.9)
    // Up the inside, over the top, down the outside.
    add(
      (i) => [side * a.half[i]!, -0.05],
      (i) => [side * a.half[i]!, 0.62],
      kerb,
    )
    add(
      (i) => [side * a.half[i]!, 0.62],
      (i) => [side * (a.half[i]! + KERB), 0.62],
      kerb,
    )
    add(
      (i) => [side * (a.half[i]! + KERB), 0.62],
      (i) => [side * (a.half[i]! + KERB), -0.7],
      kerb,
    )
    add(
      (i) => [side * (a.half[i]! + KERB), -0.7],
      (i) => [side * (a.half[i]! + KERB), -deep(i)],
      () => '#59626d',
    )
    // Underneath, for whoever looks.
    add(
      (i) => [side * (a.half[i]! + KERB), -deep(i)],
      (i) => [0, -Math.min(1.9, deep(i))],
      () => '#3f4650',
    )
  }
  for (const end of [0, a.n - 1]) {
    const w = a.half[end]! + KERB
    const g = new BoxGeometry(0.8, w * 2, 2.5)
    g.applyMatrix4(
      new Matrix4()
        .makeRotationZ(Math.atan2(a.T[end]!.y, a.T[end]!.x))
        .setPosition(a.C[end]!.x, a.C[end]!.y, a.C[end]!.z - 0.65),
    )
    steel.push(paintAll(g, end !== 0 ? colors[1] : colors[0]))
  }
  // Legs, in pairs, wherever the metal is far enough down, braced when they are long.
  let legs = 0
  const every = Math.round(13 / a.ds)
  for (const [k, side] of [-1, 1].entries()) {
    let last: { top: Vector3; foot: Vector3 } | null = null
    for (let i = 2; i < a.n; i += every) {
      const c = a.C[i]!
      const x = c.x + a.N[i]!.x * side * (a.half[i]! + 0.3)
      const y = c.y + a.N[i]!.y * side * (a.half[i]! + 0.3)
      const foot = under(x, y)
      const drop = c.z - 1.5 - foot
      if (gap[k]![i]! < 5 || drop < 3) {
        last = null
        continue
      }
      legs++
      const top = new Vector3(x, y, c.z - 1.6)
      const low = new Vector3(x, y, foot - 0.4)
      steel.push(
        between(low, top, 0.75, '#5b6671', 10),
        between(new Vector3(x, y, foot - 0.3), new Vector3(x, y, foot + 0.7), 1.7, '#39414b', 14),
      )
      if (last) {
        const n = Math.max(1, Math.round(Math.min(drop, last.top.z - last.foot.z) / 26))
        const L = (p: { top: Vector3; foot: Vector3 }, f: number) => p.foot.clone().lerp(p.top, f)
        const now = { top, foot: low }
        for (let j = 0; j < n; j++) {
          const [f, g] = [0.05 + (j / n) * 0.93, 0.05 + ((j + 1) / n) * 0.93]
          steel.push(between(L(last, j % 2 !== 0 ? g : f), L(now, j % 2 !== 0 ? f : g), 0.32, '#6d7884', 6))
          if (j !== 0) {
            steel.push(between(L(last, f), L(now, f), 0.32, '#6d7884', 6))
          }
        }
      }
      last = { top, foot: low }
    }
  }
  for (let i = 2; i < a.n; i += every) {
    if (gap[0]![i]! >= 5 || gap[1]![i]! >= 5) {
      const w = a.half[i]! + 0.4
      steel.push(
        between(
          a.C[i]!.clone()
            .addScaledVector(a.N[i]!, w)
            .setZ(a.C[i]!.z - 1.5),
          a.C[i]!.clone()
            .addScaledVector(a.N[i]!, -w)
            .setZ(a.C[i]!.z - 1.5),
          0.6,
          '#4b545f',
          6,
        ),
      )
    }
  }
  // Rails where it is a long way down. Low, so that nobody is hidden.
  const posts = Math.round(6.5 / a.ds)
  for (const [k, side] of [-1, 1].entries()) {
    let last: Vector3 | null = null
    for (let i = 0; i < a.n; i += posts) {
      const at = a.C[i]!.clone().addScaledVector(a.N[i]!, side * (a.half[i]! + KERB * 0.5))
      if (gap[k]![i]! < 6) {
        last = null
        continue
      }
      const high = side < 0 ? 2.3 : 3.6
      steel.push(between(at.clone(), at.clone().setZ(at.z + high), 0.2, '#e9b02f', 6))
      const top = at.clone().setZ(at.z + high)
      if (last) {
        steel.push(between(last, top, 0.2, '#e9b02f', 6))
      }
      last = top
    }
  }
  for (const g of steel) {
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'color'].includes(name)) {
        g.deleteAttribute(name)
      }
    }
  }
  return { floor, steel: mergeGeometries(steel), skins: scatter(part, a), legs }
}

/** Things from the bench, standing on flat metal beside the road: cover to look at, and something for scale. */
const scatter = (part: Part, a: Arena): Array<Skin> => {
  const { heights: h } = a
  let seed = part.model.regions.length * 31 + 7
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  const kinds: Array<{ r: number; tall: number; make: (x: number, y: number, z: number) => Prop }> = [
    { r: 25, tall: 1, make: (x, y, z) => ({ kind: 'block', at: [x, y], size: [44, 14.6, 29.2], turn: rnd() * 3, z }) },
    { r: 10, tall: 0, make: (x, y) => ({ kind: 'nut', at: [x, y], r: 8, turn: rnd() }) },
    { r: 19, tall: 0, make: (x, y) => ({ kind: 'screw', at: [x - 13, y], turn: 0, r: 3.4, long: 26 }) },
    { r: 13, tall: 2, make: (x, y) => ({ kind: 'endmill', at: [x, y], r: 5, long: 62 }) },
    { r: 10, tall: 0, make: (x, y) => ({ kind: 'nut', at: [x, y], r: 6.5, turn: rnd() }) },
    { r: 7.5, tall: 0, make: (x, y) => ({ kind: 'nut', at: [x, y], r: 5, turn: rnd() }) },
  ]
  const taken: Array<[number, number, number]> = []
  const skins: Array<Skin> = []
  for (const k of kinds) {
    for (let tries = 0; tries < 260; tries++) {
      const x = part.min.x + rnd() * part.size.x
      const y = part.min.y + rnd() * part.size.y
      const z = heightAt(h, h.top, x, y)
      if (z < part.min.z + 1) {
        continue
      }
      if (taken.some(([tx, ty, tr]) => Math.hypot(tx - x, ty - y) < tr + k.r + 3)) {
        continue
      }
      // Off the road, and nothing tall between it and the camera.
      let near = Infinity
      let front = false
      for (let i = 0; i < a.n; i += 3) {
        const d = Math.hypot(a.C[i]!.x - x, a.C[i]!.y - y)
        if (d < near) {
          near = d
          front = (x - a.C[i]!.x) * a.N[i]!.x + (y - a.C[i]!.y) * a.N[i]!.y < 0
        }
      }
      if (near < 17 + k.r + 3 || (k.tall !== 0 && front) || (front && near < 30 + k.r)) {
        continue
      }
      let flat = true
      for (let q = 0; q < 24 && flat; q++) {
        for (const f of [0.55, 1]) {
          const b = heightAt(h, h.top, x + Math.cos(q * 0.2618) * k.r * f, y + Math.sin(q * 0.2618) * k.r * f)
          if (Math.abs(b - z) > 0.12) {
            flat = false
          }
        }
      }
      if (!flat) {
        continue
      }
      taken.push([x, y, k.r])
      skins.push(...makeProps([k.make(x, y, z)], z))
      break
    }
  }
  return skins
}

/** The paint on the floor. Along is x, the far side is the top. `note` is something true about the part. */
export const drawFloor =
  (a: Arena, colors: [string, string], names: [string, string], note: string) => (g: CanvasRenderingContext2D) => {
    const [W, H] = [g.canvas.width, g.canvas.height]
    const total = a.L + PAD * 2
    const X = (s: number) => ((s + PAD) / total) * W
    const mm = W / total
    const Y = (t: number) => (0.5 - t / (2 * 14.5)) * H
    const my = H / 29
    g.fillStyle = '#6a737d'
    g.fillRect(0, 0, W, H)
    // Old epoxy: patches, scuffs, tyre marks.
    let seed = 11
    const r = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    for (let i = 0; i < 260; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.028)' : 'rgba(15,20,28,.05)'
      g.beginPath()
      g.ellipse(r() * W, r() * H, (2 + r() * 11) * mm, (1 + r() * 4) * my, r() * 3, 0, 7)
      g.fill()
    }
    for (let i = 0; i < 420; i++) {
      g.strokeStyle = r() < 0.6 ? 'rgba(20,24,30,.16)' : 'rgba(235,240,245,.12)'
      g.lineWidth = 1 + r() * 2
      const [x, y, l] = [r() * W, r() * H, (1 + r() * 5) * mm]
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + l, y + (r() - 0.5) * 40)
      g.stroke()
    }
    g.strokeStyle = 'rgba(15,18,24,.13)'
    g.lineWidth = 0.8 * my
    for (const t of [-5, -2, 3, 6]) {
      g.beginPath()
      for (let x = 0; x <= W; x += 40) {
        g.lineTo(x, Y(t + Math.sin(x * 0.004 + t) * 1.3))
      }
      g.stroke()
    }
    // Each shop's end is painted in its color.
    for (const [k, from, to] of [
      [0, -PAD, 27],
      [1, a.L + PAD, a.L - 27],
    ] as const) {
      const c = g.createLinearGradient(X(from), 0, X(to), 0)
      c.addColorStop(0, `${colors[k]}d8`)
      c.addColorStop(0.72, `${colors[k]}9a`)
      c.addColorStop(1, `${colors[k]}00`)
      g.fillStyle = c
      g.fillRect(Math.min(X(from), X(to)), 0, Math.abs(X(to) - X(from)), H)
    }
    const stripes = (x0: number, x1: number, y0: number, y1: number) => {
      g.save()
      g.beginPath()
      g.rect(x0, y0, x1 - x0, y1 - y0)
      g.clip()
      g.fillStyle = '#f0b82e'
      g.fillRect(x0, y0, x1 - x0, y1 - y0)
      g.fillStyle = '#1b1e25'
      for (let q = x0 - (y1 - y0) - 60; q < x1 + 60; q += 2.4 * mm) {
        g.beginPath()
        g.moveTo(q, y1)
        g.lineTo(q + 1.2 * mm, y1)
        g.lineTo(q + 1.2 * mm + (y1 - y0) * 0.9, y0)
        g.lineTo(q + (y1 - y0) * 0.9, y0)
        g.fill()
      }
      g.restore()
    }
    g.fillStyle = 'rgba(244,244,236,.85)'
    for (const t of [12.6, -12.6]) {
      g.fillRect(X(4), Y(t) - 0.22 * my, X(a.L - 4) - X(4), 0.44 * my)
    }
    // Thresholds.
    for (const s of [2.4, a.L - 2.4]) {
      stripes(X(s) - 1.1 * mm, X(s) + 1.1 * mm, Y(6.4), Y(-6.4))
    }
    // The middle, which is worth standing on.
    const [mx, cy] = [X(a.L / 2), Y(0)]
    g.strokeStyle = 'rgba(244,244,236,.8)'
    g.lineWidth = 0.5 * my
    g.beginPath()
    g.ellipse(mx, cy, 9 * mm, 9 * my, 0, 0, 7)
    g.stroke()
    g.beginPath()
    g.ellipse(mx, cy, 7.6 * mm, 7.6 * my, 0, 0, 7)
    g.stroke()
    g.beginPath()
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      g.moveTo(mx + dx * 6 * mm, cy + dy * 6 * my)
      g.lineTo(mx + dx * 11.4 * mm, cy + dy * 11.4 * my)
    }
    g.stroke()
    const write = (text: string, s: number, t: number, high: number, alpha: number, color = '#f4f4ec', wide = 60) => {
      g.save()
      g.translate(X(s), Y(t))
      g.scale(mm / my, 1)
      g.globalAlpha = alpha
      g.fillStyle = color
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = `900 ${high * my}px "Arial Narrow", "Avenir Next Condensed", Impact, system-ui`
      g.fillText(text, 0, 0, wide * my)
      g.restore()
    }
    write('DATUM', a.L / 2, 1.9, 3, 0.85)
    write('A', a.L / 2, -2.2, 5.4, 0.85)
    write(names[0].toUpperCase(), 20, 0, 3.6, 0.5, '#ffffff', 26)
    write(names[1].toUpperCase(), a.L - 20, 0, 3.6, 0.5, '#ffffff', 26)
    write('KEEP CLEAR', a.L * 0.3, 8.6, 2.4, 0.42)
    write('THIS MEANS YOU', a.L * 0.3, -8.8, 1.7, 0.36)
    write('5S ZONE', a.L * 0.7, 8.6, 2.4, 0.42)
    write(note, a.L * 0.7, -8.8, 1.7, 0.36, '#f4f4ec', 40)
  }
