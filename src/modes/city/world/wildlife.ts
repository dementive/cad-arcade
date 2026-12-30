/*
 * Animals. Who they are is in biomes/animals/kinds, where they live in homes.ts, what they do in mind.ts and how they move in hide.ts.
 * Here they are put on the part, drawn, and introduced to whoever clicks on them.
 */
import { must } from '../../../core/must'
import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three'
import { BIOMES, type BiomeMap } from '../biomes/biome'
import { Cast, type Frame, frame, still } from '../biomes/animals/cast'
import { hide } from '../biomes/animals/hide'
import { settle } from '../biomes/animals/homes'
import type { Act, Kind } from '../biomes/animals/kind'
import { GOOSE } from '../biomes/animals/kinds'
import { type Around, type Being, type Felt, Herd } from '../biomes/animals/mind'
import type { Terrain } from '../biomes/animals/terrain'
import type { Level } from '../plan/build'
import type { Rng } from '../streets/grid'
import { paint } from '../render/kit'
import type { Uniforms } from '../render/shaders'
import type { Land } from '../ground/land'
import type { Actor } from './life'
import { inSight } from './sight'
import type { Steps } from '../plan/pace'
import type { Card } from '../ui/words'

/** Every corner of a shape turns about one point. */
export const hinged = (g: BufferGeometry, a = 0, b = 0) => {
  const n = g.getAttribute('position').count
  const h = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    h.set([a, b], i * 2)
  }
  g.setAttribute('aHinge', new BufferAttribute(h, 2))
  return g
}
export const lump = (
  x: number,
  y: number,
  z: number,
  l: number,
  w: number,
  h: number,
  color: string,
  code = 0,
  lean = 0,
  detail = 1,
) => paint(new IcosahedronGeometry(0.5, detail).scale(l, w, h).rotateY(-lean).translate(x, y, z), color, code)
export { bar } from '../render/models'

/** Shapes made once for the whole part. */
export type Frames = Map<string, Frame>
/** From here on nobody could tell an animal from a speck of dust, and up to here every hair counts. In parts of the distance. */
const [GONE, CLOSE] = [0.0014, 0.02]
const share = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const DOING: Partial<Record<Act, string>> = {
  stand: 'Standing around',
  look: 'Looking',
  eat: 'Having lunch',
  drink: 'Drinking',
  sit: 'Sitting',
  lie: 'Lying down',
  sleep: 'Asleep',
  tall: 'Keeping watch',
  climb: 'Up a tree',
  wallow: 'Taking a bath',
  rummage: 'In the trash',
  wash: 'Cleaning up',
  call: 'Telling everybody',
  play: 'Playing',
  hunt: 'Hunting',
}

export class Wildlife implements Actor {
  group = new Group()
  /** Where the camera is: come too close and the shy ones are off. */
  eye = new Vector3(1e6, 0, 0)
  /** Somebody splashed: where, for whoever draws water. */
  onSplash: (x: number, y: number, z: number, big: number) => void = () => {}
  onFeathers: (x: number, y: number, z: number) => void = () => {}
  /** Boats and swimmers, to keep clear of. */
  boats: Around['boats'] = []
  /** Everybody who is out on foot. */
  people: Around['people'] = []
  /** The weather at a place, each from 0 to 1. Until somebody knows better, it is the same everywhere. */
  felt: (x: number, y: number, z: number) => Felt
  /** The water at a place, and how much of it is ice. */
  iced: (x: number, y: number, z: number) => { ice: number } | undefined = () => undefined
  /** The traffic of the town, for the sheep to stand in its way. */
  cars: Around['cars']
  private readonly cast: Cast
  private readonly around: Around
  /** What each group feels, asked for a few times a second: the weather is not the same everywhere. */
  private readonly air: Array<{ felt: Felt; next: number }>
  readonly herds: Array<Herd>
  readonly frames: Frames
  private constructor(herds: Array<Herd>, frames: Frames, u: Uniforms, top: (x: number, y: number) => number) {
    this.herds = herds
    this.frames = frames
    const count = new Map<string, number>()
    for (const h of herds) {
      const one = h.f.first ? 1 : 0
      count.set(h.kind.id, (count.get(h.kind.id) ?? 0) + h.all.length - one)
      if (one !== 0) {
        count.set(`${h.kind.id}!`, (count.get(`${h.kind.id}!`) ?? 0) + 1)
      }
    }
    this.cast = new Cast(new Map([...count.keys()].map((id) => [id, must(frames.get(id))])), hide(u), (id) =>
      must(count.get(id)),
    )
    this.group = this.cast.group
    this.felt = () => ({ rain: u.uWet.value, snow: u.uSnow.value, storm: 0, heat: 0 })
    this.air = herds.map((_, i) => ({ felt: { rain: 0, snow: 0, storm: 0, heat: 0 }, next: i * 0.03 }))
    this.around = {
      time: 0,
      night: 0,
      felt: { rain: 0, snow: 0, storm: 0, heat: 0 },
      eye: this.eye,
      people: [],
      boats: [],
      top,
      splash: (...q) => this.onSplash(...q),
      feathers: (...q) => this.onFeathers(...q),
    }
  }
  /** Finds everybody a home. `others`: the sides of the part that have theirs already. */
  static *settle(
    l: Level,
    t: Terrain,
    u: Uniforms,
    rng: Rng,
    top: (x: number, y: number) => number,
    others: ReadonlyArray<Wildlife>,
  ): Steps<Wildlife> {
    const frames: Frames = others[0]?.frames ?? new Map()
    const had = new Map<string, number>()
    for (const w of others) {
      for (const h of w.herds) {
        had.set(h.kind.id, (had.get(h.kind.id) ?? 0) + 1)
      }
    }
    const frameOf = (k: Kind) => {
      let f = frames.get(k.id)
      if (!f) {
        frames.set(k.id, (f = frame(k)))
        if (f.first) {
          frames.set(`${k.id}!`, f.first)
        }
      }
      return f
    }
    const map: BiomeMap = only !== null ? { zones: [], at: () => only, mix: () => [only, only, 0] } : l.biomes
    const herds: Array<Herd> = []
    for (const nest of yield* settle(
      t,
      map,
      rng,
      top,
      had,
      frameOf,
      only !== null ? () => 99 : l.biomes.inland,
      only !== null ? undefined : l.biomes.zoneAt,
      others.length !== 0 ? undefined : l.biomes.zones[l.biomes.cave],
    )) {
      herds.push(new Herd(nest, frameOf(nest.kind), rng))
      yield
    }
    for (const h of herds) {
      if (h.kind.den !== undefined) {
        const den = herds.find(
          (q) => q.kind.how === 'still' && q.nest.yard === h.nest.yard && q.nest.yard !== undefined,
        )
        if (den) {
          h.nest.den = den
        }
      }
    }
    for (const h of herds) {
      if (h.kind.id === 'coyote') {
        const after = herds.find((q) => q.kind.id === 'tumbleweed' && q.nest.yard === h.nest.yard)
        if (after) {
          h.nest.after = after
        }
      }
    }
    // Whoever comes with somebody: its bird, its dog.
    for (const h of herds) {
      if (h.kind.pal) {
        const pal = herds.find((q) => q.kind.id === h.kind.pal && q.nest.yard === h.nest.yard && q.all.length !== 0)
        if (pal) {
          h.nest.pal = pal
          pal.nest.after = h
        }
      }
    }
    const all = herds.filter((h) => h.all.length !== 0)
    return new Wildlife(all, frames, u, top)
  }
  /** Whoever stands in the shallows: boats keep away. */
  get waders() {
    return this.herds.filter((h) => h.kind.wades).flatMap((h) => h.all.map((b) => ({ x: b.x, y: b.y, z: b.z })))
  }
  /** Whoever leaves a wake. */
  get swimmers(): Array<Being> {
    return this.herds.filter((h) => h.swims).flatMap((h) => h.all)
  }
  /** The farm's, for visitors from far away. They are not particular about what a cow is. */
  get cows(): Array<Being> {
    return this.herds.filter((h) => h.nest.farm).flatMap((h) => h.all)
  }

  update(dt: number, time: number, night: number) {
    dt = Math.min(dt, 0.05)
    const { around, eye, cast } = this
    around.time = time
    around.night = night
    around.people = this.people
    around.boats = this.boats
    if (this.cars) {
      around.cars = this.cars
    }
    cast.begin()
    for (const [i, h] of this.herds.entries()) {
      const { long } = h.f
      const d = Math.hypot(h.x - eye.x, h.y - eye.y, h.z - eye.z) - h.r
      let seen = false
      if (d < long / GONE) {
        for (const b of h.all) {
          if (inSight(b.x, b.y, b.z)) {
            seen = true
            break
          }
        }
      }
      // Life goes on where nobody looks, only in larger steps.
      h.late += dt
      if (!seen && h.late < 0.3 + (i % 7) * 0.02) {
        continue
      }
      const air = this.air[i]!
      if (time > air.next) {
        Object.assign(air.felt, this.felt(h.x, h.y, h.z))
        air.next = time + 0.5
        this.freeze(h)
      }
      around.felt = air.felt
      h.live(h.late, around)
      h.late = 0
      if (!seen) {
        continue
      }
      for (const b of h.all) {
        if (b.held < 50 && b.under < 0.98 && inSight(b.x, b.y, b.z)) {
          // How large it is in the picture says how much of it is drawn hair by hair, and at last how much of it is there.
          const large = (long * b.size) / h.f.size / Math.max(0.1, Math.hypot(b.x - eye.x, b.y - eye.y, b.z - eye.z))
          h.draw(cast, b, share(CLOSE * 0.76, CLOSE * 1.3, large), time, share(GONE, GONE * 1.6, large))
        }
      }
    }
    cast.end()
  }

  /** Swimmers know how much ice there is round them, and whoever wades stands higher the thicker it is. */
  private freeze(h: Herd) {
    const { yard } = h.nest
    if (!h.swims && !h.kind.wades) {
      return
    }
    h.iced = this.iced(h.x, h.y, h.nest.z)?.ice ?? 0
    if (h.kind.wades && yard) {
      h.deep ??= yard.wades
      yard.wades = Math.max(1e-6, h.deep * (1 - Math.min(1, h.iced * 1.25)))
    }
  }

  /** What there is to say about one of them. */
  card(b: Being, h: Herd): Card {
    const { icon, name, sub, lines } = h.kind.card
    const line = lines[Math.floor((b.seed * 7 + performance.now() / 9000) % lines.length)]!
    return {
      icon,
      title: b.of ? `${name}, junior` : name,
      sub,
      text: line,
      follow: true,
      live: () =>
        b.held !== 0
          ? 'Going up'
          : b.air
            ? 'In the air'
            : b.way
              ? b.way.run
                ? 'In a hurry'
                : h.swims
                  ? 'Swimming'
                  : 'On the move'
              : (DOING[b.act] ?? 'Busy'),
    }
  }
  /** What a camera wants to know to go along. */
  follow(b: Being, h: Herd) {
    const [p, dir] = [new Vector3(), new Vector3(Math.cos(b.a), Math.sin(b.a), 0)]
    return {
      distance: Math.min(7, Math.max(1.7, h.f.long * 5.5)),
      position: () => {
        h.trust()
        dir.lerp(v_.set(Math.cos(b.a), Math.sin(b.a), 0), 0.04).normalize()
        return { p: p.set(b.x, b.y, b.z + (h.f.tall * b.size) / h.f.size / 2), dir }
      },
    }
  }
}
/** `?animals=tundra`: everywhere is tundra, to try its animals out. */
const asked = new URLSearchParams(typeof location === 'undefined' ? '' : location.search).get('animals')
const only = BIOMES.find((b) => b === asked) ?? null
const v_ = new Vector3()
const m_ = new Matrix4()

/** Geese on their way somewhere, right across the sky, in good order. */
export class Birds implements Actor {
  group: Group
  private readonly cast: Cast
  private readonly f: Frame
  private readonly from: number
  private readonly a: number
  private readonly z: number
  private readonly span: number
  private readonly middle: Vector3
  constructor(middle: Vector3, size: Vector3, u: Uniforms, rng: Rng, top: (x: number, y: number) => number) {
    this.middle = middle
    this.f = frame(GOOSE)
    this.cast = new Cast(new Map([['goose', this.f]]), hide(u), () => 11)
    this.group = this.cast.group
    let high = -Infinity
    const r = Math.min(60, Math.max(size.x, size.y) / 2)
    for (let i = -r; i <= r; i += 1.5) {
      for (let j = -r; j <= r; j += 1.5) {
        high = Math.max(high, top(middle.x + i, middle.y + j))
      }
    }
    this.z = high + 8
    this.span = Math.max(size.x, size.y) * 0.5 + 130
    this.from = rng.range(0, 60)
    this.a = rng.range(-0.5, 0.5)
  }
  update(_dt: number, time: number, night: number) {
    const { cast, f, span, a, middle } = this
    // There one time, back the next, and in between the sky is empty for a while.
    const long = (span * 2) / 3.2
    const t = (this.from + time) % (long * 2.6)
    const lap = Math.floor((this.from + time) / (long * 2.6))
    cast.begin()
    if (t < long && night < 0.7) {
      const h = a + lap * 2.4
      const [c, s, on] = [Math.cos(h), Math.sin(h), t * 3.2 - span]
      for (let b = 0; b < 11; b++) {
        const [row, side] = [Math.ceil(b / 2), b % 2 !== 0 ? 1 : -1]
        const [lag, off] = [
          on - row * 0.95 - Math.sin(time * 0.6 + b) * 0.12,
          row * side * 0.72 + Math.sin(time * 0.43 + b * 2) * 0.1,
        ]
        const [x, y, z] = [
          middle.x + lag * c - off * s,
          middle.y + lag * s + off * c,
          this.z + Math.sin(time * 0.5 + b * 0.7) * 0.25,
        ]
        if (!inSight(x, y, z)) {
          continue
        }
        const beat = 0.42 + 0.14 * Math.sin(time * 0.3 + b)
        cast.put(f, 0, x, y, h, z, z, 1.5, WHITE_, [time * 1.25 + b * 0.17, 0, 0, 0], {
          ...STILL,
          wave: beat,
          tuck: 0.9,
        })
      }
    }
    cast.end()
  }
}
const WHITE_ = [1, 1, 1]
const STILL = still()

// ---------------------------------------------------------------- hot water

/** Water thrown up on the hour, or every forty seconds: a column of drops and steam, all on the GPU. */
export const geysers = (land: Land, u: Uniforms) => {
  const each = 150
  const n = land.geysers.length * each
  const [a, b] = [new Float32Array(n * 4), new Float32Array(n * 4)]
  land.geysers.forEach((q, k) => {
    for (let i = 0; i < each; i++) {
      a.set([q.x, q.y, q.z, i / each], (k * each + i) * 4)
      b.set([(i * 0.618) % 1, (i * 0.381) % 1, q.high, q.every], (k * each + i) * 4)
    }
  })
  const g = new PlaneGeometry(1, 1)
  g.setAttribute('aA', new InstancedBufferAttribute(a, 4))
  g.setAttribute('aB', new InstancedBufferAttribute(b, 4))
  const light = { value: new Color(1, 1, 1) }
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { uTime: u.uTime, light },
    vertexShader: `attribute vec4 aA, aB; varying vec2 vU; varying float vA, vR, vS; uniform float uTime;
      void main(){ vU = uv - .5; vR = aB.x * 40.;
        float now = mod(uTime, aB.w);
        // A few tries, then all of it at once for eight seconds.
        float t = fract(uTime / 1.7 + aA.w), born = now - t * 1.7;
        float on = smoothstep(0., .8, born) * (1. - smoothstep(6.5, 9., born)) + .3 * smoothstep(.7, 1., sin(born * 2.1)) * step(aB.w - 6., born) + .16;
        float up = sqrt(2. * 9. * aB.z) * (.72 + .28 * aB.y) * sqrt(on);
        float s = t * 1.7;
        float ang = aB.x * 6.283, out_ = (.07 + .16 * aB.y) * (.3 + s * 1.3) * (.6 + on);
        vec3 p = aA.xyz + vec3(cos(ang) * out_ + s * s * .16, sin(ang) * out_ + s * s * .09, max(-.05, up * s - 4.5 * s * s));
        vS = step(.62, aB.y);
        float size = mix(.16 + .1 * aB.x, .5 + s * .9, vS) * (.5 + .7 * min(1., on * 1.6));
        if (vS > .5) p.z = aA.z + (1. - exp(-s * 2.2)) * aB.z * (.3 + .8 * on) * (.5 + .6 * aB.x);
        vA = (vS > .5 ? .3 * (1. - t) * smoothstep(0., .2, t) : .8 * (1. - t * t)) * min(1., on * 2.2) * step(-.04, p.z - aA.z);
        vec4 mv = modelViewMatrix * vec4(p, 1.); mv.xy += vU * size * vec2(1., vS > .5 ? 1. : 1.7); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vU; varying float vA, vR, vS; uniform vec3 light;
      void main(){ float r = length(vU) * 2.; float a = smoothstep(1., vS > .5 ? 0. : .25, r + .14 * sin(atan(vU.y, vU.x) * 5. + vR)) * vA; if (a < .01) discard; gl_FragColor = vec4(mix(vec3(.75, .93, 1.), vec3(.95), vS) * light, a); }`,
  })
  const mesh = new InstancedMesh(g, m, Math.max(1, n))
  mesh.count = n
  for (let i = 0; i < n; i++) {
    mesh.setMatrixAt(i, m_.identity())
  }
  mesh.frustumCulled = false
  mesh.renderOrder = 6
  return { mesh, light }
}
