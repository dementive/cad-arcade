// The look of the mode: its colors, the materials with their shader patches for each surface, and the graffiti painted on walls and floors.

import { must } from '../../core/must'
import {
  CanvasTexture,
  Data3DTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  RGBAFormat,
  RGFormat,
  SRGBColorSpace,
  Vector3,
} from 'three'
import { ADVERTS } from '../../core/adverts'
import { factsOf, steady } from '../../core/shoptalk'
import type { Ready } from './crossing'
import { NOISE } from './noise'
import type { Piece } from './kit'
import type { Park } from './park'
import { seeded } from './random'
import type { Pause } from './site'
import { GRAFFITI_TAGS, PIECES, STICKERS, stickersOf, tagsOf } from './words'

/** One paint box for the whole mode. */
export const INK = '#1b1430'
export const CORAL = '#ff5a3c'
export const SUNNY = '#ffc531'
export const TEAL = '#12b5a6'
export const PINK = '#ff5fa2'
export const CREAM = '#fff3df'
export const LIME = '#b6ff2e'

/** The distance grid on the GPU, so any surface can ask about its surroundings. */
export const parkUniforms = ({ field, drawn }: Ready) => {
  const { bytes, matrix } = drawn.field
  const noise = new Data3DTexture(drawn.noise, NOISE, NOISE, NOISE)
  noise.format = RGFormat
  noise.magFilter = LinearFilter
  noise.minFilter = LinearMipmapLinearFilter
  noise.generateMipmaps = true
  noise.wrapS = noise.wrapT = noise.wrapR = RepeatWrapping
  noise.needsUpdate = true
  const texture = new Data3DTexture(bytes, field.nx, field.ny, field.nz)
  texture.format = RGBAFormat
  texture.minFilter = texture.magFilter = LinearFilter
  texture.unpackAlignment = 1
  texture.needsUpdate = true
  return {
    uNoise: { value: noise },
    uField: { value: texture },
    uFieldMatrix: { value: matrix },
    uTime: { value: 0 },
    /** Where the skater is, for the soft dark spot that follows them. */
    uFeet: { value: new Vector3(0, 0, -999) },
  }
}
export type ParkUniforms = ReturnType<typeof parkUniforms>

const COMMON = /* glsl */ `
  uniform highp sampler3D uField;
  uniform mat4 uFieldMatrix;
  uniform vec3 uFeet;
  varying vec3 vPark;
  varying vec3 vParkNormal;
  // x: park distance, y: distance to bare surfaces, z: how built up it is here, w: pour radius.
  vec4 parkAt(vec3 p) {
    vec4 t = textureLod(uField, (uFieldMatrix * vec4(p, 1.0)).xyz, 0.0);
    return vec4(t.r * 15.94 - 4.0, t.g * 7.969 - 1.0, t.b, t.a * 7.969);
  }
  uniform highp sampler3D uNoise;
  float cloud(vec3 p) { return texture(uNoise, p * 0.25).r; }
  float grain(vec3 p) { return texture(uNoise, p * 0.25).g; }
  float line(float x, float w) { float d = abs(fract(x - 0.5) - 0.5), a = max(fwidth(x), 1e-5); return (1.0 - smoothstep(w, w + a * 1.4, d)) * (1.0 - smoothstep(0.12, 0.45, a)); }

  // How far this point of a bare surface lies under the pour. The pour is what a rolling ball cannot reach, so ask
  // the ball that would touch here whether it fits. Crosses zero in a straight line: the seam stays sharp.
  float coverAt(vec3 p, vec3 n) {
    float r = 1.5;
    for (int i = 0; i < 6; i++) {
      float w = parkAt(p + n * r).w;
      if (w <= r + 0.03) break;
      r = min(w, r + 1.1);
    }
    return r - parkAt(p + n * r).y - 0.4;
  }
  vec3 unit(vec3 v) { return v / max(length(v), 1e-4); }
  vec3 parkNormal(vec3 p) {
    const float e = 0.8;
    return unit(vec3(
      parkAt(p + vec3(e, 0.0, 0.0)).x - parkAt(p - vec3(e, 0.0, 0.0)).x,
      parkAt(p + vec3(0.0, e, 0.0)).x - parkAt(p - vec3(0.0, e, 0.0)).x,
      parkAt(p + vec3(0.0, 0.0, e)).x - parkAt(p - vec3(0.0, 0.0, e)).x));
  }
  float shade(vec3 p, vec3 n) {
    // A flat floor sees half a world of solid; anything more is a corner.
    float near = parkAt(p + n * 1.6).z, far = parkAt(p + n * 7.0).z;
    float ao = (1.0 - smoothstep(0.36, 0.98, near) * 0.62) * (1.0 - smoothstep(0.02, 0.8, far) * 0.55);
    // The skater's own soft shadow.
    vec3 d = p - uFeet;
    float up = max(0.0, dot(-d, n));
    float side = length(d + n * up);
    ao *= 1.0 - 0.6 * smoothstep(2.6 + up * 0.25, 0.3, side) * smoothstep(14.0, 0.0, up);
    return ao;
  }

  vec3 concrete(vec3 p, vec3 n, out float rough) {
    float big = cloud(p * 0.035 + 0.3), mid = cloud(p * 0.21), fine = grain(p * 2.3);
    vec3 c = mix(vec3(0.36, 0.35, 0.34), vec3(0.53, 0.515, 0.49), smoothstep(0.3, 0.7, mid * 0.6 + big * 0.4));
    c *= 0.94 + 0.11 * fine;
    // Air bubbles and trowel sweeps.
    c *= 1.0 - 0.3 * smoothstep(0.86, 0.95, grain(p * 1.1 + 3.0)) * smoothstep(0.5, 0.6, mid);
    c *= 1.0 + 0.05 * sin((p.x + p.y) * 0.9 + big * 30.0) * smoothstep(0.45, 0.65, big);
    rough = 0.82;
    // Seventies stripes, run along the curve of every transition.
    float bend = acos(clamp(n.z, -1.0, 1.0)) * 57.3;
    float a = max(fwidth(bend), 0.35);
    float worn = smoothstep(0.27, 0.36, cloud(p * 0.33 + 5.0) + 0.05 * fine);
    #define BAND(lo, hi) (smoothstep(lo - a, lo + a, bend) * (1.0 - smoothstep(hi - a, hi + a, bend)))
    float s1 = BAND(24.0, 35.0), s2 = BAND(38.5, 49.5), s3 = BAND(53.0, 64.0);
    vec3 paint = s1 > 0.0 ? vec3(0.02, 0.46, 0.41) : s2 > 0.0 ? vec3(1.0, 0.55, 0.045) : vec3(0.93, 0.115, 0.06);
    float has = max(s1, max(s2, s3)) * worn;
    c = mix(c, paint * (0.88 + 0.2 * mid), has * 0.94);
    rough = mix(rough, 0.5, has);
    return c;
  }
`

/** What to paint, per material: sets diffuseColor, rough and metal, and may bend `bump` (park space). */
const patch = (material: MeshStandardMaterial, uniforms: ParkUniforms, k: number, paint: string, cover = true) => {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vPark;\nvarying vec3 vParkNormal;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvPark = position * ${k.toFixed(6)};\nvParkNormal = normal;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 pn = normalize(vParkNormal) * (gl_FrontFacing ? 1.0 : -1.0);
        float rough = 0.5, metal = 0.0;
        vec3 bump = pn;
        vec3 toEye = normalize((vec4(vViewPosition, 0.0) * viewMatrix).xyz);
        float px = length(fwidth(vPark));
        ${
          cover
            ? `float under = coverAt(vPark, pn);
        float edge = max(fwidth(under), 0.012);
        float poured = smoothstep(-edge, edge, under);
        // Nobody sees what is under the pour.
        if (poured < 1.0) {
          ${paint}
        }
        if (poured > 0.0) {
          vec3 cn = parkNormal(vPark);
          float cr;
          vec3 cc = concrete(vPark, cn, cr);
          // The feathered lip of the pour: a bright chip, and a line of dirt beside it.
          cc *= 1.0 - 0.28 * smoothstep(0.34, 0.0, under);
          diffuseColor.rgb = mix(diffuseColor.rgb, cc, poured);
          rough = mix(rough, cr, poured);
          metal *= 1.0 - poured;
          bump = unit(mix(bump, cn, poured));
        } else diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(-0.22, 0.0, under);`
            : paint
        }
        float ao = shade(vPark, bump);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(bump + vec3(1.1e-4, 1.7e-4, 2.3e-4), 0.0)).xyz);',
      )
      .replace(
        '#include <aomap_fragment>',
        `vec3 warm = mix(vec3(0.60, 0.52, 0.56), vec3(1.0), ao);
         reflectedLight.indirectDiffuse *= warm * (0.25 + 0.75 * ao);
         reflectedLight.indirectSpecular *= warm * (0.12 + 0.88 * ao);
         reflectedLight.directDiffuse *= 0.5 + 0.5 * ao;
         reflectedLight.directSpecular *= 0.4 + 0.6 * ao;`,
      )
      // One bad pixel would bloom over the whole picture.
      .replace(
        '#include <opaque_fragment>',
        'if (!(dot(outgoingLight, vec3(1.0)) < 60.0)) outgoingLight = vec3(0.5);\n// Sun on metal: bright, not a hole in the picture.\nfloat glare = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));\nif (glare > 0.85) outgoingLight *= (0.85 + (glare - 0.85) / (1.0 + (glare - 0.85) * 1.1)) / glare;\n#include <opaque_fragment>',
      )
  }
  material.customProgramCacheKey = () => `${paint}${k}${String(cover)}`
  return material
}
const plain = (extra = {}) => new MeshStandardMaterial({ envMapIntensity: 1, ...extra })

const EDGE_WEAR = /* glsl */ `
  float thin = parkAt(vPark - pn * 1.5).x + 1.5;
  float worn = smoothstep(0.8, 1.25, thin + (cloud(vPark * 0.9) - 0.5) * 0.5);`

const MILLED = (tint: string) => /* glsl */ `
  float level = smoothstep(0.9, 0.97, abs(pn.z));
  float cl = cloud(vPark * 0.045), scuff = cloud(vPark * 0.4);
  // Flats: a face mill's arcs, lane by lane. Walls: the side of an end mill, step by step.
  float lane = vPark.y / 27.0, ly = (fract(lane) - 0.5) * 27.0, run = sqrt(max(4.0, 361.0 - ly * ly));
  float way = mod(floor(lane), 2.0) * 2.0 - 1.0;
  float cx = vPark.x - way * run;
  vec3 radial = vec3(way * run, ly, 0.0) / 19.0;
  vec3 wallAlong = normalize(vec3(-pn.y, pn.x, 0.0001));
  vec3 across = level > 0.5 ? radial : unit(cross(wallAlong, pn));
  vec3 groove = unit(cross(pn, across));
  float marks = level > 0.5 ? cx * 2.1 : vPark.z * 3.4;
  float seen = 1.0 - smoothstep(0.12, 0.5, px * 3.4);
  float wave = sin(marks * 6.2832);
  vec3 bent = unit(toEye - groove * dot(toEye, groove));
  bump = unit(mix(pn, bent, 0.13 + 0.06 * cl) + across * wave * 0.013 * seen);
  float tone = level > 0.5 ? 0.95 + 0.07 * way * smoothstep(0.02, 0.06, abs(fract(lane) - 0.0)) : 0.93 + 0.05 * step(0.5, fract(vPark.z / 9.0));
  diffuseColor.rgb = ${tint} * tone * (0.9 + 0.16 * cl);
  metal = 0.92;
  rough = 0.36 + 0.14 * scuff;
  // Lane seams, and the step lines an end mill leaves down a wall.
  float seam = level > 0.5 ? line(lane, 0.012) : line(vPark.z / 9.0, 0.008);
  diffuseColor.rgb *= 1.0 - seam * 0.22;
  // Other people's boards.
  vec3 q = level > 0.5 ? vec3(vPark.x * 0.06 + vPark.y * 0.02, vPark.y * 3.4 - vPark.x * 1.7, 0.3) : vec3(vPark.xy * 0.06, vPark.z * 4.4 + vPark.x * 0.3);
  float scratch = smoothstep(0.66, 0.72, cloud(q)) * smoothstep(0.45, 0.6, cl) * seen;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), scratch * 0.35);
  rough += scratch * 0.2;
  ${EDGE_WEAR}
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.985, 0.95), worn * 0.75);
  rough = mix(rough, 0.24, worn);`

/** The part: aluminium straight off the machine. */
export const metalMaterial = (uniforms: ParkUniforms, k: number) =>
  patch(plain(), uniforms, k, MILLED('vec3(0.62, 0.675, 0.75)'))

/** The poured concrete, where it stands clear of the part. */
export const concreteMaterial = (uniforms: ParkUniforms) =>
  patch(
    plain({ side: DoubleSide }),
    uniforms,
    1,
    /* glsl */ `
      diffuseColor.rgb = concrete(vPark, pn, rough);
      ${EDGE_WEAR}
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.88, 0.9), worn * 0.8);
      metal = worn * 0.6;
      rough = mix(rough, 0.35, worn);`,
    false,
  )

const PLY = /* glsl */ `
  vec2 board = vec2(vPark.x / 92.0 + 0.21, vPark.y / 46.0 + 0.4);
  board.x += 0.5 * mod(floor(board.y), 2.0);
  vec2 id = floor(board);
  float pick = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5);
  float level = step(0.5, abs(pn.z));
  vec3 g = vec3(vPark.x * 0.055 + pick * 7.0, vPark.y * 0.9, vPark.z * 0.9 + pick);
  float rings = cloud(g) * 0.6 + cloud(g * vec3(1.0, 4.0, 4.0) + 2.0) * 0.4;
  vec3 light = vec3(0.86, 0.665, 0.43), dark = vec3(0.62, 0.405, 0.21);
  diffuseColor.rgb = mix(dark, light, smoothstep(0.28, 0.62, rings)) * (0.9 + 0.18 * pick);
  // Cut edges show the layers.
  diffuseColor.rgb = mix(mix(light, dark * 0.75, step(0.5, fract(vPark.z * 0.8))), diffuseColor.rgb, level);
  float gapline = max(line(board.x, 0.0022), line(board.y, 0.0045)) * level;
  diffuseColor.rgb *= 1.0 - 0.75 * gapline;
  // Screws, scuffs, a little spilled ink.
  vec2 sc = abs(fract(board) - 0.5) * vec2(92.0, 46.0);
  float screw = smoothstep(0.75 + px, 0.75 - px, length(sc - vec2(43.0, 20.0))) * level;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 0.7, 0.72), screw);
  float scuff = smoothstep(0.56, 0.68, cloud(vPark * 0.09 + 4.0));
  diffuseColor.rgb *= 1.0 - 0.16 * scuff;
  rough = 0.46 + 0.25 * scuff;
  metal = screw * 0.8;`

/** The deck the park stands on. */
export const plyMaterial = (uniforms: ParkUniforms, park: Park) => patch(plain(), uniforms, 1, PLY, park.arena)

export const pieceMaterial = (uniforms: ParkUniforms, look: Piece['look']) =>
  patch(
    plain(),
    uniforms,
    1,
    look === 'steel'
      ? MILLED('vec3(0.72, 0.76, 0.82)')
      : look === 'black'
        ? `diffuseColor.rgb = vec3(0.075, 0.08, 0.1) * (0.8 + 0.5 * cloud(vPark * 0.3)); metal = 0.7; rough = 0.42 + 0.2 * cloud(vPark * 0.7); ${EDGE_WEAR} diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.77, 0.8), worn * 0.85);`
        : look === 'brass'
          ? 'diffuseColor.rgb = vec3(0.93, 0.62, 0.2) * (0.9 + 0.2 * cloud(vPark * 0.2)); metal = 0.95; rough = 0.24 + 0.16 * cloud(vPark * 0.6);'
          : look === 'orange'
            ? 'diffuseColor.rgb = vec3(1.0, 0.23, 0.03); rough = 0.34;'
            : PLY,
    look !== 'orange',
  )

// ---- Graffiti

const PALETTES = [
  ['#ff5fa2', '#ffc531', '#1b1430'],
  ['#5fe0d2', '#12b5a6', '#1b1430'],
  ['#ffc531', '#ff5a3c', '#1b1430'],
  ['#ff8a5c', '#ff2e4d', '#1b1430'],
  ['#fff3df', '#12b5a6', '#1b1430'],
]

const spray = (
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  n: number,
  random: () => number,
) => {
  g.fillStyle = color
  for (let i = 0; i < n; i++) {
    const a = random() * 6.283
    const d = r * random() ** 0.6 * (1 + (random() < 0.1 ? 0.5 : 0))
    const s = 0.6 + random() * 2.2
    g.globalAlpha = 0.25 + random() * 0.5
    g.beginPath()
    g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, s, 0, 6.3)
    g.fill()
  }
  g.globalAlpha = 1
}

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return { c, g: must(c.getContext('2d')) }
}

/** A throw-up: fat leaning letters, double outline, highlight, drips. */
const piece = (word: string, palette: Array<string>, random: () => number) => {
  const w = 1024
  const h = 420
  const { c, g } = canvas(w, h)
  const [top = '', bottom = '', line = ''] = palette
  for (let i = 0; i < 7; i++) {
    spray(g, w * (0.1 + 0.8 * random()), h * (0.3 + 0.4 * random()), 130, bottom, 260, random)
  }
  g.font = '900 230px "Arial Rounded MT Bold", "Marker Felt", Impact, sans-serif'
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  const widths = Array.from(word).map((ch) => g.measureText(ch).width * 0.86)
  const total = widths.reduce((t, x) => t + x, 0)
  const fit = Math.min(1, (w * 0.86) / total)
  const layout: Array<{ ch: string; x: number; y: number; r: number; s: number }> = []
  let x = w / 2 - (total * fit) / 2
  Array.from(word).forEach((ch, i) => {
    layout.push({
      ch,
      x: x + (widths[i]! * fit) / 2,
      y: h * 0.48 + (i % 2 !== 0 ? -14 : 14) + random() * 10,
      r: (random() - 0.5) * 0.26,
      s: fit * (1.02 + random() * 0.16),
    })
    x += widths[i]! * fit
  })
  const each = (draw: (ch: string) => void) => {
    for (const l of layout) {
      g.save()
      g.translate(l.x, l.y)
      g.transform(1, l.r * 0.4, l.r - 0.12, 1, 0, 0)
      g.scale(l.s, l.s * 1.1)
      g.textAlign = 'center'
      draw(l.ch)
      g.restore()
    }
  }
  // Halo, drop block, ink, fill, shine.
  g.strokeStyle = '#fff'
  g.lineWidth = 62
  each((ch) => g.strokeText(ch, 0, 0))
  g.strokeStyle = line
  g.lineWidth = 40
  each((ch) => {
    for (let s = 0; s < 22; s += 4) {
      g.strokeText(ch, s, s)
    }
  })
  const fill = g.createLinearGradient(0, -120, 0, 110)
  fill.addColorStop(0, top)
  fill.addColorStop(0.52, top)
  fill.addColorStop(0.6, bottom)
  fill.addColorStop(1, bottom)
  each((ch) => {
    g.fillStyle = fill
    g.lineWidth = 12
    g.strokeStyle = fill
    g.strokeText(ch, 0, 0)
    g.fillText(ch, 0, 0)
  })
  for (const l of layout) {
    g.fillStyle = '#ffffffd0'
    g.beginPath()
    g.ellipse(l.x - 30 * l.s, l.y - 62 * l.s, 17 * l.s, 8 * l.s, -0.6, 0, 6.3)
    g.fill()
    if (random() < 0.7) {
      const dx = l.x + (random() - 0.5) * 60
      const len = 30 + random() * 90
      g.strokeStyle = random() < 0.5 ? line : bottom
      g.lineWidth = 7
      g.lineCap = 'round'
      g.beginPath()
      g.moveTo(dx, l.y + 70)
      g.lineTo(dx, Math.min(h - 6, l.y + 90 + len))
      g.stroke()
    }
  }
  return c
}

/** A one-line marker tag with an arrow or a crown. */
const tag = (word: string, color: string, random: () => number) => {
  const { c, g } = canvas(512, 256)
  g.font = 'italic 700 104px "Marker Felt", "Bradley Hand", "Comic Sans MS", cursive'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = g.strokeStyle = color
  g.lineCap = g.lineJoin = 'round'
  g.translate(256, 128)
  g.rotate(-0.1)
  const s = Math.min(1, 440 / g.measureText(word).width)
  g.scale(s, s)
  g.lineWidth = 6
  g.strokeText(word, 0, 0)
  g.fillText(word, 0, 0)
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.lineWidth = 9
  g.beginPath()
  g.moveTo(60, 208)
  g.quadraticCurveTo(250, 172, 440, 190)
  g.lineTo(415, 172)
  g.moveTo(440, 190)
  g.lineTo(418, 212)
  g.stroke()
  g.lineWidth = 7
  g.beginPath()
  g.moveTo(222, 60)
  g.lineTo(214, 22)
  g.lineTo(240, 42)
  g.lineTo(256, 12)
  g.lineTo(272, 42)
  g.lineTo(298, 22)
  g.lineTo(290, 60)
  g.closePath()
  g.stroke()
  spray(g, 256, 128, 200, color, 60, random)
  return c
}

const smiley = (random: () => number) => {
  // An end mill with a face, naturally.
  const { c, g } = canvas(400, 512)
  spray(g, 200, 256, 190, '#22d3ee', 500, random)
  g.lineJoin = g.lineCap = 'round'
  g.lineWidth = 16
  g.strokeStyle = '#160b1e'
  g.fillStyle = '#ffd60a'
  g.beginPath()
  g.roundRect(120, 40, 160, 220, 24)
  g.fill()
  g.stroke()
  g.fillStyle = '#e5e7eb'
  g.beginPath()
  g.roundRect(130, 255, 140, 210, 12)
  g.fill()
  g.stroke()
  g.lineWidth = 12
  for (let i = 0; i < 4; i++) {
    g.beginPath()
    g.moveTo(136, 330 + i * 46)
    g.quadraticCurveTo(200, 316 + i * 46, 264, 276 + i * 46)
    g.stroke()
  }
  g.fillStyle = '#160b1e'
  for (const x of [168, 232]) {
    g.beginPath()
    g.arc(x, 120, 15, 0, 6.3)
    g.fill()
  }
  g.beginPath()
  g.arc(200, 158, 42, 0.15, Math.PI - 0.15)
  g.closePath()
  g.fill()
  g.fillStyle = '#ff2e88'
  g.beginPath()
  g.roundRect(196, 176, 34, 46, 16)
  g.fill()
  g.stroke()
  return c
}

const sticker = (lines: Array<string>, bg: string, fg: string) => {
  const { c, g } = canvas(512, 220)
  g.fillStyle = '#fff'
  g.beginPath()
  g.roundRect(6, 6, 500, 208, 40)
  g.fill()
  g.fillStyle = bg
  g.beginPath()
  g.roundRect(20, 20, 472, 180, 28)
  g.fill()
  g.fillStyle = fg
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  lines.forEach((line, i) => {
    let size = lines.length > 1 ? 84 : 120
    do {
      g.font = `900 ${size}px Impact, "Arial Black", sans-serif`
    } while (g.measureText(line).width > 430 && (size -= 4) > 10)
    g.fillText(line, 256, 114 + (i - (lines.length - 1) / 2) * 82)
  })
  return c
}

const label = (name: string) => {
  // The part's own inspection tag.
  const { c, g } = canvas(640, 360)
  g.fillStyle = CREAM
  g.beginPath()
  g.roundRect(8, 8, 624, 344, 26)
  g.fill()
  g.lineWidth = 7
  g.strokeStyle = INK
  g.stroke()
  g.fillStyle = CORAL
  g.fillRect(8, 40, 624, 62)
  g.fillStyle = CREAM
  g.font = '900 46px Impact, "Arial Black", sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('INSPECTED BY BURR', 320, 73)
  g.fillStyle = INK
  let size = 92
  do {
    g.font = `900 ${size}px Impact, "Arial Black", sans-serif`
  } while (g.measureText(name.toUpperCase()).width > 570 && (size -= 4) > 16)
  g.fillText(name.toUpperCase(), 320, 170)
  const r = seeded(name.length * 7 + 3)
  for (let x = 60; x < 420;) {
    const w = 3 + r() * 9
    g.fillRect(x, 240, w, 82)
    x += w + 3 + r() * 7
  }
  g.font = '700 30px "Courier New", monospace'
  g.fillText('REV RAD', 520, 262)
  g.fillText('QTY 1', 520, 304)
  return c
}

/** Paint for walls and floors. Every patch is measured first, so nothing ever wraps round a corner. */
/** A picture stuck to the part: a plane with its own material. */
export type Decal = Mesh<PlaneGeometry, MeshStandardMaterial>

export const graffiti = async (park: Park, uniforms: ParkUniforms, pause: Pause) => {
  const random = seeded(23)
  const meshes: Array<Decal> = []
  const { field } = park
  const t = new Vector3()
  const basis = (normal: Vector3, turn: number) => {
    const z = normal.clone().normalize()
    const up = Math.abs(z.z) > 0.9 ? new Vector3(Math.sin(turn), Math.cos(turn), 0) : new Vector3(0, 0, 1)
    const x = new Vector3().crossVectors(up, z).normalize()
    return { x, y: new Vector3().crossVectors(z, x), z }
  }
  /** Is there a flat `w` by `h` patch here? */
  const fits = (at: Vector3, b: ReturnType<typeof basis>, w: number, h: number) => {
    for (let i = -3; i <= 3; i++) {
      for (let j = -2; j <= 2; j++) {
        t.copy(at)
          .addScaledVector(b.x, (i / 6) * w)
          .addScaledVector(b.y, (j / 4) * h)
        if (Math.abs(field.at(t)) > 0.16 || field.at(t.addScaledVector(b.z, 1.5)) < 1.2) {
          return false
        }
      }
    }
    return true
  }
  const hang = (
    image: HTMLCanvasElement,
    at: Vector3,
    b: ReturnType<typeof basis>,
    w: number,
    h: number,
    turn: number,
    glossy = false,
  ) => {
    const texture = new CanvasTexture(image)
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 8
    const material = patch(
      plain({
        map: texture,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      uniforms,
      1,
      `if (diffuseColor.a < 0.02) discard;
       rough = ${glossy ? '0.32' : '0.62'};
       ${glossy ? '' : 'diffuseColor.a *= smoothstep(0.26, 0.4, cloud(vPark * 0.45) + 0.05 * grain(vPark * 2.0));'}`,
      false,
    )
    const geometry = new PlaneGeometry(w, h)
    const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(b.x, b.y, b.z))
    if (Math.abs(b.z.z) <= 0.9) {
      q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), turn))
    }
    geometry.applyMatrix4(new Matrix4().compose(t.copy(at).addScaledVector(b.z, 0.035), q, new Vector3(1, 1, 1)))
    const mesh = new Mesh(geometry, material)
    mesh.receiveShadow = true
    mesh.renderOrder = 2
    meshes.push(mesh)
  }
  const used: Array<{ p: Vector3; r: number }> = []
  const wall = (image: HTMLCanvasElement, widths: Array<number>, tilt: number, glossy = false) => {
    let best: { p: Vector3; b: ReturnType<typeof basis>; w: number } | null = null
    let score = 0
    for (let n = 0; n < 260 && park.walls.length !== 0; n++) {
      const w = park.walls[(random() * park.walls.length) | 0]!
      if (Math.abs(w.normal.z) > 0.12) {
        continue
      }
      const b = basis(w.normal, 0)
      const p = w.point.clone()
      p.z += random() * 10 - 6
      const room = Math.min(50, ...used.map((u) => u.p.distanceTo(p) - u.r))
      for (const width of widths) {
        const h = (width * image.height) / image.width
        if (room < width / 2 + 2 || width + room * 0.3 <= score || !fits(p, b, width * 1.04, h * 1.04)) {
          continue
        }
        score = width + room * 0.3
        best = { p, b, w: width }
        break
      }
    }
    if (!best) {
      return
    }
    used.push({ p: best.p, r: best.w / 2 })
    hang(image, best.p, best.b, best.w, (best.w * image.height) / image.width, (random() - 0.5) * tilt, glossy)
  }
  const spots = park.floor.filter((p) => field.xyz(p.x, p.y, p.z + 6) > 4.5)
  const ground = (image: HTMLCanvasElement, widths: Array<number>, glossy = false) => {
    let best: { p: Vector3; b: ReturnType<typeof basis>; w: number } | null = null
    let score = 0
    for (let n = 0; n < 240 && spots.length !== 0; n++) {
      const p = spots[(random() * spots.length) | 0]!
      const b = basis(new Vector3(0, 0, 1), random() * 6.283)
      const room = Math.min(60, ...used.map((u) => u.p.distanceTo(p) - u.r))
      for (const width of widths) {
        const h = (width * image.height) / image.width
        if (room < width / 2 + 3 || width + room * 0.3 <= score || !fits(p, b, width, h)) {
          continue
        }
        score = width + room * 0.3
        best = { p, b, w: width }
        break
      }
    }
    if (!best) {
      return
    }
    used.push({ p: best.p, r: best.w / 2 })
    hang(image, best.p, best.b, best.w, (best.w * image.height) / image.width, 0, glossy)
  }
  const name = park.part.name.replace(/\.[a-z0-9]+$/i, '')
  const own = (n: number) => name.length + n
  const talk = factsOf(park.part)
  const stickers = [...stickersOf(talk), ...STICKERS.slice(3)]
  const art: Array<() => void> = [
    ...[...PIECES.slice(0, 6), steady(PIECES.slice(6), own(0)), steady(PIECES.slice(6), own(1))].map(
      (word, i) => () => wall(piece(word, PALETTES[i % PALETTES.length]!, random), [36, 30, 24, 18, 13], 0.1),
    ),
    () => wall(label(name), [15, 11, 8], 0.12, true),
    ...[
      ...GRAFFITI_TAGS.slice(0, 7),
      ...[0, 1, 2, 3].map((i) => steady([...tagsOf(talk), ...GRAFFITI_TAGS.slice(7)], own(i * 3))),
    ].map((word, i) => () => wall(tag(word, [CORAL, TEAL, INK, PINK][i % 4]!, random), [12, 9, 6], 0.4)),
    () => ground(smiley(random), [20, 15, 11]),
    () => ground(piece('BURR', PALETTES[0]!, random), [38, 28, 20]),
    () => ground(label(name), [13, 9], true),
    () => ground(sticker(['DEBURR', 'OR DIE'], INK, LIME), [10, 7], true),
    () => ground(piece('NO DWELL', PALETTES[1]!, random), [34, 26, 18]),
    () => ground(sticker(['I BRAKE FOR', 'TOLERANCES'], '#ff2e4d', '#fff'), [10, 7], true),
    () => ground(sticker(['THIS SIDE', 'UP (Z+)'], TEAL, CREAM), [10, 7], true),
    ...[0, 1, 2].map((i) => () => {
      const [bg = '', fg = ''] = [
        [SUNNY, INK],
        [CORAL, CREAM],
        [INK, SUNNY],
      ][i]!
      const image = sticker(steady(stickers, own(i * 4)), bg, fg)
      if (i !== 0) {
        ground(image, [10, 7], true)
      } else {
        wall(image, [10, 7], 0.2, true)
      }
    }),
    () => {
      const { who, line } = steady(ADVERTS, own(3))
      wall(sticker([who, line], '#1f5c93', '#fff'), [18, 13, 9], 0.05, true)
    },
  ]
  for (const make of art) {
    make()
    await pause()
  }
  return meshes
}
