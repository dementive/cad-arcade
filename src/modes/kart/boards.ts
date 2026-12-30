// The pictures on the boards beside the road: sponsors, warnings, turn arrows and the writing on the bench things.
import {
  type BufferGeometry,
  CylinderGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ADVERTS, DRAWERS } from '../../core/adverts'
import { fit, PAINTS } from '../../core/lettering'
import type { Part } from '../../core/part'
import { steady } from '../../core/shoptalk'
import { canvasTexture } from './models'
import { V } from './path'
import { clutter, type Prop } from './props'
import type { Track } from './track'

/** Ten sponsors, painted on one sheet. */
const SPONSORS = 10
export const sponsorSheet = (seed: number) =>
  canvasTexture(2048, 2000, (g) => {
    for (let i = 0; i < SPONSORS; i++) {
      const ad = steady(ADVERTS, seed * 7 + i * 5)
      const [bg = '', fg = ''] = PAINTS[(i + seed) % PAINTS.length]!
      const [x, y] = [(i % 2) * 1024, Math.floor(i / 2) * 400]
      g.fillStyle = bg
      g.fillRect(x, y, 1024, 400)
      g.strokeStyle = g.fillStyle = fg
      g.lineWidth = 10
      g.strokeRect(x + 18, y + 18, 988, 364)
      fit(g, ad.is === 'film' ? `“${ad.who}”` : ad.who, x + 50, y + 44, 924, 184, '900 $ "Arial Black", system-ui', 2)
      fit(g, ad.is === 'film' ? `${ad.line}. In cinemas` : ad.line, x + 50, y + 244, 924, 116, '700 $ system-ui', 2)
    }
  })
/** The quad of one sponsor on that sheet. */
export const sponsorQuad = (i: number) => {
  const g = new PlaneGeometry(7.4, 2.9)
  const uv = g.getAttribute('uv')
  for (let k = 0; k < 4; k++) {
    uv.setXY(k, ((i % 2) + uv.getX(k)) / 2, 1 - (Math.floor(i / 2) + 1 - uv.getY(k)) / 5)
  }
  return g
}

const MUGS = [
  'WORLD’S OKAYEST SETUP',
  'IT’S ONLY 0.05',
  'DAY SHIFT’S. YES, I CAN TELL',
  'COOLANT. DO NOT DRINK. AGAIN',
  'NUMBER ONE BORE',
]
const CANS = [
  ['TRAMP OIL No. 5', 'for her, for him, for Monday'],
  ['CUTTING FLUID', 'also: hinges, chains, tan'],
  ['LAYOUT BLUE', 'washes off by retirement'],
  ['WAY OIL', 'by the way'],
]
/** The writing on the mug, the cans and the tool chest. */
export const labels = (part: Part, track: Track, seed: number) => {
  const { plan } = track
  const props: Array<Prop> = plan.main ? plan.props : [...plan.props, ...clutter(part)]
  const texture = canvasTexture(1024, 1024, (g) => {
    g.fillStyle = '#efece0'
    g.fillRect(0, 0, 1024, 1024)
    g.fillStyle = '#23283d'
    DRAWERS.slice(0, 2).forEach((_, c) =>
      steady(DRAWERS, seed + c).forEach((t, r) =>
        fit(g, t, c * 512 + 20, r * 100 + 14, 472, 72, '800 $ ui-monospace, monospace'),
      ),
    )
    fit(g, steady(MUGS, seed), 40, 414, 944, 72, '800 $ "Arial Rounded MT Bold", system-ui')
    CANS.slice(0, 2).forEach((_, c) => {
      const [name = '', line = ''] = steady(CANS, seed + c)
      fit(g, name, 60, 516 + c * 256, 904, 130, '900 $ "Arial Black", system-ui')
      fit(g, line, 60, 660 + c * 256, 904, 70, '700 $ system-ui')
    })
  })
  const crop = (g: BufferGeometry, x: number, y: number, w: number, h: number, twice = 1) => {
    const uv = g.getAttribute('uv')
    for (let k = 0; k < uv.count; k++) {
      uv.setXY(
        k,
        (x + (twice > 1 ? (uv.getX(k) * twice) % 1.0001 : uv.getX(k)) * w) / 1024,
        1 - (y + (1 - uv.getY(k)) * h) / 1024,
      )
    }
    return g
  }
  /** Round something, once on each side. */
  const wrap = (r: number, h: number, z: number, x: number, y: number, w: number, tall: number) =>
    [0, Math.PI].map((a) =>
      crop(new CylinderGeometry(r, r, h, 40, 1, true, a, Math.PI), x, y, w, tall)
        .rotateX(Math.PI / 2)
        .translate(0, 0, z),
    )
  let boxes = 0
  let cans = 0
  const all = props.flatMap((p) => {
    const made =
      p.kind === 'mug'
        ? wrap(p.r + 0.25, p.h * 0.195, p.h * 0.52, 0, 400, 1024, 100)
        : p.kind === 'can'
          ? wrap(33.3, 76, 79, 0, 500 + 256 * (cans++ % 2), 1024, 256)
          : p.kind === 'toolbox'
            ? (
                [
                  [0, 34],
                  [36, 34],
                  [72, 44],
                  [118, 60],
                ] as const
              ).map(([z, h], r) =>
                crop(new PlaneGeometry(92, h * 0.48), ((boxes++ >> 2) % 2) * 512, (3 - r) * 100, 512, 100)
                  .rotateX(Math.PI / 2)
                  .translate(0, -95.4, z + 7 + h * 0.4),
              )
            : []
    const m = new Matrix4().compose(
      V(p.at[0], p.at[1], 'z' in p && p.z !== undefined ? p.z : plan.bench),
      new Quaternion().setFromAxisAngle(V(0, 0, 1), 'turn' in p ? (p.turn ?? 0) : 0),
      V(1, 1, 1),
    )
    return made.map((g) => g.applyMatrix4(m))
  })
  if (all.length === 0) {
    return null
  }
  const mesh = new Mesh(
    mergeGeometries(all),
    new MeshStandardMaterial({ map: texture, roughness: 0.6, metalness: 0, envMapIntensity: 0.6 }),
  )
  return { mesh, texture }
}
/** Nobody looks at the back of a sign. */
export const BACKS = [
  ['OP 2', 'NOT STARTED'],
  ['OTHER SIDE', 'IS THE GOOD SIDE'],
  ['WRONG WAY', 'OR A BOLD SHORTCUT'],
  ['UNMACHINED', 'AS SUPPLIED'],
  ['BACK OF SIGN', 'NOT ON DRAWING'],
]
export const backOf = (i: number) =>
  canvasTexture(512, 200, (g) => {
    g.fillStyle = '#b08a1a'
    g.fillRect(0, 0, 512, 200)
    g.fillStyle = '#2a2006'
    fit(g, BACKS[i]![0]!, 30, 24, 452, 90, '900 $ "Arial Narrow", system-ui')
    fit(g, BACKS[i]![1]!, 30, 122, 452, 50, '700 $ ui-monospace, monospace')
  })

/** The yellow board with a heavy black edge that every sign here shares. */
const yellow = (g: CanvasRenderingContext2D, w: number, h: number) => {
  g.fillStyle = '#ffd21f'
  g.fillRect(0, 0, w, h)
  g.strokeStyle = g.fillStyle = '#15171f'
  g.lineWidth = 14
  g.strokeRect(14, 14, w - 28, h - 28)
}
/** Chevrons for a bend: they point the way it turns. */
export const turnArt = (dir: number) =>
  canvasTexture(512, 400, (g) => {
    yellow(g, 512, 400)
    g.lineWidth = 46
    g.lineCap = 'butt'
    g.lineJoin = 'miter'
    for (const x of [150, 290]) {
      g.beginPath()
      for (const [px, py] of [
        [-60, -110],
        [60, 0],
        [-60, 110],
      ] as const) {
        g[px === -60 && py < 0 ? 'moveTo' : 'lineTo'](256 + (x - 256 + px) * dir, 200 + py)
      }
      g.stroke()
    }
  })
/** A warning before something: the thing in big letters and a machinist's remark. */
const WARNINGS: Record<string, [string, string]> = {
  jump: ['JUMP', 'GAP IN THE FIXTURE'],
  mill: ['MILL', 'NOT A TOY'],
  jet: ['COOLANT', 'HOLD ON'],
  ball: ['BALL', 'LOOSE ON BENCH'],
}
export const warnArt = (kind: string) =>
  canvasTexture(640, 440, (g) => {
    yellow(g, 640, 440)
    const [big, small] = WARNINGS[kind] ?? ['CAUTION', 'SHARP']
    g.fillStyle = '#15171f'
    g.beginPath()
    g.moveTo(320, 44)
    g.lineTo(380, 150)
    g.lineTo(260, 150)
    g.closePath()
    g.fill()
    g.fillStyle = '#ffd21f'
    g.fillRect(314, 80, 12, 38)
    g.fillRect(314, 126, 12, 12)
    g.fillStyle = '#15171f'
    fit(g, big, 50, 180, 540, 140, '900 $ "Arial Black", system-ui', 2)
    fit(g, small, 50, 328, 540, 70, '800 $ ui-monospace, monospace', 2)
  })
/** START and FINISH over the line, chequered at both ends. */
export const startArt = () =>
  canvasTexture(1024, 160, (g) => {
    g.fillStyle = '#15171f'
    g.fillRect(0, 0, 1024, 160)
    for (const x0 of [0, 928]) {
      for (let x = 0; x < 3; x++) {
        for (let y = 0; y < 5; y++) {
          g.fillStyle = (x + y) % 2 !== 0 ? '#f4f6f8' : '#15171f'
          g.fillRect(x0 + x * 32 - (x0 !== 0 ? 0 : 0), y * 32, 32, 32)
        }
      }
    }
    g.fillStyle = '#f4f6f8'
    fit(g, 'START / FINISH', 130, 28, 764, 104, '900 $ "Arial Black", system-ui', 2)
  })
/** The tag with a place's name and a note, as drawn before. */
export const tagArt = (name: string, note: string) =>
  canvasTexture(768, 300, (g) => {
    yellow(g, 768, 300)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '900 104px ui-rounded, system-ui'
    const notes = note.split('\n').filter(Boolean)
    g.fillText(name.toUpperCase(), 384, [154, 116, 90][notes.length]!, 700)
    g.font = `700 ${notes.length > 1 ? 54 : 58}px ui-monospace, monospace`
    notes.forEach((text, k) => g.fillText(text, 384, notes.length > 1 ? 174 + k * 62 : 218, 700))
  })
