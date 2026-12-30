/** Building the solid: reading the world's meshes into the grid of triangles that rays and bodies are tested against. */

import { isMesh } from '../../../core/surface'
import { must } from '../../../core/must'
import type { World } from '../world/world'
import type { Steps } from '../plan/pace'
import { no, PLATE, planesOf, HOLLOW, CROWN, LEAVES, BINS, LEAF, Pile } from './solid-kit'
import type { Solid } from './solid'
import { isInstanced } from '../world/drawn'
import { type Mesh, Matrix4, Vector3, type BufferGeometry } from 'three'
import { KINDS } from '../trees/kinds'

const m_ = new Matrix4()
const v_ = new Vector3()

export const gather = function* (solid: Solid, world: World): Steps {
  const { part, top } = world
  const p = part.geometry.getAttribute('position').array
  for (let i = 0; i < p.length; i += 9) {
    solid.triangle(p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!, p[i + 4]!, p[i + 5]!, p[i + 6]!, p[i + 7]!, p[i + 8]!, 0)
    if (i % 36000 === 0) {
      yield
    }
  }
  // Streets, lawns, squares.
  const { pos, kind } = top.plates
  for (let i = 0; i < pos.length; i += 9) {
    const [x, y, z] = [
      (pos[i]! + pos[i + 3]! + pos[i + 6]!) / 3,
      (pos[i + 1]! + pos[i + 4]! + pos[i + 7]!) / 3,
      (pos[i + 2]! + pos[i + 5]! + pos[i + 8]!) / 3,
    ]
    solid.triangle(
      pos[i]!,
      pos[i + 1]!,
      pos[i + 2]!,
      pos[i + 3]!,
      pos[i + 4]!,
      pos[i + 5]!,
      pos[i + 6]!,
      pos[i + 7]!,
      pos[i + 8]!,
      no(PLATE(kind[i / 3] ?? 0)),
      !(z - top.field.heightAt(x, y) < 1),
    )
    if (i % 36000 === 0) {
      yield
    }
  }
  for (const s of top.land.sheets) {
    for (let i = 0; i < s.index.length; i += 3) {
      const [a, b, c] = [s.index[i]! * 3, s.index[i + 1]! * 3, s.index[i + 2]! * 3]
      solid.triangle(
        s.pos[a]!,
        s.pos[a + 1]!,
        s.pos[a + 2]!,
        s.pos[b]!,
        s.pos[b + 1]!,
        s.pos[b + 2]!,
        s.pos[c]!,
        s.pos[c + 1]!,
        s.pos[c + 2]!,
        no('country'),
      )
      if (i % 4000 === 0) {
        yield
      }
    }
  }
  // Bridges and signs as they were drawn. What opens is shut.
  const meshes: Array<[Mesh, number]> = []
  world.root.traverse((o) => {
    if (o.name === 'bridges') {
      for (const m of o.children) {
        if (isMesh(m)) {
          meshes.push([m, no('bridge')])
        }
      }
    }
    if (o.name === 'signs' && isMesh(o)) {
      meshes.push([o, no('sign')])
    }
  })
  for (const [mesh, what] of meshes) {
    const many = isInstanced(mesh) ? mesh.count : 1
    mesh.updateWorldMatrix(true, false)
    for (let k = 0; k < many; k++) {
      m_.copy(mesh.matrixWorld)
      if (isInstanced(mesh)) {
        m_.multiply(new Matrix4().fromArray(mesh.instanceMatrix.array, k * 16))
      }
      yield* solid.baked(mesh.geometry, m_.clone(), what)
    }
  }
  // Whatever the kit put up. The tiles nobody holds have everything in them once.
  const known = new Map<string, { planes: ReturnType<typeof planesOf>; lo: Vector3; hi: Vector3; g: BufferGeometry }>()
  let n = 0
  for (const l of world.lods.list) {
    if (l.up || !/^[a-z]+[0-3]$/.test(l.mesh.name) || l.mesh.name.startsWith('pool')) {
      continue
    }
    const name = l.mesh.name.slice(0, -1)
    let k = known.get(name)
    if (!k) {
      const g = (l.steps[1] ?? l.steps[0])?.g ?? l.mesh.geometry
      g.computeBoundingBox()
      known.set(
        name,
        (k = {
          planes: planesOf(g),
          lo: must(g.boundingBox, 'boundingBox').min.clone(),
          hi: must(g.boundingBox, 'boundingBox').max.clone(),
          g,
        }),
      )
      yield
    }
    const what = no(name === 'house' || name === 'drum' ? 'house' : 'built')
    const { count, instanceMatrix } = l.mesh
    for (let i = 0; i < count; i++) {
      m_.fromArray(instanceMatrix.array, i * 16)
      const e = m_.elements
      if (HOLLOW.test(name) && Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[8], e[9], e[10])) > 1) {
        yield* solid.baked(k.g, m_.clone(), what)
      } else {
        solid.block(k.planes, m_, k.lo, k.hi, what)
      }
      if (++n % 300 === 0) {
        yield
      }
    }
  }
  // Trees: a trunk, and leaves above it. Small stuff on the ground is nothing.
  const eight = Array.from({ length: 8 }, (_, i): readonly [number, number] => [
    Math.cos((i * Math.PI) / 4),
    Math.sin((i * Math.PI) / 4),
  ])
  const [lo, hi] = [new Vector3(-0.5, -0.5, 0), new Vector3(0.5, 0.5, 1)]
  const post: Array<readonly [number, number, number, number]> = [
    ...eight.map(([x, y]): readonly [number, number, number, number] => [x, y, 0, 0.5]),
    [0, 0, 1, 1],
    [0, 0, -1, 0],
  ]
  const shapes = new Map<string, typeof post>()
  // The forest keeps where they stand only in the picture that the graphics chip reads.
  const { trees, table } = world.forest.standing()
  for (const [i, t] of table !== undefined ? trees.entries() : []) {
    const q = must(table, 'table')
    const [o, k] = [i * 32, (KINDS as Record<string, { w: number; bark?: unknown }>)[t.kind]]
    const w0 = k?.w ?? 1
    m_.set(
      q[o]! * w0,
      q[o + 1]! * w0,
      q[o + 2]!,
      q[o + 3]!,
      q[o + 4]! * w0,
      q[o + 5]! * w0,
      q[o + 6]!,
      q[o + 7]!,
      q[o + 8]! * w0,
      q[o + 9]! * w0,
      q[o + 10]!,
      q[o + 11]!,
      0,
      0,
      0,
      1,
    )
    const e = m_.elements
    const [w, h] = [Math.hypot(e[0], e[1]), e[10]]
    if (++n % 300 === 0) {
      yield
    }
    if (h < 0.5 || w < 0.2) {
      continue
    }
    const [from, half, left] = must(
      CROWN[t.kind] ?? CROWN[/pine|fir|spruce|cone|cedar|cypress/i.test(t.kind) ? 'cone' : 'crown'],
      'crown',
    )
    let crown = shapes.get(t.kind)
    if (!crown) {
      const lean = (half * (1 - left)) / (1 - from)
      crown = [
        ...eight.map(([x, y]) => {
          const l = Math.hypot(1, lean)
          return [x / l, y / l, lean / l, (half + lean * from) / l] as const
        }),
        [0, 0, 1, 0.97],
        [0, 0, -1, -from],
      ]
      shapes.set(t.kind, crown)
    }
    solid.block(crown, m_, lo, hi, LEAVES, 0.4)
    if (h > 0.8 && k?.bark !== undefined) {
      solid.block(post, m_.scale(v_.set(0.1, 0.1, Math.max(0.3, from + 0.2))), lo, hi, no('trunk'), 0.2)
    }
  }
  yield* solid.fill(world)
  solid.stats.blocks = solid.flat.n !== 0 ? solid.many.filter((k) => k > 0).length : 0
  solid.stats.triangles = solid.many.length - solid.stats.blocks
}

export const bake = function* (solid: Solid, g: BufferGeometry, m: Matrix4, what: number): Steps {
  const p = g.getAttribute('position')
  const side = g.hasAttribute('normal') ? g.getAttribute('normal') : undefined
  const count = g.index ? g.index.count : p.count
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
  for (let i = 0; i < count; i += 3) {
    const [u, v, w] = g.index ? [g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2)] : [i, i + 1, i + 2]
    a.fromBufferAttribute(p, u)
    b.fromBufferAttribute(p, v)
    c.fromBufferAttribute(p, w)
    // Wound the way it is lit.
    const flip =
      side !== undefined &&
      ((b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y)) * side.getX(u) +
        ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z)) * side.getY(u) +
        ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) * side.getZ(u) <
        0
    a.applyMatrix4(m)
    b.applyMatrix4(m)
    c.applyMatrix4(m)
    if (flip) {
      solid.triangle(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z, what)
    } else {
      solid.triangle(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, what)
    }
    if (i % 3000 === 0) {
      yield
    }
  }
}

/** Where there is water, by the half unit. */
export const fill = function* (solid: Solid, world: World): Steps {
  const { top, part } = world
  const [x0, y0] = [part.min.x - 2, part.min.y - 2]
  const [nx, ny] = [Math.ceil((part.size.x + 4) * 2), Math.ceil((part.size.y + 4) * 2)]
  const z = new Float32Array(nx * ny).fill(NaN)
  solid.wet = { z, x: x0, y: y0, nx, ny }
  const put = (i: number, j: number, h: number) => {
    if (i >= 0 && j >= 0 && i < nx && j < ny && !(z[i + nx * j]! > h)) {
      z[i + nx * j] = h
    }
  }
  const { lake } = top
  for (const w of [...top.waters, ...top.moats, ...(lake !== null && lake.loops.length !== 0 ? [lake] : [])]) {
    yield
    const loops = w.loops
    const [lo, hi] = loops.reduce(
      ([a, b], l) => l.reduce(([c, d], q) => [Math.min(c, q[1]), Math.max(d, q[1])], [a, b]),
      [Infinity, -Infinity],
    )
    for (let j = Math.max(0, Math.floor((lo - y0) * 2)); j <= Math.min(ny - 1, Math.ceil((hi - y0) * 2)); j++) {
      const y = y0 + (j + 0.5) / 2
      const cross: Array<number> = []
      for (const l of loops) {
        for (let i = 0, k = l.length - 1; i < l.length; k = i++) {
          if (l[i]![1] > y !== l[k]![1] > y) {
            cross.push(((l[k]![0] - l[i]![0]) * (y - l[i]![1])) / (l[k]![1] - l[i]![1]) + l[i]![0])
          }
        }
      }
      cross.sort((a, b) => a - b)
      for (let c = 0; c + 1 < cross.length; c += 2) {
        for (let i = Math.ceil((cross[c]! - x0) * 2 - 0.5); i <= (cross[c + 1]! - x0) * 2 - 0.5; i++) {
          put(i, j, w.z)
        }
      }
    }
  }
  for (const q of top.land.ponds) {
    yield
    const r = q.r * Math.max(1, q.long) * 1.2 + (q.wall?.far ?? 0)
    for (let j = Math.floor((q.y - r - y0) * 2); j <= (q.y + r - y0) * 2; j++) {
      for (let i = Math.floor((q.x - r - x0) * 2); i <= (q.x + r - x0) * 2; i++) {
        const [dx, dy] = [x0 + (i + 0.5) / 2 - q.x, y0 + (j + 0.5) / 2 - q.y]
        const [c, s] = [Math.cos(q.turn), Math.sin(q.turn)]
        if (Math.hypot((dx * c + dy * s) / q.long, dy * c - dx * s) < q.r) {
          put(i, j, q.z)
        }
      }
    }
  }
  for (const s of top.land.streams) {
    for (let k = 0; k < s.path.length; k++) {
      const [x, y, h] = s.path[k]!
      const r = s.half[k] ?? 0.3
      for (let v = -r; v <= r; v += 0.4) {
        for (let u = -r; u <= r; u += 0.4) {
          if (u * u + v * v <= r * r) {
            put(Math.floor((x + u - x0) * 2), Math.floor((y + v - y0) * 2), h)
          }
        }
      }
    }
  }
}

/** Sorts it all into boxes within boxes. */
export const build = function* (solid: Solid): Steps {
  const n = solid.at.length
  const box = solid.box.a
  solid.ref = Int32Array.from(solid.at)
  yield
  solid.cnt = Uint8Array.from(solid.many)
  yield
  solid.kind = Uint8Array.from(solid.is)
  yield
  solid.wide = Float32Array.from(solid.thin)
  solid.at = solid.many = solid.is = solid.thin = []
  yield
  const order = (solid.order = new Uint32Array(n))
  for (let i = 0; i < n; i++) {
    order[i] = i
  }
  const node = new Float32Array(6 * (2 * n + 2))
  const kids = new Int32Array(2 * (2 * n + 2))
  let nodes = 1
  const jobs: Array<number> = [0, 0, n]
  let done = 0
  const count = new Int32Array(BINS)
  const edge = new Float32Array(BINS * 6)
  const area = (a: Float32Array, i: number) => {
    const [x, y, z] = [a[i + 3]! - a[i]!, a[i + 4]! - a[i + 1]!, a[i + 5]! - a[i + 2]!]
    return x * y + y * z + z * x
  }
  const left = new Float32Array(BINS)
  const run = new Float32Array(6)
  while (jobs.length !== 0) {
    const to = must(jobs.pop())
    const from = must(jobs.pop())
    const me = must(jobs.pop())
    const o = me * 6
    node[o] = node[o + 1] = node[o + 2] = Infinity
    node[o + 3] = node[o + 4] = node[o + 5] = -Infinity
    let [cx0, cy0, cz0, cx1, cy1, cz1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
    for (let i = from; i < to; i++) {
      if ((i - from) % 8000 === 7999) {
        yield
      }
      const b = order[i]! * 6
      for (let k = 0; k < 3; k++) {
        if (box[b + k]! < node[o + k]!) {
          node[o + k] = box[b + k]!
        }
        if (box[b + 3 + k]! > node[o + 3 + k]!) {
          node[o + 3 + k] = box[b + 3 + k]!
        }
      }
      const [x, y, z] = [box[b]! + box[b + 3]!, box[b + 1]! + box[b + 4]!, box[b + 2]! + box[b + 5]!]
      if (x < cx0) {
        cx0 = x
      }
      if (x > cx1) {
        cx1 = x
      }
      if (y < cy0) {
        cy0 = y
      }
      if (y > cy1) {
        cy1 = y
      }
      if (z < cz0) {
        cz0 = z
      }
      if (z > cz1) {
        cz1 = z
      }
    }
    done += to - from
    if (done > 9000) {
      done = 0
      yield
    }
    if (to - from <= LEAF) {
      kids[me * 2] = from
      kids[me * 2 + 1] = -(to - from)
      continue
    }
    const [wx, wy, wz] = [cx1 - cx0, cy1 - cy0, cz1 - cz0]
    const axis = wx >= wy && wx >= wz ? 0 : wy >= wz ? 1 : 2
    const lo = axis === 0 ? cx0 : axis === 1 ? cy0 : cz0
    const wide = axis === 0 ? wx : axis === 1 ? wy : wz
    let mid = (from + to) >> 1
    if (wide > 1e-6) {
      // Where to cut costs least.
      count.fill(0)
      for (let i = 0; i < BINS * 6; i += 6) {
        edge[i] = edge[i + 1] = edge[i + 2] = Infinity
        edge[i + 3] = edge[i + 4] = edge[i + 5] = -Infinity
      }
      const k = (BINS * 0.9999) / wide
      for (let i = from; i < to; i++) {
        if ((i - from) % 8000 === 7999) {
          yield
        }
        const b = order[i]! * 6
        const q = Math.floor((box[b + axis]! + box[b + 3 + axis]! - lo) * k)
        count[q]!++
        for (let c = 0; c < 3; c++) {
          if (box[b + c]! < edge[q * 6 + c]!) {
            edge[q * 6 + c] = box[b + c]!
          }
          if (box[b + 3 + c]! > edge[q * 6 + 3 + c]!) {
            edge[q * 6 + 3 + c] = box[b + 3 + c]!
          }
        }
      }
      const sweep = (q: number) => {
        for (let c = 0; c < 3; c++) {
          if (edge[q * 6 + c]! < run[c]!) {
            run[c] = edge[q * 6 + c]!
          }
          if (edge[q * 6 + 3 + c]! > run[3 + c]!) {
            run[3 + c] = edge[q * 6 + 3 + c]!
          }
        }
      }
      const clear = () => {
        run[0] = run[1] = run[2] = Infinity
        run[3] = run[4] = run[5] = -Infinity
      }
      clear()
      let c = 0
      for (let q = 0; q < BINS - 1; q++) {
        sweep(q)
        c += count[q]!
        left[q] = c !== 0 ? c * area(run, 0) : 0
      }
      clear()
      let [best, cut, d] = [Infinity, -1, 0]
      for (let q = BINS - 1; q > 0; q--) {
        sweep(q)
        d += count[q]!
        const cost = left[q - 1]! + (d !== 0 ? d * area(run, 0) : 0)
        if (d !== 0 && d < to - from && cost < best) {
          best = cost
          cut = q
        }
      }
      if (cut > 0) {
        let [i, j] = [from, to - 1]
        while (i <= j) {
          const b = order[i]! * 6
          if (Math.floor((box[b + axis]! + box[b + 3 + axis]! - lo) * k) < cut) {
            i++
          } else {
            const t = order[i]!
            order[i] = order[j]!
            order[j--] = t
          }
        }
        if (i > from && i < to) {
          mid = i
        }
      }
    }
    kids[me * 2] = nodes
    kids[me * 2 + 1] = 1
    jobs.push(nodes + 1, mid, to, nodes, from, mid)
    nodes += 2
  }
  solid.node = node.slice(0, nodes * 6)
  solid.kids = kids.slice(0, nodes * 2)
  solid.tri.a = solid.tri.a.slice(0, solid.tri.n)
  solid.flat.a = solid.flat.a.slice(0, solid.flat.n)
  solid.box = new Pile(0)
}
