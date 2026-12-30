import { must } from '../../../core/must'
import {
  CanvasTexture,
  Color,
  DynamicDrawUsage,
  type Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three'
import { smooth } from './bits'
import { paint } from '../render/kit'
import { box, carGeometry, merge, slab } from '../render/models'
import type { Posted } from '../world/living'
import type { Move } from '../people/bake'
import { Crowd } from '../people/crowd'
import { BONE } from '../people/rig'
import { relight } from '../render/shade'
import { point } from '../sim/geom'
import { closeStreet } from './closed'
import type { Event, Here } from './here'
import { near } from './near'
import { board, cloth, route } from './parade'
import * as M from './parade-models'

/*
 * A city run along a street of about 80 units: 0.01 K. Runners (real people of the city, moved by this file) from a start arch to a finish arch with a clock that runs, barriers, a water station,
 * cheering people with cowbells, a runner in a giant hex nut, one with a tray of coffee, and a car that follows at the back. The street is closed like it is for the parade (`closed.ts`).
 */
const REACH = 82
const LEAD = 20
const GUN = LEAD + 9
const { sin, cos, PI, hypot, atan2 } = Math
const m_ = new Matrix4()
const n_ = new Matrix4()
const q_ = new Quaternion()
const v_ = new Vector3()
const s_ = new Vector3()
const u_ = new Vector3(1, 1, 1)
const LIE = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 1.45)
const c_ = new Color()
const p_ = point()
const Z = new Vector3(0, 0, 1)
const ZERO = new Matrix4().makeScale(0, 0, 0)
const SHIRTS = ['#ff2d6f', '#ffd400', '#00c2ff', '#37e85a', '#ff7a00', '#b44cff', '#ffffff', '#ff4d4d', '#2be0c8']
const SHORTS = ['#1d2330', '#2b3a55', '#111111', '#3a1d2b', '#ffffff']

/** Numbers 100 to 199 on a card, ten by ten. */
const bibs = () => {
  const c = document.createElement('canvas')
  c.width = c.height = 1000
  const g = must(c.getContext('2d'))
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let i = 0; i < 100; i++) {
    const [x, y] = [(i % 10) * 100, Math.floor(i / 10) * 100]
    g.fillStyle = '#fbfbf6'
    g.fillRect(x, y, 100, 100)
    g.fillStyle = ['#e8392f', '#2f7be8', '#16a34a', '#f59e0b'][i % 4]!
    g.fillRect(x, y, 100, 14)
    g.fillStyle = '#16181d'
    g.font = '800 46px Arial, sans-serif'
    g.fillText(String(100 + i), x + 50, y + 62)
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}
/** The card of bibs, one tile for each. */
const bibMaterial = (h: Here, map: CanvasTexture) => {
  const m = new MeshStandardMaterial({ map, roughness: 0.8 })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aTile;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = (vMapUv + aTile) * .1;\n#endif')
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ncityF0 = .04;')
    relight(s, h.u)
  }
  m.customProgramCacheKey = () => 'party-bibs'
  return m
}
/** A clock face as a picture. */
const clockFace = () => {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 128
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  let last = ''
  return {
    t,
    show(secs: number) {
      const text = `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}.${Math.floor((secs * 10) % 10)}`
      if (text === last) {
        return
      }
      last = text
      const g = must(c.getContext('2d'))
      g.fillStyle = '#0d0f12'
      g.fillRect(0, 0, 512, 128)
      g.strokeStyle = '#f2f0e8'
      g.lineWidth = 8
      g.strokeRect(4, 4, 504, 120)
      g.fillStyle = '#ff3b30'
      g.font = '700 92px "Courier New", monospace'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(text, 256, 70)
      t.needsUpdate = true
    },
  }
}
/** An inflated arch over the street: two fat pillars and a curve across, striped. */
const arch = (span: number, tall: number) => {
  const post = (s: number) =>
    M.blob([0.24, 0.24, tall * 0.46], [0, s * span, tall * 0.46], '#f4f4f0', { n: 22, box: 3.4, seams: 8, depth: 0.05 })
  const top = M.ribbon(
    (u, o) => {
      const a = PI * u
      o.set(0, -span * cos(a), tall * 0.8 + tall * 0.2 * sin(a))
    },
    0.17,
    (u, _v2, c) => {
      c.set(Math.floor(u * 15) % 2 !== 0 ? '#f4f4f0' : '#e8392f')
    },
    { n: 60, nv: 14 },
  )
  const feet = [1, -1].map((s) => M.blob([0.34, 0.34, 0.06], [0, s * span, 0.02], '#33363c', { n: 12 }))
  return merge([post(1), post(-1), top, ...feet])
}
const barrier = () =>
  merge([
    box(0, 0, 0.05, 0.3, 0.014, 0.05, '#ffffff'),
    box(0, 0, 0.0, 0.3, 0.014, 0.012, '#ffffff'),
    ...[-0.13, 0.13].map((x) => box(x, 0, 0, 0.014, 0.1, 0.1, '#ffffff')),
  ])
const cup = () =>
  paint(
    M.surface(
      1,
      10,
      (u, v, o) => {
        const r = 0.012 + 0.006 * u
        o.set(r * cos(6.283 * v), r * sin(6.283 * v), 0.034 * u)
      },
      '#ffffff',
      0,
      false,
    ),
    '#ffffff',
  )

interface Runner {
  e: Posted
  s: number
  lat: number
  v: number
  ph: number
  fix: number
  row: number
  kind: 'lead' | 'pack' | 'back' | 'nut' | 'tray'
  done: boolean
  tile: number
}

export const marathon: Event = {
  id: 'marathon',
  label: 'City run',
  icon: 'person-simple-run',
  tone: '#38b6ff',
  hours: [7, 12],
  at: 9,
  weight: 1,
  can: (h) => h.w.sim.net.lanes.length > 6,
  *open(h, group: Group) {
    const r = yield* route(h, REACH)
    if (!r || r.length < 24) {
      return null
    }
    const { track, length: L, lane } = r
    const town = h.w.towns[0]!
    const rng = h.rng
    yield
    const road = closeStreet(h, track)
    yield
    // Half the street, kerb to middle; the barriers stand there.
    const edge = Math.max(0.75, Math.min(1.1, lane + 0.12))
    const startS = Math.min(3.8, L * 0.1)
    const finS = L - 4
    yield

    // ------------------------------------------------------------ the arches, the barriers, the water
    const put = (g: Mesh | InstancedMesh) => {
      group.add(g)
      return g
    }
    const at = (s: number, side = 0, o = v_) => {
      track.at(s, p_)
      return o.set(p_.x - p_.dy * side, p_.y + p_.dx * side, p_.z)
    }
    const head = (s: number) => {
      track.at(s, p_)
      return atan2(p_.dy, p_.dx)
    }
    const archGeo = arch(edge, 1.5)
    yield
    const startArch = h.thing(archGeo.clone())
    const finishArch = h.thing(archGeo.clone())
    for (const [m, s] of [
      [startArch, startS],
      [finishArch, finS],
    ] as const) {
      at(s, 0, m.position)
      m.rotation.z = head(s)
      m.scale.setScalar(0.001)
      put(m)
    }
    const flagStart = cloth(
      h,
      board(['START', '0.01 K'], 1024, 320, '#fbfbf6', '#d62d20', '#2f7be8', '700 #px Arial, sans-serif'),
      false,
    )
    yield
    const flagFinish = cloth(
      h,
      board(['FINISH', '0.01 K'], 1024, 320, '#fbfbf6', '#1e8a3a', '#2f7be8', '700 #px Arial, sans-serif'),
      false,
    )
    yield
    const clock = clockFace()
    clock.show(0)
    const clockMat = new MeshStandardMaterial({
      map: clock.t,
      emissive: '#ffffff',
      emissiveMap: clock.t,
      emissiveIntensity: 0.6,
      roughness: 0.6,
    })
    const plate = (mat: MeshStandardMaterial, w: number, hh: number, z: number) => {
      const g = new PlaneGeometry(w, hh).applyMatrix4(
        new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)),
      )
      const a = new Mesh(g, mat)
      a.position.set(0.0, 0, z)
      const b = new Mesh(g.clone().rotateZ(PI), mat)
      b.position.set(0.0, 0, z)
      return [a, b]
    }
    const sails = [
      ...plate(flagStart, edge * 1.5, 0.37, 1.18).map((m) => {
        startArch.add(m)
        return m
      }),
      ...plate(flagFinish, edge * 1.5, 0.37, 1.18).map((m) => {
        finishArch.add(m)
        return m
      }),
      ...plate(clockMat, 0.62, 0.155, 0.84).map((m) => {
        finishArch.add(m)
        return m
      }),
    ]
    sails.forEach((m, i) => {
      m.position.x += i % 2 !== 0 ? -0.004 : 0.004
    })
    for (const m of [startArch, finishArch]) {
      yield* h.ready(m)
    }

    const barrierGeo = barrier()
    const places: Array<[number, number]> = []
    for (let s = 1.2; s < L - 0.8; s += 0.32) {
      for (const side of [1, -1]) {
        if (Math.abs(s - startS) > edge * 0.4 && Math.abs(s - finS) > edge * 0.4) {
          places.push([s, side])
        }
      }
    }
    const fence = h.many(barrierGeo, places.length)
    places.forEach(([s, side], i) => {
      at(s, side * edge, v_)
      m_.compose(v_, q_.setFromAxisAngle(Z, head(s)), s_.set(1, 1, 1))
      fence.setMatrixAt(i, m_)
      fence.setColorAt(i, c_.set(i % 6 < 3 ? '#e9edf2' : '#4a86c9'))
    })
    fence.instanceMatrix.needsUpdate = true
    if (fence.instanceColor) {
      fence.instanceColor.needsUpdate = true
    }
    put(fence)
    yield
    // The water station: a table with cups, the cups on the ground further on.
    const waterS = L * 0.46
    const table = h.thing(
      merge([box(0, 0, 0.09, 0.9, 0.18, 0.012, '#f4f6f8'), box(0, 0, 0, 0.88, 0.16, 0.09, '#2f7be8')]),
    )
    at(waterS, edge - 0.18, table.position)
    table.rotation.z = head(waterS)
    table.scale.setScalar(0.001)
    put(table)
    const cups = h.many(cup(), 64)
    for (let i = 0; i < 64; i++) {
      if (i < 24) {
        // Standing on the table.
        const [ox, oy] = [(Math.floor(i / 4) - 2.5) * 0.065, ((i % 4) - 1.5) * 0.034]
        const a = head(waterS)
        at(waterS, edge - 0.18, s_)
        s_.set(s_.x + cos(a) * ox - sin(a) * oy, s_.y + sin(a) * ox + cos(a) * oy, s_.z + 0.102)
        m_.compose(s_, q_.identity(), u_)
      } else {
        // On the road after the table, lying about.
        at(waterS + 0.6 + rng.next() * 3.2, (rng.next() - 0.5) * (edge * 1.5), s_)
        s_.z += 0.008
        m_.compose(s_, q_.setFromAxisAngle(Z, rng.next() * 6).multiply(LIE), u_)
      }
      cups.setMatrixAt(i, m_)
      cups.setColorAt(i, c_.set(['#ffffff', '#cfe6ff', '#fff4c9', '#e8f6e8'][i % 4]!))
    }
    cups.instanceMatrix.needsUpdate = true
    if (cups.instanceColor) {
      cups.instanceColor.needsUpdate = true
    }
    put(cups)
    const waterSign = cloth(
      h,
      board(['WATER'], 512, 128, '#2f7be8', '#ffffff', '#ffffff', '800 #px Arial, sans-serif'),
      false,
    )
    const sign = new Mesh(
      new PlaneGeometry(0.5, 0.125).applyMatrix4(
        new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)),
      ),
      waterSign,
    )
    at(waterS, edge - 0.18, sign.position)
    sign.position.z += 0.5
    sign.rotation.z = head(waterS)
    sign.scale.setScalar(0.001)
    put(sign)
    const pole = h.thing(merge([box(0, 0, 0, 0.012, 0.012, 0.44, '#4a4f58')]))
    pole.position.copy(sign.position).setZ(sign.position.z - 0.5)
    pole.rotation.z = head(waterS)
    put(pole)
    yield* h.ready(sign)

    // ------------------------------------------------------------ the people
    const runners: Array<Runner> = []
    const kinds: Array<Runner['kind']> = [
      ...Array.from({ length: 6 }, () => 'lead' as const),
      ...Array.from({ length: 58 }, () => 'pack' as const),
      ...Array.from({ length: 22 }, () => 'back' as const),
      'nut',
      'tray',
    ]
    // Staged behind the line, the fast ones in front.
    const order = [
      ...kinds.filter((k) => k === 'lead'),
      ...kinds.filter((k) => k === 'pack'),
      'nut' as const,
      'tray' as const,
      ...kinds.filter((k) => k === 'back'),
    ]
    const cols = 7
    const specs = order.map((kind, i) => {
      const row = Math.floor(i / cols)
      const col = i % cols
      const lat = ((col + 0.5) / cols - 0.5) * 0.92 + (rng.next() - 0.5) * 0.04
      const s0 = startS - 0.35 - row * 0.15 - rng.next() * 0.05
      const v =
        kind === 'lead'
          ? 0.66 + rng.next() * 0.05
          : kind === 'pack'
            ? 0.56 + rng.next() * 0.08
            : kind === 'nut'
              ? 0.5
              : kind === 'tray'
                ? 0.52
                : 0.42 + rng.next() * 0.1
      const top = kind === 'nut' ? '#f2c14e' : SHIRTS[Math.floor(rng.next() * SHIRTS.length)]!
      return {
        kind,
        row,
        lat,
        s0,
        v,
        ink: {
          top,
          legs: SHORTS[Math.floor(rng.next() * SHORTS.length)]!,
          shoes: SHIRTS[Math.floor(rng.next() * SHIRTS.length)]!,
        },
        tall: 0.92 + rng.next() * 0.16,
      }
    })
    const { list: entries, home: sendRunners } = town.march(
      specs.map((q) => {
        at(q.s0, q.lat, v_)
        return { x: v_.x, y: v_.y, z: v_.z, h: head(q.s0), does: 'stand' as const, ink: q.ink, tall: q.tall }
      }),
    )
    specs.forEach((q, i) => {
      const e = entries[i]!
      e.who.grown = 0
      e.walk = 'run'
      e.v = 0
      e.step = 0
      runners.push({
        e,
        s: q.s0,
        lat: q.lat,
        v: q.v,
        ph: rng.next() * 6.28,
        fix: rng.next(),
        row: q.row,
        kind: q.kind,
        done: false,
        tile: i % 100,
      })
    })
    yield
    // Spectators along the pavements, and the water volunteers.
    const spots: Array<{ x: number; y: number; z: number; s: number }> = []
    const net = h.w.sim.net
    let w = 0
    for (const walk of net.walks) {
      if (walk.link.kind !== 'pavement' && walk.link.kind !== 'path') {
        continue
      }
      if (++w % 10 === 0) {
        yield
      }
      for (let s = 0; s <= walk.t.length; s += 0.3) {
        walk.t.at(s, p_)
        const q = track.nearest(p_.x, p_.y)
        if (q.d < edge + 0.12 || q.d > edge + 1.7 || q.s < 0.5 || q.s > L - 0.5) {
          continue
        }
        spots.push({ x: p_.x, y: p_.y, z: p_.z, s: q.s })
      }
    }
    if (spots.length < 40) {
      for (let s = 1; s < L - 1; s += 0.33) {
        for (const side of [1, -1]) {
          at(s, side * (edge + 0.35), v_)
          spots.push({ x: v_.x, y: v_.y, z: v_.z, s })
        }
      }
    }
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1))
      ;[spots[i], spots[j]] = [spots[j]!, spots[i]!]
    }
    const fanSpots: typeof spots = []
    for (const q of spots) {
      if (fanSpots.length >= 84) {
        break
      }
      if (fanSpots.some((o) => hypot(o.x - q.x, o.y - q.y) < 0.3)) {
        continue
      }
      // More of them at the start and at the finish.
      if (Math.min(Math.abs(q.s - startS), Math.abs(q.s - finS)) > 12 && rng.next() < 0.45) {
        continue
      }
      fanSpots.push(q)
    }
    const crewAt = [-0.2, 0, 0.2].map((d, i) => {
      at(waterS + d * 2.2, edge - 0.04 + (i % 2) * 0.03, v_)
      return { x: v_.x, y: v_.y, z: v_.z, s: waterS }
    })
    const { list: fanList, home: sendFans } = town.march([
      ...fanSpots.map((q, i) => {
        track.at(q.s, p_)
        return {
          x: q.x,
          y: q.y,
          z: q.z,
          h: atan2(p_.y - q.y, p_.x - q.x),
          does: 'stand' as const,
          who: rng.next() < 0.14 ? (i % 2 !== 0 ? 'kid he' : 'kid she') : undefined,
          tall: 0.94 + 0.1 * rng.next(),
        }
      }),
      ...crewAt.map((q) => ({
        x: q.x,
        y: q.y,
        z: q.z,
        h: head(waterS) + PI / 2,
        does: 'wave' as Move,
        ink: { top: '#2f7be8', over: '#2f7be8' },
        tall: 1,
      })),
    ])
    const fans = fanList.map((e, i) => {
      e.who.grown = 0
      const s = i < fanSpots.length ? fanSpots[i]!.s : waterS
      const on = 0.6 + rng.next() * 12
      const off = rng.next() * 8
      const fix = rng.next()
      const cheer: Move = rng.next() < 0.6 ? 'cheer' : 'wave'
      const bell = i < fanSpots.length && rng.next() < 0.18
      return { e, s, on, off, fix, cheer, bell }
    })
    yield

    // ------------------------------------------------------------ what they carry
    const nutRunner = must(runners.find((q) => q.kind === 'nut'))
    const trayRunner = must(runners.find((q) => q.kind === 'tray'))
    const bellFans = fans.filter((f) => f.bell)
    const metal = (g: ReturnType<typeof merge>, n: number) => {
      const m = h.many(g, n)
      m.instanceMatrix.setUsage(DynamicDrawUsage)
      group.add(m)
      return m
    }
    const nutRing = metal(
      merge(
        Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * 2 * PI
          return M.blob([0.13, 0.3, 0.2], [cos(a) * 0.5, sin(a) * 0.5, 0], '#e8b53a', {
            n: 14,
            box: 3,
            seams: 2,
            depth: 0.04,
            q: new Quaternion().setFromAxisAngle(Z, a),
          })
        }),
      ),
      1,
    )
    const tray = metal(
      merge([
        box(0, 0, 0, 0.42, 0.3, 0.02, '#c7ccd4'),
        ...Array.from({ length: 6 }, (_, i) => {
          const [x, y] = [((i % 3) - 1) * 0.11, (Math.floor(i / 3) - 0.5) * 0.12]
          return merge([
            box(x, y, 0.02, 0.07, 0.07, 0.1, '#fbfbf6'),
            box(x, y, 0.12, 0.08, 0.08, 0.016, '#5b3a29'),
            box(x, y, 0.05, 0.073, 0.073, 0.03, '#c0392b'),
          ])
        }),
      ]),
      1,
    )
    const bell = metal(
      merge([slab(0, 0, 0, 0.1, 0.06, 0.06, 0.04, 0.1, '#d9a441'), box(0, 0, 0.1, 0.012, 0.012, 0.08, '#4a3a2a')]),
      Math.max(1, bellFans.length),
    )
    const plateGeo = new PlaneGeometry(0.26, 0.2).applyMatrix4(
      new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)),
    )
    const tiles = new Float32Array(runners.length * 4)
    runners.forEach((q, i) => {
      for (const k of [0, 1]) {
        tiles[(i * 2 + k) * 2] = q.tile % 10
        tiles[(i * 2 + k) * 2 + 1] = 9 - Math.floor(q.tile / 10)
      }
    })
    plateGeo.setAttribute('aTile', new InstancedBufferAttribute(tiles, 2))
    const atlas = bibs()
    const bibMat = bibMaterial(h, atlas)
    const bibMesh = new InstancedMesh(plateGeo, bibMat, runners.length * 2)
    bibMesh.instanceMatrix.setUsage(DynamicDrawUsage)
    bibMesh.frustumCulled = false
    bibMesh.castShadow = false
    group.add(bibMesh)
    yield* h.ready(bibMesh)
    // Follows at the back.
    const roof = box(-0.07, 0, 0.308, 0.07, 0.16, 0.045, '#ffb02e', 1.7)
    const sweeper = h.thing(merge([carGeometry(), roof]))
    sweeper.scale.setScalar(0.001)
    put(sweeper)
    yield

    // ------------------------------------------------------------ the show
    let t = 0
    let leader = 0
    let pack = 0
    let tail = 0
    let sweeperS = 0.2
    let said = false
    let bursts = 0
    let steam = 0
    const bone = (m: InstancedMesh, i: number, who: Runner['e'], b: number, ox: number, oy: number, oz: number) => {
      if (who.who.grown < 0.01) {
        m.setMatrixAt(i, ZERO)
        return
      }
      Crowd.bone(who.who, b, who.x, who.y, who.z, who.h, m_)
      n_.makeTranslation(ox, oy, oz)
      m.setMatrixAt(i, m_.multiply(n_))
    }
    // The camera goes before the field, a little above their heads.
    const spot = { p: new Vector3(), dir: new Vector3() }
    const along = () => {
      if (t > 214) {
        return null
      }
      const s = Math.max(startS + 1, Math.min(L - 8, (pack > 0 ? pack : startS) + 0.5))
      const q = track.at(s, point())
      spot.p.set(q.x, q.y, q.z + 0.5)
      spot.dir.set(-q.dx, -q.dy, 0).normalize()
      return spot
    }
    return {
      see: { target: must(along()).p.clone(), distance: 5.5, along },
      update(dt, _time, eye) {
        t += dt
        if (t > 0.2) {
          road.shut()
        }
        if (dt > 0 && t > LEAD - 4 && Math.floor(t * 0.5) !== Math.floor((t - dt) * 0.5)) {
          road.clear(eye, 25)
        }
        const arches = smooth(1, 4, t) * (1 - smooth(215, 222, t))
        startArch.scale.setScalar(Math.max(0.001, arches))
        finishArch.scale.setScalar(Math.max(0.001, arches))
        table.scale.setScalar(Math.max(0.001, arches))
        sign.scale.setScalar(Math.max(0.001, arches))
        const race = Math.max(0, t - GUN)
        clock.show(race)
        // The runners.
        let [lead, sum, n, last] = [0, 0, 0, Infinity]
        for (let i = 0; i < runners.length; i++) {
          const q = runners[i]!
          const { e } = q
          const ramp = smooth(0, 3.5, race - q.row * 0.22)
          const sway = 1 + 0.05 * sin(q.ph + t * 0.3)
          let v = dt > 0 && race > 0 ? q.v * ramp * sway : 0
          if (q.s > finS) {
            v *= 1 - smooth(finS, finS + 3.6, q.s) * 0.75
          }
          q.s += v * dt
          if (!q.done && q.s > finS) {
            q.done = true
            if (bursts++ < 14) {
              at(finS, q.lat, v_)
              for (const tint of ['#ff4d6d', '#ffd23f', '#3fa7ff', '#7ae582']) {
                h.motes.burst('confetti', v_.x, v_.y, v_.z + 0.7, 6, { tint, v: [0, 0, 1.5], wide: 0.5, floor: v_.z })
              }
            }
            if (!said) {
              said = true
              h.say(
                `First home in ${Math.floor(race / 60)}:${String(Math.floor(race % 60)).padStart(2, '0')}. Photo finish, nobody could tell`,
              )
            }
          }
          at(q.s, q.lat + 0.015 * sin(q.ph + t * 1.7), v_)
          e.x = v_.x
          e.y = v_.y
          e.z = v_.z
          e.h = head(q.s)
          e.v = v
          e.step = q.s
          e.who.grown = Math.min(smooth(0, 1.2, t - LEAD - q.fix * 5), 1 - smooth(L - 1.8, L - 0.3, q.s))
          if (e.who.grown > 0.05) {
            lead = Math.max(lead, q.s)
            sum += q.s
            n++
            last = Math.min(last, q.s)
          }
        }
        if (n !== 0) {
          leader = lead
          pack = sum / n
          tail = last
        }
        // Bibs, the costume, the tray, the bells.
        runners.forEach((q, i) => {
          for (const k of [0, 1]) {
            const e = q.e
            if (e.who.grown < 0.01) {
              bibMesh.setMatrixAt(i * 2 + k, ZERO)
              continue
            }
            Crowd.bone(e.who, BONE.CHEST, e.x, e.y, e.z, e.h, m_)
            n_.makeTranslation(k !== 0 ? -0.13 : 0.15, 0, 1.2)
            if (k !== 0) {
              n_.multiply(new Matrix4().makeRotationZ(PI))
            }
            bibMesh.setMatrixAt(i * 2 + k, m_.multiply(n_))
          }
        })
        bibMesh.instanceMatrix.needsUpdate = true
        bone(nutRing, 0, nutRunner.e, BONE.CHEST, 0, 0, 0.82)
        bone(tray, 0, trayRunner.e, BONE.CHEST, 0.36, 0, 1.0)
        bellFans.forEach((f, i) => bone(bell, i, f.e, BONE.HAND, 0, 0, 0.04))
        for (const m of [nutRing, tray, bell]) {
          m.instanceMatrix.needsUpdate = true
        }
        if (trayRunner.e.who.grown > 0.5 && dt > 0 && (steam += dt) > 0.5) {
          steam = 0
          h.motes.burst('coffee', trayRunner.e.x, trayRunner.e.y, trayRunner.e.z + 0.28, 1, {
            v: [0, 0, 0.3],
            wide: 0.2,
          })
        }
        // The people on the pavement cheer while somebody is near.
        for (const f of fans) {
          const k = smooth(f.on, f.on + 1.2, t) * (1 - smooth(215 + f.off, 218 + f.off, t))
          f.e.who.grown = k
          const close = race > 0 && (Math.abs(f.s - leader) < 7 || Math.abs(f.s - pack) < 6 || Math.abs(f.s - tail) < 5)
          f.e.does = close ? f.cheer : 'stand'
        }
        // The car follows the last of them.
        const want = Math.max(0.3, tail - 0.9)
        sweeperS += (Math.min(want, L - 0.5) - sweeperS) * Math.min(1, dt * 1.5)
        at(sweeperS, -0.2, sweeper.position)
        sweeper.rotation.z = head(sweeperS)
        sweeper.scale.setScalar(Math.max(0.001, smooth(LEAD, LEAD + 2, t) * (1 - smooth(L - 2.2, L - 0.8, sweeperS))))
        return t < 224
      },
      pick: (ray, wall) => {
        at(finS, 0, v_)
        return near(ray, wall, v_.clone().setZ(v_.z + 0.9), 1.0, {
          icon: 'person-simple-run',
          tone: 'sky',
          title: 'City run',
          sub: '0.01 K',
          text: 'One hex nut, one tray of coffee, and a personal best within tolerance.',
        })
      },
      end() {
        sendRunners()
        sendFans()
        road.open()
        for (const o of [flagStart, flagFinish, clockMat, waterSign, bibMat]) {
          o.dispose()
          o.map?.dispose()
        }
        clock.t.dispose()
        atlas.dispose()
      },
    }
  },
}
