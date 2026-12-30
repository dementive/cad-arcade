/** Trouble in the town: a mill that grinds, a flood, flying saucers, a rocket, fireworks and the rest, from the first warning to the clean-up. */
import { must, or } from '../../../core/must'
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three'
import { shine } from '../render/resolve'
import { raycast } from '../../../core/surface'
import type { P2 } from '../streets/grid'
import { Mug, Probe } from './visits'
import type { World, Disaster } from './world'
import { disposeTree } from './raising'

const p_ = new Vector3()
const v_ = new Vector3()

export const start = (sim: World, kind: Disaster): { target: Vector3; distance: number } | null => {
  sim.stories.after(kind)
  const main = sim.top.main
  if (kind === 'rocket') {
    const pad = sim.top.islands.find((q) => q.kind === 2)
    if (!pad) {
      sim.say('Launch scrubbed: this city has no launch pad. It has a man with a ladder.')
      return null
    }
    sim.machines[0]!.launch()
    return { target: new Vector3(pad.x, pad.y, pad.z + 6), distance: 38 }
  }
  if (kind === 'fireworks') {
    sim.say('Fireworks approved. Coolant mist: “probably fine”.')
    const { center: c, size: q, max } = sim.part
    sim.live.show.display(c, q, max.z, (x, y) => Math.max(or(sim.top.field.heightAt(x, y), 0), max.z - 30))
  }
  if (kind === 'flood' && !sim.floodState) {
    sim.floodState = { t: 0 }
    sim.say('COOLANT FLOOD in the lower pocket. Mayor blames “aggressive through-spindle”.')
    sim.sound.siren(5)
    const c = sim.top.core[1] ?? main.spot
    return { target: new Vector3(c[0], c[1], main.z + 6), distance: 62 }
  }
  if (kind === 'ufo') {
    callUfo(sim, 'cow')
    return sim.ufo
      ? { target: sim.ufo.at.clone().setZ(sim.ufo.at.z + 3), distance: sim.ufo.job === 'banana' ? 58 : 34 }
      : null
  }
  if (kind === 'mill' && !sim.mill) {
    callMill(sim)
    const m = sim.mill as { a: P2; b: P2 } | null
    return m ? { target: new Vector3((m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2, main.z + 5), distance: 46 } : null
  }
  if (kind === 'banana' && !sim.banana && sim.bananaModel) {
    const c = landing(sim, 9)
    sim.bananaZ = c.z
    sim.bananas++
    const model = sim.bananaModel
    model.visible = false
    sim.root.add(model)
    sim.banana = { model, t: 0, at: new Vector3(c.p[0], c.p[1], c.z + 0.4), slot: -1, gone: false, turn: c.turn }
    sim.say(
      sim.bananas > 1
        ? `Astronomers sigh, report banana number ${sim.bananas}.`
        : 'Astronomers report “something yellow, for scale”.',
    )
    sim.sound.siren(3)
    return { target: new Vector3(c.p[0], c.p[1], c.z + 5), distance: 58 }
  }
  if (kind === 'mug' || kind === 'probe') {
    const here = sim.visits[kind]
    if (here) {
      return here.see
    }
    const c = landing(sim, kind === 'mug' ? 7 : 5)
    const at = new Vector3(c.p[0], c.p[1], c.z)
    const stage = {
      root: sim.root,
      u: sim.u,
      at,
      say: (t: string) => sim.say(t),
      hit: (p: Vector3, r: number) => void sim.hit(p.x, p.y, p.z, r),
      debris: (p: Vector3, n: number) => sim.debris(p, n, 18, ['#e6c79c', '#d98f74', '#c9c4b8', '#8fa3b5'], 0.45),
      shake: (v: number) => {
        sim.shake = Math.max(sim.shake, v)
      },
      boom: (v: number) => sim.sound.boom(v),
      beep: () => sim.sound.bell(),
      panic: (v: number) => {
        sim.panic = Math.max(sim.panic, v)
      },
      homes: sim.top.spots
        .filter((s) => Math.hypot(s.x - at.x, s.y - at.y) < 13 && Math.abs(s.z - at.z) < 4)
        .map((s) => ({ p: new Vector3(s.x, s.y, s.z + s.h), name: s.name ?? 'something' })),
      mm: 1 / sim.part.scale,
      show: sim.live.show,
    }
    const see = { target: at.clone().setZ(at.z + 5), distance: kind === 'mug' ? 62 : 40 }
    sim.visits[kind] = { v: kind === 'mug' ? new Mug(stage) : new Probe(stage), see }
    return see
  }
  return null
}

/** The highest clear ground on a part with no proper level top. */
const peak = (sim: World) => {
  const spots = guestSpots(sim)
  const { min, max, size } = sim.part
  let best = { p: [sim.part.center.x, sim.part.center.y] satisfies P2, z: max.z, turn: 0.5, score: -Infinity }
  for (let i = 0; i < 500; i++) {
    const from = new Vector3(min.x + Math.random() * size.x, min.y + Math.random() * size.y, max.z + 5)
    const hit = raycast(sim.part, from, new Vector3(0, 0, -1))
    if (!hit) {
      continue
    }
    const score =
      hit.normal.z * 40 +
      ((hit.point.z - min.z) / (size.z !== 0 ? size.z : 1)) * 30 -
      Math.hypot(from.x - sim.part.center.x, from.y - sim.part.center.y) * 0.2 -
      spots.reduce((n, g) => n + Math.max(0, 24 - Math.hypot(g.x - from.x, g.y - from.y)), 0)
    if (score > best.score) {
      best = { p: [from.x, from.y], z: hit.point.z, turn: Math.random() * 3, score }
    }
  }
  return best
}

/** Whatever is already standing about. */
const guestSpots = (sim: World) => {
  return [sim.banana?.at, sim.visits.mug?.see.target, sim.visits.probe?.see.target].filter((v) => !!v)
}

/** A clear strip for something long: the spot and the heading. */
const landing = (sim: World, half: number): { p: P2; z: number; turn: number; score: number } => {
  const f = sim.top.field
  const main = sim.top.main
  if (main.area < 260) {
    return peak(sim)
  }
  const bridges = sim.top.high.edges.filter((e) => e.bridge).flatMap((e) => e.path)
  const spots = guestSpots(sim)
  let best = { p: [main.spot[0], main.spot[1]] satisfies P2, z: main.z, turn: 0.5, score: -Infinity }
  for (let i = 0; i < 1500; i++) {
    const p = quietSpotFast(sim)
    if (!p) {
      continue
    }
    const turn = Math.random() * Math.PI
    let score = Infinity
    for (const k of [-1, -0.5, 0, 0.5, 1]) {
      const x = p[0] + Math.cos(turn) * half * k
      const y = p[1] + Math.sin(turn) * half * k
      const n = f.at(x, y)
      score = Math.min(score, n < 0 || f.comp[n] !== main.id + 1 ? 0 : f.dist[n]!)
      for (const [bx, by] of bridges) {
        score = Math.min(score, Math.hypot(bx - x, by - y))
      }
    }
    for (const i of sim.top.islands) {
      score = Math.min(score, Math.hypot(i.x - p[0], i.y - p[1]) - i.r)
    }
    // Room enough is enough: not always in the same place, and not on top of the last thing.
    score =
      Math.min(score, half + 3) +
      Math.random() * 1.5 -
      spots.reduce((n, g) => n + Math.max(0, 20 - Math.hypot(g.x - p[0], g.y - p[1])), 0)
    if (score > best.score) {
      best = { p, z: main.z, turn, score }
    }
  }
  return best
}

const callMill = (sim: World) => {
  const f = sim.top.field
  const main = sim.top.main
  const bridges = sim.top.high.edges.filter((e) => e.bridge).flatMap((e) => e.path)
  let best: { a: P2; b: P2; score: number } | null = null
  for (let i = 0; i < 2600; i++) {
    const s = quietSpotFast(sim)
    if (!s) {
      continue
    }
    const a = Math.random() * 6.283
    const len = 9 + Math.random() * 16
    let clear = Infinity
    for (let t = 0; t <= 1; t += 0.1) {
      const x = s[0] + Math.cos(a) * len * t
      const y = s[1] + Math.sin(a) * len * t
      const n = f.at(x, y)
      clear = Math.min(clear, n < 0 || f.comp[n] !== main.id + 1 ? 0 : f.dist[n]!)
      for (const [bx, by] of bridges) {
        clear = Math.min(clear, Math.hypot(bx - x, by - y) - 0.5)
      }
    }
    const score = Math.min(clear, 5.2) * 5 + len
    if (clear > 3.4 && (!best || score > best.score)) {
      best = { a: s, b: [s[0] + Math.cos(a) * len, s[1] + Math.sin(a) * len], score }
    }
  }
  if (!best) {
    // No room for a proper cut: just a plunge.
    const l = landing(sim, 2)
    best = { a: l.p, b: [l.p[0] + 0.5, l.p[1] + 0.5], score: 0 }
    sim.millZ = l.z
  } else {
    sim.millZ = main.z
  }
  const g = new Group()
  const r = 3.4
  const flutes = new BufferGeometry()
  const pos: Array<number> = []
  const ringN = 96
  const h = 30
  const rows = 70
  const at = (i: number, j: number): [number, number, number] => {
    const a = (i / ringN) * Math.PI * 2
    const tw = (j / rows) * h * 0.17
    const lobe = ((((a * 4) / (Math.PI * 2)) % 1) + 1) % 1
    const q = r * (lobe < 0.42 ? 1 : 0.55 + 0.45 * Math.abs((lobe - 0.71) / 0.29) ** 1.7)
    return [Math.cos(a + tw) * q, Math.sin(a + tw) * q, (j / rows) * h]
  }
  const index: Array<number> = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i < ringN; i++) {
      pos.push(...at(i, j))
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < ringN; i++) {
      const [a, b] = [j * ringN + i, j * ringN + ((i + 1) % ringN)]
      index.push(a, b, b + ringN, a, b + ringN, a + ringN)
    }
  }
  pos.push(0, 0, 0.7)
  for (let i = 0; i < ringN; i++) {
    index.push(pos.length / 3 - 1, (i + 1) % ringN, i)
  }
  flutes.setIndex(index)
  flutes.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  flutes.computeVertexNormals()
  const carbide = new MeshStandardMaterial({ color: '#8d8578', metalness: 0.95, roughness: 0.24, side: DoubleSide })
  const steel = new MeshStandardMaterial({ color: '#c9ced4', metalness: 0.9, roughness: 0.25 })
  carbide.emissive.set('#ffb070')
  sim.lit = [...sim.lit.filter(([, k]) => k !== 0.03), [carbide, 0.03]]
  const dark = new MeshStandardMaterial({ color: '#33373e', metalness: 0.8, roughness: 0.4 })
  const cyl = (r0: number, r1: number, l: number, z: number, m: MeshStandardMaterial, n = 40) => {
    const c = new Mesh(new CylinderGeometry(r1, r0, l, n).rotateX(Math.PI / 2).translate(0, 0, z + l / 2), m)
    c.castShadow = true
    g.add(c)
  }
  const cut = new Mesh(flutes, carbide)
  cut.castShadow = true
  g.add(cut)
  cyl(r, r, 16, h, steel)
  cyl(7.5, 7.5, 9, h + 16, dark, 6)
  cyl(9, 12, 26, h + 25, steel)
  cyl(19, 19, 8, h + 51, dark)
  cyl(15, 15, 9, h + 59, steel)
  cyl(24, 27, 60, h + 68, dark)
  g.position.set(best.a[0], best.a[1], 400)
  sim.root.add(g)
  sim.mill = { g, t: 0, a: best.a, b: best.b }
  sim.say('T4 M6. T4 M6. This is not a drill. (It is an end mill.)')
  sim.sound.siren(4)
}

const quietSpotFast = (sim: World): P2 | null => {
  const f = sim.top.field
  const main = sim.top.main
  const x = f.px(main.x0) + Math.random() * (f.px(main.x1) - f.px(main.x0))
  const y = f.py(main.y0) + Math.random() * (f.py(main.y1) - f.py(main.y0))
  const n = f.at(x, y)
  return n >= 0 && f.comp[n] === main.id + 1 && f.dist[n]! > Math.min(3.5, main.inradius * 0.7) ? [x, y] : null
}

const callUfo = (sim: World, job: 'cow' | 'banana') => {
  if (sim.ufo && sim.ufo.state !== 'away') {
    return
  }
  if (!sim.ufo) {
    const g = new Group()
    const metal = new MeshStandardMaterial({ color: '#b9c4cf', metalness: 0.8, roughness: 0.42 })
    const disc = new Mesh(
      new LatheGeometry(
        [
          [0, -0.9],
          [1.4, -0.85],
          [4.4, -0.15],
          [4.6, 0],
          [4.3, 0.18],
          [2.2, 0.85],
          [0, 0.95],
        ].map(([x, y]) => new Vector2(x, y)),
        48,
      ).rotateX(Math.PI / 2),
      metal,
    )
    disc.castShadow = true
    const dome = new Mesh(
      new SphereGeometry(1.8, 24, 12, 0, 6.2832, 0, 1.5708).rotateX(Math.PI / 2).translate(0, 0, 0.7),
      new MeshStandardMaterial({ color: '#7dffb0', emissive: '#4dff9a', emissiveIntensity: 0.9, roughness: 0.1 }),
    )
    const ring = new Group()
    ring.name = 'ring'
    for (let i = 0; i < 14; i++) {
      const b = new Mesh(
        new SphereGeometry(0.24, 10, 8),
        new MeshBasicMaterial({ color: new Color().setHSL(i % 2 !== 0 ? 0.42 : 0.9, 1, 0.6).multiplyScalar(4) }),
      )
      b.position.set(Math.cos((i / 14) * 6.2832) * 3.7, Math.sin((i / 14) * 6.2832) * 3.7, -0.36)
      ring.add(b)
    }
    const on = { value: 0 }
    const beam = new Mesh(
      new CylinderGeometry(0.9, 1, 1, 32, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.5),
      shine(
        new ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: DoubleSide,
          uniforms: { uTime: sim.u.uTime, on },
          vertexShader:
            'varying float vZ; void main(){ vZ = -position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader:
            'varying float vZ; uniform float uTime, on; void main(){ float s = .5 + .5 * sin(vZ * 40. + uTime * 14.); gl_FragColor = vec4(vec3(.35, 1., .6) * (.16 + .2 * s) * on * (1.1 - vZ * .4), 1.); }',
        }),
      ),
    )
    beam.name = 'beam'
    g.add(disc, dome, ring, beam)
    sim.root.add(g)
    sim.ufo = { g, on, state: 'away', t: 0, at: new Vector3(), job, cow: -1 }
  }
  const f = sim.ufo
  f.job = job
  if (job === 'banana' && sim.banana) {
    f.at.copy(sim.banana.at)
  } else {
    const cows = sim.wilds[0]!.cows
    const free = cows.filter((c) => c.held === 0)
    if (free.length !== 0) {
      const c = free[Math.floor(Math.random() * free.length)]!
      f.cow = cows.indexOf(c)
      // It has seen the light, and stands still.
      c.held = 0.0001
      f.at.set(c.x, c.y, c.z)
    } else {
      f.at.set(sim.top.core[0]?.[0] ?? sim.part.center.x, sim.top.core[0]?.[1] ?? sim.part.center.y, sim.top.main.z)
    }
  }
  f.state = 'come'
  f.t = 0
  f.g.visible = true
  sim.sound.wobble()
}

export const runDisasters = (sim: World, dt: number) => {
  const { u } = sim
  for (const [m, k] of sim.lit) {
    m.emissiveIntensity = k * u.uNight.value
  }
  u.uHit.value.forEach((h, i) => {
    if (h.w < 0) {
      return
    }
    if (sim.banana?.slot === i && !sim.banana.gone) {
      h.w = Math.min(h.w + dt, 8)
    } else {
      h.w += dt
    }
    if (h.w > 34) {
      h.w = -1
    }
  })
  // The sky opens and a tool comes down.
  const m = sim.mill
  if (m) {
    const before = m.t
    m.t += dt
    const t = m.t
    const floor = sim.millZ + 0.15
    const down = Math.min(1, t / 4)
    const cut = Math.min(1, Math.max(0, (t - 4) / 5.5))
    const away = Math.max(0, t - 10)
    const x = m.a[0] + (m.b[0] - m.a[0]) * cut
    const y = m.a[1] + (m.b[1] - m.a[1]) * cut
    m.g.position.set(x, y, floor + 190 * (1 - down) ** 2 + away * away * 26)
    m.g.rotation.z += dt * 17
    sim.panic = 1
    if (t > 3.95 && t < 10) {
      sim.sound.roarLevel = 0.5
      const steps = 6
      for (let i = 0; i <= steps; i++) {
        const at = 4 + (i / steps) * 5.5
        if (before < at && t >= at) {
          sim.hit(m.a[0] + ((m.b[0] - m.a[0]) * i) / steps, m.a[1] + ((m.b[1] - m.a[1]) * i) / steps, sim.millZ, 5)
          if (i === 0) {
            sim.sound.boom(1)
          }
        }
      }
      sim.live.show.cut(x, y, sim.millZ, 3.4, before <= 3.95)
      if (Math.random() < dt * 26) {
        sim.debris(p_.set(x, y, floor + 1).clone(), 2, 20, ['#c9c4b8', '#d98f74', '#e6c79c', '#8fa3b5'], 0.4)
      }
    }
    if (t > 17) {
      sim.root.remove(m.g)
      disposeTree(m.g)
      sim.mill = null
      sim.say('It was only a roughing pass. Rebuilding starts at once, 0.5 mm over size.')
    }
  }
  // For scale.
  const b = sim.banana
  if (b?.model) {
    b.t += dt
    const fall = 2.1
    const model = b.model
    model.visible = b.t > 0.5
    if (b.t < fall) {
      model.position.copy(b.at).setZ(b.at.z + 190 * (1 - b.t / fall) * (1 + 0.6 * (1 - b.t / fall)))
      model.rotation.set(b.t * 3, b.t * 2, b.t * 1.4)
      sim.panic = Math.max(sim.panic, 0.6)
    } else if (b.slot < 0) {
      b.slot = sim.hit(b.at.x, b.at.y, sim.bananaZ, 11)
      sim.panic = 1
      sim.shake = 1
      sim.sound.boom(1.5)
      sim.live.show.thud(b.at.x, b.at.y, sim.bananaZ, 9)
      sim.debris(
        b.at.clone().setZ(b.at.z + 1),
        170,
        26,
        ['#e6c79c', '#d98f74', '#ffd23e', '#c9c4b8', '#8fa3b5', '#a9a69d'],
        0.6,
      )
      sim.say(
        sim.bananas > 1
          ? 'ANOTHER BANANA. City starts calling it “the season”.'
          : 'GIANT BANANA LANDS DOWNTOWN. City confirms it is exactly one banana wide.',
      )
    } else {
      const s = b.t - fall
      const wob = Math.exp(-s * 3.2) * Math.sin(s * 15)
      if (!b.gone) {
        const lift = sim.ufo?.job === 'banana' && sim.ufo.state === 'beam' ? Math.max(0, sim.ufo.t - 1) ** 2 * 1.6 : 0
        model.position.copy(b.at).setZ(b.at.z + Math.abs(wob) * 2.4 + lift)
        model.rotation.set(wob * 0.22, wob * 0.12, b.turn + lift * 0.06)
        model.scale.set(1 + wob * 0.12, 1 + wob * 0.12, 1 - wob * 0.22)
        if (sim.ufo?.job === 'banana' && sim.ufo.state === 'leave') {
          b.gone = true
          model.visible = false
          sim.say('Banana abducted. Zoning board relieved, scale lost for ever.')
        }
        if (s > 9 && (!sim.ufo || sim.ufo.state === 'away')) {
          callUfo(sim, 'banana')
        }
      } else if (s > 30) {
        sim.root.remove(model)
        model.scale.setScalar(1)
        sim.banana = null
      }
    }
  }
  // Flood.
  const fl = sim.floodState
  const low = sim.top.main.z - 0.3
  if (fl) {
    fl.t += dt
    const t = fl.t
    const high = sim.floodDeep
    const up = t < 7 ? (t / 7) ** 1.3 : t < 20 ? 1 : Math.max(0, 1 - (t - 20) / 9)
    sim.floodLevel = low + 0.3 + high * up
    sim.live.show.flood(() => sim.live.wet(sim.wet, sim.floodLevel), t < 8 ? 1 : 0.15)
    sim.panic = Math.max(sim.panic, t < 8 ? 0.9 : 0.15)
    if (t > 29) {
      sim.floodState = null
      sim.floodLevel = -999
      sim.say('Waters recede. Everything slightly rust-proof now.')
    }
  }
  sim.flood.visible = !!fl
  sim.flood.position.z = sim.floodLevel
  u.uFlood.value = sim.floodLevel
  sim.duck.visible = !!fl && fl.t > 2 && sim.top.main.area > 200
  for (const k of ['mug', 'probe'] as const) {
    const visit = sim.visits[k]
    if (visit && !visit.v.update(dt, sim.time)) {
      // oxlint-disable-next-line typescript/no-dynamic-delete -- k is one of two fixed keys
      delete sim.visits[k]
    }
  }
  if (sim.duck.visible) {
    const c = sim.top.core[1] ?? sim.top.core[0] ?? sim.top.main.spot
    const road = sim.top.net.edges.filter((e) => e.plateau === sim.top.main.id).sort((a, q) => q.length - a.length)[0]
    const at = road ? road.path[Math.floor((0.5 + 0.5 * Math.sin(sim.time * 0.09)) * (road.path.length - 1))]! : c
    sim.duck.position.lerp(
      p_.set(at[0], at[1], sim.floodLevel - 0.2 + Math.sin(sim.time * 1.7) * 0.14),
      must(fl, 'fl').t < 2.2 ? 1 : Math.min(1, dt * 0.8),
    )
    sim.duck.rotation.set(
      Math.sin(sim.time * 1.3) * 0.1,
      Math.cos(sim.time * 1.1) * 0.08,
      Math.sin(sim.time * 0.13) * 2.5,
    )
  }
  // Visitors.
  sim.ufoClock -= dt
  if (sim.ufoClock < 0) {
    sim.ufoClock = 95
    if (u.uNight.value > 0.6) {
      callUfo(sim, 'cow')
    }
  }
  const f = sim.ufo
  if (f && f.state !== 'away') {
    f.t += dt
    const over = f.job === 'banana' ? 24 : 9
    const beam = must(f.g.getObjectByName('beam'), 'beam')
    const { on } = f
    const home = p_.copy(f.at).setZ(f.at.z + over)
    must(f.g.getObjectByName('ring')).rotation.z += dt * 2.4
    f.g.rotation.set(Math.sin(sim.time * 2) * 0.1, Math.cos(sim.time * 1.6) * 0.1, 0)
    if (f.state === 'come') {
      const t = Math.min(1, f.t / 3.2)
      const e = 1 - (1 - t) ** 3
      f.g.position.set(
        home.x + (1 - e) * 170,
        home.y + (1 - e) * 110 + Math.sin(t * 9) * 5 * (1 - t),
        home.z + (1 - e) * 90,
      )
      on.value = 0
      if (t >= 1) {
        f.state = 'beam'
        f.t = 0
        sim.sound.wobble()
      }
    } else if (f.state === 'beam') {
      f.g.position.copy(home).add(v_.set(Math.sin(sim.time * 3) * 0.12, 0, Math.sin(sim.time * 2.2) * 0.2))
      on.value = Math.min(1, f.t * 2)
      sim.live.show.beam(f.at.x, f.at.y, f.at.z, over, f.job === 'banana' ? 7 : 1.4)
      if (f.job === 'cow' && f.cow >= 0) {
        sim.wilds[0]!.cows[f.cow]!.held = Math.max(0.001, (f.t - 0.8) * 1.9)
      }
      if (f.t > (f.job === 'banana' ? 4.4 : 5)) {
        f.state = 'leave'
        f.t = 0
        if (f.job === 'cow' && f.cow >= 0) {
          const cow = sim.wilds[0]!.cows[f.cow]!
          cow.held = 999
          sim.later.push({
            t: 30,
            run: () => {
              cow.held = 0
            },
          })
          sim.say('Cow missing from Fillet Farm. Neighbor: “It went up. In Z.”')
        }
      }
    } else {
      on.value = Math.max(0, 1 - f.t * 4)
      f.g.position.set(home.x - f.t ** 3 * 14, home.y + f.t ** 3 * 9, home.z + f.t ** 3 * 13)
      if (f.t > 3.4) {
        f.state = 'away'
        f.g.visible = false
      }
    }
    const wide = f.job === 'banana' ? 8 : 1.6
    beam.scale.set(wide, wide, over)
  }
  for (const l of sim.later) {
    l.t -= dt
  }
  for (const l of sim.later.filter((q) => q.t <= 0)) {
    l.run()
  }
  sim.later = sim.later.filter((q) => q.t > 0)
}
