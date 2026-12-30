/** Places worth looking at: finds camera positions for streets, portraits and vantage points in a built town. */
import { must } from '../../../core/must'
import { Line3, Vector3 } from 'three'
import { raycast } from '../../../core/surface'
import type { P2 } from '../streets/grid'
import type { Steps } from '../plan/pace'
import type { World } from '../world/world'
import type { Biome } from '../biomes/biome'
import { COUNTRIES, WONDERS } from '../biomes/words'
import type { IconName, Tone } from '../../../core/icons'

export interface View {
  id: string
  icon: IconName
  tone?: Tone | undefined
  label: string
  /** The button it is behind: every click on that goes to the next of them. */
  place: string
  target: Vector3
  readonly eye: Vector3
}
/** A view whose best spot is only looked for once somebody wants to go there. */
const late = (v: Omit<View, 'eye'>, find: () => Vector3): View => {
  let eye: Vector3 | null = null
  return {
    ...v,
    get eye() {
      return (eye ??= find())
    },
  }
}

const FOV = 34
const Z = new Vector3(0, 0, 1)

/** Standing in a street with houses on both sides, looking along it. Of the best few it is the one where most is going on when somebody asks. */
function* streetOf(w: World, eyes: Eyes, town: Vector3): Steps<View | null> {
  const { top } = w
  interface Stand {
    eye: Vector3
    target: Vector3
    x: number
    y: number
    z: number
    d: P2
    score: number
  }
  const all: Array<Stand> = []
  const spots = top.spots.filter((q) => !q.bracket && ['office', 'shop', 'home'].includes(q.kind))
  const { parking } = w.sim.map
  const FAR = 17
  for (const e of top.net.edges) {
    if (e.bridge) {
      continue
    }
    yield
    const near = spots.filter(
      (q) => Math.abs(q.z - e.z) < 1.5 && e.path.some(([x, y], i) => i % 6 === 0 && Math.hypot(q.x - x, q.y - y) < 14),
    )
    const cars = parking.filter((q) => Math.abs(q.z - e.z) < 1)
    for (const path of [e.path, [...e.path].reverse()]) {
      for (let i = 0, gone = 9; i < path.length - 2; i++) {
        if (i !== 0) {
          gone += Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1])
        }
        if (gone < 2) {
          continue
        }
        gone = 0
        let [j, l] = [i, 0]
        while (j < path.length - 1 && l < FAR) {
          j++
          l += Math.hypot(path[j]![0] - path[j - 1]![0], path[j]![1] - path[j - 1]![1])
        }
        if (l < 7) {
          break
        }
        const [[x, y], [bx, by]] = [path[i]!, path[j]!]
        const chord = Math.hypot(bx - x, by - y)
        if (chord < l * 0.96) {
          continue
        }
        const d: P2 = [(bx - x) / chord, (by - y) / chord]
        // How much of either side has a house on it, and what stands at the kerb.
        const sides = [new Set<number>(), new Set<number>()]
        for (const q of near) {
          const [t, s] = [(q.x - x) * d[0] + (q.y - y) * d[1], (q.y - y) * d[0] - (q.x - x) * d[1]]
          if (Math.abs(s) - q.r > 4.5 || Math.abs(s) < 1) {
            continue
          }
          for (let k = Math.max(1, Math.round(t - q.r)); k <= Math.min(FAR, t + q.r); k++) {
            sides[s > 0 ? 0 : 1]!.add(k)
          }
        }
        const [a = 0, b = 0] = sides.map((q) => q.size)
        let kerb = 0
        for (const q of cars) {
          const [t, s] = [(q.x - x) * d[0] + (q.y - y) * d[1], (q.y - y) * d[0] - (q.x - x) * d[1]]
          if (t > 1 && t < FAR && Math.abs(s) < 3) {
            kerb++
          }
        }
        const aside = e.rank === 'avenue' ? 1.1 : 0
        const at: [number, number] = [x + d[1] * aside, y - d[0] * aside]
        all.push({
          eye: new Vector3(at[0], at[1], e.z + 1.5),
          target: new Vector3(at[0] + d[0] * 6, at[1] + d[1] * 6, e.z + 1.1),
          x,
          y,
          z: e.z,
          d,
          score:
            Math.min(a, b) * 1.2 +
            (a + b) * 0.3 +
            Math.min(9, kerb) * 0.7 +
            (top.biomes.at(x, y, e.z) === 'downtown' ? 3 : 0) +
            (e.rank === 'avenue' ? 2 : 0) -
            Math.hypot(x - town.x, y - town.y) * 0.06 +
            l * 0.2,
        })
      }
    }
  }
  all.sort((p, q) => q.score - p.score)
  const best: Array<Stand> = []
  for (const q of all.slice(0, 90)) {
    if (best.length > 7 || (best[0] && q.score < best[0].score - 6)) {
      break
    }
    if (best.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < 7 && o.d[0] * q.d[0] + o.d[1] * q.d[1] > 0)) {
      continue
    }
    if (top.spots.some((t) => Math.hypot(t.x - q.eye.x, t.y - q.eye.y) < t.r + 0.5 && t.z + t.h > q.eye.z)) {
      continue
    }
    yield
    if (eyes.shut(q.eye, q.target.clone().addScaledVector(s_.set(q.d[0], q.d[1], 0), 8)) < 0.7) {
      best.push(q)
    }
  }
  if (best.length === 0) {
    if (all.length === 0) {
      return null
    }
    best.push(all[0]!)
  }
  const at = new Vector3()
  const busy = (q: Stand) => {
    let n = 0
    const see = (x: number, y: number, z: number, much: number) => {
      const [t, s] = [(x - q.x) * q.d[0] + (y - q.y) * q.d[1], (y - q.y) * q.d[0] - (x - q.x) * q.d[1]]
      if (Math.abs(z - q.z) < 1 && t > 1.5 && t < 15 && Math.abs(s) < Math.min(4, 0.6 + t * 0.4)) {
        n += much
      }
    }
    for (const t of w.towns) {
      for (const o of t.sim.feet.list) {
        if (!o.gone) {
          t.position(t.sim.people[o.id]!, 1, at)
          see(at.x, at.y, at.z, 1.5)
        }
      }
      for (const v of t.sim.cars.list) {
        if (v.state !== 'off') {
          see(v.x, v.y, v.z, v.state === 'parked' ? 0.25 : 2)
        }
      }
    }
    return n
  }
  let [now, when] = [best[0]!, -Infinity]
  const pick = () => {
    const t = performance.now()
    if (t - when > 1500) {
      when = t
      now = best
        .map((q) => ({ q, much: Math.min(18, busy(q)) + q.score * 0.35 }))
        .reduce((a, b) => (b.much > a.much ? b : a)).q
    }
    return now
  }
  return {
    id: 'street',
    icon: 'person-simple-walk',
    label: 'Street level',
    place: 'street',
    get eye() {
      return pick().eye
    },
    get target() {
      return pick().target
    },
  }
}

/** The angle that shows the most of the city, from just far enough away to fit the part in the picture. */
function* portrait(w: World): Steps<View> {
  const { part, top } = w
  const { min, max, center } = part
  const people: Array<{ p: Vector3; k: number }> = []
  const step = Math.max(1, Math.floor(top.spots.length / 150))
  // The upright things on cliffs count for more: there are few, and they are what makes this city odd.
  top.spots.forEach((s, i) => {
    if (s.kind === 'cliff' || i % step === 0) {
      people.push({ p: new Vector3(s.x, s.y, s.z + s.h + 0.3), k: s.kind === 'cliff' ? 0.4 : 1 })
    }
  })
  const sights: typeof people = []
  for (const s of top.spots) {
    if (s.kind === 'landmark' && s.r > 1.9) {
      sights.push({ p: new Vector3(s.x, s.y, s.z + s.h + 0.3), k: 1 })
    }
  }
  for (const m of top.waters) {
    for (const t of [0.1, 0.35, 0.6, 0.85]) {
      const c = m.cells[Math.floor(m.cells.length * t)]!
      sights.push({
        p: new Vector3(top.field.px(c % top.field.nx), top.field.py(Math.floor(c / top.field.nx)), m.z + 0.4),
        k: 1.4,
      })
    }
  }
  // Water over the edge is what everyone photographs.
  for (const q of top.falls.filter((_, i) => i % 4 === 0).slice(0, 12)) {
    sights.push({
      p: new Vector3((q.a[0] + q.b[0]) / 2 + (q.out?.[0] ?? 0), (q.a[1] + q.b[1]) / 2 + (q.out?.[1] ?? 0), q.top - 3),
      k: 0.5,
    })
  }
  if (top.runway) {
    sights.push({
      p: new Vector3(
        (top.runway.a[0] + top.runway.b[0]) / 2,
        (top.runway.a[1] + top.runway.b[1]) / 2,
        top.runway.z + 0.4,
      ),
      k: 2,
    })
  }
  const crowd = people.reduce((n, h) => n + h.k, 0)
  const worth = sights.reduce((n, h) => n + h.k, 0)
  for (const s of sights) {
    people.push({ ...s, k: (s.k / worth) * crowd * 0.5 })
  }
  // And the land itself: every country should show, not only where the houses are.
  const map = top.biomes
  const land: typeof people = []
  for (let j = 4; j < map.h; j += 9) {
    for (let i = 4; i < map.w; i += 9) {
      const z = map.z[i + map.w * j]!
      if (!Number.isNaN(z)) {
        land.push({ p: new Vector3(map.f.ox + (i + 0.5) * map.c, map.f.oy + (j + 0.5) * map.c, z + 0.5), k: 1 })
      }
    }
  }
  for (const q of land) {
    people.push({ ...q, k: (crowd * 1.6) / land.length })
  }
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((q) =>
    new Vector3((q & 1) !== 0 ? min.x : max.x, (q & 2) !== 0 ? min.y : max.y, (q & 4) !== 0 ? min.z : max.z).sub(
      center,
    ),
  )
  // Towers and stadiums stick out of the box, and a tower is what gets cut off.
  const tall = top.spots.filter((s) => !s.bracket && s.z + s.h > max.z).sort((a, b) => b.z + b.h - a.z - a.h)
  const every = Math.max(1, Math.floor(tall.length / 120))
  tall.forEach((s, i) => {
    if (i < 24 || i % every === 0) {
      corners.push(new Vector3(s.x, s.y, s.z + s.h + 1.5).sub(center))
    }
  })
  const aspect = Math.min(2.2, window.innerWidth / window.innerHeight)
  const ty = Math.tan((FOV * Math.PI) / 360)
  let best = { score: -Infinity, dir: new Vector3(-0.3, -0.7, 0.65), d: 300, shift: new Vector3() }
  const dir = new Vector3()
  const right = new Vector3()
  const up = new Vector3()
  for (let a = 0; a < 16; a++) {
    for (const lift of [0.36, 0.5, 0.64, 0.8, 0.98]) {
      const turn = (a / 16) * Math.PI * 2
      dir.set(Math.cos(turn) * Math.cos(lift), Math.sin(turn) * Math.cos(lift), Math.sin(lift))
      right.crossVectors(Z, dir).normalize()
      up.crossVectors(dir, right)
      // Centre what is seen, not the box.
      let d = 0
      const shift = new Vector3()
      for (let pass = 0; pass < 3; pass++) {
        d = 0
        for (const c of corners) {
          const q = c.clone().sub(shift)
          d = Math.max(
            d,
            Math.abs(q.dot(right)) / (ty * aspect * 0.88) + q.dot(dir),
            Math.abs(q.dot(up)) / (ty * 0.8) + q.dot(dir),
          )
        }
        let [y0, y1] = [Infinity, -Infinity]
        for (const c of corners) {
          const q = c.clone().sub(shift)
          const y = q.dot(up) / (d - q.dot(dir))
          y0 = Math.min(y0, y)
          y1 = Math.max(y1, y)
        }
        shift.addScaledVector(up, ((y0 + y1) / 2) * d)
      }
      const eye = center.clone().add(shift).addScaledVector(dir, d)
      let seen = 0
      const ray = new Vector3()
      for (const h of people) {
        ray.subVectors(eye, h.p)
        const l = ray.length()
        const face = ray.divideScalar(l).z
        if (face < 0.08) {
          continue
        }
        if (raycast(part, h.p, ray, l)) {
          continue
        }
        seen += Math.sqrt(face) * h.k
      }
      const sunny = 0.5 - 0.5 * Math.sin(turn)
      const score =
        (seen /
          Math.max(
            1,
            people.reduce((n, h) => n + h.k, 0),
          )) *
          (1 + 0.6 * sunny) *
          (300 / (d + 220)) -
        Math.abs(lift - 0.62) * 0.16 +
        (Math.cos(turn) < 0 ? 0.012 : 0)
      if (score > best.score) {
        best = { score, dir: dir.clone(), d, shift: shift.clone() }
      }
      yield
    }
  }
  // The bar at the bottom needs more room than the one at the top.
  const target = center
    .clone()
    .add(best.shift)
    .addScaledVector(up.crossVectors(best.dir, right.crossVectors(Z, best.dir).normalize()), -best.d * ty * 0.05)
  return {
    id: 'part',
    icon: 'cube',
    tone: 'sky',
    label: 'Whole part',
    place: 'part',
    target,
    eye: target.clone().addScaledVector(best.dir, best.d),
  }
}

/** A place to stand `d` from `target` with nothing in between. */
const vantage = (w: World, target: Vector3, d: number, lift: number, angle: number) => {
  const dir = new Vector3()
  const s = new Vector3()
  let best = target.clone().add(new Vector3(0, 0, d))
  let most = -Infinity
  const { top } = w
  const spans = top.high.edges
    .filter((e) => e.bridge)
    .flatMap((e) => e.path.filter((_, i) => i % 3 === 0).map((p) => [p[0], p[1], e.z, 3]))
  for (const c of [...top.islands, ...top.posts]) {
    if (Math.hypot(c.x - target.x, c.y - target.y) > c.r + 2) {
      for (const up of [1, 5, 9]) {
        spans.push([c.x, c.y, c.z + up, c.r + 2])
      }
    }
  }
  // Buildings can be right in front of the lens.
  const near: Array<[Vector3, number]> = []
  for (const t of top.spots) {
    if (t.kind === 'landmark' || t.kind === 'cliff' || Math.hypot(t.x - target.x, t.y - target.y) > d * 1.15 + 2) {
      continue
    }
    for (let q = 0.5; q < t.h + 1; q += 2) {
      const p = new Vector3(t.x, t.y, t.z + Math.min(q, t.h))
      if (p.distanceTo(target) > d * 0.3) {
        near.push([p, t.r + 0.9])
      }
    }
  }
  for (let i = 0; i < 24; i++) {
    const turn = angle + (i % 2 !== 0 ? 1 : -1) * Math.ceil(i / 2) * 0.262
    for (const up of lift < 0 ? [lift, lift - 0.2, lift + 0.12] : [lift, lift + 0.2, lift + 0.4, lift + 0.6]) {
      dir.set(Math.cos(turn) * Math.cos(up), Math.sin(turn) * Math.cos(up), Math.sin(up))
      // Look back at a handful of points round the target: most of them should be in plain view.
      let free = 0
      let middle = 1
      for (const [a, b, c] of [
        [0, 0, 0],
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, -1],
        [0.5, 0.5, -1],
        [-0.5, -0.5, -1],
      ] as const) {
        const from = target
          .clone()
          .addScaledVector(dir, 0.6)
          .add(s.set(a * d * 0.2, b * d * 0.2, c * d * 0.13))
        const eye = target.clone().addScaledVector(dir, d)
        const reach = from.distanceTo(eye)
        const hit = raycast(w.part, from, eye.sub(from).normalize(), reach)
        const f = hit ? hit.distance / reach : 1
        if (a === 0 && b === 0 && c === 0) {
          middle = f
        }
        free += f / 8
      }
      for (const [bx = 0, by = 0, bz, wide = 0] of spans) {
        s.set(bx, by, bz).sub(target)
        const along = s.dot(dir)
        if (along > 5 && along < d + 4 && s.addScaledVector(dir, -along).length() < wide + (along - 5) * 0.05) {
          free -= 0.22
          break
        }
      }
      let shut = 0
      for (const [p, r] of near) {
        const along = s.subVectors(p, target).dot(dir)
        if (along < d * 0.3 || along > d + r) {
          continue
        }
        const off = s.addScaledVector(dir, -along).length()
        // The closer to the lens, the more of the picture it takes.
        if (off < r + 0.3) {
          shut = Math.max(shut, along > d * 0.55 ? 1 : 0.35)
        }
      }
      free -= shut * 0.5
      const score = free * 2.4 + middle - i * 0.012 - Math.abs(up - lift) * 0.16
      if (score > most) {
        most = score
        best = target.clone().addScaledVector(dir, d * (middle < 1 ? middle * 0.85 : 1))
      }
    }
  }
  return best
}

/** Things on a wall are seen from in front of it, a little to one side. */
const front = (w: World, at: Vector3, from: [number, number], d: number, lift: number, foot = 0) => {
  const a = Math.atan2(from[1], from[0])
  const near = w.top.spots.filter(
    (t) =>
      !t.bracket &&
      t.kind !== 'cliff' &&
      (t.kind !== 'landmark' || Math.hypot(t.x - at.x, t.y - at.y) > 3) &&
      Math.hypot(t.x - at.x, t.y - at.y) < d + t.r,
  )
  const shut = (p: Vector3, q: Vector3) => {
    for (let i = 1; i <= 24; i++) {
      const [x, y, z] = [p.x + ((q.x - p.x) * i) / 24, p.y + ((q.y - p.y) * i) / 24, p.z + ((q.z - p.z) * i) / 24]
      if (near.some((t) => z < t.z + t.h + 0.4 && z > t.z - 0.5 && Math.hypot(t.x - x, t.y - y) < t.r + 0.2)) {
        return true
      }
    }
    const l = p.distanceTo(q)
    return !!raycast(w.part, p, q.clone().sub(p).divideScalar(l), l)
  }
  let best = at.clone()
  let most = 0
  for (const t of foot !== 0
    ? [0.5, -0.5, 0.25, -0.25, 0.75, -0.75, 0, 1, -1]
    : [0.5, -0.5, 0.3, -0.3, 0.75, -0.75, 0]) {
    for (const u of foot !== 0 ? [lift - 0.1, lift + 0.1, lift + 0.3, lift + 0.5] : [lift, lift + 0.15, lift + 0.4]) {
      const dir = new Vector3(Math.cos(a + t) * Math.cos(u), Math.sin(a + t) * Math.cos(u), Math.sin(u))
      const o = at.clone().add(new Vector3(from[0], from[1], 0).setLength(0.8))
      const hit = raycast(w.part, o, dir, d)
      let free = hit ? hit.distance * 0.85 : d
      // Nor through a stadium, a post or somebody's roof.
      for (let s = 2; s < free; s += 1.5) {
        const [x, y, z] = [o.x + dir.x * s, o.y + dir.y * s, o.z + dir.z * s]
        if ([...w.top.islands, ...w.top.posts].some((c) => Math.hypot(c.x - x, c.y - y) < c.r + 1.5 && z < c.z + 9)) {
          free = Math.max(1, s - 1.5)
          break
        }
      }
      const eye = o.clone().addScaledVector(dir, free)
      // Its foot should be in the picture too.
      let seen = 1
      if (foot !== 0) {
        const [side, out] = [new Vector3(-from[1], from[0], 0), new Vector3(from[0], from[1], 0)]
        for (const [x, y, h] of [
          [0, 1.2, 0.4 - foot],
          [2.5, 2.5, 0.8 - foot],
          [-2.5, 2.5, 0.8 - foot],
          [0, 0.6, -foot * 0.4],
          [2.5, 0.6, 0],
          [-2.5, 0.6, 0],
          [0, 0.6, foot * 0.8],
        ] as const) {
          if (
            shut(
              at
                .clone()
                .addScaledVector(side, x)
                .addScaledVector(out, y)
                .add(new Vector3(0, 0, h)),
              eye,
            )
          ) {
            seen -= 0.14
          }
        }
      }
      const worth = free * seen * seen
      if (worth > most + 0.5) {
        most = worth
        best = eye
      }
    }
  }
  return best
}

/** Looks for the picture that shows most of one biome, with nothing in front of it. */
class Eyes {
  private readonly wet: Uint8Array
  /** The airfield: whose country it is does not show. */
  private readonly paved: Uint8Array
  readonly w: World
  constructor(w: World) {
    this.w = w
    const { field, waters, runway } = w.top
    this.wet = new Uint8Array(field.nx * field.ny)
    this.paved = new Uint8Array(field.nx * field.ny)
    if (runway) {
      const [ax, ay, bx, by] = [runway.a[0], runway.a[1], runway.b[0], runway.b[1]]
      const l2 = (bx - ax) ** 2 + (by - ay) ** 2
      for (let n = 0; n < this.paved.length; n++) {
        if (Math.abs(field.height[n]! - runway.z) > 0.6) {
          continue
        }
        const [x, y] = [field.px(n % field.nx), field.py(Math.floor(n / field.nx))]
        const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2))
        if (Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t) < 7) {
          this.paved[n] = 1
        }
      }
    }
    for (const q of waters) {
      for (const n of q.cells) {
        this.wet[n] = 1
      }
    }
    // Holes filled to the brim: whatever is down there is under water.
    for (const { loops, shallow } of w.top.moats) {
      if (shallow) {
        continue
      }
      const loop = loops[0]!
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
      for (const [x, y] of loop) {
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
      const [x, y, rx, ry] = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2]
      for (let a = x0; a <= x1; a += field.c) {
        for (let b = y0; b <= y1; b += field.c) {
          if (((a - x) / rx) ** 2 + ((b - y) / ry) ** 2 < 1) {
            this.wet[field.at(a, b)] = 1
          }
        }
      }
    }
  }
  /** How much of the picture is this biome, the middle counting for more. Lakes belong to it as long as there is land to go with them. */
  share(eye: Vector3, target: Vector3, biome: Biome) {
    const { part, top } = this.w
    const f = top.field
    const dir = d_.subVectors(target, eye).normalize()
    const right = r_.crossVectors(dir, Z).normalize()
    const up = u_.crossVectors(right, dir)
    const ty = Math.tan((FOV * Math.PI) / 360)
    let [got, lake, all] = [0, 0, 0]
    for (let j = 0; j < 5; j++) {
      for (let i = 0; i < 8; i++) {
        const [x, y] = [((i + 0.5) / 4 - 1) * 1.6, (j + 0.5) / 2.5 - 1]
        const much = 1.4 - Math.abs(x) * 0.35 - Math.abs(y) * 0.4
        all += much
        const hit = raycast(
          part,
          eye,
          s_
            .copy(dir)
            .addScaledVector(right, x * ty)
            .addScaledVector(up, y * ty)
            .normalize(),
          260,
        )
        if (!hit || hit.normal.z < 0.5 || top.biomes.at(hit.point.x, hit.point.y, hit.point.z) !== biome) {
          continue
        }
        const n = f.at(hit.point.x, hit.point.y)
        if ((this.paved[n] ?? 0) !== 0) {
          continue
        }
        if ((this.wet[n] ?? 0) !== 0) {
          lake += much
        } else {
          got += much
        }
      }
    }
    return (got + Math.min(lake, got * 2) * 0.6) / all
  }
  /** Up to two dry places deep in a country. */
  dry(biome: Biome) {
    const { biomes: b, field: f } = this.w.top
    const all: Array<[number, number, number, number]> = []
    for (let j = 1; j < b.h; j += 3) {
      for (let i = 1; i < b.w; i += 3) {
        const n = i + b.w * j
        const [x, y] = [b.f.ox + (i + 0.5) * b.c, b.f.oy + (j + 0.5) * b.c]
        if (
          !Number.isNaN(b.z[n]) &&
          b.zones[b.zone[n]!]!.biome === biome &&
          (this.wet[f.at(x, y)] ?? 0) === 0 &&
          (this.paved[f.at(x, y)] ?? 0) === 0
        ) {
          all.push([x, y, b.z[n]!, Math.min(14, b.border[n]!) + Math.min(10, b.room[n]!)])
        }
      }
    }
    all.sort((p, q) => q[3] - p[3])
    const [one] = all
    const two = one && all.find((q) => Math.hypot(q[0] - one[0], q[1] - one[1]) > 25)
    return [one, two].filter((q) => !!q)
  }
  /** Up to two places where most of what a country grows and builds stands together. */
  thick(biome: Biome) {
    const mine = this.w.top.grown.filter((q) => q.biome === biome && this.w.top.biomes.at(q.x, q.y, q.z) === biome)
    const lots = new Map<string, number>()
    const key = (x: number, y: number, z: number) => `${x},${y},${z}`
    const lot = (q: { x: number; y: number; z: number }) =>
      [Math.floor(q.x / 7), Math.floor(q.y / 7), Math.round(q.z / 4)] as const
    for (const q of mine) {
      lots.set(key(...lot(q)), (lots.get(key(...lot(q))) ?? 0) + q.size)
    }
    const all = mine
      .map((q) => {
        const [x, y, z] = lot(q)
        let much = 0
        for (let j = -1; j <= 1; j++) {
          for (let i = -1; i <= 1; i++) {
            much += Math.min(12, lots.get(key(x + i, y + j, z)) ?? 0) * (i !== 0 || j !== 0 ? 0.6 : 1)
          }
        }
        return { q, much }
      })
      .sort((a, b) => b.much - a.much)
    const [one] = all
    const two = one && all.find((s) => Math.hypot(s.q.x - one.q.x, s.q.y - one.q.y) > 25)
    return [one, two].filter((s) => !!s)
  }
  /** How much of the picture is taken by things close to the lens. */
  shut(eye: Vector3, target: Vector3) {
    const far = eye.distanceTo(target)
    const dir = d_.subVectors(target, eye).divideScalar(far)
    const ty = Math.tan((FOV * Math.PI) / 360)
    let sum = 0
    const { big } = this.w.top.kit
    for (let i = 0; i < big.length; i += 4) {
      const [x, y, z, r] = [big[i]! - eye.x, big[i + 1]! - eye.y, big[i + 2]! - eye.z, big[i + 3]!]
      const along = x * dir.x + y * dir.y + z * dir.z
      if (along < -r || along > far * 0.7) {
        continue
      }
      const off = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along))
      // A lamp post is thin, but not right in the middle.
      if (off < r + 0.4 && along > r) {
        sum += 0.15
      }
      if (along > far * 0.55 || r < along * 0.03) {
        continue
      }
      if (along < r + 0.6) {
        if (off < r + 0.6) {
          return 1
        }
        continue
      }
      if (off / along > ty * 1.3 + r / along) {
        continue
      }
      sum += (r / along / ty) ** 2 * 0.5
      if (sum > 1) {
        return 1
      }
    }
    return sum
  }
  /** The same spot, or another one as far away if something stands right in front of that. */
  clear(eye: Vector3, target: Vector3) {
    let [best, low] = [eye, this.shut(eye, target)]
    if (low < 0.12) {
      return eye
    }
    const d = eye.distanceTo(target)
    const from = Math.atan2(eye.y - target.y, eye.x - target.x)
    for (let a = 0; a < 16; a++) {
      for (const lift of eye.z < target.z ? [-0.2, -0.45, -0.75] : [0.45, 0.75, 1.1]) {
        const turn = from + (a % 2 !== 0 ? 1 : -1) * Math.ceil(a / 2) * 0.393
        const dir = new Vector3(Math.cos(turn) * Math.cos(lift), Math.sin(turn) * Math.cos(lift), Math.sin(lift))
        const at = target.clone().addScaledVector(dir, d)
        const much = this.shut(at, target) + a * 0.004
        if (much < low - 0.03 && !raycast(this.w.part, target.clone().addScaledVector(dir, 0.6), dir, d)) {
          ;[best, low] = [at, much]
        }
      }
    }
    return best
  }
  /** The best picture of a country: of a village of it, or of what people come to see there, with as much of it round that as there is. */
  *best(biome: Biome, foci: Array<{ at: Vector3; worth: number }>): Steps<{ target: Vector3; eye: Vector3 }> {
    const tries: Array<{ target: Vector3; eye: Vector3; score: number }> = []
    for (const { at, worth } of foci) {
      for (const far of [24, 36, 50]) {
        yield
        for (let a = 0; a < 10; a++) {
          for (const lift of [0.45, 0.7, 1.05]) {
            const turn = -2.2 + (a % 2 !== 0 ? 1 : -1) * Math.ceil(a / 2) * 0.628
            const dir = new Vector3(Math.cos(turn) * Math.cos(lift), Math.sin(turn) * Math.cos(lift), Math.sin(lift))
            if (raycast(this.w.part, at, dir, far + 1)) {
              continue
            }
            const eye = at.clone().addScaledVector(dir, far)
            const share = this.share(eye, at, biome)
            // A third of the picture at the very least.
            tries.push({
              target: at,
              eye,
              score:
                Math.min(share, 0.65) * 1.6 -
                Math.max(0, 0.36 - share) * 3 +
                worth -
                a * 0.008 -
                far * 0.004 -
                (lift > 1 ? 0.12 : 0),
            })
          }
        }
      }
    }
    tries.sort((a, b) => b.score - a.score)
    let best = null as (typeof tries)[number] | null
    for (const t of tries.slice(0, 14)) {
      t.score -= this.shut(t.eye, t.target) * 2
      if (!best || t.score > best.score) {
        best = t
      }
    }
    yield
    return best ?? { target: foci[0]!.at, eye: vantage(this.w, foci[0]!.at, 40, 0.62, -2.2) }
  }
}
const [d_, r_, u_, s_] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]

/** So many sights behind one button, and no more. */
const MOST = 6
/** The whole part, the town, a street, every biome once, and what is below: a dozen buttons at most, each with the sights of that place behind it. */
export function* viewsOf(w: World): Steps<Array<View>> {
  yield 'Finding the best views…'
  const { top } = w
  const list = [yield* portrait(w)]
  const v = (x: number, y: number, h: number) => new Vector3(x, y, h)
  const z = top.main.z
  const core = top.core[0] ?? top.main.spot
  // Downtown is wherever most of the building went up, whatever the plan said.
  const built = top.spots.filter((q) => !q.bracket && ['office', 'shop', 'home'].includes(q.kind))
  let most = 0
  let town = v(core[0], core[1], z + 5)
  built.forEach((q, i) => {
    if (i % Math.ceil(built.length / 160) !== 0) {
      return
    }
    let [n, x, y] = [0, 0, 0]
    for (const o of built) {
      if (Math.abs(o.z - q.z) < 2 && Math.hypot(o.x - q.x, o.y - q.y) < 13) {
        const k = o.r * o.r * o.h * (top.biomes.at(o.x, o.y, o.z) === 'downtown' ? 1 : 0.3)
        n += k
        x += o.x * k
        y += o.y * k
      }
    }
    if (n > most) {
      most = n
      town = v(x / n, y / n, q.z + Math.min(5, q.h))
    }
  })
  const eyes = new Eyes(w)
  if (built.length > 25) {
    list.push({
      id: 'downtown',
      icon: 'city',
      tone: 'violet',
      label: 'Downtown',
      place: 'downtown',
      target: town,
      eye: eyes.clear(vantage(w, town, 54, 0.62, -2.2), town),
    })
  }
  const street = yield* streetOf(w, eyes, town)
  if (street) {
    list.push(street)
  }
  yield
  // ---- every biome once: first a village of it with the land round it, or the best thing it has to show
  const { biomes } = top
  const names = new Set<Biome>(['downtown'])
  for (const c of [...biomes.zones].sort((a, b) => b.area - a.area)) {
    if (names.has(c.biome) || c.id === biomes.cave || c.share < 0.03) {
      continue
    }
    names.add(c.biome)
    const mine = (x: number, y: number, h: number) => biomes.at(x, y, h) === c.biome
    const foci = [
      ...top.hearts
        .filter((q) => mine(q.x, q.y, q.z) && q.n > 2)
        .sort((a, b) => b.n - a.n)
        .slice(0, 3)
        .map((q) => ({ at: v(q.x, q.y, q.z + 0.8), worth: 0.3 + Math.min(0.2, q.n * 0.02) })),
      ...top.spots
        .filter((q) => q.kind === 'landmark' && WONDERS[q.name ?? ''] && mine(q.x, q.y, q.z))
        .sort((a, b) => b.h - a.h)
        .slice(0, 2)
        .map((q) => ({ at: v(q.x, q.y, q.z + q.h * 0.4), worth: 0.34 })),
    ]
    // Or where most of it grows together, and then just land, well away from its borders.
    for (const { q, much } of eyes.thick(c.biome)) {
      foci.push({ at: v(q.x, q.y, q.z + 0.8), worth: 0.1 + Math.min(0.18, much * 0.006) })
    }
    for (const [x, y, h] of eyes.dry(c.biome)) {
      foci.push({ at: v(x, y, h + 0.8), worth: 0.08 })
    }
    if (foci.length === 0) {
      foci.push({ at: v(c.x, c.y, c.z + 0.8), worth: 0 })
    }
    const [icon, label, tone] = COUNTRIES[c.biome]
    list.push({ id: c.biome, icon, tone, label, place: c.biome, ...(yield* eyes.best(c.biome, foci)) })
  }
  const below = top.sights.find((q) => q.id === 'under')
  const first = below && top.sights.find((s) => s.lift < 0 && s.id !== 'under')
  if (below) {
    const [x, y, q] = below.at
    const whole = { target: v(x, y, q - 5), eye: v(x + below.far * 0.42, y - below.far * 0.72, q - below.far * 0.3) }
    // First what hangs there, and then all of it.
    if (first) {
      list.push(
        {
          id: 'under',
          icon: below.icon,
          label: below.label,
          place: 'under',
          target: v(...first.at),
          eye: eyes.clear(
            v(first.at[0] - first.far * 0.6, first.at[1] - first.far * 0.8, first.at[2] + first.lift * first.far),
            v(...first.at),
          ),
        },
        { id: 'below', icon: below.icon, label: 'All of it', place: 'under', ...whole },
      )
    } else {
      list.push({ id: 'under', icon: below.icon, label: below.label, place: 'under', ...whole })
    }
  }
  yield
  // ---- what the town has put up to be looked at
  const put = w.shows.standing.flatMap(({ f, p }) => (f.label && p.see ? [p.see] : []))
  for (const { f, p } of w.shows.standing) {
    if (f.label && p.see) {
      const { target, distance, up = 0.5, turn } = p.see
      const one = !list.some((q) => q.place === 'monuments')
      list.push(
        late(
          {
            id: one ? 'monuments' : `monument ${f.id}`,
            icon: 'compass-tool',
            tone: 'gold',
            label: one ? 'Monuments' : f.label,
            place: 'monuments',
            target,
          },
          () => {
            if (turn === undefined) {
              return eyes.clear(vantage(w, target, distance, up, -2.2), target)
            }
            // From its front, or a little beside it where another one would be in the way.
            const line = new Line3()
            const near = new Vector3()
            let best = target
            let most = -Infinity
            for (const by of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) {
              for (const more of [0, 0.2, 0.5]) {
                const eye = target
                  .clone()
                  .add(
                    new Vector3(
                      Math.cos(turn + by) * Math.cos(up + more),
                      Math.sin(turn + by) * Math.cos(up + more),
                      Math.sin(up + more),
                    ).multiplyScalar(distance),
                  )
                line.set(target, eye)
                const free = Math.min(
                  3.5,
                  ...put
                    .filter((o) => o.target !== target && o.distance < 20)
                    .map((o) => line.closestPointToPoint(o.target, true, near).distanceTo(o.target)),
                )
                const dir = eye.clone().sub(target).normalize()
                const wall = raycast(w.part, target.clone().addScaledVector(dir, 0.6), dir, distance) ? 9 : 0
                const good = free - Math.abs(by) - more - wall
                if (good > most) {
                  most = good
                  best = eye
                }
              }
            }
            return eyes.clear(best, target)
          },
        ),
      )
    }
  }
  // ---- and then whatever there is to see in each of them
  const places = new Set(list.map((q) => q.place).filter((q) => q !== 'monuments'))
  const add = (id: string, icon: IconName, label: string, target: Vector3, find: () => Vector3) => {
    if (list.some((q) => q.id === id)) {
      return
    }
    const own =
      biomes.under(target.x, target.y, target.z) && places.has('under')
        ? 'under'
        : biomes.at(target.x, target.y, target.z)
    const place = places.has(own) ? own : 'downtown'
    if (places.has(place) && list.filter((q) => q.place === place).length < MOST) {
      list.push(late({ id, icon, label, place, target }, () => eyes.clear(find(), target)))
    }
  }
  const look = (id: string, icon: IconName, label: string, target: Vector3, d: number, lift: number, angle: number) =>
    add(id, icon, label, target, () => vantage(w, target, d, lift, angle))
  const isle = top.islands.find((i) => i.kind === 0)
  if (isle) {
    look('bowl', 'bowling-ball', 'Bearing Bowl', v(isle.x, isle.y, isle.z), 22, 0.6, -2.2)
  }
  // What the shape of the part made possible.
  const order = [
    'circuit',
    'river',
    'port',
    'lake',
    'falls',
    'mount',
    'volcano',
    'crater',
    'geyser',
    'giant',
    'wallfall',
    'arch',
    'loch',
    'marsh',
    'mesa',
    'henge',
    'theatre',
    'grotto',
    'museum',
    'arcade',
    'cliff',
    'treasury',
    'remote',
    'tunnel',
    'hall',
    'station',
    'lift',
  ]
  const wonders = top.sights.filter((s) => !order.includes(s.id) && s.id !== first?.id).map((s) => s.id)
  for (const id of [...wonders, ...order]) {
    const s = top.sights.find((q) => q.id === id)
    if (!s) {
      continue
    }
    const at = v(...s.at)
    if (['cliff', 'treasury', 'tunnel', 'lift', 'arcade', 'remote', 'museum', 'wallfall', 'grotto'].includes(id)) {
      add(id, s.icon, s.label, at, () =>
        front(
          w,
          at,
          s.from,
          s.far,
          s.lift,
          id === 'wallfall'
            ? s.at[2] -
                (top.land.ponds.find((p) => p.kind === 'plunge' && p.x === s.at[0] && p.y === s.at[1])?.z ?? s.at[2])
            : 0,
        ),
      )
    }
    // From below, whatever hangs below.
    else if (s.lift < 0) {
      add(id, s.icon, s.label, at, () => {
        const a = s.from[0] !== 0 || s.from[1] !== 0 ? Math.atan2(s.from[1], s.from[0]) : -2.2
        return v(at.x + Math.cos(a) * s.far, at.y + Math.sin(a) * s.far, at.z + s.lift * s.far)
      })
    } else {
      look(
        s.id,
        s.icon,
        s.label,
        at,
        s.far,
        s.lift,
        s.from[0] !== 0 || s.from[1] !== 0 ? Math.atan2(s.from[1], s.from[0]) : -2.2,
      )
    }
  }
  if (top.runway) {
    const m = [(top.runway.a[0] + top.runway.b[0]) / 2, (top.runway.a[1] + top.runway.b[1]) / 2]
    const [sx, sy] = top.runway.side
    add('airport', 'airplane-takeoff', 'Zero-Zero Intl', v(m[0]!, m[1]!, top.runway.z + 1), () =>
      v(m[0]! - 26 * sy - 10, m[1]! - 24 * sy - 26 * sx, must(top.runway, 'runway').z + 13),
    )
  }
  const fair = top.islands.find((i) => i.kind === 1)
  if (fair) {
    look('fair', 'pinwheel', 'Bearing Fair', v(fair.x, fair.y, fair.z + 3), 21, 0.4, 2.3)
  }
  if (top.farm) {
    look('farm', 'cow', 'Fillet Farm', v(top.farm[0], top.farm[1], z + 1), 24, 0.55, -2.6)
  }
  return list
}
