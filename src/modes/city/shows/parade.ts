import { must, or } from '../../../core/must'
import {
  CanvasTexture,
  Color,
  DoubleSide,
  ShaderChunk,
  DynamicDrawUsage,
  type Group,
  type InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three'
import { smooth } from './bits'
import { moverMaterial } from '../render/kit'
import type { Posted } from '../world/living'
import type { Move } from '../people/bake'
import { byTag, CASTS } from '../people/casts'
import { Crowd } from '../people/crowd'
import type { Palette } from '../people/figure'
import { BONE } from '../people/rig'
import { relight } from '../render/shade'
import { point, Track } from '../sim/geom'
import type { Event, Here } from './here'
import { closeStreet } from './closed'
import { near } from './near'
import * as M from './parade-models'

/*
 * A parade along the longest street: a banner, a marching band, balloons held by their handlers, floats, dancers, flags, and people on both pavements.
 * Whoever walks is a real person of the city (`march` in living.ts), moved along the street by this file; cars wait for the parade (`crowds` in cars.ts).
 */
const SPEED = 0.32
/** Longest stretch of street the parade uses. */
const REACH = 72
/** Seconds between the street being closed and the first walker. */
const LEAD = 20
const m_ = new Matrix4()
const n_ = new Matrix4()
const t_ = new Matrix4()
const q_ = new Quaternion()
const v_ = new Vector3()
const w_ = new Vector3()
const s_ = new Vector3()
const u_ = new Vector3()
const o_ = new Vector3()
const r_ = new Quaternion()
const c_ = new Color()
const p_ = point()
const Z = new Vector3(0, 0, 1)
const ZERO = new Matrix4().makeScale(0, 0, 0)
const CONFETTI = ['#ff4d6d', '#ffd23f', '#3fa7ff', '#7ae582', '#ffffff', '#ff9f1c', '#c78bff']
const SHIRTS = ['#d9372f', '#f2b630', '#2f8fd9', '#3fae5a', '#f2f0e8', '#8a4fc7']
const SKIRTS = CASTS.map((c, i) => (c.skirt && c.shape.sort === 'she' && !c.tag.startsWith('village') ? i : -1)).filter(
  (i) => i >= 0,
)
const GOWN = CASTS.findIndex((c) => c.shape.lower === 'gown' && c.tag === 'she')

/** A sign as a picture. */
export const board = (
  text: Array<string>,
  w: number,
  h: number,
  bg: string,
  fg: string,
  edge: string,
  font: string,
) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = must(c.getContext('2d'))
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  g.strokeStyle = edge
  g.lineWidth = h * 0.06
  g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9)
  g.fillStyle = fg
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  text.forEach((t, i) => {
    let size = (h * 0.62) / text.length
    g.font = font.replace('#', String(size))
    while (g.measureText(t).width > w * 0.88 && size > 8) {
      size -= 2
      g.font = font.replace('#', String(size))
    }
    g.fillText(t, w / 2, (h * (i + 0.5)) / text.length + h * 0.01)
  })
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}
/** Cloth and boards that take the city's light. `wave`: a banner that moves in the wind. */
export const cloth = (h: Here, map: CanvasTexture, wave: boolean) => {
  const m = new MeshStandardMaterial({ map, roughness: 0.7, side: DoubleSide })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n${wave ? 'transformed.x += (sin(uTime * 2.1 + transformed.y * 3.4) * .02 + sin(uTime * 3.3 + transformed.y * 6.1) * .008) * (1. - abs(uv.x * 2. - 1.) * .4);' : ''}`,
      )
    // Read the same from behind: the picture is turned round on the back.
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', `${ShaderChunk.map_fragment.replaceAll('vMapUv', 'cardUv')}\ncityF0 = .04;`)
      .replace(
        'void main() {',
        'void main() {\n  vec2 cardUv = gl_FrontFacing ? vMapUv : vec2(1. - vMapUv.x, vMapUv.y);',
      )
    relight(s, h.u)
  }
  m.customProgramCacheKey = () => `party-cloth-${String(wave)}`
  return m
}
/** An inflated skin: the mover material, glossier, with a light that shines through it when the sun is behind. */
const skin = (h: Here) => {
  const m = moverMaterial(h.u)
  const before = m.onBeforeCompile.bind(m)
  m.onBeforeCompile = (s, r) => {
    before(s, r)
    s.fragmentShader = s.fragmentShader
      .replace('float cityRough = mix(.38, .06, glassy);', 'float cityRough = mix(.15, .06, glassy);')
      .replace('cityF0 = mix(.045, .12, glassy);', 'cityF0 = mix(.07, .12, glassy);')
      .replace(
        'float glow = max(vPaint.a, 0.);',
        `float glow = max(vPaint.a, 0.);
        {
          vec3 nW = normalize((vec4(normal, 0.) * viewMatrix).xyz);
          vec3 vW = normalize(cameraPosition - vWP);
          float through = pow(max(dot(-vW, uSunDir), 0.), 2.2) * (.4 + .6 * pow(1. - abs(dot(nW, vW)), 1.5));
          totalEmissiveRadiance += own * uSunCol * (.05 + .5 * through) * (1. - .85 * uNight);
        }`,
      )
  }
  m.customProgramCacheKey = () => 'party-skin'
  return m
}

interface Spec {
  back: number
  side: number
  does: Move
  walk?: Move | undefined
  who?: string | undefined
  cast?: number | undefined
  ink?: Partial<Palette> | undefined
  tall?: number | undefined
  role: string
  item: number
  pace?: number | undefined
}
/** A `Spec` once it has somebody to be: the same object, with the person and a dice roll added. */
type Slot = Spec & { e: Posted; fix: number }
const isSlot = (s: Spec): s is Slot => 'e' in s && 'fix' in s
interface Balloon {
  mesh: Mesh
  fl: M.Floater
  back: number
  hover: number
  ph: number
  ties: Array<{ slot: Spec; at: M.V3 }>
  rel: number
  name: string
  pos: Vector3
  vel: Vector3
  q: Quaternion
  at: Vector3
}
interface Truck {
  mesh: Mesh
  back: number
  model: ReturnType<typeof M.queenFloat>
  g: number
  fire: number
  queen: Spec | null
}

/** The street in the middle, in small even steps: where the parade goes. */
export function* route(h: Here, reach = REACH) {
  const raw = h.streets(1)[0]
  yield
  if (!raw || raw.length < 4) {
    return null
  }
  const pts: Array<[number, number, number]> = []
  for (const p of raw) {
    const q = pts[pts.length - 1]
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.06) {
      pts.push([p[0], p[1], p[2]])
    }
  }
  if (pts.length < 4) {
    return null
  }
  // Lanes keep to one side of the street: the middle is half way to the lane that comes the other way.
  const lanes = h.w.sim.net.lanes.filter((l) => !l.turn)
  const lat: Array<number> = []
  const wide: Array<number> = []
  for (let i = 2; i < pts.length - 2; i += Math.max(1, Math.floor(pts.length / 14))) {
    const [a, b] = [pts[i - 1]!, pts[i + 1]!]
    const l = or(Math.hypot(b[0] - a[0], b[1] - a[1]), 1)
    const [dx, dy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
    yield
    for (const lane of lanes) {
      const q = lane.lane.path.pts
      for (let k = 1; k < q.length; k++) {
        const [ex, ey] = [q[k]![0] - q[k - 1]![0], q[k]![1] - q[k - 1]![1]]
        const el = or(Math.hypot(ex, ey), 1)
        if ((ex * dx + ey * dy) / el > -0.8) {
          continue
        }
        const t = Math.max(
          0,
          Math.min(1, ((pts[i]![0] - q[k - 1]![0]) * ex + (pts[i]![1] - q[k - 1]![1]) * ey) / (el * el)),
        )
        const [px, py] = [q[k - 1]![0] + ex * t - pts[i]![0], q[k - 1]![1] + ey * t - pts[i]![1]]
        if (Math.hypot(px, py) < 1.8) {
          lat.push(-dy * px + dx * py)
          wide.push(lane.lane.width)
        }
      }
    }
  }
  lat.sort((a, b) => a - b)
  wide.sort((a, b) => a - b)
  const off = lat.length !== 0 ? Math.max(-0.5, Math.min(0.5, lat[lat.length >> 1]! / 2)) : 0
  const lane = wide.length !== 0 ? wide[wide.length >> 1]! : 0.7
  const mid = pts.map((p, i) => {
    const [a, b] = [pts[Math.max(0, i - 1)]!, pts[Math.min(pts.length - 1, i + 1)]!]
    const l = or(Math.hypot(b[0] - a[0], b[1] - a[1]), 1)
    return [p[0] - ((b[1] - a[1]) / l) * off, p[1] + ((b[0] - a[0]) / l) * off, p[2]] satisfies [number, number, number]
  })
  const all = [0]
  for (let i = 1; i < mid.length; i++) {
    all.push(all[i - 1]! + Math.hypot(mid[i]![0] - mid[i - 1]![0], mid[i]![1] - mid[i - 1]![1]))
  }
  // The longest stretch that does not come round to meet itself (a roundabout sends a street back the way it came), cropped to its middle.
  let [a0, a1, best] = [0, mid.length - 1, 0]
  for (let i0 = 0; i0 < mid.length - 1; i0 += 5) {
    yield
    let j = i0 + 1
    for (; j < mid.length; j++) {
      let hit = false
      for (let k = i0; k < j && !hit; k += 2) {
        hit = all[j]! - all[k]! > 10 && Math.hypot(mid[j]![0] - mid[k]![0], mid[j]![1] - mid[k]![1]) < 3
      }
      if (hit) {
        break
      }
    }
    if (all[j - 1]! - all[i0]! > best) {
      best = all[j - 1]! - all[i0]!
      a0 = i0
      a1 = j - 1
    }
  }
  const from = all[a0]! + Math.max(0, (best - reach) / 2)
  const keep = mid.map((_, i) => i).filter((i) => i >= a0 && i <= a1 && all[i]! >= from && all[i]! <= from + reach)
  const line = keep.length > 3 ? keep.map((i) => mid[i]!) : mid
  const at = keep.length > 3 ? keep.map((i) => all[i]! - all[keep[0]!]!) : all
  const length = at[at.length - 1]!
  return {
    track: new Track({ pts: line, at, length }),
    length,
    lane,
    street: Math.max(0.36, Math.min(0.55, lane * 0.7)),
  }
}

/** The parade. */
export const parade: Event = {
  id: 'parade',
  label: 'Parade',
  icon: 'confetti',
  tone: '#ff6f91',
  hours: [10.5, 17.5],
  at: 14,
  weight: 1,
  can: (h) => h.w.sim.net.lanes.length > 6,
  *open(h, group: Group) {
    const r = yield* route(h)
    if (!r || r.length < 14) {
      return null
    }
    const { track, length: L, street: W } = r
    const town = h.w.towns[0]!
    const cars = h.w.sim.cars
    const rng = h.rng
    yield

    // ------------------------------------------------------------ what comes in which order
    const specs: Array<Spec> = []
    const crew: Array<{ at: number; long: number; kind: string }> = []
    let c = 0
    const next = (kind: string, long: number, gap = 0.6) => {
      const at = c + long / 2
      c += long + gap
      crew.push({ at, long, kind })
      return { at, id: crew.length - 1 }
    }
    const person = (s: Partial<Spec> & { back: number; side: number; item: number }) =>
      specs.push({ does: 'stand', walk: 'walk', role: 'walk', ...s })
    const shirt = (k: number) => ({ top: SHIRTS[k % SHIRTS.length]!, legs: '#2b3a55' })
    const flags: Array<Spec> = []
    const scale = W / 0.6
    const walkers = (n: number, k: number, long = 1.5, wave = false) => {
      const { at, id } = next('walkers', long)
      const cols = n > 6 ? 4 : 3
      for (let i = 0; i < n; i++) {
        const [row, col] = [Math.floor(i / cols), i % cols]
        person({
          back: at - long / 2 + row * 0.5,
          side: (col - (cols - 1) / 2) * 0.3 * scale + (row % 2 !== 0 ? 0.07 : -0.03),
          ink: shirt(k + (i % 2)),
          does: wave && i % 2 !== 0 ? 'wave' : 'stand',
          item: id,
          pace: wave && i % 2 !== 0 ? 0.3 : 1,
        })
      }
    }
    const withFlags = (n: number, k: number) => {
      const { at, id } = next('flags', 1.6)
      for (let i = 0; i < n; i++) {
        const s: Spec = {
          back: at - 0.7 + Math.floor(i / 4) * 0.55,
          side: ((i % 4) - 1.5) * 0.32 * scale,
          ink: shirt(k + i),
          does: 'stand',
          walk: 'walk',
          item: id,
          role: 'flag',
        }
        specs.push(s)
        flags.push(s)
      }
    }
    const dancers = (n: number, k: number) => {
      const { at, id } = next('dancers', 1.4)
      for (let i = 0; i < n; i++) {
        const [row, col] = [Math.floor(i / 3), i % 3]
        const hue = SHIRTS[(k + i) % SHIRTS.length]!
        person({
          back: at - 0.5 + row * 0.6,
          side: (col - 1) * 0.36 * scale,
          cast: SKIRTS[(i + k) % SKIRTS.length]!,
          ink: { top: hue, legs: hue, shoes: '#f2f0e8' },
          does: i % 2 !== 0 ? 'cheer' : 'wave',
          walk: 'brisk',
          role: 'dance',
          item: id,
          pace: 0.25,
        })
      }
    }
    // The banner, carried by two.
    {
      const { at, id } = next('banner', 0.5, 0.7)
      for (const s of [1, -1]) {
        person({ back: at, side: s * W * 0.9, ink: { top: '#f2f0e8', legs: '#2b3a55' }, role: 'banner', item: id })
      }
    }
    // The band: a drum major, and five rows of four.
    const { at: bandAt, id: bandId } = next('band', 3.2, 0.9)
    person({
      back: bandAt - 1.55,
      side: 0,
      cast: byTag('suit he')[0]!,
      ink: { over: '#f2f0e8', legs: '#f2f0e8', top: '#f2f0e8', shoes: '#18181c' },
      tall: 1.06,
      role: 'major',
      item: bandId,
    })
    ;['TTTT', 'UTTU', 'SSSS', 'TBBT', 'UTTU'].forEach((row, ri) =>
      row.split('').forEach((k, ci) => {
        const lady = (ri + ci) % 3 === 1
        person({
          back: bandAt - 0.95 + ri * 0.54,
          side: (ci - 1.5) * 0.3 * scale,
          cast: byTag(lady ? 'suit she' : 'suit he')[0]!,
          tall: 0.96 + ((ri * 5 + ci * 3) % 7) * 0.016,
          ink: { over: '#8c1d2c', legs: '#f1eee6', top: '#f1eee6', shoes: '#18181c' },
          role: `band-${k}`,
          item: bandId,
        })
      }),
    )
    walkers(8, 0, 1.6)
    const balloonAt: Array<{ at: number; id: number }> = []
    const floatAt: Array<{ at: number; id: number }> = []
    // On a short street the parade is shorter too.
    const room = L * 1.6 + 12
    const plan: Array<() => void> = [
      () => balloonAt.push(next('balloon', 5.2, 0.5)),
      () => dancers(6, 1),
      () => balloonAt.push(next('balloon', 5.2, 0.5)),
      () => floatAt.push(next('float', 3.3, 0.6)),
      () => balloonAt.push(next('balloon', 5.6, 0.5)),
      () => withFlags(8, 2),
      () => balloonAt.push(next('balloon', 5.2, 0.5)),
      () => floatAt.push(next('float', 3.3, 0.6)),
      () => balloonAt.push(next('balloon', 5.4, 0.5)),
      () => dancers(6, 3),
      () => balloonAt.push(next('balloon', 4.8, 0.5)),
      () => walkers(7, 4, 1.4, true),
    ]
    for (const f of plan) {
      if (c > room && balloonAt.length >= 3) {
        break
      }
      f()
    }
    const total = c
    yield

    // ------------------------------------------------------------ the balloons
    const balloons: Array<Balloon> = []
    const mat = skin(h)
    const ropes = h.many(M.rope(), 240)
    ropes.instanceMatrix.setUsage(DynamicDrawUsage)
    ropes.count = 0
    group.add(ropes)
    const HOVER = [3.1, 3.6, 2.9, 3.8, 3.3, 3.9]
    for (let i = 0; i < balloonAt.length; i++) {
      const shape = M.BALLOONS[i]!()
      yield
      const joined = shape()
      yield
      const fl = joined()
      yield
      const mesh = new Mesh(fl.geo, mat)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      mesh.scale.setScalar(0)
      group.add(mesh)
      const b: Balloon = {
        mesh,
        fl,
        back: balloonAt[i]!.at,
        hover: HOVER[i]!,
        ph: i * 1.9,
        ties: [],
        rel: 0,
        name: M.BALLOON_NAMES[i]!,
        pos: new Vector3(),
        vel: new Vector3(),
        q: new Quaternion(),
        at: new Vector3(),
      }
      balloons.push(b)
      fl.tie.slice(0, 8 + (i % 3 === 1 ? 2 : 0)).forEach((t, k) => {
        const s: Spec = {
          back: b.back - t[0] * 0.9,
          side: (t[1] > 0 ? 1 : -1) * (W * 0.96 + (k % 2) * 0.04),
          ink: shirt(i + k),
          does: 'stand',
          walk: 'walk',
          item: balloonAt[i]!.id,
          role: 'handler',
        }
        specs.push(s)
        b.ties.push({ slot: s, at: t })
      })
    }
    yield

    // ------------------------------------------------------------ floats and banner
    const queenBoard = cloth(
      h,
      board(['MISS CLEARANCE 0.2'], 1024, 160, '#f7c8d8', '#7a1d3d', '#c2185b', '700 #px Georgia, serif'),
      false,
    )
    yield
    const cakeBoard = cloth(
      h,
      board(['TOLERANCE CAKE', '+0.05 / -0.00'], 1024, 200, '#fff3d6', '#b3262e', '#e2b13c', '700 #px Georgia, serif'),
      false,
    )
    yield
    const flagBoard = cloth(
      h,
      board(['TOLERANCE DAY'], 1536, 256, '#f6f1e4', '#1c3f8f', '#c8302a', '800 #px Georgia, serif'),
      true,
    )
    const models: Array<ReturnType<typeof M.cakeFloat>> = []
    for (let k = 0; k < floatAt.length; k++) {
      yield
      models.push(k % 2 === 1 ? M.cakeFloat() : M.queenFloat())
    }
    yield
    const trucks: Array<Truck> = floatAt.map((f, k) => {
      const cake = k % 2 === 1
      const model = models[k]!
      const mesh = h.thing(model.geo)
      mesh.scale.setScalar(0)
      group.add(mesh)
      for (const s of [1, -1]) {
        const g = new PlaneGeometry(1.2, cake ? 0.24 : 0.19)
        g.rotateX(Math.PI / 2)
        if (s > 0) {
          g.rotateZ(Math.PI)
        }
        const b = new Mesh(g, cake ? cakeBoard : queenBoard)
        b.position.set(-0.2 - model.long * 0.35 + 0.65, s * (model.wide / 2 + 0.012), model.deck + 0.2)
        mesh.add(b)
      }
      let queen: Spec | null = null
      if (!cake) {
        const s: Spec = {
          back: f.at,
          side: 0,
          does: 'wave',
          cast: GOWN >= 0 ? GOWN : undefined,
          ink: { top: '#ffffff', legs: '#ffffff', hat: '#ffffff', shoes: '#ffffff', skin: '#e8b890', hair: '#6b3b1c' },
          role: 'queen',
          item: f.id,
        }
        specs.push(s)
        queen = s
      } else {
        for (const s of [1, -1]) {
          specs.push({
            back: f.at - 0.5,
            side: s * W * 0.98,
            does: 'stand',
            walk: 'walk',
            ink: { top: '#ffffff', legs: '#2b3a55' },
            role: 'walk',
            item: f.id,
          })
        }
      }
      return { mesh, back: f.at, model, g: 0, fire: 3 + k * 2.5, cake, queen }
    })
    const bannerGeo = new PlaneGeometry(W * 1.8, 0.34, 24, 4)
    bannerGeo.rotateX(Math.PI / 2).rotateZ(Math.PI / 2)
    const banner = new Mesh(bannerGeo, flagBoard)
    banner.scale.setScalar(0)
    group.add(banner)
    yield

    // ------------------------------------------------------------ the people
    const { list: entries, home } = town.march(
      specs.map((q) => ({
        x: 0,
        y: 0,
        z: 0,
        h: 0,
        does: q.does,
        who: q.who,
        cast: q.cast,
        ink: q.ink,
        tall: q.tall ?? 0.95 + 0.1 * rng.next(),
      })),
    )
    const slots: Array<Slot> = specs.map((q, i) => {
      const s = Object.assign(q, { e: must(entries[i], 'entry'), fix: rng.next() })
      s.e.walk = q.walk
      s.e.v = 0
      s.e.step = 0
      s.e.who.grown = 0
      return s
    })
    // The same objects as `flags`, now that they are somebody.
    const flagSlots = flags.filter(isSlot)
    yield

    // ------------------------------------------------------------ what they carry
    const band = slots.filter((s) => s.role.startsWith('band-'))
    const by = (k: string) => band.filter((s) => s.role === `band-${k}`)
    const [trumpets, tubas, snares, basses] = [by('T'), by('U'), by('S'), by('B')]
    const major = must(slots.find((s) => s.role === 'major'))
    const carriers = slots.filter((s) => s.role === 'banner')
    const mk = (geo: ReturnType<typeof M.trumpet>, n: number, color: string | ((i: number) => string)) => {
      const m = h.many(geo, Math.max(1, n))
      m.instanceMatrix.setUsage(DynamicDrawUsage)
      for (let i = 0; i < Math.max(1, n); i++) {
        m.setColorAt(i, c_.set(typeof color === 'string' ? color : color(i)))
      }
      m.count = n
      group.add(m)
      return m
    }
    const shako = mk(M.shako(1), band.length, '#8c1d2c')
    yield
    const tuba = mk(M.tuba(), tubas.length, '#ffffff')
    yield
    const trumpet = mk(M.trumpet(), trumpets.length, '#ffffff')
    yield
    const props = {
      shako,
      tall: mk(M.shako(1.4), 1, '#f2f0e8'),
      trumpet,
      tuba,
      snare: mk(M.snare(), snares.length, '#ffffff'),
      bass: mk(M.bass(), basses.length, '#ffffff'),
      mace: mk(M.mace(), 1, '#ffffff'),
      flag: mk(M.flag(), flags.length, (i) => ['#d9372f', '#f2b630', '#2f8fd9', '#3fae5a'][i % 4]!),
      pole: mk(M.bannerPole(), 2, '#ffffff'),
    }
    yield

    // ------------------------------------------------------------ the pavements
    // It stands formed up along the street and walks the rest of it; the camera waits ahead of the head and looks back along it.
    const head0 = Math.max(8, Math.min(L - 24, total - 6, L - 6))
    const mid = Math.min(Math.max(head0 - 8, 8), L - 5)
    const half = Math.min(14, L * 0.3)
    const wp = track.at(mid, p_)
    const centre = new Vector3(wp.x, wp.y, wp.z)
    const spots: Array<{ x: number; y: number; z: number; s: number; d: number }> = []
    const net = h.w.sim.net
    let w = 0
    for (const walk of net.walks) {
      if (walk.link.kind !== 'pavement' && walk.link.kind !== 'path') {
        continue
      }
      if (++w % 12 === 0) {
        yield
      }
      for (let s = 0; s <= walk.t.length; s += 0.3) {
        walk.t.at(s, p_)
        if (Math.hypot(p_.x - centre.x, p_.y - centre.y) > half + 3) {
          continue
        }
        const q = track.nearest(p_.x, p_.y)
        if (q.d < W * 1.02 || q.d > W + 1.5 || Math.abs(q.s - mid) > half) {
          continue
        }
        spots.push({ x: p_.x, y: p_.y, z: p_.z, s: q.s, d: q.d })
      }
    }
    if (spots.length < 24) {
      for (let s = mid - half; s <= mid + half; s += 0.34) {
        for (const side of [1, -1]) {
          track.at(s, p_)
          spots.push({ x: p_.x - p_.dy * side * (W + 0.3), y: p_.y + p_.dx * side * (W + 0.3), z: p_.z, s, d: W + 0.3 })
        }
      }
    }
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1))
      ;[spots[i], spots[j]] = [spots[j]!, spots[i]!]
    }
    const want = 70 + Math.floor(rng.next() * 20)
    const taken: typeof spots = []
    for (const q of spots) {
      if (taken.length >= want) {
        break
      }
      if (taken.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < 0.3)) {
        continue
      }
      taken.push(q)
    }
    yield
    const fansAt = taken.map((q) => {
      track.at(q.s, p_)
      return { ...q, h: Math.atan2(p_.y - q.y, p_.x - q.x), s: q.s }
    })
    const { list: fanList, home: sendFans } = town.march(
      fansAt.map((q, i) => ({
        x: q.x,
        y: q.y,
        z: q.z,
        h: q.h,
        does: 'stand' as Move,
        who: rng.next() < 0.14 ? (i % 2 !== 0 ? 'kid he' : 'kid she') : undefined,
        tall: 0.94 + 0.1 * rng.next(),
      })),
    )
    const fans = fanList.map((e, i) => {
      e.who.grown = 0
      const on = 0.8 + rng.next() * 11
      const off = rng.next() * 9
      const fix = rng.next()
      const cheer: Move = rng.next() < 0.55 ? 'cheer' : 'wave'
      const spare: Move = rng.next() < 0.12 ? 'talk' : 'stand'
      return { e, s: fansAt[i]!.s, on, off, fix, cheer, spare }
    })

    // ------------------------------------------------------------ windows that throw things
    const windows: Array<{ x: number; y: number; z: number; dx: number; dy: number; s: number; wait: number }> = []
    for (const sp of h.top.spots) {
      if (sp.kind === 'cliff' || sp.bracket || sp.h < 1.1 || windows.length >= 18) {
        continue
      }
      if (Math.hypot(sp.x - centre.x, sp.y - centre.y) > L) {
        continue
      }
      const q = track.nearest(sp.x, sp.y)
      if (q.d > sp.r + 2.2 || q.d < sp.r) {
        continue
      }
      track.at(q.s, p_)
      const [dx, dy] = [p_.x - sp.x, p_.y - sp.y]
      const l = or(Math.hypot(dx, dy), 1)
      windows.push({
        x: sp.x + (dx / l) * sp.r * 0.95,
        y: sp.y + (dy / l) * sp.r * 0.95,
        z: sp.z + Math.min(sp.h, 4) * (0.45 + 0.4 * rng.next()),
        dx: dx / l,
        dy: dy / l,
        s: q.s,
        wait: rng.next() * 2,
      })
    }
    yield
    for (const o of [balloons[0]?.mesh, banner, trucks[0]?.mesh]) {
      if (o) {
        yield* h.ready(o)
      }
    }

    // ------------------------------------------------------------ going
    const guests = Array.from({ length: Math.ceil((total + 3) / 0.9) + 2 }, () => ({
      x: 0,
      y: 0,
      z: 0,
      h: 0,
      v: SPEED,
      len: 1.2,
      wid: 1.6,
    }))
    cars.crowds = guests
    const road = closeStreet(h, track)
    let t = 0
    let head = head0
    let leaving = -1
    let said = false
    h.say('Parade on the longest street. Tolerance Day: everybody within plus or minus 0.2 is welcome')

    /** Where the street is at `s` and which way it runs. */
    const at = (s: number) => track.at(s, p_)
    const put = (sl: Slot, s: number, v: number, wander = 0.02) => {
      const e = sl.e
      const k = Math.min(
        smooth(0, 1.2, t - LEAD - sl.item * 0.35 - sl.fix * 0.5),
        smooth(0, 1.6, s),
        1 - smooth(L - 1.6, L, s),
      )
      e.who.grown = k
      if (k <= 0.002) {
        e.v = 0
        return false
      }
      at(s)
      const side = sl.side + wander * Math.sin(t * 0.7 + sl.fix * 20)
      e.x = p_.x - p_.dy * side
      e.y = p_.y + p_.dx * side
      e.z = p_.z
      e.h = Math.atan2(p_.dy, p_.dx)
      e.step = s
      e.v = v * (sl.pace ?? 1)
      return true
    }
    const bone = (m: InstancedMesh, i: number, sl: Slot, b: number, ox = 0, oy = 0, oz = 0, tilt = 0) => {
      const { e } = sl
      if (e.who.grown < 0.01) {
        m.setMatrixAt(i, ZERO)
        return
      }
      Crowd.bone(e.who, b, e.x, e.y, e.z, e.h, m_)
      n_.makeTranslation(ox, oy, oz)
      if (tilt !== 0) {
        n_.multiply(t_.makeRotationY(tilt))
      }
      m.setMatrixAt(i, m_.multiply(n_))
    }
    const moveBy = (m: InstancedMesh) => {
      m.instanceMatrix.needsUpdate = true
    }
    const burst = (x: number, y: number, z: number, n: number, up: number, wide: number, vx = 0, vy = 0) => {
      for (let i = 0; i < 3; i++) {
        h.motes.burst('confetti', x, y, z, n / 3, {
          v: [vx, vy, up],
          tint: CONFETTI[Math.floor(Math.random() * CONFETTI.length)]!,
          wide,
        })
      }
      h.motes.burst('streamer', x, y, z, n / 8, {
        v: [vx, vy, up],
        tint: CONFETTI[Math.floor(Math.random() * CONFETTI.length)]!,
        wide,
      })
    }
    // The camera goes along over the lower side of the street, half before it, and lets it come by slowly from the first to the last.
    let high = 0
    for (const sp of h.top.spots) {
      const q = track.nearest(sp.x, sp.y)
      if (q.d > 12 || sp.kind === 'cliff') {
        continue
      }
      at(q.s)
      high += Math.sign(p_.dx * (sp.y - p_.y) - p_.dy * (sp.x - p_.x)) * sp.r * Math.max(0, sp.h - 2) ** 2
    }
    const turn = high > 0 ? -0.95 : 0.95
    const spot = { p: new Vector3(), dir: new Vector3() }
    let seenFor = 0
    const along = () => {
      if (head - total > L - 4) {
        return null
      }
      const back = 5 + Math.max(0, total - 10) * 0.5 * (1 - Math.cos(Math.min(Math.PI, seenFor * 0.02)))
      const q = at(Math.max(4, Math.min(L - 6, head - back)))
      spot.p.set(q.x, q.y, q.z + 3.7)
      spot.dir
        .set(-q.dx, -q.dy, 0)
        .normalize()
        .applyAxisAngle(new Vector3(0, 0, 1), turn)
      return spot
    }
    return {
      see: { target: must(along()).p.clone(), distance: 12, along },
      update(dt, _time, eye) {
        t += dt
        if (head > 9) {
          seenFor += dt
        }
        const moving = dt > 0
        if (moving && t > LEAD) {
          head += SPEED * dt
        }
        if (t > 0.2) {
          road.shut()
        }
        if (moving && t > LEAD - 3 && Math.floor(t * 0.5) !== Math.floor((t - dt) * 0.5)) {
          road.clear(eye, 25)
        }
        // ---- people in the parade
        for (const sl of slots) {
          if (sl.role === 'queen') {
            continue
          }
          put(
            sl,
            head - sl.back,
            sl.role === 'major' ||
              sl.role.startsWith('band') ||
              sl.role === 'walk' ||
              sl.role === 'flag' ||
              sl.role === 'handler' ||
              sl.role === 'banner' ||
              sl.role === 'dance'
              ? 0.43
              : 0,
          )
        }
        // ---- the band
        let [nt, nu, ns, nb] = [0, 0, 0, 0]
        band.forEach((sl, i) => {
          bone(props.shako, i, sl, BONE.HEAD, 0, 0, 1.69)
          if (sl.role === 'band-T') {
            bone(props.trumpet, nt++, sl, BONE.HEAD, 0.1, 0, 1.56, -0.12)
          } else if (sl.role === 'band-U') {
            bone(props.tuba, nu++, sl, BONE.CHEST)
          } else if (sl.role === 'band-S') {
            bone(props.snare, ns++, sl, BONE.CHEST, 0.3, 0, 0.98, -0.18)
          } else {
            bone(props.bass, nb++, sl, BONE.CHEST, 0.36, 0, 1.08)
          }
        })
        bone(props.tall, 0, major, BONE.HEAD, 0, 0, 1.69)
        bone(props.mace, 0, major, BONE.CHEST, 0.3, -0.3, 0.35)
        flagSlots.forEach((sl, i) => {
          bone(props.flag, i, sl, BONE.CHEST, 0.12, -0.3, 0.85)
        })
        for (const m of Object.values(props)) {
          moveBy(m)
        }
        // ---- the banner
        const bs = head - carriers[0]!.back
        const bk = carriers[0]!.e.who.grown
        if (bk > 0.01 && bs > 0 && bs < L) {
          at(bs)
          banner.position.set(p_.x, p_.y, p_.z + 0.27)
          banner.rotation.z = Math.atan2(p_.dy, p_.dx)
          banner.scale.setScalar(bk)
          carriers.forEach((sl, i) => {
            m_.makeRotationZ(sl.e.h)
              .setPosition(sl.e.x + p_.dx * 0.045, sl.e.y + p_.dy * 0.045, sl.e.z)
              .multiply(n_.makeScale(0.2 * bk, 0.2 * bk, 0.26 * bk))
            props.pole.setMatrixAt(i, m_)
          })
        } else {
          banner.scale.setScalar(0)
          for (let i = 0; i < 2; i++) {
            props.pole.setMatrixAt(i, ZERO)
          }
        }
        // ---- floats
        for (const f of trucks) {
          const s = head - f.back
          const k = Math.min(smooth(0, 2, s), 1 - smooth(L - 2, L, s), smooth(0, 1.4, t - LEAD - 1))
          f.g = k
          if (k < 0.01) {
            f.mesh.scale.setScalar(0)
            if (f.queen && isSlot(f.queen)) {
              f.queen.e.who.grown = 0
            }
            continue
          }
          at(s)
          const hd = Math.atan2(p_.dy, p_.dx)
          f.mesh.position.set(p_.x, p_.y, p_.z)
          f.mesh.rotation.z = hd
          f.mesh.scale.setScalar(k)
          const [c1, s1] = [Math.cos(hd), Math.sin(hd)]
          if (f.queen && isSlot(f.queen)) {
            const [lx, lz] = [f.model.sit[0] * k, f.model.sit[2] * k]
            const e = f.queen.e
            e.x = p_.x + c1 * lx
            e.y = p_.y + s1 * lx
            e.z = p_.z + lz
            e.h = hd + 0.6 * Math.sin(t * 0.3)
            e.who.grown = k
            e.v = 0
            e.step = s
          }
          f.fire -= dt
          if (f.fire < 0 && k > 0.9) {
            f.fire = 6 + Math.random() * 6
            for (const [cx, cy, cz] of f.model.cannon) {
              burst(p_.x + c1 * cx - s1 * cy, p_.y + s1 * cx + c1 * cy, p_.z + cz, 36, 3.2, 0.7, c1 * 0.4, s1 * 0.4)
            }
          }
        }
        // ---- balloons
        let r = 0
        for (const b of balloons) {
          const s = head - b.back
          if (b.rel === 0 && s > L - 0.8) {
            b.rel = 0.001
            b.vel.set(0, 0, 0.5)
            if (!said) {
              said = true
              h.say(`Oh no. ${b.name} let go. Last seen going up, still inside its tolerance`)
            }
          }
          if (b.rel !== 0) {
            if (moving) {
              b.rel += dt
            }
            const k = b.rel
            if (moving) {
              at(Math.min(L, s))
              b.vel.x += (p_.dx * 0.55 - b.vel.x) * Math.min(1, dt * 0.4)
              b.vel.y += (p_.dy * 0.55 - b.vel.y) * Math.min(1, dt * 0.4)
              b.vel.z += (0.9 + k * 0.06 - b.vel.z) * Math.min(1, dt * 0.35)
              b.pos.addScaledVector(b.vel, dt)
            }
            b.mesh.visible = k < 70
            b.mesh.scale.setScalar(1 - smooth(55, 70, k))
          } else {
            const k = Math.min(smooth(0, 2.4, s), smooth(0, 1.2, t - LEAD - 0.6))
            if (k < 0.01) {
              b.mesh.scale.setScalar(0)
              continue
            }
            at(s)
            b.mesh.scale.setScalar(k)
            b.pos.set(
              p_.x - p_.dy * 0.06 * Math.sin(t * 0.3 + b.ph),
              p_.y + p_.dx * 0.06 * Math.sin(t * 0.3 + b.ph),
              p_.z + (b.hover + b.fl.low) * k + 0.1 * Math.sin(t * 0.9 + b.ph) + 0.05 * Math.sin(t * 2.1 + b.ph * 3),
            )
          }
          // Yaw, nod, roll.
          at(Math.min(L, Math.max(0, s)))
          q_.setFromAxisAngle(
            Z,
            Math.atan2(p_.dy, p_.dx) + 0.1 * Math.sin(t * 0.45 + b.ph) + (b.rel !== 0 ? b.rel * 0.02 : 0),
          )
          b.q.setFromAxisAngle(v_.set(0, 1, 0), 0.05 * Math.sin(t * 0.8 + b.ph * 2))
          b.q.premultiply(q_).multiply(r_.setFromAxisAngle(w_.set(1, 0, 0), 0.05 * Math.sin(t * 0.62 + b.ph * 3)))
          b.mesh.position.copy(b.pos)
          b.mesh.quaternion.copy(b.q)
          // Ropes from every hand to the underside.
          if (b.rel === 0) {
            const k = b.mesh.scale.x
            for (const { slot, at: tie } of b.ties) {
              if (!isSlot(slot)) {
                continue
              }
              const e = slot.e
              if (e.who.grown < 0.03 || k < 0.02) {
                continue
              }
              v_.set(tie[0], tie[1], tie[2]).multiplyScalar(k).applyQuaternion(b.q).add(b.pos)
              w_.set(e.x - Math.sin(e.h) * 0.02, e.y + Math.cos(e.h) * 0.02, e.z + e.who.high * 1.45 * e.who.grown)
              // Two pieces with a little slack between them.
              s_.copy(v_).add(w_).multiplyScalar(0.5)
              s_.z -= 0.018 * v_.distanceTo(w_)
              for (const [from, to] of [
                [w_, s_],
                [s_, v_],
              ] as const) {
                u_.copy(to).sub(from)
                const len = u_.length()
                m_.compose(
                  from,
                  r_.setFromUnitVectors(Z, u_.divideScalar(len !== 0 ? len : 1)),
                  o_.set(e.who.grown, e.who.grown, len),
                )
                ropes.setMatrixAt(r++, m_)
              }
            }
          }
        }
        ropes.count = r
        ropes.instanceMatrix.needsUpdate = true
        // ---- cars wait
        let g = 0
        const [s0, s1] = [Math.max(0, head - total - 0.6), Math.min(L, head + 0.6)]
        for (let s = s0; s <= s1 && g < guests.length && t > LEAD - 1; s += 0.9) {
          at(s)
          const o = guests[g++]!
          o.x = p_.x
          o.y = p_.y
          o.z = p_.z
          o.h = Math.atan2(p_.dy, p_.dx)
          o.v = moving ? SPEED : 0
        }
        for (let k = g; k < guests.length; k++) {
          guests[k]!.x = 1e6
        }
        cars.crowds = guests
        // ---- the pavements
        const done = head - total > L + 1
        if (done && leaving < 0) {
          leaving = t
        }
        for (const f of fans) {
          const near = f.s > head - total - 2 && f.s < head + 3
          f.e.does = near ? f.cheer : f.spare
          f.e.who.grown = smooth(0, 0.9, t - f.on) * (leaving < 0 ? 1 : 1 - smooth(0, 0.9, t - leaving - f.off))
        }
        // ---- confetti from the windows
        for (const win of windows) {
          if (win.s < head - total - 1 || win.s > head + 2 || !moving) {
            continue
          }
          win.wait -= dt
          if (win.wait > 0) {
            continue
          }
          win.wait = 0.5 + Math.random() * 1.4
          h.motes.burst('confetti', win.x, win.y, win.z, 6, {
            v: [win.dx * 0.9, win.dy * 0.9, 0.7],
            tint: CONFETTI[Math.floor(Math.random() * CONFETTI.length)]!,
            wide: 0.6,
          })
          if (Math.random() < 0.3) {
            h.motes.burst('streamer', win.x, win.y, win.z, 1, {
              v: [win.dx * 1.2, win.dy * 1.2, 0.9],
              tint: CONFETTI[Math.floor(Math.random() * CONFETTI.length)]!,
              wide: 0.5,
            })
          }
        }
        return leaving < 0 || t - leaving < 11 || balloons.some((b) => b.rel > 0 && b.rel < 70)
      },
      pick: (ray, wall) => {
        for (const b of balloons) {
          const hit =
            b.mesh.scale.x > 0.5
              ? near(ray, wall, b.mesh.position, b.fl.length * 0.5, {
                  icon: 'balloon',
                  tone: 'rose',
                  title: b.name,
                  sub: 'Parade balloon, helium',
                  text: 'Inflated to within tolerance. The handlers are not.',
                })
              : null
          if (hit) {
            return hit
          }
        }
        return null
      },
      end: () => {
        home()
        sendFans()
        cars.crowds = []
        road.open()
        for (const o of [mat, queenBoard, cakeBoard, flagBoard]) {
          o.dispose()
          o.map?.dispose()
        }
      },
    }
  },
}
