import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  TetrahedronGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { canvasTexture, lump, weld } from '../kart/models'

/** Models here stand on z = 0, look along +x, and are one u wide or so. */
export { canvasTexture, lump, weld }
export type XYZ = [number, number, number]
export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export const TAU = Math.PI * 2

export const clock = { value: 0 }

const palette = /* glsl */ `vec3 spectrum(float t){ return .5 + .5 * cos(6.2832 * (t + vec3(0., .33, .67))); }`
export const SPECTRUM = palette

/**
 * Adds a shimmer that changes with where you stand, a bright rim so small things read against metal, and wear: edges
 * that catch the light, a little roughness that is not the same everywhere, and specks of grime.
 */
const dressed = (m: MeshStandardMaterial, shimmer: number, rim: number, bands = 1.4, wear = 0) => {
  m.onBeforeCompile = (s) => {
    s.uniforms.uClock = clock
    if (wear !== 0) {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;')
    }
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uClock;\n${wear !== 0 ? 'varying vec3 vObj;\n' : ''}${palette}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        ${
          wear !== 0
            ? `float nvH = fract(sin(dot(floor(vObj * 34.), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        roughnessFactor = clamp(roughnessFactor + (nvH - .5) * ${(wear * 0.3).toFixed(2)}, .06, 1.);`
            : ''
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        float nvK = max(0., dot(normal, normalize(vViewPosition)));
        vec3 film = spectrum(nvK * ${bands.toFixed(2)} + uClock * .05 + dot(normal, vec3(.2, .3, .1)));
        outgoingLight = mix(outgoingLight, outgoingLight * (.35 + 1.3 * film) + film * .10, ${shimmer.toFixed(2)});
        outgoingLight += (diffuseColor.rgb * .7 + .3) * pow(1. - nvK, 2.6) * ${rim.toFixed(2)};
        ${
          wear !== 0
            ? `float edgeW = smoothstep(.45, 1.1, length(fwidth(normal))); // Real edges only: a small round barrel is no edge.
        float speck = fract(sin(dot(floor(vObj * 90.), vec3(31.7, 12.1, 71.3))) * 24634.63);
        outgoingLight += (diffuseColor.rgb * .9 + .14) * edgeW * ${(wear * 0.3).toFixed(2)};
        outgoingLight *= 1. - ${(wear * 0.5).toFixed(2)} * smoothstep(.93, 1., speck) * (1. - edgeW);`
            : ''
        }
        #include <opaque_fragment>`,
      )
  }
  m.customProgramCacheKey = () => `dress${shimmer}|${rim}|${bands}|${wear}`
  return m
}

const std = (p: ConstructorParameters<typeof MeshStandardMaterial>[0]) =>
  new MeshStandardMaterial({ vertexColors: true, ...p })
/** Shared by every model; nothing here is disposed while the page is open. */
export const MAT = {
  paint: dressed(std({ roughness: 0.38, metalness: 0.05 }), 0, 0.5, 1.4, 0.8),
  metal: dressed(std({ roughness: 0.22, metalness: 0.95, envMapIntensity: 1.6 }), 0, 0.35, 1.4, 1),
  pearl: dressed(std({ roughness: 0.16, metalness: 0.55, envMapIntensity: 1.5 }), 0.85, 0.5, 1.1),
  velvet: dressed(std({ roughness: 1, metalness: 0, envMapIntensity: 0.3 }), 0, 1.1),
  glow: new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  void: new MeshBasicMaterial({ color: '#000' }),
}

/** Coloured glass: thin where you look through it, bright along its edges, and never the same colour twice. */
export const glassMaterial = (hue = 0, power = 1) =>
  new ShaderMaterial({
    uniforms: { uClock: clock, uHue: { value: hue }, uPower: { value: power } },
    vertexShader: `varying vec3 vN, vV, vP; void main(){ vP = position; vec4 m = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform float uClock, uHue, uPower; varying vec3 vN, vV, vP; ${palette}
      void main(){ vec3 n = normalize(vN), v = normalize(vV); float nv = abs(dot(n, v));
        float fr = pow(1. - nv, 2.2);
        vec3 c = spectrum(uHue + nv * .9 + dot(n, vec3(.31, .17, .23)) + uClock * .04);
        float glint = pow(max(0., dot(reflect(-v, n), normalize(vec3(.4, .7, .6)))), 40.);
        gl_FragColor = vec4((c * (.18 + fr * 1.15) + glint * 1.6) * uPower, .16 + fr * .5 + glint); }`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  })

/** The shadow of a four-dimensional box, turning in a direction there is no word for. Edges as thin bars. */
export const tesseract = (size: number, thick: number) => {
  const a: Array<number> = []
  const b: Array<number> = []
  const c: Array<number> = []
  const index: Array<number> = []
  let base = 0
  for (let i = 0; i < 16; i++) {
    for (let k = 0; k < 4; k++) {
      const j = i ^ (1 << k)
      if (j < i) {
        continue
      }
      const p = (m: number) => [0, 1, 2, 3].map((q) => (((m >> q) & 1) !== 0 ? 1 : -1))
      for (let e = 0; e < 2; e++) {
        for (let q = 0; q < 4; q++) {
          a.push(...p(e !== 0 ? j : i))
          b.push(...p(e !== 0 ? i : j))
          c.push(((q & 1) !== 0 ? 1 : -1) * (e !== 0 ? -1 : 1), (q & 2) !== 0 ? 1 : -1, k)
        }
      }
      for (const [x, y] of [
        [0, 1],
        [1, 3],
        [3, 2],
        [2, 0],
      ] as const) {
        index.push(base + x, base + 4 + x, base + y, base + y, base + 4 + x, base + 4 + y)
      }
      base += 8
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array((a.length / 4) * 3), 3))
  g.setAttribute('p4', new BufferAttribute(new Float32Array(a), 4))
  g.setAttribute('q4', new BufferAttribute(new Float32Array(b), 4))
  g.setAttribute('co', new BufferAttribute(new Float32Array(c), 3))
  g.setIndex(index)
  const m = new ShaderMaterial({
    uniforms: { uClock: clock, uSize: { value: size }, uThick: { value: thick }, uSpin: { value: 1 } },
    vertexShader: `attribute vec4 p4, q4; attribute vec3 co; uniform float uClock, uSize, uThick, uSpin; varying float vD; varying float vK;
      vec3 drop(vec4 p){ float t = uClock * uSpin, a = t * .7, b = t * .43, c = t * .31;
        p.xw = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xw; p.yz = mat2(cos(c), -sin(c), sin(c), cos(c)) * p.yz; p.zw = mat2(cos(b), -sin(b), sin(b), cos(b)) * p.zw;
        float k = 1. / (2.6 - p.w); vD = k; return p.xyz * k * uSize * 1.6; }
      void main(){ vec3 q = drop(q4); vec3 p = drop(p4); vK = co.z;
        vec4 a = modelViewMatrix * vec4(p, 1.), b = modelViewMatrix * vec4(q, 1.);
        vec3 d = normalize(b.xyz - a.xyz), s = normalize(cross(d, vec3(0., 0., 1.)) + 1e-5), u = cross(s, d);
        float th = uThick * length(modelViewMatrix[0].xyz) * (.5 + vD);
        a.xyz += (s * co.x + u * co.y) * th; gl_Position = projectionMatrix * a; }`,
    fragmentShader: `varying float vD, vK; uniform float uClock; ${palette} void main(){ gl_FragColor = vec4(spectrum(vK * .21 + vD * .7 + uClock * .06) * (.7 + 1.8 * vD), 1.); }`,
    side: DoubleSide,
  })
  return { g, m }
}

/** How finely round things are cut: 1 to look at closely, less for a crowd. */
export const detail = { k: 1 }
const cut = (n: number, least = 5) => Math.max(least, Math.round(n * detail.k))
export const box = (w: number, d: number, h: number, r = 0) =>
  r !== 0 && detail.k > 0.5 ? new RoundedBoxGeometry(w, d, h, detail.k < 1 ? 1 : 3, r) : new BoxGeometry(w, d, h)
/** Upright. */
export const rod = (r: number, h: number, top = r, n = 20) =>
  new CylinderGeometry(top, r, h, cut(n)).rotateX(Math.PI / 2)
export const ball = (r: number, n = 20) => new SphereGeometry(r, cut(n, 6), Math.ceil(cut(n, 6) * 0.7))
/** Flat on the floor. */
export const hoop = (r: number, t: number, n = 40, arc = TAU) => new TorusGeometry(r, t, cut(10, 4), cut(n, 10), arc)
export const cone = (r: number, h: number, n = 20) => new ConeGeometry(r, h, cut(n)).rotateX(Math.PI / 2)
export const pill = (r: number, h: number) => new CapsuleGeometry(r, h, cut(6, 2), cut(14)).rotateX(Math.PI / 2)
export const solids = [
  (r: number) => new TetrahedronGeometry(r),
  (r: number) => new OctahedronGeometry(r),
  (r: number) => new IcosahedronGeometry(r),
  (r: number) => new BoxGeometry(r * 1.3, r * 1.3, r * 1.3),
]
export const lathe = (points: Array<[number, number]>, n = 28) =>
  new LatheGeometry(
    points.map(([r, z]) => new Vector2(r, z)),
    cut(n, 10),
  ).rotateX(Math.PI / 2)
export const wire = (points: Array<XYZ>, r: number, n = 40, closed = false) =>
  new TubeGeometry(
    new CatmullRomCurve3(
      points.map((p) => V(...p)),
      closed,
    ),
    n,
    r,
    8,
    closed,
  )

const x_ = V()
const y_ = V()
const m_ = new Matrix4()
/** Turns z to `up` and x to `ahead`. */
export const stand = (up: Vector3, ahead: Vector3, q = new Quaternion()) => {
  y_.crossVectors(up, ahead).normalize()
  x_.crossVectors(y_, up).normalize()
  return q.setFromRotationMatrix(m_.makeBasis(x_, y_, up))
}
export const HUES = ['#ff4d6d', '#ff9f1c', '#ffe14d', '#3dff9e', '#2ee6ff', '#5b7bff', '#c65bff', '#ff5bd1'].map(
  (c) => new Color(c),
)
export const ease = (t: number) => t * t * (3 - 2 * t)
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
