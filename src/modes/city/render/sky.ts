/** The sky through the day: colors for each hour and each mood of the weather, and where the sun stands. */
import { must, or } from '../../../core/must'
import {
  BackSide,
  Color,
  DirectionalLight,
  Group,
  HalfFloatType,
  HemisphereLight,
  Mesh,
  type PerspectiveCamera,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import type { World } from '../biomes/map'
import type { Uniforms } from './shaders'
import type { Steps } from '../plan/pace'
import { NOISE } from './shade'
import { DOME } from '../sky/dome'
import { COLS, ROWS, ROW_E, scatter } from '../sky/atmosphere'
import { Deck, DECK } from '../sky/deck'
import { FAR, FAR_FIRST } from '../sky/far'
import { High, HIGH } from '../sky/high'
import { Land, LAND } from '../sky/land'
import { Puffs, PUFFS } from '../sky/puffs'
import { Sea, SEA } from '../sky/sea'
import { NIGHT, NightSky } from '../sky/night'
import { Falling } from '../sky/fall'
import { Lights } from '../sky/lights'
import { Volume } from '../sky/volume'
import { Weather } from '../sky/weather'

interface Key {
  h: number
  /** Sky overhead and at the horizon. */
  top: string
  low: string
  sun: string
  power: number
  /** Glow round the sun. */
  halo: string
  /** Light from the open sky, and how strong. */
  sky: string
  fill: number
  /** Light bounced up from the ground. */
  ground: string
  cloud: string
  shade: string
}
const KEYS: Array<Key> = [
  {
    h: 0,
    top: '#04070f',
    low: '#0e1628',
    sun: '#b3c4f0',
    power: 0.3,
    halo: '#0c1430',
    sky: '#7186ba',
    fill: 0.27,
    ground: '#23283c',
    cloud: '#1a2546',
    shade: '#0b1228',
  },
  {
    h: 4.8,
    top: '#070d20',
    low: '#232b52',
    sun: '#b3c4f0',
    power: 0.26,
    halo: '#1a1f45',
    sky: '#6a83cc',
    fill: 0.29,
    ground: '#262a40',
    cloud: '#27325a',
    shade: '#121a38',
  },
  {
    h: 5.8,
    top: '#26407c',
    low: '#d58f86',
    sun: '#ff9a66',
    power: 0.25,
    halo: '#8a4a3a',
    sky: '#93a6dc',
    fill: 0.36,
    ground: '#4a4552',
    cloud: '#eaa9a8',
    shade: '#4d4f86',
  },
  {
    h: 6.8,
    top: '#3f72b4',
    low: '#ffcfa2',
    sun: '#ffa662',
    power: 2.3,
    halo: '#a8693c',
    sky: '#97b4ee',
    fill: 0.85,
    ground: '#857a72',
    cloud: '#ffe6d2',
    shade: '#7f86b4',
  },
  {
    h: 8.5,
    top: '#2f78c4',
    low: '#c4d9f2',
    sun: '#ffe6c4',
    power: 2.6,
    halo: '#5a4a36',
    sky: '#c0d5f0',
    fill: 1.02,
    ground: '#a0998c',
    cloud: '#ffffff',
    shade: '#8ea6c6',
  },
  {
    h: 12,
    top: '#1f69bd',
    low: '#b0cdf0',
    sun: '#fff3e0',
    power: 2.65,
    halo: '#3a3a36',
    sky: '#c6daf2',
    fill: 1.16,
    ground: '#aaa396',
    cloud: '#ffffff',
    shade: '#90aac8',
  },
  {
    h: 15.6,
    top: '#2d73be',
    low: '#c8d8ea',
    sun: '#ffe9c6',
    power: 2.75,
    halo: '#5e4c34',
    sky: '#c0d3ec',
    fill: 1.04,
    ground: '#a59887',
    cloud: '#fffaf0',
    shade: '#8f9fbf',
  },
  {
    h: 17.2,
    top: '#3f78b0',
    low: '#ffdc9c',
    sun: '#ffb35c',
    power: 3.2,
    halo: '#a8702c',
    sky: '#8fb0ee',
    fill: 1.05,
    ground: '#a08a70',
    cloud: '#fff1da',
    shade: '#a996ae',
  },
  {
    h: 18.2,
    top: '#3b6a9c',
    low: '#ffc888',
    sun: '#ff9a48',
    power: 3.4,
    halo: '#b8682a',
    sky: '#7a9df0',
    fill: 1.12,
    ground: '#8a7470',
    cloud: '#ffe2c4',
    shade: '#947399',
  },
  {
    h: 18.8,
    top: '#33548a',
    low: '#f8a070',
    sun: '#ff7a3c',
    power: 2,
    halo: '#b4522a',
    sky: '#7696e6',
    fill: 0.98,
    ground: '#70626c',
    cloud: '#ffb998',
    shade: '#6b4f7c',
  },
  {
    h: 19.25,
    top: '#274a78',
    low: '#a88a94',
    sun: '#ff7a5a',
    power: 0.5,
    halo: '#7a4440',
    sky: '#7f9cd6',
    fill: 0.8,
    ground: '#4c5066',
    cloud: '#cf9aa0',
    shade: '#3f4a7a',
  },
  {
    h: 20,
    top: '#15305a',
    low: '#5a7496',
    sun: '#b3c4f0',
    power: 0.2,
    halo: '#3a3a4c',
    sky: '#7393c4',
    fill: 0.52,
    ground: '#33384a',
    cloud: '#50688c',
    shade: '#22385c',
  },
  {
    h: 21,
    top: '#060a1a',
    low: '#162244',
    sun: '#b3c4f0',
    power: 0.28,
    halo: '#101938',
    sky: '#7389bd',
    fill: 0.29,
    ground: '#262a40',
    cloud: '#24305a',
    shade: '#101836',
  },
  {
    h: 24,
    top: '#04070f',
    low: '#0e1628',
    sun: '#b3c4f0',
    power: 0.3,
    halo: '#0c1430',
    sky: '#7186ba',
    fill: 0.27,
    ground: '#23283c',
    cloud: '#1a2546',
    shade: '#0b1228',
  },
]
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const WHITE = new Color(1, 1, 1)
const LIFT = new Vector3(1.15, 1.05, 0.95)
/** What weather does to the colour of the air. */
const MOODS = {
  grey: new Color('#8f979c'),
  storm: new Color('#4b545b'),
  snow: new Color('#bcc7d4'),
  dust: new Color('#d9ac74'),
  heat: new Color('#ffe2ae'),
  mist: new Color('#9fc4ae'),
}

const TILT = 1.12
/** Which way the sun stands at an hour, seen on the map: east by x, north by y. */
export const sunSide = (hour: number): [number, number] => {
  const arc = ((hour - 6) / 13) * Math.PI
  return [Math.cos(arc), -Math.sin(arc) * Math.cos(TILT) - 0.16]
}

/** What the dome's own shaders read, kept apart from the rest so each is typed. */
const domeOwn = () => ({
  sunCol: { value: new Color() },
  night: { value: 0 },
  wisps: { value: 1 },
  uEnv: { value: 0 },
  uFar: { value: new Vector4(-2400, -600, 90, 0) },
  uFarB: { value: new Vector4(0.5, 16000, 0, 0) },
  uFarC: { value: 0 },
  uHigh: { value: new Vector2() },
  uFarPx: { value: new Vector2(1, 1) },
})

/** Sun, moon, stars, weather and the light they give. */
export class Sky {
  group = new Group()
  /** For the few things that are not the city's own. */
  sun = new DirectionalLight('#fff', 3)
  hemi = new HemisphereLight('#fff', '#888', 1)
  readonly lamps = [this.sun, this.hemi]
  dir = new Vector3()
  haze = new Color()
  /** 0 in the streets, 1 when the whole part is in view: the shade is deeper then, or everything goes pale. */
  far = 0
  /** 1 while the sun is low in the evening. */
  low = 0
  private lowSun = 0
  private readonly tint = new Color()
  private readonly shade = new Color()
  exposure = 1
  private readonly dome: ShaderMaterial
  private readonly distance: ShaderMaterial
  private readonly farScene = new Scene()
  private readonly stars = new NightSky()
  private readonly sea = new Sea()
  /** What is worked out before the curtain goes up. */
  private readonly parts = [new Land(), this.sea, new Deck(), new Puffs(), new High(), this.stars]
  private seed = 1
  private readonly moon = new Vector3()
  private readonly picture = new WebGLRenderTarget(2, 2, { type: HalfFloatType, depthBuffer: false })
  private readonly envScene = new Scene()
  private pmrem: PMREMGenerator | null = null
  private env: WebGLRenderTarget | null = null
  private envHour = -99
  private envMood = -99
  /** Dark clouds by day: lamps go on. */
  gloom = 0
  private weatherOf: Weather | undefined
  private volumeOf: Volume | undefined
  private fallingOf: Falling | undefined
  private lightsOf: Lights | undefined
  /** Once `open` has run. */
  get weather(): Weather {
    return must(this.weatherOf, 'weather')
  }
  get volume(): Volume {
    return must(this.volumeOf, 'volume')
  }
  get falling(): Falling {
    return must(this.fallingOf, 'falling')
  }
  get lights(): Lights {
    return must(this.lightsOf, 'lights')
  }
  private readonly own = domeOwn()
  private readonly lit = new Vector3()
  private readonly c = { a: new Color(), b: new Color() }
  hour = 0
  readonly u: Uniforms
  constructor(u: Uniforms) {
    this.u = u
    const { own } = this
    const uniforms: Record<string, { value: unknown }> = {
      uAtmo: u.uAtmo,
      uAtmoK: u.uAtmoK,
      uSkyTop: u.uSkyTop,
      uNoise: u.uNoise,
      uSkyLow: u.uSkyLow,
      uSkyGlow: u.uSkyGlow,
      uDomeSun: u.uDomeSun,
      uDomeLow: u.uDomeLow,
      uTime: u.uTime,
      uAmbDown: u.uAmbDown,
      uSunCol: u.uSunCol,
      uAmbUp: u.uAmbUp,
      ...own,
      uFarTint: { value: this.tint },
      uFarShade: { value: this.shade },
    }
    for (const part of this.parts) {
      Object.assign(uniforms, part.uniforms)
    }
    uniforms.uFarPic = { value: this.picture.texture }
    uniforms.uFarPx = own.uFarPx
    const vertexShader =
      'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .99999; }'
    // Two parts. What is far and hazy, the air, the world below and the high clouds, goes into a smaller picture: nobody sees the difference, and it is dear.
    this.distance = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      toneMapped: false,
      uniforms,
      vertexShader,
      fragmentShader: `varying vec3 vD; uniform vec3 moonDir; uniform float night, uTime;
        ${NOISE}
        ${DOME}
        ${FAR_FIRST}
        ${LAND}
        ${SEA}
        ${PUFFS}
        ${DECK}
        ${FAR}
        ${HIGH}
        void main(){
          vec3 d = normalize(vD), c = skyDome(d);
          float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          if (d.z < 0. && uFar.w > .003) c = mix(c, farWorld(d, ign).rgb, uFar.w);
          gl_FragColor = vec4(highClouds(d, c / (1. - .5 * night), ign) * (1. - .5 * night), 1.);
        }`,
    })
    // And what is sharp: sun, stars and moon.
    this.dome = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms,
      vertexShader,
      fragmentShader: `varying vec3 vD; uniform vec3 moonDir, sunCol, uAmbDown; uniform float night, uTime, uEnv; uniform sampler2D uFarPic; uniform vec2 uFarPx;
        ${NOISE}
        ${DOME}
        ${NIGHT}
        void main(){
          vec3 d = normalize(vD);
          float up = d.z, s = max(dot(d, uDomeSun), 0.), day = 1. - night;
          vec3 c = uEnv > .5 ? skyDome(d) * (1. + night) : textureLod(uFarPic, gl_FragCoord.xy * uFarPx, 0.).rgb;
          c += sunCol * smoothstep(.99935, .9997, s) * 9. * day * (1. - uEnv);
          if (night > .004) {
            if (up > -.04) c = nightSky(d, c);
          }
          c = mix(c, uAmbDown, uEnv * smoothstep(.0, -.25, up));
          // Fewer steps between the shades than the eye can see: shake them.
          float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          c *= 1. + (ign - .5) * vec3(.016, .016, .032) * (1. - uEnv);
          gl_FragColor = vec4(c, 1.);
        }`,
    })
    const dome = new Mesh(new SphereGeometry(1, 48, 32), this.dome)
    dome.scale.setScalar(1800)
    dome.frustumCulled = false
    // Last, so it only fills what is still empty.
    dome.renderOrder = 10
    this.group.add(dome)
    this.envScene.add(new Mesh(dome.geometry, this.dome))
    const away = new Mesh(dome.geometry, this.distance)
    away.scale.setScalar(1800)
    away.frustumCulled = false
    this.farScene.add(away)

    this.group.add(this.stars.group)
    this.group.add(this.sun, this.sun.target)
    this.group.add(this.hemi)
  }

  /** How high the town is at a place: known when it stands. */
  private top = (_x: number, _y: number) => -Infinity
  /** The air over one part: enough of it for its shaders to be made while the town goes up. */
  begin(biomes: Pick<World, 'zones' | 'shares'>, min: Vector3, max: Vector3, seed: number) {
    this.weatherOf = new Weather(min, max, biomes, (x, y) => this.top(x, y), seed)
    this.volumeOf = new Volume(this.u, this.weatherOf, min, max)
    this.seed = seed
  }
  /** Clouds, weather and all that falls. */
  *open(top: (x: number, y: number) => number): Steps {
    const { u, seed, weather, volume } = this
    const { min, max } = volume
    this.top = top
    const far = this.own.uFar.value
    far.set(min.z - 2400, min.z - 650, 54, far.w)
    this.own.uFarB.value.set(0.5, 21000, ((seed * 7919) % 5000) - 2500, ((seed * 104729) % 5000) - 2500)
    yield* weather.settle()
    yield
    yield* volume.survey(top)
    yield
    const falling = new Falling(u, weather, top)
    this.fallingOf = falling
    yield* falling.open()
    yield
    const lights = new Lights(u, weather, volume, min, max, top)
    this.lightsOf = lights
    u.uLay.value = weather.lay
    u.uLayBox.value = weather.ground
    u.uGale.value = weather.gale
    this.group.add(falling.group, lights.group)
  }

  /** Clouds move, fronts pass, things fall. `dt` for what you see, `days` for how fast the weather changes. */
  blow(gl: WebGLRenderer, dt: number, days: number, eye: Vector3, focus: Vector3) {
    const { weather: w, u } = this
    w.update(days, this.hour)
    this.volume.update(gl, dt, this.dir, this.far, eye, focus, w.jumped || this.lit.distanceTo(this.dir) > 0.08)
    this.lit.copy(this.dir)
    w.jumped = false
    const { part } = w
    const near = w.at(focus.x, focus.y)
    const lying =
      part.wet +
      part.white +
      part.rain +
      part.snow +
      part.dust +
      part.chips +
      near.sand +
      near.swarf +
      w.mean.dust +
      w.mean.chips
    u.uLayK.value.set(lying > 0.002 ? 1 : 0, w.max.z + 14, near.rain * (1 - this.far), u.uTime.value % 600)
    u.uHeat.value = near.heat * (1 - this.far)
    // From close by only the far end of the street swims; from up high all of it, and finer.
    const away = eye.distanceTo(focus)
    this.volume.out.uAirHeat.value.set(
      (this.far > 0.5 ? w.part.heat * 0.45 : near.heat) * (1 - this.dark),
      8 + away * 0.8,
      40 + away * 2,
      1 + this.far,
    )
    this.falling.update(
      dt,
      eye,
      focus,
      this.c.a
        .copy(u.uSunCol.value)
        .multiplyScalar(0.2 + 0.2 * (1 - part.dark))
        .add(u.uAmbUp.value),
    )
    this.lights.update(dt, eye, this.dark)
  }
  /** 1 when the stars are out. */
  dark = 0
  private atmEl = -9
  private readonly atmRaw = new Array<number>(ROWS * COLS * 3).fill(0)
  private readonly atmKey = { top: new Color(), low: new Color(), glow: new Color() }
  /** The clear sky for this sun, fitted to the colors of the hour: deep at the top, bright and hazy at the horizon. */
  private air(el: number, top: Color, low: Color, glow: Color) {
    const { atmRaw: raw, atmKey: k } = this
    const turned = Math.abs(el - this.atmEl) >= 0.0012
    // A five-hundredth is less than anybody sees.
    const same = (a: Color, b: Color) => Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b)) < 0.002
    if (!turned && same(k.top, top) && same(k.low, low) && same(k.glow, glow)) {
      return
    }
    k.top.copy(top)
    k.low.copy(low)
    k.glow.copy(glow)
    if (el < -0.14) {
      return
    }
    if (turned) {
      this.atmEl = el
      scatter(el, raw)
    }
    const lum = (r: number, g: number, b: number) => r * 0.3 + g * 0.6 + b * 0.1
    const zen = (ROWS - 1) * COLS * 3
    const gain = Math.min(40, lum(top.r, top.g, top.b) / Math.max(1e-9, lum(raw[zen]!, raw[zen + 1]!, raw[zen + 2]!)))
    const near = 1 * COLS * 3 + (COLS - 1) * 3
    const hl = or(lum(raw[near]!, raw[near + 1]!, raw[near + 2]!), 1)
    const ll = or(lum(low.r, low.g, low.b), 1)
    const clamp = (x: number) => Math.min(1.7, Math.max(0.6, x))
    const warm = Math.min(1, Math.max(0, ((low.r - low.b) / (lum(low.r, low.g, low.b) + 0.01)) * 1.1))
    const cap = 1.5 * lum(low.r, low.g, low.b) + 3 * lum(glow.r, glow.g, glow.b) + 0.06
    const out = this.u.uAtmo.value
    for (let i = 0; i < ROWS; i++) {
      const w = Math.min(1, Math.max(0, (ROW_E[i]! - 0.1) / 0.9))
      for (let j = 0; j < COLS; j++) {
        const at = (i * COLS + j) * 3
        const c = [0, 1, 2].map((q) => {
          const t = clamp([top.r, top.g, top.b][q]! / Math.max(1e-9, raw[zen + q]! * gain))
          const l = clamp([low.r, low.g, low.b][q]! / ll / (raw[near + q]! / hl))
          return raw[at + q]! * gain * (Math.pow(t, 0.55) * w + Math.pow(l, 0.55) * (1 - w))
        })
        // By day the haze at the horizon is the color of the hour: scattering alone makes it greenish.
        const k = (0.8 - 0.3 * w) * (1 - warm),
          lc = lum(c[0]!, c[1]!, c[2]!),
          tl = or(lum(top.r, top.g, top.b), 1)
        ;[low.r, low.g, low.b].forEach((v, q) => {
          c[q]! += (((v / ll) * (1 - w) + ([top.r, top.g, top.b][q]! / tl) * w) * lc - c[q]!) * k
        })
        // Gold at the horizon and blue above would meet in a muddy green: between them the air is peach and rose.
        const bell = Math.exp(-(((ROW_E[i]! - 0.25) / 0.2) ** 2)) * warm
        c[0]! *= 1 + 0.12 * bell + 0.07 * warm * (1 - w)
        c[1]! *= 1 - 0.16 * bell - 0.05 * warm * (1 - w)
        c[2]! *= 1 + 0.03 * bell
        const L = lum(c[0]!, c[1]!, c[2]!)
        const s = L > 1e-9 ? (cap * (1 - Math.exp(-L / cap))) / L : 1
        out[i * COLS + j]!.set(c[0]! * s, c[1]! * s, c[2]! * s)
      }
    }
  }

  /** `hour` is 0..24. Everything about the light follows from it, and from the weather. */
  set(hour: number) {
    this.hour = hour
    const { weatherOf } = this
    const m = weatherOf?.mean
    const part = weatherOf?.part
    // How far each kind of weather has got with the colour of the air.
    const over = m ? smooth(0.45, 0.95, m.cover) : 0
    const storm = m ? m.dark * over : 0
    const dust = part ? smooth(0.12, 0.8, part.dust) : 0
    const snow = part ? Math.min(1, part.snow * 1.4) : 0
    const mist = m ? m.fog * m.mist : 0
    const fog = m ? m.fog : 0
    const heat = m ? m.heat : 0
    const { u } = this
    let i = 0
    while (i < KEYS.length - 2 && KEYS[i + 1]!.h <= hour) {
      i++
    }
    const a = KEYS[i]!
    const b = KEYS[i + 1]!
    const t = smooth(0, 1, (hour - a.h) / (b.h - a.h)) * 0.5 + ((hour - a.h) / (b.h - a.h)) * 0.5
    const mix = (k: 'top' | 'low' | 'sun' | 'sky' | 'ground' | 'cloud' | 'halo' | 'shade', out: Color) =>
      out.copy(this.c.a.set(a[k])).lerp(this.c.b.set(b[k]), t)
    const num = (k: 'power' | 'fill') => a[k] + (b[k] - a[k]) * t
    const d = this.own
    mix('top', u.uSkyTop.value)
    mix('low', u.uSkyLow.value)
    mix('halo', u.uSkyGlow.value)
    mix('sun', d.sunCol.value)
    const arc = ((hour - 6) / 13) * Math.PI
    const lift = TILT
    const sunDir = u.uDomeSun.value
      .set(
        ...sunSide(hour),
        Math.max(0, Math.sin(arc)) ** 0.8 * Math.sin(lift) * 1.15 +
          0.14 * smooth(16.6, 17.8, hour) * (1 - smooth(18.3, 19.1, hour)) -
          (arc > Math.PI || arc < 0 ? 0.3 : 0),
      )
      .normalize()
    const sunEl = Math.asin(sunDir.z)
    this.air(sunEl, u.uSkyTop.value, u.uSkyLow.value, u.uSkyGlow.value)
    const nightHour = ((hour - 19.4 + 24) % 24) / 10.6
    const marc = Math.min(1, nightHour) * Math.PI
    const moonDir = this.moon.set(Math.cos(marc) * 0.8, -0.45, 0.32 + Math.sin(marc) * 0.72).normalize()
    // The moon one sees goes lower than the one that lights the streets, or it would hardly ever be in the picture.
    this.stars.uniforms.moonDir.value.set(Math.cos(marc) * 0.8, -0.45, 0.17 + Math.sin(marc) * 0.24).normalize()
    const night = 1 - smooth(5.4, 7, hour) + smooth(18.3, 19.8, hour)
    d.night.value = night
    const isSun = hour > 5.9 && hour < 19.35
    // The two lights hand over while both are out.
    const fadeSun = Math.min(smooth(5.9, 6.6, hour), 1 - smooth(18.7, 19.35, hour))
    const fadeMoon = hour > 12 ? smooth(19.35, 20.4, hour) : 1 - smooth(5, 5.9, hour)
    this.dir.copy(isSun ? sunDir : moonDir)
    if (this.dir.z < 0.1) {
      this.dir.setZ(0.1).normalize()
    }
    // Clouds have a shade of their own, place by place: this is only what hangs in the air itself.
    const cloudy = (1 - dust * 0.5) * (1 - fog * 0.35) * (1 - snow * 0.2)
    this.dark = night
    mix('sun', this.sun.color)
    const power =
      num('power') * (1.4 - 0.1 * night) * (isSun ? fadeSun : fadeMoon) * cloudy * (1 + this.far * (isSun ? 0.04 : 0.8))
    this.sun.intensity = power
    this.sun.position.copy(this.sun.target.position).add(this.dir)
    u.uSunDir.value.copy(this.dir)
    u.uSunCol.value.copy(this.sun.color).multiplyScalar(power)
    mix('sky', this.hemi.color)
    mix('ground', this.hemi.groundColor)
    // Little fill by day: the sun does the drawing, and what it does not reach is left to the sky.
    const fill = num('fill') * (1 - this.far * (0.2 - 0.25 * night)) * (0.5 + 0.5 * night)
    this.hemi.intensity = fill
    const { tint, shade } = this
    mix('cloud', tint).multiplyScalar(1.12)
    mix('shade', shade).multiplyScalar(0.86)
    // The world below goes away under a closed sky, in fog and in dust.
    const farK = (1 - fog * 0.95) * (1 - dust)
    d.uFarC.value = smooth(0.48, 0.85, m ? m.cover : 0)
    d.uFar.value.w = farK
    d.uFarB.value.x = 0.6 + 0.3 * (m ? Math.min(1, m.cover * 1.3) : 0.3)
    // High cloud: hardly any when it is clear, more as it fills up, none of these where the sky has closed.
    const cov = m ? m.cover : 0.1
    const high = (1 - d.uFarC.value) * (1 - fog) * (1 - dust)
    d.uHigh.value.set(high * smooth(0.08, 0.6, cov), high * (0.2 + 0.8 * smooth(0.1, 0.55, cov)))
    d.wisps.value = (1 - over) * (1 - dust) * (m ? 0.4 + 0.6 * smooth(0, 0.3, m.cover) : 1)
    const day = 0.07 + 0.85 * (1 - night)
    // A low sun still colours what is grey.
    const veil = (mood: Color, k: number, clouds = k) => {
      if (k < 0.003 && clouds < 0.003) {
        return
      }
      const g = this.c.a.copy(mood).multiplyScalar(day)
      u.uSkyTop.value.lerp(g, k * 0.86)
      u.uSkyLow.value.lerp(this.c.b.copy(g).multiplyScalar(1.12), k * 0.8)
      u.uSkyGlow.value.multiplyScalar(1 - k * 0.8)
      this.hemi.color.lerp(this.c.b.copy(mood).lerp(WHITE, 0.45), k * 0.55)
      tint.lerp(this.c.b.copy(g).multiplyScalar(1.55), clouds * 0.7)
      shade.lerp(this.c.b.copy(g).multiplyScalar(0.7), clouds * 0.7)
    }
    veil(MOODS.grey, over * 0.8 * (1 - this.lowSun * 0.5))
    veil(MOODS.storm, storm * 0.95)
    veil(MOODS.snow, snow * 0.8, snow * 0.4)
    // Blue first turns pale and only then tan, or it would go by way of mauve.
    if (dust > 0) {
      for (const c of [u.uSkyTop.value, u.uSkyLow.value]) {
        const l = c.r * 0.3 + c.g * 0.6 + c.b * 0.1
        c.lerp(this.c.b.setRGB(l * 1.12, l, l * 0.78), smooth(0, 0.3, dust))
      }
    }
    veil(MOODS.dust, dust * 0.86, dust * 0.5)
    veil(MOODS.mist, mist * 0.6, mist * 0.3)
    if (heat > 0) {
      const c = u.uSkyLow.value
      const l = c.r * 0.3 + c.g * 0.6 + c.b * 0.1
      c.lerp(this.c.b.setRGB(l * 1.05, l, l * 0.9), heat * 0.5)
    }
    if (heat > 0) {
      u.uSkyLow.value.lerp(this.c.a.copy(MOODS.heat).multiplyScalar(day), heat * 0.55)
      u.uSkyTop.value.multiplyScalar(1 + heat * 0.18)
    }
    // Under a closed sky what light there is comes from everywhere.
    u.uAmbUp.value
      .copy(this.hemi.color)
      .multiplyScalar(fill * (1 + over * 0.42 + fog * 0.15 + dust * 0.1) * (1 - storm * 0.34))
    u.uAmbDown.value.copy(this.hemi.groundColor).multiplyScalar(fill * 0.75 + power * 0.13)
    // Half sky, half sunlit street.
    u.uAmbSide.value.copy(u.uAmbUp.value).multiplyScalar(0.55).add(this.c.a.copy(u.uAmbDown.value).multiplyScalar(0.42))
    // Northern lights fall on everything that is open to the sky.
    const north = m ? m.aurora * night : 0
    if (north > 0) {
      u.uAmbUp.value.add(
        this.c.a.setRGB(0.03, 0.2, 0.09).multiplyScalar(north * (0.8 + 0.2 * Math.sin(u.uTime.value * 0.21))),
      )
      u.uAmbSide.value.add(this.c.a.setRGB(0.012, 0.075, 0.036).multiplyScalar(north))
    }
    this.low = smooth(15.7, 17.5, hour) * (1 - smooth(18.7, 19.4, hour)) * (1 - over * 0.85) * (1 - dust * 0.7)
    this.lowSun = smooth(15.7, 17.5, hour) * (1 - smooth(18.7, 19.4, hour))
    u.uDomeLow.value = this.low
    // Real air where it is clear; under cloud, dust, snow and mist the colors of the hour take over, as they always did.
    u.uAtmoK.value =
      smooth(-0.13, -0.04, sunEl) *
      (1 - over * 0.8) *
      (1 - storm * 0.95) *
      (1 - snow * 0.8) *
      (1 - dust * 0.86) *
      (1 - mist * 0.6) *
      (1 - heat * 0.5)
    // Air between you and the far end of town.
    this.haze
      .copy(u.uSkyLow.value)
      .lerp(u.uSkyTop.value, 0.25 - 0.17 * this.low)
      .lerp(u.uSkyGlow.value, 0.2 + 0.25 * this.low)
    this.exposure =
      0.9 +
      0.5 * night +
      0.16 * smooth(17, 18.4, hour) * (1 - smooth(18.8, 20, hour)) +
      0.2 * smooth(5, 6, hour) * (1 - smooth(6.4, 7.6, hour))
    // How dark it is, and how many windows are lit. Under a black cloud they go on at noon.
    this.gloom = Math.min(1, storm * 0.62 + over * 0.1 + dust * 0.4 + fog * 0.3)
    u.uNight.value = Math.min(1, Math.max(1 - smooth(5.6, 7.1, hour) + smooth(16.7, 19.4, hour), this.gloom * 0.62))
    u.uLit.value =
      this.gloom * 0.4 * (1 - night) +
      (hour > 12
        ? smooth(16.2, 19.6, hour) * 0.9 - smooth(22.3, 24, hour) * 0.48
        : hour < 5
          ? 0.42 - smooth(0, 2.5, hour) * 0.24
          : 0.18 + smooth(5, 6.4, hour) * 0.3 - smooth(6.6, 8.2, hour) * 0.48)
    // Warm white, a little yellower in the small hours.
    const on = Math.max(smooth(16.9, 18.7, hour) + 1 - smooth(5.7, 6.7, hour), this.gloom * 0.8)
    u.uLampCol.value.setRGB(1.12, 0.7, 0.36).multiplyScalar(on * (1 + this.far * 0.9))
    u.uWhole.value = this.far
    const { volumeOf } = this
    if (volumeOf) {
      const o = volumeOf.u
      // A sea of clouds lies under the city at daybreak, and whenever there is fog.
      volumeOf.sea = Math.max(smooth(3.2, 5, hour) * (1 - smooth(8, 10.5, hour)) * 0.8, fog * 0.95)
      // Light shows on its way down where the air is damp and the clouds have gaps, most of all from a low sun.
      volumeOf.beam = m
        ? 0.0006 *
          (0.25 + 0.75 * Math.min(1, m.fall * 1.6 + m.fog)) *
          smooth(0.25, 0.45, m.cover) *
          (1 - fog * 0.6) *
          (1 - night) *
          (0.45 + 0.55 * this.lowSun)
        : 0
      o.uTint.value.setFromColor(tint)
      o.uShade.value.setFromColor(shade)
      o.uDust.value.setFromColor(this.c.a.set('#e2bb88').multiplyScalar(day)).multiply(LIFT)
      o.uMist.value.setFromColor(this.c.a.copy(MOODS.mist).multiplyScalar(day * 1.15))
      o.uHalo.value.setFromColor(this.c.a.copy(u.uSkyGlow.value).multiplyScalar(isSun ? 1.5 : 0.5))
    }
    // The night is blue-black, not blue: less color, and darker. Whatever fades into the sky far away fades into the same.
    if (night > 0.004) {
      for (const c of [u.uSkyTop.value, u.uSkyLow.value, u.uSkyGlow.value]) {
        const l = c.r * 0.3 + c.g * 0.6 + c.b * 0.1
        c.lerp(this.c.b.setRGB(l * 0.82, l * 0.93, l * 1.12), 0.6 * night).multiplyScalar(1 - 0.5 * night)
      }
    }
    return night
  }

  /** The far part of the sky, before the city itself is drawn into a picture `w` by `h`. */
  paint(gl: WebGLRenderer, camera: PerspectiveCamera, w: number, h: number) {
    const [a, b] = [Math.ceil(w * 0.6), Math.ceil(h * 0.6)]
    if (this.picture.width !== a || this.picture.height !== b) {
      this.picture.setSize(a, b)
    }
    this.own.uFarPx.value.set(1 / w, 1 / h)
    // The sky hangs round whoever looks at it.
    this.stars.update(this.dark)
    const at = this.own.uFarB.value
    this.sea.update(this.u.uTime.value, at.z, at.w)
    for (const o of [this.farScene.children[0]!, this.group.children[0]!, this.stars.group]) {
      o.position.copy(camera.position)
      o.updateMatrixWorld(true)
    }
    gl.setRenderTarget(this.picture)
    gl.render(this.farScene, camera)
  }
  *bake(gl: WebGLRenderer): Steps {
    for (const part of this.parts) {
      yield* part.bake(gl, this.seed)
      yield
    }
  }
  compile(gl: WebGLRenderer, camera: PerspectiveCamera) {
    gl.setRenderTarget(this.picture)
    gl.compile(this.farScene, camera)
  }

  /** Reflections of the current sky, redone when the light has changed enough. */
  updateEnv(gl: WebGLRenderer, scene: Scene) {
    const gap = Math.abs(this.hour - this.envHour)
    const mood = this.weatherOf ? this.weatherOf.mean.cover + this.weatherOf.part.dust : 0
    if (gap < 0.25 && Math.abs(mood - this.envMood) < 0.2) {
      return
    }
    this.envHour = this.hour
    this.envMood = mood
    this.pmrem ??= new PMREMGenerator(gl)
    const old = this.env
    this.own.uEnv.value = 1
    this.env = this.pmrem.fromScene(this.envScene, 0.02, 0.1, 10, { size: 128 })
    this.own.uEnv.value = 0
    scene.environment = this.env.texture
    old?.dispose()
  }
  dispose() {
    this.picture.dispose()
    for (const part of this.parts) {
      part.dispose()
    }
    this.distance.dispose()
    this.env?.dispose()
    this.weatherOf?.dispose()
    this.volumeOf?.dispose()
    this.fallingOf?.dispose()
    this.pmrem?.dispose()
    this.sun.dispose()
  }
}
