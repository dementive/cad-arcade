import { must } from '../../../core/must'
import {
  BatchedMesh,
  BufferAttribute,
  type BufferGeometry,
  CanvasTexture,
  DynamicDrawUsage,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three'
import { Rng } from '../streets/grid'
import { SHADE } from '../render/shadows'
import { topUnder } from '../render/under'
import { atlas, type Folk, join, type Made, type Piece, type Scene, Spot, type Tick } from './scenes-kit'
import { COUNTRY, HARSH, SCENES } from './scenes-list'
import type { Biome } from '../biomes/biome'
import type { Clearing, Fixture, Here } from './here'
import { near } from './near'

/*
 * Life one finds by zooming in: small scenes (0.8 to 2 units across) in the clearings and parks of the town. All that stands still is one mesh for the whole city, what
 * moves is drawn with one more, and moves every frame when the eye is within 24 units, every third frame within 100, and not at all beyond, and scenes with an hour of their own are put up and taken down when nobody is looking.
 */
/** Every frame within NEAR units; every third frame (staggered) within FAR; frozen but still seen beyond. */
const NEAR = 24
const FAR = 100
const within = (h: number, [a, b]: [number, number]) => (a <= b ? h >= a && h <= b : h >= a || h <= b)
/** Smooth 0 to 1. */
const ease = (t: number) => t * t * (3 - 2 * t)

interface Live {
  sc: Scene
  made: Made
  spot: Spot
  group: Group
  /** `id`: its number in the mesh that draws them all, and whether it is seen there. */
  pieces: Array<{ mesh: Mesh; run: Piece['run']; id?: number; shown?: boolean }>
  /** Only for scenes with hours: the mesh that grows and shrinks. */
  body: Mesh | null
  /** 0 not there, 1 there. */
  k: number
  home: (() => void) | null
  /** The people as the town has them, and as the scene sees them. */
  posted: Array<{ x: number; y: number; z: number; h: number; does: string }>
  folk: Array<Folk>
  want: boolean
  mid: Vector3
  /** When it was last brought up to date (the clock of the fixture); -1: never. */
  last: number
  range: number
  floor: number | null
  biome: string
}

/** The same with a number for every corner, as those that are drawn together need it. */
const numbered = (g: BufferGeometry) =>
  g.index
    ? g
    : g.clone().setIndex(
        new BufferAttribute(
          Uint32Array.from({ length: g.getAttribute('position').count }, (_, i) => i),
          1,
        ),
      )
export const scenes: Fixture = {
  id: 'scenes',
  *raise(h: Here, group: Group) {
    const rng = new Rng(1717)
    // Places that are flat: bare ground is level only to about a third of a unit, and a scene is a thing of centimetres.
    const R = 0.85
    const flatness = (q: Clearing) => {
      let [lo, hi, n] = [Infinity, -Infinity, 0]
      for (let k = 0; k < 13; k++) {
        const [a, r] = [k * 2.4, R * Math.sqrt(k / 12)]
        const g = h.ground(q.x + Math.cos(a) * r, q.y + Math.sin(a) * r)
        if (g === null) {
          return null
        }
        lo = Math.min(lo, g)
        hi = Math.max(hi, g)
        n++
      }
      return { range: hi - lo, z: (lo + hi) / 2 + 0.002, n }
    }
    const found = h
      .clearings(0.8, 260, 2.5)
      .map((q) => ({ q, f: flatness(q), b: h.top.biomes.at(q.x, q.y, q.z) }))
      .filter(
        (c): c is { q: Clearing; f: NonNullable<ReturnType<typeof flatness>>; b: Biome } => !!c.f && c.f.range < 0.14,
      )
      .sort((a, b) => a.f.range - b.f.range)
    yield
    const MAX = 44
    const spots: Array<Clearing & { range: number }> = []
    const country = new Map<Clearing, Scene>()
    const apart = (c: (typeof found)[number]) => spots.every((o) => Math.hypot(o.x - c.q.x, o.y - c.q.y) >= 6.2)
    const take = (c: (typeof found)[number]) => {
      const q = { ...c.q, z: c.f.z, range: c.f.range }
      spots.push(q)
      return q
    }
    // The countries first: each biome that this part has gets a few of the scenes that belong to it.
    const lands = [...new Set(found.map((c) => c.b))].filter((b) => COUNTRY.some((s) => s.biomes?.includes(b)))
    for (const b of lands) {
      const mine = COUNTRY.filter((s) => s.biomes?.includes(b))
      let n = 0
      for (const c of found) {
        if (n >= Math.min(4, mine.length) || spots.length >= MAX) {
          break
        }
        if (c.b !== b || !apart(c)) {
          continue
        }
        country.set(take(c), mine[n++]!)
      }
    }
    // Then the rest of the town, flattest first; the harsh lands get nothing that does not belong.
    let flat = 0
    for (const c of found) {
      if (spots.length >= MAX || (c.f.range > 0.1 && spots.length - country.size >= 14)) {
        break
      }
      if (HARSH.includes(c.b) || !apart(c) || flat >= MAX - country.size) {
        continue
      }
      take(c)
      flat++
    }
    for (const q of spots) {
      h.hold({ ...q, r: 1.0 })
    }
    // Where the surface really is: lawns, pavements and plazas lie a little above the part. One ray down for each, against whatever is drawn as ground.
    const floor = new Map<Clearing, number | null>()
    const surface = (x: number, y: number, z: number) =>
      topUnder(
        h.w.root.children.filter((c) => c !== group),
        x,
        y,
        z + 1,
        z - 0.6,
        0.4,
        true,
      )
    for (const q of spots) {
      const z = surface(q.x, q.y, q.z)
      floor.set(q, z)
      yield
    }
    const tex = new CanvasTexture(atlas())
    tex.colorSpace = SRGBColorSpace
    tex.anisotropy = 8
    const common = {
      map: tex,
      transparent: true,
      alphaTest: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      toneMapped: true,
    }
    const plain = new MeshBasicMaterial(common)
    const lit = new MeshBasicMaterial(common)
    const used = new Set<Scene>()
    const lives: Array<Live> = []
    const still: Array<BufferGeometry> = []
    const words: Record<'plain' | 'lit', Array<BufferGeometry>> = { plain: [], lit: [] }
    let last = ''
    for (const q of spots) {
      let pool = SCENES.filter((s) => !used.has(s) && s.r <= q.r + 0.12 && s.id !== last)
      if (pool.length === 0) {
        used.clear()
        pool = SCENES.filter((s) => s.r <= q.r + 0.12 && s.id !== last)
      }
      const sc = country.get(q) ?? pool[0]
      if (!sc) {
        continue
      }
      if (!country.has(q)) {
        used.add(sc)
        last = sc.id
      }
      const spot = new Spot(q.x, q.y, (floor.get(q) ?? q.z) + 0.001, rng.next() * Math.PI * 2)
      const made = sc.make(rng.next)
      const g = new Group()
      g.position.set(spot.x, spot.y, spot.z)
      g.rotation.z = spot.a
      const pieces: Live['pieces'] = (made.pieces ?? []).map((p) => {
        const mesh = h.thing(p.geo)
        mesh.position.set(...p.at)
        mesh.frustumCulled = false
        g.add(mesh)
        return { mesh, run: p.run }
      })
      let body: Mesh | null = null
      const geo = made.mk.geometry()
      const to = new Matrix4().makeRotationZ(spot.a).setPosition(spot.x, spot.y, spot.z)
      if (sc.hours) {
        body = h.thing(geo)
        g.add(body)
        for (const w of made.mk.decals) {
          const m = new Mesh(w.g, w.lit ? lit : plain)
          m.frustumCulled = false
          g.add(m)
        }
      } else {
        still.push(geo.applyMatrix4(to))
        for (const w of made.mk.decals) {
          words[w.lit ? 'lit' : 'plain'].push(w.g.applyMatrix4(to))
        }
      }
      made.mk.dispose()
      group.add(g)
      const at = made.hit?.at ?? [0, 0, 0.2]
      lives.push({
        sc,
        made,
        spot,
        group: g,
        pieces,
        body,
        k: 0,
        home: null,
        posted: [],
        folk: [],
        want: false,
        last: -1,
        mid: new Vector3(spot.wx(at[0], at[1]), spot.wy(at[0], at[1]), spot.z + at[2]),
        range: q.range,
        floor: floor.get(q) ?? null,
        biome: h.top.biomes.at(q.x, q.y, q.z),
      })
      yield
    }
    if (still.length !== 0) {
      const all = h.thing(join(still))
      all.frustumCulled = false
      group.add(all)
      for (const g of still) {
        g.dispose()
      }
    }
    const lettering: Array<Mesh> = (['plain', 'lit'] as const)
      .filter((k) => words[k].length !== 0)
      .map((k) => {
        const m = new Mesh(join(words[k]), k === 'lit' ? lit : plain)
        m.frustumCulled = false
        group.add(m)
        return m
      })
    for (const k of ['plain', 'lit'] as const) {
      for (const g of words[k]) {
        g.dispose()
      }
    }
    // Everything small that moves goes to the graphics chip in one go. The things themselves are still there for their shadows.
    const small = lives.flatMap((q) => q.pieces)
    const alike = (g: BufferGeometry) => {
      const at = g.getAttribute('position')
      return (
        Object.keys(g.attributes).sort().join() === 'normal,paint,position' &&
        // Cloth and cords move their own points.
        at instanceof BufferAttribute &&
        at.usage !== DynamicDrawUsage
      )
    }
    const rigid = small.filter((p) => alike(p.mesh.geometry))
    const shapes = [...new Set(rigid.map((p) => p.mesh.geometry))]
    const corners = (f: (g: BufferGeometry) => number) => shapes.reduce((n, g) => n + f(g), 0)
    const crowd = new BatchedMesh(
      Math.max(1, rigid.length),
      Math.max(
        3,
        corners((g) => g.getAttribute('position').count),
      ),
      Math.max(
        3,
        corners((g) => (g.index ?? g.getAttribute('position')).count),
      ),
      h.mover,
    )
    crowd.receiveShadow = true
    crowd.frustumCulled = crowd.sortObjects = false
    crowd.visible = rigid.length !== 0
    const ids = new Map(shapes.map((g) => [g, crowd.addGeometry(numbered(g))]))
    for (const p of rigid) {
      p.id = crowd.addInstance(must(ids.get(p.mesh.geometry), 'shape'))
      p.mesh.layers.set(SHADE)
      crowd.setVisibleAt(p.id, false)
    }
    group.add(crowd)
    /** Where it is now, for the one mesh that draws them all. */
    const put = (p: Live['pieces'][number]) => {
      if (p.id === undefined) {
        return
      }
      const { mesh } = p
      const id = ids.get(mesh.geometry)
      if (id === undefined) {
        // It has got another shape: from now on it is drawn by itself.
        crowd.setVisibleAt(p.id, false)
        mesh.layers.set(0)
        delete p.id
        return
      }
      if (crowd.getGeometryIdAt(p.id) !== id) {
        crowd.setGeometryIdAt(p.id, id)
      }
      if (mesh.visible !== p.shown) {
        p.shown = mesh.visible
        crowd.setVisibleAt(p.id, mesh.visible)
      }
      if (mesh.visible) {
        mesh.updateWorldMatrix(true, false)
        crowd.setMatrixAt(p.id, mesh.matrixWorld)
      }
    }
    window.__scenes = lives.map((q) => ({
      id: q.sc.id,
      x: q.spot.x,
      y: q.spot.y,
      z: q.spot.z,
      a: q.spot.a,
      range: q.range,
      floor: q.floor,
      biome: q.biome,
    }))

    const tick: Tick = {
      spot: lives[0]?.spot ?? new Spot(),
      time: 0,
      dt: 0,
      wind: 0,
      wx: 1,
      wy: 0,
      night: 0,
      hour: 12,
      d: 0,
      puff: (kind, lx, ly, lz, n, o) =>
        h.motes.burst(kind, tick.spot.wx(lx, ly), tick.spot.wy(lx, ly), tick.spot.z + lz, n, o),
      lamp: (lx, ly, lz, color, much, reach) =>
        h.lamp(tick.spot.wx(lx, ly), tick.spot.wy(lx, ly), tick.spot.z + lz, color, much, reach),
    }
    const town = must(h.w.towns[0], 'town')
    const people = (q: Live) => {
      const send = h.gather(
        q.made.people.map((p) => ({
          x: q.spot.wx(p.x, p.y),
          y: q.spot.wy(p.x, p.y),
          z: q.spot.z + (p.z ?? 0),
          h: p.h + q.spot.a,
          does: p.does,
          who: p.who,
          ink: p.ink,
        })),
      )
      if (q.made.walk) {
        q.posted = town.posted.slice(town.posted.length - q.made.people.length)
        q.folk = q.made.people.map((p) => ({ x: p.x, y: p.y, z: p.z ?? 0, h: p.h, does: p.does }))
      }
      return send
    }
    // Everybody who is there all day is there from the start.
    for (const q of lives) {
      if (!q.sc.hours) {
        q.k = 1
        q.want = true
        q.home = people(q)
        q.made.show?.(true)
      }
    }
    const out = new Vector3()
    let frame = 0
    return {
      update(dt, time, eye) {
        const hour = h.hour
        tick.time = time
        tick.dt = dt
        tick.night = h.night
        tick.hour = hour
        // Print is not lit by the city, so it is dimmed by hand: dark at night, unless it is a sign with a lamp behind it.
        plain.color.setScalar(0.3 + 0.7 * (1 - tick.night))
        lit.color.setScalar(0.75 + 0.25 * tick.night)
        frame++
        for (let n = 0; n < lives.length; n++) {
          const q = lives[n]!
          const d = eye.distanceTo(q.mid)
          const close = d < NEAR
          if (q.sc.hours) {
            const want = within(hour, q.sc.hours)
            if (want !== q.want) {
              q.want = want
              if (!want) {
                q.home?.()
                q.home = null
              }
              if (!close) {
                q.k = want ? 1 : 0
                if (want) {
                  q.home = people(q)
                }
                q.made.show?.(want)
              }
            }
            const to = q.want ? 1 : 0
            if (q.k !== to) {
              q.k = to > q.k ? Math.min(1, q.k + dt / 1.1) : Math.max(0, q.k - dt / 0.8)
              if (to !== 0 && q.k >= 0.85 && !q.home) {
                q.home = people(q)
                q.made.show?.(true)
              }
              if (to === 0 && q.k === 0) {
                q.made.show?.(false)
              }
            }
            if (q.body) {
              q.group.visible = q.k > 0
              const s = Math.max(0.001, ease(q.k))
              q.group.scale.set(s, s, s)
            }
          }
          for (const p of q.pieces) {
            p.mesh.visible = q.k > 0
            if (q.k < 1 || !p.shown) {
              put(p)
            }
          }
          if (q.k < 1) {
            continue
          }
          // Near: every frame. Far: every third, with the time that has passed. Farther still: as it was left.
          if (q.last >= 0 && (d > FAR || (!close && (frame + n) % 3 !== 0))) {
            continue
          }
          tick.dt = q.last < 0 ? dt : Math.min(0.5, time - q.last)
          q.last = time
          tick.spot = q.spot
          tick.d = d
          const air = h.weather(q.spot.x, q.spot.y)
          tick.wind = air.wind
          tick.wx = air.dx * q.spot.c + air.dy * q.spot.s
          tick.wy = -air.dx * q.spot.s + air.dy * q.spot.c
          for (const p of q.pieces) {
            p.run(p.mesh, tick)
            put(p)
          }
          q.made.update?.(tick)
          if (q.made.walk && q.home) {
            q.made.walk(tick, q.folk)
            for (let i = 0; i < q.folk.length; i++) {
              const [f, w] = [q.folk[i]!, q.posted[i]!]
              w.x = q.spot.wx(f.x, f.y)
              w.y = q.spot.wy(f.x, f.y)
              w.z = q.spot.z + f.z
              w.h = f.h + q.spot.a
              w.does = f.does
            }
          }
        }
        return true
      },
      pick(ray, wall) {
        for (const q of lives) {
          if (q.k < 0.9) {
            continue
          }
          const at = q.made.hit?.at ?? [0, 0, 0.2]
          out.set(q.spot.wx(at[0], at[1]), q.spot.wy(at[0], at[1]), q.spot.z + at[2])
          const hit = near(ray, wall, out, q.made.hit?.size ?? q.sc.r * 0.55, q.made.card)
          if (hit) {
            return hit
          }
        }
        return null
      },
      end() {
        tex.dispose()
        plain.dispose()
        lit.dispose()
        crowd.dispose()
        for (const m of lettering) {
          m.geometry.dispose()
        }
        for (const q of lives) {
          q.home?.()
          q.body?.geometry.dispose()
          for (const p of q.pieces) {
            p.mesh.geometry.dispose()
          }
        }
      },
    }
  },
}
