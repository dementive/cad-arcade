import { must } from '../../../../core/must'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  type InstancedMesh,
  Mesh,
  ShaderMaterial,
  Vector3,
  Vector4,
} from 'three'
import { puffs } from '../../world/life'
import type { Move } from '../../people/bake'
import { CASTS, villager } from '../../people/casts'
import { Crowd, Someone } from '../../people/crowd'
import { quick } from '../../render/resolve'
import { Cast, ROLES } from './cast'
import type { Build } from './index'
import { hash } from './mason'
import { clock, matter } from './matter'
import { sounds } from './sound'
import type { Mark } from './town'
import { SEAT } from './trim'

/*
 * Who lives here. Houses fill with people who walk the paths from door to door, sit on the benches and stand about on the market; carts, boats, cats on the ridges,
 * birds that fly up when something lands beside them. All of it comes from the marks the pieces leave.
 */

interface Node {
  x: number
  y: number
  z: number
  next: Array<number>
  way: number
}
interface Door {
  item: number
  node: number
  x: number
  y: number
  z: number
  dir: number
  kind: string
}
type Place = { x: number; y: number; z: number; dir: number; node: number; taken: number }
type Kind = 'he' | 'she' | 'worker' | 'boss'
interface Somebody {
  id: number
  home: number
  kind: Kind
  who: Someone
  size: number
  pace: number
  x: number
  y: number
  z: number
  dir: number
  way: Array<number>
  at: number
  to: 'door' | 'stand' | 'sit' | 'home'
  door: number
  place: Place | null
  mode: 'in' | 'walk' | 'stay' | 'roam'
  wait: number
  show: number
  /** How far they have walked, and how fast they go. */ step: number
  v: number
  hop: number
  does: Move
  side: number
  /** Where they end up looking. */ turn: number
  /** Something good has happened: stands and waves for so long, at that place or at you. */ glad: number
  at2: [number, number] | null
}
interface Bird {
  x: number
  y: number
  z: number
  dir: number
  fly: number
  from: [number, number, number]
  to: [number, number, number]
  hue: string
  seed: number
  home: Mark
  size: number
}
interface Boat {
  role: 'rowing' | 'sailing'
  x: number
  y: number
  z: number
  dir: number
  hue: string
  seed: number
  home: [number, number, number, number]
  to: [number, number] | null
  wait: number
  phase: number
  speed: number
  who: Someone
}
interface Wagon {
  path: Array<number>
  at: number
  hue: string
  x: number
  y: number
  z: number
  dir: number
  roll: number
  tip: number
  wait: number
  go: boolean
  seed: number
  who: Someone
}
interface Hen {
  x: number
  y: number
  z: number
  dir: number
  cx: number
  cy: number
  wait: number
  tx: number
  ty: number
  hue: string
  peck: number
  step: number
}

const HUES = [
  '#c8553d',
  '#4f7cac',
  '#e0a63a',
  '#5d8a56',
  '#8e5ea2',
  '#d8d2c4',
  '#b5485d',
  '#3f8f8b',
  '#a8713f',
  '#6b7fa8',
  '#d98a5b',
  '#7a9a3a',
]
const HORSES = ['#6b4326', '#8a5a34', '#3a2c24', '#b79a78', '#54362a']
const CATS = ['#e08a3c', '#2c2a2c', '#f2efe8', '#8d8a86', '#c98f5a']
const HOMES: Record<string, number> = {
  house: 4,
  manor: 5,
  cabin: 2,
  farm: 4,
  inn: 5,
  hanging: 3,
  ledge: 3,
  bakery: 2,
  hall: 2,
  smithy: 1,
  sawmill: 1,
  brewery: 1,
  tannery: 1,
  fisher: 1,
  harbor: 1,
  bath: 1,
  market: 1,
  observatory: 1,
  chapel: 1,
  mill: 1,
  tower: 1,
}
/** What fits the doors. */
const TALL = 1.18
const LIKED = ['market', 'well', 'bakery', 'inn', 'bath', 'garden', 'chapel', 'hall', 'monument', 'brewery', 'harbor']
const turnTo = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k

export class Life {
  readonly group = new Group()
  readonly cast: Cast
  private crowd: Crowd
  private nodes: Array<Node> = []
  private doors: Array<Door> = []
  private stands: Array<Place> = []
  private seats: Array<Place> = []
  private folk: Array<Somebody> = []
  private birds: Array<Bird> = []
  private cats: Array<{ m: Mark; hue: string; seed: number }> = []
  private boats: Array<Boat> = []
  private wagons: Array<Wagon> = []
  private hens: Array<Hen> = []
  private ducks: Array<Mark> = []
  private works: Array<Mark> = []
  private smoke: InstancedMesh | null = null
  private beams: Array<{ mesh: Mesh; m: Mark }> = []
  beamMat: ShaderMaterial
  /** One of everybody, too small to see, where the camera looks: so that they are ready. */
  early: [number, number, number] | null = null
  private first: Someone | null = null
  private version = -1
  private wait = 0
  private job: Generator<void, void> | null = null
  private smokeKey = ''
  private noise = 2
  private next = 1
  people = 0
  readonly g: Build
  constructor(g: Build) {
    this.g = g
    const { world } = g.stage
    this.cast = new Cast(this.group, matter(world.u, { value: new Vector4() }, true))
    this.crowd = new Crowd(world.u, this.group, 0.11)
    this.beamMat = quick(
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        uniforms: { uNight: world.u.uNight },
        vertexShader:
          'attribute vec2 uv2x; varying vec2 vU; void main(){ vU = uv2x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:
          'varying vec2 vU; uniform float uNight; void main(){ float a = (1. - vU.x) * (1. - vU.x) * smoothstep(1., 0., abs(vU.y)) * .34 * smoothstep(.25, .6, uNight); if (a < .003) discard; gl_FragColor = vec4(vec3(1., .86, .56) * a * 2.4, a); }',
      }),
    )
  }

  // ---------------------------------------------------------------- what there is
  /** Something was built or taken away: who lives where, and how one gets there. */
  private *look(): Generator<void, void> {
    const { town, land } = this.g
    const nodes: Array<Node> = []
    const doors: Array<Door> = []
    const [seats, stands] = [[] as Array<Place>, [] as Array<Place>]
    const grid = new Map<string, Array<number>>()
    const cell = (x: number, y: number) => `${Math.floor(x)},${Math.floor(y)}`
    const node = (x: number, y: number, z: number, way: number) => {
      const i = nodes.length
      nodes.push({ x, y, z, next: [], way })
      const c = cell(x, y)
      const l = grid.get(c)
      if (l) l.push(i)
      else grid.set(c, [i])
      return i
    }
    const link = (a: number, b: number) => {
      if (a !== b && !nodes[a]!.next.includes(b)) {
        nodes[a]!.next.push(b)
        nodes[b]!.next.push(a)
      }
    }
    const close = (x: number, y: number, z: number, r: number, not = -1) => {
      let best = -1
      let d = r
      const n = Math.ceil(r)
      for (let i = -n; i <= n; i++)
        for (let j = -n; j <= n; j++)
          for (const k of grid.get(cell(x + i, y + j)) ?? []) {
            const q = nodes[k]!
            if (q.way === not || Math.abs(q.z - z) > 0.9) continue
            const e = Math.hypot(q.x - x, q.y - y)
            if (e < d) {
              d = e
              best = k
            }
          }
      return best
    }
    const parts = town.marks()
    const climbs = new Map<number, Array<Mark>>()
    for (const p of parts)
      if (p.way) {
        const l = p.marks.filter((m) => m.kind === 'climb')
        if (l.length) climbs.set(p.id, l)
      }
    for (const w of town.ways.values()) {
      const c = w.kind === 'path' && town.course(w.id)
      if (!c) continue
      yield
      let last = -1
      for (const s of c.stretches) {
        if (s.kind === 'zigzag') {
          const up = c.steps[s.to]!.z > c.steps[s.from]!.z
          let l = (climbs.get(w.id) ?? []).filter((m) => m.more === s.from)
          if (!up) l = [...l].reverse()
          for (const m of l) {
            const k = node(m.at[0], m.at[1], m.at[2] + 0.02, w.id)
            if (last >= 0) link(last, k)
            last = k
          }
          continue
        }
        for (let i = s.from; i <= s.to; i += i === s.to ? 1 : Math.min(2, s.to - i)) {
          const q = c.steps[i]!
          const in2 = q.in >= 0 && !c.through.some((t) => t.id === q.in)
          if (in2 || !(c.walk[i]! > -Infinity)) {
            last = -1
            continue
          }
          const k = node(q.x, q.y, c.walk[i]!, w.id)
          if (last >= 0) link(last, k)
          last = k
        }
      }
    }
    // Where two of them meet.
    for (let i = 0; i < nodes.length; i++) {
      if (i % 160 === 159) yield
      const n = nodes[i]!
      const k = close(n.x, n.y, n.z, 0.55, n.way)
      if (k >= 0) link(i, k)
    }
    yield
    const works: Array<Mark> = []
    const ducks: Array<Mark> = []
    const perch: Array<Mark> = []
    const ridge: Array<Mark> = []
    const moor: Array<Mark> = []
    const ships: Array<Mark> = []
    const hens: Array<Mark> = []
    const smoke: Array<Mark> = []
    const beams: Array<Mark> = []
    for (const p of parts)
      for (const m of p.marks) {
        const kind = p.item?.kind ?? ''
        if (m.kind === 'door' && p.item)
          doors.push({
            item: p.id,
            node: close(m.at[0], m.at[1], m.at[2], 2.4),
            x: m.at[0],
            y: m.at[1],
            z: m.at[2],
            dir: m.dir,
            kind,
          })
        else if (m.kind === 'sit' || m.kind === 'seat')
          seats.push({
            x: m.at[0],
            y: m.at[1],
            z: m.at[2],
            dir: m.dir,
            node: close(m.at[0], m.at[1], m.at[2] - SEAT, 2.2),
            taken: 0,
          })
        else if (m.kind === 'stand' || m.kind === 'crowd')
          stands.push({
            x: m.at[0],
            y: m.at[1],
            z: m.at[2],
            dir: m.dir,
            node: close(m.at[0], m.at[1], m.at[2], 3.2),
            taken: 0,
          })
        else if (m.kind === 'perch') perch.push(m)
        else if (m.kind === 'ridge') ridge.push(m)
        else if (m.kind === 'mooring') moor.push(m)
        else if (m.kind === 'ship') ships.push(m)
        else if (m.kind === 'hens') hens.push(m)
        else if (m.kind === 'ducks') ducks.push(m)
        else if (['smoke', 'soot', 'steam', 'stink', 'spray'].includes(m.kind)) smoke.push(m)
        else if (m.kind === 'beam') {
          beams.push(m)
        } else if (['sails', 'wheel', 'saw', 'clock', 'part', 'bell', 'glow', 'bees'].includes(m.kind)) works.push(m)
      }
    yield
    // All at once: from here on they live in the town as it is now.
    Object.assign(this, { nodes, doors, works, ducks, seats, stands })
    // Who was on the way somewhere goes on from where they are.
    for (const f of this.folk) {
      f.place = null
      if (f.mode === 'walk' || f.mode === 'stay') {
        const k = close(f.x, f.y, f.z, 1.4)
        if (k >= 0) {
          f.mode = 'walk'
          f.way = [k]
          f.at = 0
          this.send(f, k)
        } else if (!town.items.has(f.home)) f.home = -1
        else {
          f.mode = 'roam'
          f.wait = 0
        }
      }
    }
    this.settle()
    yield
    // Smoke is one mesh for all: only when it is another one.
    const key = smoke.map((m) => `${m.kind}${m.at.map((v) => v.toFixed(1)).join()}`).join('|')
    if (key !== this.smokeKey) {
      this.smokeKey = key
      if (this.smoke) {
        this.group.remove(this.smoke)
        this.smoke.geometry.dispose()
        ;(this.smoke.material as ShaderMaterial).dispose()
        this.smoke = null
      }
      if (smoke.length) {
        const sort: Record<
          string,
          { drift: [number, number, number]; size: number; life: number; color: string; n: number }
        > = {
          smoke: { drift: [0.05, 0.02, 0.36], size: 0.3, life: 4.2, color: '#c9ccd2', n: 6 },
          soot: { drift: [0.06, 0.03, 0.5], size: 0.5, life: 4.6, color: '#6d6c70', n: 9 },
          steam: { drift: [0.02, 0.02, 0.4], size: 0.62, life: 3.4, color: '#f4f8fb', n: 8 },
          stink: { drift: [0.05, 0, 0.24], size: 0.42, life: 4, color: '#a5b96a', n: 6 },
          spray: { drift: [0, 0, 0.3], size: 0.2, life: 0.9, color: '#eef7fa', n: 7 },
        }
        this.smoke = puffs(
          smoke.map((m) => ({ at: m.at, ...must(sort[m.kind], 'smoke kind') })),
          this.g.stage.world.u,
        )
        this.group.add(this.smoke)
      }
    }
    for (const b of this.beams) {
      this.group.remove(b.mesh)
      b.mesh.geometry.dispose()
    }
    this.beams = beams.map((m) => {
      const mesh = new Mesh(beam(), this.beamMat)
      mesh.position.set(...m.at)
      mesh.renderOrder = 8
      this.group.add(mesh)
      return { mesh, m }
    })
    // Cats have the warm roofs, birds the rest.
    const all = [...ridge, ...perch]
    this.cats = all
      .filter((m) => dice(m, 1) < 0.17)
      .slice(0, 26)
      .map((m) => ({ m, hue: CATS[Math.floor(dice(m, 2) * CATS.length)]!, seed: dice(m, 3) }))
    const free = all.filter((m) => dice(m, 1) >= 0.17 && dice(m, 4) < 0.5)
    const kept = new Map(this.birds.map((b) => [spotKey(b.home, b.seed), b]))
    this.birds = free
      .flatMap((m) =>
        Array.from({ length: 1 + Math.floor(dice(m, 5) * 3.6) }, (_, i): Bird => {
          const seed = i + 0.5
          const was = kept.get(spotKey(m, seed))
          if (was) return was
          const at: [number, number, number] = [
            m.at[0] + (i * 0.16 - 0.12) * Math.cos(m.dir),
            m.at[1] + (i * 0.16 - 0.12) * Math.sin(m.dir),
            m.at[2] - 0.03,
          ]
          return {
            x: at[0],
            y: at[1],
            z: at[2],
            dir: m.dir + (dice(m, 6 + i) - 0.5) * 2.4 + (dice(m, 20) < 0.5 ? 1.57 : -1.57),
            fly: 0,
            from: at,
            to: at,
            hue: dice(m, 9) < 0.4 ? '#f1f1ee' : dice(m, 9) < 0.75 ? '#7d879a' : '#3c3a40',
            seed,
            home: m,
            size: 1,
          }
        }),
      )
      .slice(0, 80)
    const water = (x: number, y: number) => {
      const w = land.water(x, y)
      return w === w ? w : null
    }
    const had = new Map(
      this.boats.map((b) => [
        b.home
          .slice(0, 2)
          .map((v) => v.toFixed(1))
          .join(),
        b,
      ]),
    )
    this.boats = [...moor.map((m) => ['rowing', m] as const), ...ships.map((m) => ['sailing', m] as const)]
      .flatMap(([role, m]) => {
        const w = water(m.at[0], m.at[1])
        if (w === null) return []
        const was = had.get([m.at[0].toFixed(1), m.at[1].toFixed(1)].join())
        if (was) return [was]
        return [
          {
            role,
            x: m.at[0],
            y: m.at[1],
            z: w,
            dir: m.dir,
            hue: HUES[Math.floor(dice(m, 1) * HUES.length)]!,
            seed: dice(m, 2),
            home: [m.at[0], m.at[1], w, m.dir] as [number, number, number, number],
            to: null,
            wait: 3 + dice(m, 3) * 14,
            phase: 0,
            speed: 0,
            who: this.someone(role === 'rowing' ? 'she' : 'he', false, dice(m, 4) * 1e4, m.at[0], m.at[1], 1.06),
          },
        ]
      })
      .slice(0, 24)
    this.hens = hens
      .flatMap((m) =>
        Array.from({ length: 4 }, (_, i): Hen => {
          const [x, y] = [m.at[0] + (dice(m, i) - 0.5) * 1.2, m.at[1] + (dice(m, i + 9) - 0.5) * 1.2]
          return {
            x,
            y,
            z: land.at(x, y),
            dir: dice(m, i + 3) * 6,
            cx: m.at[0],
            cy: m.at[1],
            wait: dice(m, i + 5) * 3,
            tx: x,
            ty: y,
            hue: ['#f4efe4', '#b4622f', '#f4efe4', '#5a3a28'][i]!,
            peck: 0,
            step: 0,
          }
        }),
      )
      .slice(0, 48)
    // Carts, where a path is long enough to be worth one.
    const long = nodes.length
    const want = Math.min(
      7,
      Math.floor(long / 70) +
        (this.doors.some((d) => ['farm', 'market', 'mill'].includes(d.kind)) && long > 24 ? 1 : 0),
    )
    this.wagons = this.wagons.filter((w) => close(w.x, w.y, w.z, 0.8) >= 0).slice(0, want)
    for (const w of this.wagons) {
      w.path = [close(w.x, w.y, w.z, 0.8)]
      w.at = 0
      w.wait = 0.3
    }
    while (this.wagons.length < want) {
      const s = Math.floor(Math.random() * long)
      const n = this.nodes[s]!
      this.wagons.push({
        path: [s],
        at: 0,
        hue: HORSES[Math.floor(Math.random() * HORSES.length)]!,
        x: n.x,
        y: n.y,
        z: n.z,
        dir: 0,
        roll: 0,
        tip: 0,
        wait: 0.5,
        go: false,
        seed: Math.random(),
        who: this.someone('he', false, Math.random() * 1e4, n.x, n.y),
      })
    }
  }
  /** As many as there are homes for. */
  private settle() {
    const { town } = this.g
    const want = new Map<number, number>()
    for (const i of town.items.values()) {
      const n = HOMES[i.kind]
      if (n) want.set(i.id, Math.max(1, Math.round(n * (0.6 + 0.2 * i.h))))
    }
    const sum = [...want.values()].reduce((a, b) => a + b, 0)
    // The first of them: the rest are made while nobody looks closely yet.
    if (sum && !this.people) Crowd.ahead(true)
    this.people = sum
    // Not all of them are out at once.
    const share = Math.min(1, 150 / Math.max(1, sum))
    const has = new Map<number, number>()
    this.folk = this.folk.filter((f) => {
      if (!want.has(f.home)) return f.show > 0.02 && f.home < 0
      const n = (has.get(f.home) ?? 0) + 1
      has.set(f.home, n)
      return n <= want.get(f.home)!
    })
    for (const [id, n] of want)
      for (let k = has.get(id) ?? 0; k < n; k++) {
        if (hash(id * 7 + k, 3) > share) continue
        const kind = town.items.get(id)!.kind
        const r = Math.random()
        const role: Kind =
          kind === 'tower' || (kind === 'hall' && r < 0.5)
            ? 'boss'
            : ['smithy', 'sawmill', 'tannery', 'brewery'].includes(kind)
              ? 'worker'
              : r < 0.5
                ? 'he'
                : 'she'
        const child = (role === 'he' || role === 'she') && k > 0 && Math.random() < 0.4
        const at = town.items.get(id)!
        const size = child ? 0.62 : 0.94 + Math.random() * 0.12
        const who = this.someone(role, child, this.next++, at.x, at.y, size * TALL)
        this.folk.push({
          id: who.id,
          home: id,
          kind: role,
          who,
          size,
          pace: (child ? 0.5 : CASTS[who.cast]!.look.old ? 0.28 : 0.4) + Math.random() * 0.12,
          x: 0,
          y: 0,
          z: 0,
          dir: 0,
          way: [],
          at: 0,
          to: 'door',
          door: -1,
          place: null,
          mode: 'in',
          wait: 0.6 + Math.random() * 7,
          show: 0,
          step: 0,
          v: 0,
          hop: 0,
          does: 'stand',
          side: (Math.random() - 0.5) * 0.36,
          glad: 0,
          at2: null,
          turn: 0,
        })
        // Moved in just now: out of the door, and a wave.
        if (this.eager && k < 3) {
          const f = this.folk[this.folk.length - 1]!
          f.wait = 0.15 + k * 0.4
          f.glad = 3.4
        }
      }
  }

  // ---------------------------------------------------------------- getting about
  private route(from: number, to: number) {
    if (from === to) return [from]
    const [prev, open] = [new Map<number, number>([[from, -1]]), [from]]
    for (let i = 0; i < open.length && i < 4000; i++) {
      const n = open[i]!
      if (n === to) break
      for (const k of this.nodes[n]!.next)
        if (!prev.has(k)) {
          prev.set(k, n)
          open.push(k)
        }
    }
    if (!prev.has(to)) return null
    const out: Array<number> = []
    for (let k = to; k >= 0; k = prev.get(k)!) out.push(k)
    return out.reverse()
  }
  /** Somewhere to go from here. */
  private send(f: Somebody, from: number) {
    const night = this.g.stage.world.u.uNight.value
    for (let t = 0; t < 5; t++) {
      const r = Math.random()
      if (r < 0.34 && night < 0.6) {
        const l = r < 0.15 ? this.seats : this.stands
        const p = l[Math.floor(Math.random() * l.length)]
        if (p && p.node >= 0 && !p.taken) {
          const w = this.route(from, p.node)
          if (w && w.length < 90) {
            p.taken = f.id
            Object.assign(f, { way: w, at: 0, to: l === this.seats ? 'sit' : 'stand', place: p, mode: 'walk' })
            return true
          }
        }
        continue
      }
      const list = this.doors
      if (!list.length) break
      let k = Math.floor(Math.random() * list.length)
      if (Math.random() < 0.4) {
        const liked = list.findIndex((d, i) => i >= k && LIKED.includes(d.kind))
        if (liked >= 0) k = liked
      }
      if (night > 0.6 && Math.random() < 0.6) {
        const h = list.findIndex((d) => d.item === f.home)
        if (h >= 0) k = h
      }
      const d = list[k]!
      if (d.node < 0 || (d.node === from && t < 4)) continue
      const w = this.route(from, d.node)
      if (!w || w.length > 110) continue
      Object.assign(f, { way: w, at: 0, to: 'door', door: k, place: null, mode: 'walk' })
      return true
    }
    return false
  }
  private person(f: Somebody, dt: number, night: number) {
    const { land } = this.g
    f.hop = Math.max(0, f.hop - dt * 2.6)
    if (f.mode === 'in') {
      f.show = Math.max(0, f.show - dt * 4)
      f.wait -= dt * (night > 0.6 ? 0.22 : 1)
      if (f.wait > 0) return
      const mine = this.doors.filter((d) => d.item === f.home)
      const k = f.door >= 0 && this.doors[f.door] ? this.doors[f.door] : mine[Math.floor(Math.random() * mine.length)]
      f.wait = 2
      if (!k) return
      f.x = k.x
      f.y = k.y
      f.z = k.z
      f.dir = k.dir - Math.PI / 2
      if (k.node >= 0 && this.send(f, k.node)) return
      f.mode = 'roam'
      f.wait = 0
      return
    }
    f.show = Math.min(1, f.show + dt * 4)
    if (f.home < 0) {
      f.show -= dt * 7
      return
    }
    if (f.mode === 'stay') {
      f.wait -= dt
      if (f.wait > 0) return
      if (f.place) f.place.taken = 0
      const n = f.place?.node ?? -1
      f.place = null
      if (n < 0 || !this.send(f, n)) {
        f.mode = 'roam'
        f.wait = 0
      }
      return
    }
    if (f.mode === 'roam') {
      // No path here: a little way over the grass and back.
      f.wait -= dt
      if (f.wait <= 0) {
        const h = this.g.town.items.get(f.home)
        if (!h) {
          f.home = -1
          return
        }
        f.wait = 2 + Math.random() * 5
        const back = Math.random() < 0.3
        const d = back && this.doors.find((q) => q.item === f.home)
        f.way = []
        for (let i = 0; i < 6; i++) {
          const a = Math.random() * 6.28
          const r = Math.hypot(h.l, h.d) / 2 + 0.5 + Math.random() * 1.6
          const [x, y] = d ? [d.x, d.y] : [h.x + Math.cos(a) * r, h.y + Math.sin(a) * r]
          if (!this.clear(f.x, f.y, x, y, f.z)) continue
          f.side = d ? 9 : 0
          ;(f as unknown as { tx: number; ty: number }).tx = x
          ;(f as unknown as { ty: number }).ty = y
          f.at = 1
          break
        }
        if (!f.at) f.wait = 1
      }
      if (f.at) {
        const { tx, ty } = f as unknown as { tx: number; ty: number }
        const [dx, dy] = [tx - f.x, ty - f.y]
        const d = Math.hypot(dx, dy)
        if (d < 0.06) {
          f.at = 0
          if (f.side === 9) {
            f.mode = 'in'
            f.wait = 3 + Math.random() * 9
            f.side = 0.1
            f.door = -1
          }
          return
        }
        f.dir = turnTo(f.dir, Math.atan2(dy, dx), Math.min(1, dt * 8))
        const v = Math.min(d, f.pace * 0.8 * dt)
        f.x += (dx / d) * v
        f.y += (dy / d) * v
        f.z += (land.at(f.x, f.y) - f.z) * Math.min(1, dt * 12)
        f.step += v
        f.v = f.pace * 0.8
        f.wait = Math.max(f.wait, 0.4)
      }
      return
    }
    // On the way.
    const last = f.at >= f.way.length
    let [tx, ty, tz] = [f.x, f.y, f.z]
    if (last) {
      const d = f.to === 'door' ? this.doors[f.door] : f.place
      if (!d) {
        f.mode = 'roam'
        f.at = 0
        f.wait = 0
        return
      }
      tx = d.x
      ty = d.y
      tz = d.z - (f.to === 'sit' ? SEAT : 0)
    } else {
      const n = this.nodes[f.way[f.at]!]
      if (!n) {
        f.mode = 'roam'
        f.at = 0
        f.wait = 0
        return
      }
      // Everybody keeps to their side.
      const m = this.nodes[f.way[Math.min(f.way.length - 1, f.at + 1)]!] ?? n
      const p = this.nodes[f.way[Math.max(0, f.at - 1)]!] ?? n
      const [ax, ay] = [m.x - p.x, m.y - p.y]
      const l = Math.hypot(ax, ay) || 1
      const s = 0.1 + Math.abs(f.side) * 0.4
      tx = n.x + (ay / l) * s
      ty = n.y - (ax / l) * s
      tz = n.z
    }
    const [dx, dy] = [tx - f.x, ty - f.y]
    const d = Math.hypot(dx, dy)
    const steep = Math.abs(tz - f.z) / Math.max(0.1, d)
    const v = f.pace * dt * (steep > 0.35 ? 0.62 : 1) * (night > 0.6 ? 1.1 : 1)
    if (d <= v + 0.02) {
      f.x = tx
      f.y = ty
      f.z = tz
      if (!last) {
        f.at++
        return
      }
      if (f.to === 'door') {
        f.mode = 'in'
        f.wait = 2 + Math.random() * 12
        f.way = []
      } else {
        f.mode = 'stay'
        f.wait = f.to === 'sit' ? 8 + Math.random() * 18 : 4 + Math.random() * 9
        f.turn = f.place!.dir
        if (f.to === 'stand') f.z = f.place!.z
        f.does = this.pastime(f)
      }
      return
    }
    f.dir = turnTo(f.dir, Math.atan2(dy, dx), Math.min(1, dt * 9))
    f.x += (dx / d) * v
    f.y += (dy / d) * v
    f.z += (tz - f.z) * Math.min(1, v / d)
    f.step += v
    f.v = dt ? v / dt : 0
  }
  private clear(x: number, y: number, a: number, b: number, z: number) {
    const { land, town } = this.g
    const n = Math.ceil(Math.hypot(a - x, b - y) / 0.25)
    let h = z
    for (let i = 1; i <= n; i++) {
      const [p, q] = [x + ((a - x) * i) / n, y + ((b - y) * i) / n]
      const g = land.at(p, q)
      const w = land.water(p, q)
      if (w === w || !(Math.abs(g - h) < 0.22) || town.inside(p, q, 0.06)) return false
      h = g
    }
    return true
  }

  // ---------------------------------------------------------------- every frame
  /** Something came down with a thump: who is near looks up, the birds are off. */
  /** The neighbors like it: they come out and wave. */
  gladden(ids: Array<number>, x: number, y: number, most = 16) {
    let n = 0
    for (const f of this.folk)
      if (n < most && ids.includes(f.home) && f.glad <= 0 && hash(f.id, 9) < 0.7) {
        n++
        f.glad = 2.6 + Math.random()
        f.at2 = x === x ? [x, y] : null
        if (f.mode === 'in') f.wait = 0.1 + Math.random() * 0.7
      }
  }
  /** Whoever moves in now comes out at once. */
  private get eager() {
    return !this.g.town.loading && this.version > 2
  }
  startle(x: number, y: number, r: number) {
    for (const f of this.folk)
      if (f.mode !== 'in' && Math.hypot(f.x - x, f.y - y) < r + 1.6) {
        f.hop = 1
        if (f.mode === 'stay' && f.to === 'stand') f.turn = Math.atan2(y - f.y, x - f.x)
      }
    for (const b of this.birds) if (!b.fly && Math.hypot(b.x - x, b.y - y) < r + 2.4) this.up(b)
  }
  private up(b: Bird) {
    b.fly = 0.001
    b.from = [b.x, b.y, b.z]
    const m = b.home
    const i = b.seed - 0.5
    b.to = [
      m.at[0] + (i * 0.16 - 0.12) * Math.cos(m.dir),
      m.at[1] + (i * 0.16 - 0.12) * Math.sin(m.dir),
      m.at[2] - 0.03,
    ]
  }
  frame(dt: number, busy: boolean) {
    const { town, land, eye, stage } = this.g
    const { world } = stage
    const now = world.time
    const night = world.u.uNight.value
    this.wait -= dt
    if (this.version !== town.version && this.wait <= 0 && !busy && !town.waiting) {
      this.version = town.version
      this.wait = 0.5
      this.job = this.look()
    }
    if (this.job) {
      const t = performance.now()
      while (this.job && performance.now() - t < 2.5) if (this.job.next().done) this.job = null
    }
    const { cast } = this
    dt = Math.min(dt, 0.1)
    cast.begin()
    this.crowd.begin(clock.value, stage.camera)
    if (this.early) {
      const [x, y, z] = this.early
      for (const r of ROLES) cast.add(r, x, y, z, 0, 1e-4, '#ffffff')
      this.first ??= this.someone('he', false, 1, x, y, 1e-4)
      this.first.go(dt, now, 0, 0, 0, 'stand', 'walk')
      this.crowd.put(this.first, x, y, z, 0, 99)
    }
    const far = eye.far > 70
    for (const f of this.folk) {
      f.v = 0
      if (f.glad > 0) f.glad -= dt
      const glad =
        f.glad > 0 &&
        f.glad < 2.7 &&
        f.mode !== 'in' &&
        f.show > 0.95 &&
        f.home >= 0 &&
        !(f.mode === 'stay' && f.to === 'sit')
      if (glad) {
        const [px, py] = f.at2 ?? [stage.camera.position.x, stage.camera.position.y]
        f.dir = turnTo(f.dir, Math.atan2(py - f.y, px - f.x), Math.min(1, dt * 9))
        f.hop = 0
        f.turn = f.dir
      } else {
        if (f.glad <= 0) f.at2 = null
        this.person(f, dt, night)
      }
      if (f.show <= 0.02 || (far && Math.abs(f.x - eye.at.x) > eye.far)) continue
      const sit = f.mode === 'stay' && f.to === 'sit'
      if (f.mode === 'stay' && !glad) f.dir = turnTo(f.dir, f.turn, Math.min(1, dt * 7))
      const { who } = f
      const small = who.sort === 'kid'
      // First they jump for joy, then they wave.
      const joy = glad && f.glad > (small ? 0.5 : 1.3)
      const still: Move = joy
        ? 'cheer'
        : glad
          ? 'wave'
          : sit
            ? 'sit'
            : f.mode === 'stay'
              ? Math.sin(now * 0.7 + f.id) > 0.86
                ? 'wave'
                : f.does
              : 'stand'
      const old = CASTS[who.cast]!.look.old
      who.go(dt, now, f.step, glad ? 0 : f.v, f.dir, still, small ? 'run' : old ? 'old' : 'brisk')
      who.grown = f.show
      const hop = joy
        ? Math.abs(Math.sin(who.moment('cheer', now) * Math.PI * 2)) * 0.05
        : f.hop > 0
          ? Math.sin(f.hop * Math.PI) * 0.12
          : 0
      const z = f.z + hop + (sit ? SEAT - seatOf(who) : 0)
      this.show(who, f.x, f.y, z, f.dir)
      if (f.kind !== 'boss' && night > 0.12) this.hold('lantern', who, f.x, f.y, z, f.dir)
      else if (f.kind === 'boss' && still === 'phone' && f.v < 0.01) this.hold('board', who, f.x, f.y, z, f.dir)
    }
    this.folk = this.folk.filter((f) => f.home >= 0 || f.show > 0)
    for (const c of this.cats)
      cast.add(
        'cat',
        c.m.at[0],
        c.m.at[1],
        c.m.at[2] - 0.02,
        c.m.dir + (c.seed < 0.5 ? -1.57 : 1.57) + (c.seed - 0.5),
        1.15,
        c.hue,
        0,
        0,
        0,
        c.seed,
      )
    // One of them is always out on business.
    for (const b of this.birds) {
      if (!b.fly && Math.random() < dt * 0.006) this.up(b)
      if (b.fly) {
        b.fly += dt / 4.6
        const t = Math.min(1, b.fly)
        const a = b.seed * 3 + t * 9
        const r = Math.sin(t * Math.PI) * 3.4
        const e = t * t * (3 - 2 * t)
        const [x, y, z] = [
          b.from[0] + (b.to[0] - b.from[0]) * e + Math.cos(a) * r - Math.cos(b.seed * 3) * r * (1 - t),
          b.from[1] + (b.to[1] - b.from[1]) * e + Math.sin(a) * r - Math.sin(b.seed * 3) * r * (1 - t),
          b.from[2] + (b.to[2] - b.from[2]) * e + Math.sin(t * Math.PI) ** 0.7 * 1.9,
        ]
        if (Math.hypot(x - b.x, y - b.y) > 1e-4) b.dir = turnTo(b.dir, Math.atan2(y - b.y, x - b.x), 0.3)
        b.x = x
        b.y = y
        b.z = z
        if (t >= 1) b.fly = 0
      }
      const still = !b.fly
      cast.add(
        'bird',
        b.x,
        b.y,
        b.z,
        b.dir + (still ? Math.sin(Math.floor(now * 0.7 + b.seed * 9) * 9) * 0.5 : 0),
        1.25,
        b.hue,
        still ? 0 : now * 24 + b.seed * 9,
        still ? 0 : 1,
        still ? -1.45 : 0.1,
        b.seed,
        still ? 0 : -0.15,
      )
    }
    for (const h of this.hens) {
      h.wait -= dt
      const d = Math.hypot(h.tx - h.x, h.ty - h.y)
      if (d > 0.04) {
        h.dir = turnTo(h.dir, Math.atan2(h.ty - h.y, h.tx - h.x), Math.min(1, dt * 7))
        const v = Math.min(d, dt * 0.45)
        h.x += ((h.tx - h.x) / d) * v
        h.y += ((h.ty - h.y) / d) * v
        h.z = land.at(h.x, h.y)
        h.step += dt * 16
      } else if (h.wait < 0) {
        h.wait = 1 + Math.random() * 4
        const [x, y] = [h.cx + (Math.random() - 0.5) * 2, h.cy + (Math.random() - 0.5) * 2]
        if (this.clear(h.x, h.y, x, y, h.z)) {
          h.tx = x
          h.ty = y
        }
      }
      h.peck = d > 0.04 ? 0 : Math.max(0, Math.sin(now * 5 + h.cx * 9 + h.dir)) * 1.1
      cast.add('hen', h.x, h.y, h.z + Math.abs(Math.sin(h.step)) * 0.012, h.dir, 1, h.hue, 0, 0, h.peck, 0)
    }
    for (const m of this.ducks)
      for (let i = 0; i < 4; i++) {
        const a = now * 0.16 * (i === 0 ? 1 : 1) - i * 0.42 + m.at[0]
        const r = (m.more ?? 0.8) * (0.8 + 0.12 * Math.sin(now * 0.3 + i))
        cast.add(
          'duck',
          m.at[0] + Math.cos(a) * r,
          m.at[1] + Math.sin(a) * r,
          m.at[2] + Math.sin(now * 2 + i) * 0.006,
          a + 1.57,
          i ? 0.72 : 1.1,
          i ? '#e8d48a' : '#a7a49c',
          0,
          0,
          i ? 0 : Math.max(0, Math.sin(now * 0.7) - 0.85) * 6,
        )
      }
    for (const b of this.boats) this.boat(b, dt, now, night)
    for (const w of this.wagons) this.wagon(w, dt)
    const gale = world.u.uGale.value
    const wind = 0.5 + Math.min(1.6, Math.hypot(gale.x, gale.y) * 0.8)
    for (const m of this.works) {
      const [x, y, z] = m.at
      const seed = dice(m, 1)
      if (m.kind === 'sails')
        cast.add('sails', x, y, z, m.dir, m.more ?? 1.2, '#ffffff', now * wind * (0.85 + seed * 0.3) + seed * 6, 0)
      else if (m.kind === 'wheel') cast.add('wheel', x, y, z, m.dir, m.more ?? 0.95, '#ffffff', -now * 0.7)
      else if (m.kind === 'saw') cast.add('saw', x, y, z, m.dir, 1, '#ffffff', now * 26)
      else if (m.kind === 'part') {
        cast.add('good', x, y, z + Math.sin(now * 1.1) * 0.05, now * 0.5, 1.15, '#ffffff', 0, 0, 0, 0, 0.35)
      } else if (m.kind === 'bell') {
        const ring = (world.hour % 1) * 60 < 5 ? 1 : 0
        cast.add('bell', x, y, z, m.dir, 1, '#ffffff', now * 5, 0.75 * ring)
      } else if (m.kind === 'clock') {
        const h = world.hour
        const [s, r] = [m.dir, m.more ?? 0.2]
        cast.add('hand', x, y, z, s, r * 0.86, '#fff', 0, 0, 0, 0, (h % 1) * Math.PI * 2)
        cast.add('hand', x, y, z, s, r * 0.58, '#fff', 0, 0, 0, 0, ((h % 12) / 12) * Math.PI * 2)
      }
    }
    // Butterflies where something blooms, by day.
    if (night < 0.3)
      for (const [i, m] of this.fly.entries()) {
        const a = now * (0.5 + i * 0.03) + i * 4
        cast.add(
          'butterfly',
          m[0] + Math.cos(a) * 0.7 + Math.sin(a * 2.7) * 0.3,
          m[1] + Math.sin(a * 1.3) * 0.7,
          m[2] + 0.35 + Math.sin(a * 3.1) * 0.16,
          a + 1.57,
          1.3,
          HUES[(i * 5) % HUES.length]!,
          now * 19 + i,
          1.1,
        )
      }
    for (const b of this.beams) {
      b.mesh.rotation.z = now * 0.7 + b.m.at[0]
      b.mesh.visible = night > 0.2
    }
    cast.end()
    this.crowd.done(true)
    this.sound(dt, night)
  }
  /** Somebody new, dressed for where they live. */
  private someone(kind: Kind, small: boolean, id: number, x: number, y: number, tall = TALL) {
    const biome = this.g.land.biome(x, y)
    return Someone.of(
      id,
      villager(id, kind, small, HUES[Math.floor(Math.random() * HUES.length)]!, biome === 'alps' || biome === 'tundra'),
      tall,
    )
  }
  /** What they do while they stand about. */
  private pastime(f: Somebody): Move {
    const r = Math.random()
    return f.kind === 'boss'
      ? r < 0.6
        ? 'phone'
        : 'stand'
      : r < 0.4
        ? 'talk'
        : r < 0.6
          ? 'wait'
          : r < 0.75
            ? 'think'
            : 'stand'
  }
  private show(who: Someone, x: number, y: number, z: number, dir: number) {
    const { position: p } = this.g.stage.camera
    this.crowd.put(who, x, y, z, dir, Math.hypot(x - p.x, y - p.y, z - p.z))
  }
  private hold(what: 'lantern' | 'board', who: Someone, x: number, y: number, z: number, dir: number) {
    Crowd.grip(who, x, y, z, dir, _v)
    this.cast.add(what, _v.x, _v.y, _v.z, dir, who.grown, '#ffffff')
  }
  private get fly() {
    if (this.flyAt !== this.version) {
      this.flyAt = this.version
      this.flies = [...this.g.town.items.values()]
        .filter((i) => ['garden', 'orchard', 'field'].includes(i.kind))
        .slice(0, 12)
        .flatMap(
          (i) =>
            [
              [i.x + i.l * 0.2, i.y, i.z],
              [i.x - i.l * 0.2, i.y + i.d * 0.2, i.z],
            ] as Array<[number, number, number]>,
        )
    }
    return this.flies
  }
  private flies: Array<[number, number, number]> = []
  private flyAt = -2
  private boat(b: Boat, dt: number, now: number, night: number) {
    const { land } = this.g
    b.wait -= dt
    if (!b.to && b.wait < 0) {
      b.wait = 5 + Math.random() * 6
      const away = Math.hypot(b.x - b.home[0], b.y - b.home[1]) > 0.5
      if (away && (Math.random() < 0.5 || night > 0.5)) {
        if (this.wet(b.x, b.y, b.home[0], b.home[1])) b.to = [b.home[0], b.home[1]]
      }
      if (!b.to && night < 0.6)
        for (let i = 0; i < 14 && !b.to; i++) {
          const a = Math.random() * 6.28
          const r = (b.role === 'sailing' ? 6 : 2.5) + Math.random() * (b.role === 'sailing' ? 16 : 7)
          const [x, y] = [b.home[0] + Math.cos(a) * r, b.home[1] + Math.sin(a) * r]
          if (land.of(land.shore, x, y) > 0.8 && this.wet(b.x, b.y, x, y)) b.to = [x, y]
        }
    }
    if (b.to) {
      const [dx, dy] = [b.to[0] - b.x, b.to[1] - b.y]
      const d = Math.hypot(dx, dy)
      const most = b.role === 'sailing' ? 0.95 : 0.5
      b.speed += (Math.min(most, d * 0.5 + 0.06) - b.speed) * Math.min(1, dt * 0.9)
      if (d < 0.12) {
        b.to = null
        b.speed = 0
        b.wait = 4 + Math.random() * (b.role === 'sailing' ? 16 : 9)
      } else {
        b.dir = turnTo(b.dir, Math.atan2(dy, dx), Math.min(1, dt * 1.4))
        const c = Math.max(0, Math.cos(Math.atan2(dy, dx) - b.dir))
        b.x += (dx / d) * b.speed * dt * c
        b.y += (dy / d) * b.speed * dt * c
        b.phase += dt * 3.2
      }
    }
    const at = Math.hypot(b.x - b.home[0], b.y - b.home[1]) < 0.2
    if (at && !b.to) b.dir = turnTo(b.dir, b.home[3], Math.min(1, dt * 0.8))
    const z = b.z + 0.03 + Math.sin(now * 1.3 + b.seed * 9) * 0.014
    this.cast.add(
      b.role,
      b.x,
      b.y,
      z,
      b.dir,
      1,
      b.hue,
      b.phase,
      0.5,
      0,
      b.seed,
      Math.sin(now * 0.9 + b.seed * 7) * 0.025,
      Math.sin(now * 1.1 + b.seed * 5) * 0.045,
    )
    const { who } = b
    // The hands go with the oars.
    if (b.role === 'rowing') who.turn('row', b.phase / (Math.PI * 2) + 0.5)
    else who.go(dt, now, 0, 0, b.dir, b.to ? 'stand' : 'think', 'walk')
    const x = b.role === 'rowing' ? -0.05 : -0.18
    this.show(
      who,
      b.x + Math.cos(b.dir) * x,
      b.y + Math.sin(b.dir) * x,
      z + (b.role === 'rowing' ? 0.12 - 0.23 * who.high : 0.05),
      b.dir,
    )
  }
  private wet(x: number, y: number, a: number, b: number) {
    const { land, town } = this.g
    const n = Math.ceil(Math.hypot(a - x, b - y) / 0.5)
    const w0 = land.water(x, y)
    for (let i = 1; i <= n; i++) {
      const [p, q] = [x + ((a - x) * i) / n, y + ((b - y) * i) / n]
      const w = land.water(p, q)
      if (!(Math.abs(w - w0) < 0.1) || (i > 2 && i < n - 2 && town.inside(p, q, 0.3))) return false
    }
    return true
  }
  private wagon(w: Wagon, dt: number) {
    const n = this.nodes[w.path[w.at]!]
    w.go = false
    if (!n || w.at >= w.path.length - 1) {
      w.wait -= dt
      if (w.wait < 0 && this.nodes.length) {
        w.wait = 2 + Math.random() * 5
        const from = w.path[w.path.length - 1]!
        const good = this.doors.filter(
          (d) =>
            d.node >= 0 &&
            ['farm', 'market', 'mill', 'bakery', 'harbor', 'sawmill', 'brewery', 'smithy', 'inn'].includes(d.kind),
        )
        const to =
          good.length && Math.random() < 0.7
            ? good[Math.floor(Math.random() * good.length)]!.node
            : Math.floor(Math.random() * this.nodes.length)
        const r = this.nodes[from] && this.route(from, to)
        // Stairs are for feet.
        if (
          r &&
          r.length > 5 &&
          !r.some((k, i) => i > 0 && Math.abs(this.nodes[k]!.z - this.nodes[r[i - 1]!]!.z) > 0.3)
        ) {
          w.path = r
          w.at = 0
        }
      }
    } else {
      const m = this.nodes[w.path[w.at + 1]!]!
      const [dx, dy] = [m.x - w.x, m.y - w.y]
      const d = Math.hypot(dx, dy)
      const v = 0.62 * dt
      w.go = true
      if (d <= v) w.at++
      else {
        w.dir = turnTo(w.dir, Math.atan2(dy, dx), Math.min(1, dt * 3.4))
        w.x += (dx / d) * v
        w.y += (dy / d) * v
        w.z += ((m.z - w.z) * v) / d
        w.tip += (-Math.atan2(m.z - w.z, d + 0.3) - w.tip) * Math.min(1, dt * 4)
        w.roll += v / 0.16
      }
    }
    const [c, s] = [Math.cos(w.dir), Math.sin(w.dir)]
    const lift = -Math.sin(w.tip)
    this.cast.add(
      'cart',
      w.x - c * 0.32,
      w.y - s * 0.32,
      w.z - lift * 0.32,
      w.dir,
      1,
      HUES[Math.floor(w.seed * HUES.length)]!,
      w.roll,
      0,
      0,
      w.seed,
      w.tip,
    )
    this.cast.add(
      'horse',
      w.x + c * 0.2,
      w.y + s * 0.2,
      w.z + lift * 0.2,
      w.dir,
      1,
      w.hue,
      w.roll * 0.9,
      w.go ? 0.5 : 0,
      0,
      w.seed,
      w.tip,
    )
    // Whoever drives sits at the front, legs over the edge.
    const { who } = w
    who.go(dt, this.g.stage.world.time, 0, 0, w.dir, 'sit', 'walk')
    const [x, z] = [
      0.165 * Math.cos(w.tip) + 0.25 * Math.sin(w.tip) - 0.32,
      0.25 * Math.cos(w.tip) - 0.165 * Math.sin(w.tip),
    ]
    this.show(who, w.x + c * x, w.y + s * x, w.z - lift * 0.32 + z - seatOf(who), w.dir)
  }

  /** What one hears of it, near by. */
  private sound(dt: number, night: number) {
    this.noise -= dt
    const { eye } = this.g
    if (this.noise > 0 || eye.far > 46) return
    this.noise = 0.7 + Math.random() * 1.6
    const near = (m: { x: number; y: number } | Mark) => {
      const [x, y] = 'x' in m ? [m.x, m.y] : m.at
      return Math.max(0, 1 - Math.hypot(x - eye.at.x, y - eye.at.y) / 15) * Math.min(1, 16 / eye.far)
    }
    const pick: Array<[number, () => void]> = []
    for (const m of this.works) {
      const v = near(m)
      if (v < 0.08) continue
      if (m.kind === 'glow' && night < 0.7) pick.push([v, () => sounds.anvil(v)])
      if (m.kind === 'sails') pick.push([v, () => sounds.creak(v)])
      if (m.kind === 'saw' && night < 0.7) pick.push([v, () => sounds.sawing(v)])
      if (m.kind === 'wheel') pick.push([v, () => sounds.wash(v)])
    }
    if (night < 0.6) {
      const h = this.hens.find((q) => near(q) > 0.2)
      if (h) pick.push([1, () => sounds.cluck(near(h))])
      const b = this.birds.find((q) => near(q) > 0.2)
      if (b) pick.push([1, () => sounds.chirp(near(b))])
    }
    const crowd = this.folk.filter((f) => f.mode !== 'in' && near(f) > 0.25).length
    if (crowd > 2) pick.push([1, () => sounds.chat(Math.min(1, crowd / 14))])
    const p = pick[Math.floor(Math.random() * pick.length)]
    p?.[1]()
  }
  dispose() {
    this.cast.dispose()
    this.crowd.dispose()
    this.cast.material.dispose()
    this.beamMat.dispose()
    for (const b of this.beams) b.mesh.geometry.dispose()
    if (this.smoke) {
      this.smoke.geometry.dispose()
      ;(this.smoke.material as ShaderMaterial).dispose()
    }
  }
}
const _v = new Vector3()
/** From the ground to what somebody sits on, if the feet are to be down there too. */
const seatOf = (o: Someone) => o.high * (o.sort === 'kid' ? 0.26 : 0.4)
const dice = (m: Mark, n: number) => hash(m.at[0] * 7.31 + m.at[1] * 3.77, n)
const spotKey = (m: Mark, seed: number) => `${m.at[0].toFixed(1)},${m.at[1].toFixed(1)},${m.at[2].toFixed(1)},${seed}`
/** Two fans that cross: the light of a lighthouse. */
const beam = () => {
  const g = new BufferGeometry()
  const [p, u, idx]: [Array<number>, Array<number>, Array<number>] = [[], [], []]
  const L = 17
  for (const s of [1, -1])
    for (const flat of [0, 1]) {
      const at = p.length / 3
      for (const [t, e] of [
        [0, -1],
        [0, 1],
        [1, -1],
        [1, 1],
      ] as const) {
        const w = (0.1 + t * 1.7) * e
        p.push(s * t * L, flat ? 0 : w, flat ? w : 0)
        u.push(t, e)
      }
      idx.push(at, at + 2, at + 1, at + 1, at + 2, at + 3)
    }
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3))
  g.setAttribute('uv2x', new BufferAttribute(new Float32Array(u), 2))
  g.setIndex(idx)
  return g
}
