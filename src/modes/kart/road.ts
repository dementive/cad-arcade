// The geometry of the road: surface, plates, fences and legs, and its shader.
import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Matrix4,
  Quaternion,
  TubeGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Part } from '../../core/part'
import { raycast } from '../../core/surface'
import { AIR, at, mod, type Path, PLATE, V } from './path'

const r_ = new Vector3()
const b_ = new Vector3()
const m_ = new Matrix4()
/** Rotation of something that faces `forward` with `up` up. Models face -Z, Y up. */
export const face = (forward: Vector3, up: Vector3, out = new Quaternion()) => {
  r_.crossVectors(forward, up).normalize()
  b_.crossVectors(r_, up).normalize()
  return out.setFromRotationMatrix(m_.makeBasis(r_, up, b_))
}

/** How thick a plate is where the road hangs in the air. */
const SLAB = 0.75
const next = (p: Path, i: number) => (p.closed ? (i + 1) % p.n : Math.min(p.n - 1, i + 1))
const segments = (p: Path) => (p.closed ? p.n : p.n - 1)

/** The painted surface: `uv` is mm across and along; `road` is half the width, plate or not, and kerbs left and right. */
export const roadGeometry = (paths: Array<Path>) => {
  const pos: Array<number> = []
  const nor: Array<number> = []
  const uv: Array<number> = []
  const road: Array<number> = []
  const list: Array<number> = []
  const q = V()
  for (const p of paths) {
    const kerb = [0, 1].map((side) => {
      const raw = Array.from(p.bend, (_, i) => {
        let sum = 0
        for (let k = -5; k <= 5; k++) {
          sum += p.bend[p.closed ? mod(i + k, p.n) : Math.min(p.n - 1, Math.max(0, i + k))]!
        }
        return Math.abs(sum / 11) > 0.03 || (sum / 11) * (side !== 0 ? 1 : -1) > 0.022 ? 1 : 0
      })
      return raw
    })
    const y = p.id !== 0 ? 0.045 : 0.07
    const base = pos.length / 3
    const count = p.closed ? p.n + 1 : p.n
    for (let k = 0; k < count; k++) {
      const i = k % p.n
      for (let c = 0; c < 7; c++) {
        const t = [-1, -0.72, -0.36, 0, 0.36, 0.72, 1][c]! * p.half[i]!
        q.copy(p.C[i]!).addScaledVector(p.S[i]!, t).addScaledVector(p.N[i]!, y)
        pos.push(q.x, q.y, q.z)
        nor.push(p.N[i]!.x, p.N[i]!.y, p.N[i]!.z)
        uv.push(t, k * p.ds)
        road.push(p.half[i]!, p.kind[i] === PLATE ? 1 : 0, kerb[0]![i]!, kerb[1]![i]!)
      }
      if (k + 1 < count && p.kind[i] !== AIR && p.kind[(k + 1) % p.n] !== AIR) {
        for (let c = 0; c < 6; c++) {
          const a = base + k * 7 + c
          list.push(a, a + 1, a + 8, a, a + 8, a + 7)
        }
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setAttribute('road', new BufferAttribute(new Float32Array(road), 4))
  g.setIndex(list)
  return g
}

/** Sides and undersides of the plates. */
export const slabGeometry = (paths: Array<Path>) => {
  const out: Array<number> = []
  const quad = (a: Vector3, b: Vector3, c: Vector3, d: Vector3) => {
    for (const p of [a, b, c, a, c, d]) {
      out.push(p.x, p.y, p.z)
    }
  }
  for (const p of paths) {
    const point = (i: number, t: number, y: number) =>
      p.C[i]!.clone()
        .addScaledVector(p.S[i]!, t * p.half[i]!)
        .addScaledVector(p.N[i]!, y)
    for (let i = 0; i < segments(p); i++) {
      const j = next(p, i)
      if (p.kind[i] !== PLATE && p.kind[j] !== PLATE) {
        continue
      }
      if (p.kind[i] === AIR || p.kind[j] === AIR) {
        continue
      }
      const [al, ar, bl, br] = [point(i, -1, 0.06), point(i, 1, 0.06), point(j, -1, 0.06), point(j, 1, 0.06)]
      const [dl, dr, el, er] = [point(i, -1, -SLAB), point(i, 1, -SLAB), point(j, -1, -SLAB), point(j, 1, -SLAB)]
      quad(dl, al, bl, el)
      quad(ar, dr, er, br)
      quad(dr, dl, el, er)
      // The ends, where it stops in mid-air.
      const before = p.closed ? mod(i - 1, p.n) : Math.max(0, i - 1)
      const after = next(p, j)
      if (p.kind[before] === AIR) {
        quad(al, dl, dr, ar)
      }
      if (p.kind[after] === AIR) {
        quad(br, er, el, bl)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(out), 3))
  g.computeVertexNormals()
  return g
}

/** Wire fences along the drops, on pins. */
export const fenceGeometry = (paths: Array<Path>) => {
  const wires: Array<BufferGeometry> = []
  const pins: Array<BufferGeometry> = []
  const pin = new CylinderGeometry(0.09, 0.09, 1.25, 6).toNonIndexed()
  const q = new Quaternion()
  for (const p of paths) {
    for (const side of [0, 1] as const) {
      const sign = side !== 0 ? 1 : -1
      const place = (i: number, y: number) =>
        p.C[i]!.clone()
          .addScaledVector(p.S[i]!, sign * (p.half[i]! - 0.12))
          .addScaledVector(p.N[i]!, y)
      const first = p.closed
        ? Math.max(
            0,
            p.rail[side].findIndex((x, i) => x === 0 && p.rail[side][next(p, i)] === 1),
          )
        : 0
      let run: Array<number> = []
      const flush = () => {
        if (run.length > 4) {
          const pts = [
            place(run[0]!, 0.1),
            ...run.filter((_, k) => k % 3 === 1).map((i) => place(i, 0.95)),
            place(run[run.length - 1]!, 0.1),
          ]
          const tube = new TubeGeometry(new CatmullRomCurve3(pts), pts.length * 2, 0.1, 5).toNonIndexed()
          tube.deleteAttribute('uv')
          wires.push(tube)
          for (let k = 2; k < run.length - 1; k += 7) {
            const g = pin.clone()
            g.deleteAttribute('uv')
            g.applyMatrix4(m_.compose(place(run[k]!, 0.3), q.setFromUnitVectors(V(0, 1, 0), p.N[run[k]!]!), V(1, 1, 1)))
            pins.push(g)
          }
        }
        run = []
      }
      for (let k = 1; k <= p.n; k++) {
        const i = p.closed ? (first + k) % p.n : k - 1
        if ((p.rail[side][i] ?? 0) !== 0 && p.kind[i] !== AIR) {
          run.push(i)
        } else {
          flush()
        }
      }
      flush()
    }
  }
  return wires.length !== 0 ? mergeGeometries([...wires, ...pins]) : null
}

/** Rods from plates high above something down to it, where they are in nobody's way. */
export const legGeometry = (paths: Array<Path>, world: Part) => {
  const rods: Array<BufferGeometry> = []
  const down = V(0, 0, -1)
  for (const p of paths) {
    let since = 99
    for (let i = 0; i < p.n; i++) {
      since++
      if (p.kind[i] !== PLATE || p.N[i]!.z < 0.75 || since < 26) {
        continue
      }
      for (const side of [-1, 1]) {
        const from = p.C[i]!.clone()
          .addScaledVector(p.S[i]!, side * p.half[i]! * 0.72)
          .addScaledVector(p.N[i]!, -SLAB)
        const hit = raycast(world, from, down, 90)
        if (!hit || hit.distance < 3 || hit.normal.z < 0.6) {
          continue
        }
        const [a, b] = [from.z, hit.point.z]
        const clear = paths.every((o) =>
          o.C.every((c, k) => {
            if (c.z > a - 0.5 || c.z < b - 0.2 || (o === p && Math.abs(k - i) < 5)) {
              return true
            }
            return Math.hypot(c.x - from.x, c.y - from.y) > o.half[k]! + 1
          }),
        )
        if (!clear) {
          continue
        }
        since = 0
        const long = a - b
        rods.push(
          new CylinderGeometry(0.42, 0.42, long, 10)
            .rotateX(Math.PI / 2)
            .translate(from.x, from.y, (a + b) / 2)
            .toNonIndexed(),
          new CylinderGeometry(1.1, 1.3, 0.8, 6)
            .rotateX(Math.PI / 2)
            .translate(from.x, from.y, b + 0.4)
            .toNonIndexed(),
        )
      }
    }
  }
  return rods.length !== 0 ? mergeGeometries(rods) : null
}

/** A patch that follows the road from `a` to `b` mm, `half` wide around `t`, `y` above it. */
export const strip = (p: Path, a: number, b: number, t: number, half: number, y: number) => {
  const steps = Math.max(4, Math.ceil(Math.abs(b - a) / 1.2))
  const pos: Array<number> = []
  const nor: Array<number> = []
  const uv: Array<number> = []
  const list: Array<number> = []
  const q = V()
  const n = V()
  for (let i = 0; i <= steps; i++) {
    for (const side of [-1, 1]) {
      at(p, a + ((b - a) * i) / steps, t + side * half, q, n)
      q.addScaledVector(n, y)
      pos.push(q.x, q.y, q.z)
      nor.push(n.x, n.y, n.z)
      uv.push((side + 1) / 2, i / steps)
    }
    if (i < steps) {
      list.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(list)
  return g
}

/** Paint in the road material: layout fluid on metal, or a steel rule where it is a plate. */
export const roadShader =
  (paint: string, line: string) =>
  (f: string, v: string): [string, string] => [
    f
      .replace('varying vec3 vAt;', 'varying vec3 vAt; varying vec2 vRoadUv; varying vec4 vRoad;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
    float rt = vRoadUv.x, rs = vRoadUv.y, rh = vRoad.x;
    float px = max(fwidth(rt), fwidth(rs)) * .8 + .01;
    float re = rh - abs(rt);
    float plate = step(.5, vRoad.y);
    float worn = n31(vAt * vec3(.55)) * .4 + n31(vAt * 2.3) * .35 + n31(vAt * 9.) * .25;
    float tyre = exp(-pow((abs(rt) - rh * .42) / .75, 2.));
    vec3 ink = ${paint} * (.82 + .36 * worn);
    ink = mix(ink, ink * .55, tyre * .5);
    float cover = .93 - .5 * smoothstep(.69, .86, worn + tyre * .1);
    vec3 steel = vec3(.6, .62, .65) * (.92 + .1 * sin(rt * 22.) * (1. - smoothstep(.05, .25, px)));
    // Graduations of a rule.
    float tick1 = 1. - smoothstep(.05, .05 + px, abs(fract(rs + .5) - .5));
    float every5 = 1. - smoothstep(.07, .07 + px, abs(fract(rs / 5. + .5) - .5) * 5.);
    float every10 = 1. - smoothstep(.09, .09 + px, abs(fract(rs / 10. + .5) - .5) * 10.);
    float fade = 1. - smoothstep(.12, .5, px);
    float ticks = max(max(tick1 * step(re, 1.05) * fade, every5 * step(re, 1.5)), every10 * step(re, 2.));
    steel = mix(steel, vec3(.05), ticks * .8 * step(.12, re));
    vec3 rc = mix(ink, steel, plate);
    float ra = mix(cover, 1., plate);
    // Scribed lines and arrows.
    float edge = smoothstep(.32 - px, .32, re) * (1. - smoothstep(.56, .56 + px, re));
    float ca = mod(rs, 30.) - abs(rt) * -.9;
    float arrow = smoothstep(9. - px, 9., ca) * (1. - smoothstep(9.7, 9.7 + px, ca)) + smoothstep(11. - px, 11., ca) * (1. - smoothstep(11.7, 11.7 + px, ca));
    arrow *= 1. - smoothstep(1.15, 1.15 + px, abs(rt));
    float white = max(edge * mix(1., .0, plate), arrow);
    rc = mix(rc, ${line}, white * .92); ra = max(ra, white * .95);
    float kb = rt < 0. ? vRoad.z : vRoad.w;
    float kerb = smoothstep(.4, .6, kb) * (1. - smoothstep(.78, .78 + px, re));
    float tooth = smoothstep(-px, px, sin(rs * 2.0944) * .5);
    rc = mix(rc, mix(vec3(.9, .9, .88), vec3(.78, .03, .04), tooth), kerb); ra = max(ra, kerb);
    diffuseColor.rgb = rc; diffuseColor.a = ra;
    float bare = max(plate * (1. - white) * (1. - kerb), 0.);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor = mix(.35, .85, bare) * (1. - .8 * max(white, kerb));\nroughnessFactor = mix(mix(.3, .5, worn), .34, bare);',
      ),
    v
      .replace('varying vec3 vAt;', 'varying vec3 vAt; varying vec2 vRoadUv; varying vec4 vRoad; attribute vec4 road;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoadUv = uv; vRoad = road;'),
  ]
