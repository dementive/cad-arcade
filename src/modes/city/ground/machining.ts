/** The surface of the part itself: normals rounded where curved faces came as flat facets, and the machining marks that follow each face. */
import type { Steps } from '../plan/pace'
import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import type { Part } from '../../../core/part'
import { raycast } from '../../../core/surface'
import type { Patch } from '../streets/survey'

/** Up to how wide something is a strip. */
const STRIP = 4.6
const DOWN = new Vector3(0, 0, -1)
const UP = new Vector3(0, 0, 1)
/**
 * Normals for a part whose round faces came as flat facets. Corners of one curved face share theirs, two curved faces
 * that run into each other do too, and where one runs into a flat face it takes the flat one's. Real edges stay sharp.
 * And `wall`: upright faces that run into each other are one wall, by the number of one of them. And `only`: a strip hardly wider than a hand, the top of a tooth or the side of a thread,
 * is one thing from end to end, ground (1) or metal (-1). For all others (0) that depends on how each bit of them lies. `tight`: a round edge rather than a round side. `narrow`: too
 * narrow for ground of two colors.
 */
function* rounded(
  part: Part,
  patches: Array<Patch>,
): Steps<{
  normal: BufferAttribute
  wall: Array<number>
  skin: Array<number>
  only: Array<number>
  tight: Array<boolean>
  narrow: Array<boolean>
}> {
  const pos = part.geometry.getAttribute('position').array
  const was = part.geometry.getAttribute('normal')
  const n = pos.length / 3
  const nor = Float32Array.from(was.array)
  const of = new Int32Array(n / 3).fill(-1)
  // Some parts come with smooth ones.
  const flat = patches.map((f, i) => {
    let bent = f.form === 'plane'
    for (let t = f.start; t < f.end; t++) {
      of[t] = i
      if (!bent) {
        for (let k = 0; k < 3; k++) {
          if (
            Math.abs(nor[t * 9 + k]! - nor[t * 9 + 3 + k]!) + Math.abs(nor[t * 9 + k]! - nor[t * 9 + 6 + k]!) >
            1e-3
          ) {
            bent = true
          }
        }
      }
    }
    return !bent
  })
  const wall = patches.map((_, i) => i)
  const root = (i: number, of = wall): number => (of[i] === i ? i : (of[i] = root(of[i]!, of)))
  // The same for everything round besides, whichever way it lies: all of that is one skin.
  const skin = patches.map((_, i) => i)
  const upright = patches.map((f) => Math.abs(f.axis.z) > 0.9 && (f.form === 'round' || Math.abs(f.normal.z) < 0.7))
  yield
  // Which corners are in the same place: a table of the first, and from each the next.
  let size = 1024
  while (size < n * 2) {
    size *= 2
  }
  const table = new Int32Array(size).fill(-1)
  const next = new Int32Array(n).fill(-1)
  const first = new Int32Array(n)
  const key = (i: number, k: number) => Math.round(pos[i * 3 + k]! * 500)
  for (let i = 0; i < n; i++) {
    let h = Math.imul(key(i, 0), 73856093) ^ Math.imul(key(i, 1), 19349663) ^ Math.imul(key(i, 2), 83492791)
    h ^= h >>> 15
    for (let at = h & (size - 1); ; at = (at + 1) & (size - 1)) {
      const o = table[at]!
      if (o < 0) {
        table[at] = first[i] = i
        break
      }
      if (key(o, 0) === key(i, 0) && key(o, 1) === key(i, 1) && key(o, 2) === key(i, 2)) {
        first[i] = o
        next[i] = next[o]!
        next[o] = i
        break
      }
    }
    if (i % 20_000 === 0) {
      yield
    }
  }
  // How wide a triangle is at one of its corners.
  const wide = (i: number) => {
    const t = i - (i % 3)
    const [a, b] = [t + ((i + 1) % 3), t + ((i + 2) % 3)]
    let [d, p, q] = [0, 0, 0]
    for (let k = 0; k < 3; k++) {
      const [u, v] = [pos[a * 3 + k]! - pos[i * 3 + k]!, pos[b * 3 + k]! - pos[i * 3 + k]!]
      d += u * v
      p += u * u
      q += v * v
    }
    return p !== 0 && q !== 0 ? Math.acos(Math.min(1, Math.max(-1, d / Math.sqrt(p * q)))) : 0
  }
  for (const [id, f] of patches.entries()) {
    if (f.form !== 'plane') {
      for (let i = f.start * 3; i < f.end * 3; i++) {
        for (let j = first[i]!; j >= 0; j = next[j]!) {
          const other = of[(j / 3) | 0]!
          if (other <= id || patches[other]!.form === 'plane' || root(other, skin) === root(id, skin)) {
            continue
          }
          if (
            was.array[j * 3]! * was.array[i * 3]! +
              was.array[j * 3 + 1]! * was.array[i * 3 + 1]! +
              was.array[j * 3 + 2]! * was.array[i * 3 + 2]! >
            0.965
          ) {
            skin[root(other, skin)] = root(id, skin)
          }
        }
      }
    }
    if (upright[id]) {
      for (let i = f.start * 3; i < f.end * 3; i++) {
        for (let j = first[i]!; j >= 0; j = next[j]!) {
          const other = of[(j / 3) | 0]!
          if (other < 0 || !upright[other] || root(other) === root(id)) {
            continue
          }
          if (
            was.array[j * 3]! * was.array[i * 3]! +
              was.array[j * 3 + 1]! * was.array[i * 3 + 1]! +
              was.array[j * 3 + 2]! * was.array[i * 3 + 2]! >
            0.965
          ) {
            wall[root(other)] = root(id)
            skin[root(other, skin)] = root(id, skin)
          }
        }
      }
    }
    if (!flat[id]) {
      continue
    }
    for (let i = f.start * 3; i < f.end * 3; i++) {
      const [x, y, z] = [was.array[i * 3]!, was.array[i * 3 + 1]!, was.array[i * 3 + 2]!]
      let [sx, sy, sz] = [0, 0, 0]
      for (let j = first[i]!; j >= 0; j = next[j]!) {
        const other = of[(j / 3) | 0]!
        const [u, v, w] = [was.array[j * 3]!, was.array[j * 3 + 1]!, was.array[j * 3 + 2]!]
        if (u * x + v * y + w * z < (other === id ? 0.76 : 0.965)) {
          continue
        }
        if (other >= 0 && other !== id && patches[other]!.form === 'plane') {
          ;[sx, sy, sz] = [u, v, w]
          break
        }
        const s = wide(j)
        sx += u * s
        sy += v * s
        sz += w * s
      }
      const l = Math.hypot(sx, sy, sz)
      if (l > 1e-6) {
        nor[i * 3] = sx / l
        nor[i * 3 + 1] = sy / l
        nor[i * 3 + 2] = sz / l
      }
      if (i % 9000 === 0) {
        yield
      }
    }
  }
  const only = patches.map(() => 0)
  const [tight, narrow] = [patches.map(() => false), patches.map(() => false)]
  /** Skins with a wide face in them, and narrow faces that lie so flat that they go with it. */
  const broad = new Set<number>()
  const loose: Array<number> = []
  for (const [id, f] of patches.entries()) {
    if (f.up[1] < 0.35) {
      continue
    }
    yield
    // How wide it is for how long its edge is, how it lies, and how tight it bends.
    const edges = new Map<number, number>()
    let [rim, area, up, bend, low, high] = [0, 0, 0, 0, 1, -1]
    for (let t = f.start; t < f.end; t++) {
      const i = t * 9
      const [ux, uy, uz, vx, vy, vz] = [
        pos[i + 3]! - pos[i]!,
        pos[i + 4]! - pos[i + 1]!,
        pos[i + 5]! - pos[i + 2]!,
        pos[i + 6]! - pos[i]!,
        pos[i + 7]! - pos[i + 1]!,
        pos[i + 8]! - pos[i + 2]!,
      ]
      const a = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
      if (!(a > 1e-9)) {
        continue
      }
      let k = 0
      for (let e = 0; e < 3; e++) {
        const [p, q] = [t * 3 + e, t * 3 + ((e + 1) % 3)]
        const len = Math.hypot(
          pos[p * 3]! - pos[q * 3]!,
          pos[p * 3 + 1]! - pos[q * 3 + 1]!,
          pos[p * 3 + 2]! - pos[q * 3 + 2]!,
        )
        const [m, o] = [Math.min(first[p]!, first[q]!), Math.max(first[p]!, first[q]!)]
        const key = m * n + o
        if (edges.delete(key)) {
          rim -= len
        } else {
          edges.set(key, len)
          rim += len
        }
        k = Math.max(
          k,
          Math.hypot(nor[p * 3]! - nor[q * 3]!, nor[p * 3 + 1]! - nor[q * 3 + 1]!, nor[p * 3 + 2]! - nor[q * 3 + 2]!) /
            Math.max(len, 1e-3),
        )
        low = Math.min(low, nor[p * 3 + 2]!)
        high = Math.max(high, nor[p * 3 + 2]!)
        up += (nor[p * 3 + 2]! * a) / 3
      }
      area += a
      bend += k * a
    }
    const [wide, round] = [(2 * area) / (rim !== 0 ? rim : 1), area / (bend !== 0 ? bend : 1e-6)]
    const mean = up / (area !== 0 ? area : 1)
    tight[id] = (f.form === 'round' ? Math.min(round, Math.abs(f.radius)) : round) < 7
    narrow[id] = wide < 8
    if (f.form === 'plane' || high - low < 0.02) {
      only[id] = wide < STRIP ? (mean > 0.86 ? 1 : -1) : mean > 0.62 ? 0 : -1
    } else if (wide < STRIP && wide < 0.55 * round) {
      only[id] = low > 0.78 && mean > 0.86 ? 1 : high > 0.97 ? 0 : -1
    }
    if ((only[id] ?? 0) === 0 && wide >= STRIP) {
      broad.add(root(id, skin))
    } else if ((only[id] ?? 0) !== 0 && mean > 0.8) {
      loose.push(id)
    }
  }
  for (const id of loose) {
    if (broad.has(root(id, skin))) {
      only[id] = 0
    }
  }
  return {
    normal: new BufferAttribute(nor, 3),
    wall: wall.map((_, i) => root(i)),
    skin: skin.map((_, i) => root(i, skin)),
    only,
    tight,
    narrow,
  }
}
/** Every face with its own way round, height and tool, so the marks fit it: `u` along the cut, `v` from its low side to its high side. */
export function* machined(part: Part, patches: Array<Patch>): Steps<BufferGeometry> {
  const pos = part.geometry.getAttribute('position')
  const n = pos.count
  const face = new Float32Array(n * 4)
  const free = new Float32Array(n).fill(1)
  const p = new Vector3()
  const q = new Vector3()
  const dir = new Vector3()
  // One wall was made in one go, with whatever cut most of it, however many faces it has.
  const { normal, wall, skin, only, tight, narrow } = yield* rounded(part, patches)
  const cut = patches.map(() => [0, 0])
  // Its passes are counted from its highest top, so that they go on from face to face.
  const top = patches.map(() => -Infinity)
  for (const [id, f] of patches.entries()) {
    cut[wall[id]!]![f.form === 'round' ? 1 : 0]! += f.area
    top[wall[id]!] = Math.max(top[wall[id]!]!, f.high)
  }
  const seen = patches.map(() => [0, 0])
  // Whatever runs smoothly into something turned was turned with it: the round of a shoulder has the shaft's axis and its marks.
  const lead = new Map<number, Patch>()
  for (const [id, f] of patches.entries()) {
    if (f.form === 'round' && f.area > (lead.get(skin[id]!)?.area ?? 0)) {
      lead.set(skin[id]!, f)
    }
  }
  for (const [id, was] of patches.entries()) {
    yield
    let f = was
    const with_ = was.form === 'free' ? lead.get(skin[id]!) : undefined
    if (with_ && with_.area > 0.5 * was.area) {
      let [low, high] = [Infinity, -Infinity]
      for (let i = was.start * 3; i < was.end * 3; i++) {
        const v = p.fromBufferAttribute(pos, i).dot(with_.axis)
        low = Math.min(low, v)
        high = Math.max(high, v)
      }
      f = { ...was, form: 'round', axis: with_.axis, center: with_.center, radius: with_.radius, low, high }
    }
    const axis = f.axis
    const x = new Vector3()
      .crossVectors(Math.abs(axis.z) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1), axis)
      .normalize()
    if (f.form !== 'round') {
      x.crossVectors(axis, f.normal).normalize()
    }
    const y = new Vector3().crossVectors(axis, x)
    const round = f.form === 'round'
    const tool =
      with_ && round ? 2 : Math.abs(f.normal.z) > 0.7 && !round ? 0 : cut[wall[id]!]![1]! > cut[wall[id]!]![0]! ? 2 : 1
    const luck = ((skin[id]! * 0.618034) % 1) * 0.9
    let turn = 0
    // Is there anything opposite? A pocket wall mirrors the pocket, an outside wall the sky.
    let [open, all, foot] = [0, 0, 0]
    for (let i = 0; i < 5; i++) {
      const t = f.start + Math.floor(((i + 0.5) / 5) * (f.end - f.start))
      p.set(0, 0, 0)
      for (let k = 0; k < 3; k++) {
        p.add(q.fromBufferAttribute(pos, t * 3 + k).multiplyScalar(1 / 3))
      }
      q.fromBufferAttribute(part.geometry.getAttribute('normal'), t * 3)
      // And does it stand on ground, where something could lie against it?
      if (Math.abs(axis.z) > 0.9 && Math.abs(q.z) < 0.7) {
        const low = dir
          .copy(p)
          .addScaledVector(axis, f.low - p.dot(axis))
          .addScaledVector(q, 0.5 / Math.hypot(q.x, q.y))
          .setZ(dir.z + 0.4)
        const hit = raycast(part, low, DOWN, 0.9)
        if (hit && hit.normal.z > 0.8) {
          foot++
        }
      }
      p.addScaledVector(q, 0.2)
      for (const z of [0.25, -0.35]) {
        dir.copy(q)
        dir.z += z
        const hit = raycast(part, p, dir.normalize())
        all++
        open += hit ? Math.min(0.7, hit.distance / 160) : 1
      }
    }
    // A hollow corner that starts flat on the ground and ends upright: what lies at its foot goes up it, not what lies on top of the wall.
    let [flat, steep] = [
      [-1, 0],
      [2, 0],
    ]
    if (f.form !== 'plane') {
      for (let i = f.start * 3; i < f.end * 3; i++) {
        const [z, h] = [part.geometry.getAttribute('normal').getZ(i), pos.getZ(i)]
        if (z > flat[0]!) {
          flat = [z, h]
        }
        if (z < steep[0]!) {
          steep = [z, h]
        }
      }
    }
    const cove = flat[0]! > 0.93 && steep[0]! < 0.6 && steep[0]! > -0.3 && steep[1]! > flat[1]! + 0.05
    // Whatever looks up at the sky has ground on it, wherever nobody has laid any. Under a roof it stays metal.
    let sky = false
    if (only[id]! >= 0 && (f.form !== 'plane' || f.normal.z > 0.4)) {
      const step = Math.max(1, Math.floor((f.end - f.start) / 40))
      for (let t = f.start, tries = 0; t < f.end && tries < 5 && !sky; t += step) {
        if (part.geometry.getAttribute('normal').getZ(t * 3) < 0.4) {
          continue
        }
        tries++
        p.set(0, 0, 0.05)
        for (let k = 0; k < 3; k++) {
          p.add(q.fromBufferAttribute(pos, t * 3 + k).multiplyScalar(1 / 3))
        }
        sky = !raycast(part, p, UP)
      }
    }
    for (let i = f.start * 3; i < f.end * 3; i++) {
      p.fromBufferAttribute(pos, i)
      const v = p.dot(axis) - f.low
      let u: number
      if (round) {
        q.copy(p).sub(f.center)
        let a = Math.atan2(q.dot(y), q.dot(x))
        if (i % 3 === 0) {
          turn = a
        } else if (a - turn > Math.PI) {
          a -= Math.PI * 2
        } else if (a - turn < -Math.PI) {
          a += Math.PI * 2
        }
        u = a * f.radius
      } else {
        u = p.dot(x)
      }
      face.set(
        [
          u,
          v,
          tool +
            luck +
            (foot > 1 ? 4 : 0) +
            (cove ? 8 : 0) +
            (sky ? 16 : 0) +
            (sky && only[id]! > 0 ? 32 : 0) +
            (tight[id] ? 64 : 0) +
            (narrow[id] ? 128 : 0),
          (f === was ? top[wall[id]!]! : f.high) - f.low,
        ],
        i * 4,
      )
    }
    // One skin is as open to the sky as all of it together, or a line would show where one face of it ends.
    seen[skin[id]!]![0]! += (open / all) * f.area
    seen[skin[id]!]![1]! += f.area
  }
  for (const [id, f] of patches.entries()) {
    const s = seen[skin[id]!]!
    free.fill(s[0]! / ((s[1] ?? 0) !== 0 ? s[1]! : 1), f.start * 3, f.end * 3)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', pos)
  g.setAttribute('normal', normal)
  g.setAttribute('aFace', new BufferAttribute(face, 4))
  g.setAttribute('aFree', new BufferAttribute(free, 1))
  return g
}
