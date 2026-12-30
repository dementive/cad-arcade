import { must } from '../../core/must'
import {
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  Float32BufferAttribute,
  GreaterDepth,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Quaternion,
  Scene,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three'
import { course, type Course } from './built'
import { type Body, HALF } from './base'
import type { Frame } from './terrain'
import type { Feat, Trip } from './tour'
import { frameOf, pathOf, type Track } from './tracks'
import { angles, stand } from './view'

/* Large plain pictures of the roads, to judge them by eye: scripts/line-roads.mjs. */

const WORDS: Record<Feat, [string, string] | string> = {
  spiral: ['Spiral down a boss', 'Spiral up a boss'],
  bore: ['Spiral down the bore', 'Spiral up the bore'],
  plunge: ['Ledge down the pocket wall', 'Ledge up the pocket wall'],
  mountain: ['Ledge down the outside', 'Ledge up the outside'],
  lap: 'Lap of a boss',
  slalom: 'Slalom',
  canyon: 'Slot run',
  shelf: 'Along the step',
  rim: 'Along the rim',
  hole: 'Round the hole',
  bridge: 'Bridge',
  over: 'Bridge over its own road',
  fall: ['Straight down the wall', 'Straight up the wall'],
  summit: 'Summit',
  gate: 'Through the hole',
  drill: 'Tunnel',
  helix: 'Round the shaft',
  thread: 'Over the thread',
  teeth: 'Over the teeth',
  shoulder: ['Down the shoulder', 'Up the shoulder'],
}
const SIDES: Record<string, string> = {
  top: 'top side',
  bottom: 'under side',
  front: 'front side',
  back: 'back side',
  left: 'left side',
  right: 'right side',
}
const words = (t: Trip, p: Trip['pieces'][number]) => {
  const w = WORDS[p.type]
  return typeof w === 'string' ? w : w[t.z[p.to]! > t.z[p.from]! ? 1 : 0]
}
let gl: WebGLRenderer | null = null
const [A, B] = [new Color('#16d9ff'), new Color('#ff5426')]

const strip = (c: Course, lift: number, from = 0, to = c.p.length - 1) => {
  const [pos, col]: [Array<number>, Array<number>] = [[], []]
  const tint = new Color()
  const at = (i: number, x: number) =>
    c.p[i]!.clone()
      .addScaledVector(c.b[i]!, x * c.u)
      .addScaledVector(c.n[i]!, lift * c.u)
  const put = (i: number, x: number, dark: number) => {
    pos.push(...at(i, x).toArray())
    tint
      .copy(A)
      .lerp(B, i / (c.p.length - 1))
      .multiplyScalar(dark)
    col.push(tint.r, tint.g, tint.b)
  }
  const bands: Array<[number, number, number]> = [
    [-HALF, -HALF * 0.78, 1],
    [-HALF * 0.78, HALF * 0.78, 0.42],
    [HALF * 0.78, HALF, 1],
  ]
  for (let i = from; i < to; i++) {
    for (const [x0, x1, k] of bands) {
      put(i, x0, k)
      put(i, x1, k)
      put(i + 1, x1, k)
      put(i, x0, k)
      put(i + 1, x1, k)
      put(i + 1, x0, k)
    }
  }
  // Which way they go.
  for (let i = 8; i + 5 < c.p.length; i += 9) {
    if (i < from || i + 5 > to || c.n[i]!.dot(c.n[i + 4]!) < 0.9) {
      continue
    }
    const mark = (k: number, x: number) => {
      pos.push(
        ...c.p[k]!.clone()
          .addScaledVector(c.b[k]!, x * c.u)
          .addScaledVector(c.n[k]!, (lift + 0.02) * c.u)
          .toArray(),
      )
      tint
        .copy(A)
        .lerp(B, i / (c.p.length - 1))
        .lerp(new Color('#fff'), 0.45)
      col.push(tint.r, tint.g, tint.b)
    }
    for (const s of [-1, 1]) {
      mark(i, s * 0.32)
      mark(i + 1, s * 0.32)
      mark(i + 3, 0)
      mark(i + 1, s * 0.32)
      mark(i + 4, 0)
      mark(i + 3, 0)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

/** What is worth pointing at, in the order it comes: one of each kind, the best ones. */
export const highlights = (trip: Trip) => {
  const best = new Map<Feat, Trip['pieces'][number]>()
  for (const p of trip.pieces) {
    if (p.value >= 3 && !((best.get(p.type)?.value ?? NaN) >= p.value)) {
      best.set(p.type, p)
    }
  }
  return [...best.values()]
    .sort((a, b) => b.value - a.value)
    .slice(0, 6)
    .sort((a, b) => a.from + a.to - b.from - b.to)
    .map((p, i) => ({ p, n: i + 1 }))
}
export interface Look {
  W: number
  H: number
  dir: Vector3
  seen: Uint8Array
  title: string
  note?: string
  labels?: boolean
}
export const poster = (
  part: Body,
  s: Frame,
  c: Course,
  trip: Trip,
  { W, H, dir, seen, title, note, labels = true }: Look,
) => {
  gl ??= new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  gl.setPixelRatio(1)
  gl.setSize(W, H)
  gl.shadowMap.enabled = true
  gl.shadowMap.type = PCFShadowMap
  const { u } = c
  const up = s.d
  const scene = new Scene()
  scene.background = new Color('#18203a')
  scene.add(new HemisphereLight('#e6eeff', '#4a5068', 1.25))
  const size = part.size.length()
  const { eye, target, far } = stand(part, c, dir, up, W / H, 34)
  const cam = new PerspectiveCamera(34, W / H, far * 0.05, far + size * 2)
  cam.up.copy(up)
  cam.position.copy(eye)
  cam.lookAt(target)
  cam.updateMatrixWorld()
  const right = new Vector3().crossVectors(up, dir).normalize()
  const sun = new DirectionalLight('#fff4e2', 2.6)
  sun.position
    .copy(part.center)
    .addScaledVector(up, size)
    .addScaledVector(right, -size * 0.45)
    .addScaledVector(dir, size * 0.1)
  sun.target.position.copy(part.center)
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  const sc = sun.shadow.camera
  ;[sc.left, sc.right, sc.top, sc.bottom, sc.near, sc.far] = [
    -size * 0.6,
    size * 0.6,
    size * 0.6,
    -size * 0.6,
    1,
    size * 2.4,
  ]
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.4
  scene.add(sun, sun.target)
  const junk: Array<BufferGeometry | Material> = []
  const add = (g: BufferGeometry, m: Material, shade = true, order = 0) => {
    const x = new Mesh(g, m)
    x.castShadow = x.receiveShadow = shade
    x.renderOrder = order
    scene.add(x)
    junk.push(m)
    if (g !== part.geometry) {
      junk.push(g)
    }
    return x
  }
  add(
    part.geometry,
    new MeshStandardMaterial({
      color: '#aab3c4',
      roughness: 0.65,
      metalness: 0.15,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    }),
  )
  const edges = new EdgesGeometry(part.geometry, 28)
  const pen0 = new LineBasicMaterial({ color: '#2a3148' })
  scene.add(new LineSegments(edges, pen0))
  junk.push(edges, pen0)
  add(c.decks, new MeshStandardMaterial({ color: '#39435a', roughness: 0.6, metalness: 0.3, side: DoubleSide }))
  add(c.frame, new MeshStandardMaterial({ color: '#e0a02a', roughness: 0.55, metalness: 0.2, side: DoubleSide }))
  add(c.holes, new MeshBasicMaterial({ color: '#070a14', side: DoubleSide }), false)
  const top = strip(c, 0.05)
  add(
    top,
    new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.8,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  // What is hidden shows through, faintly.
  const ghost = add(
    top,
    new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.32,
      depthFunc: GreaterDepth,
      depthWrite: false,
      side: DoubleSide,
    }),
    false,
    5,
  )
  ghost.renderOrder = 5
  // Where they land and what they are after.
  const place = (i: number, make: (g: Group) => void) => {
    const g = new Group()
    make(g)
    g.scale.setScalar(u)
    g.position.copy(c.p[i]!)
    g.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), c.n[i]!))
    g.traverse((x) => x instanceof Mesh && (x.castShadow = x.receiveShadow = true))
    scene.add(g)
  }
  const solid = (color: string, glow = 0) =>
    new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.6 })
  place(0, (g) => {
    const pad = new Mesh(new CylinderGeometry(1.15, 1.25, 0.16, 32).rotateX(Math.PI / 2), solid('#26406a'))
    const ring = new Mesh(new TorusGeometry(0.95, 0.09, 8, 40), solid('#16d9ff', 0.9))
    ring.position.z = 0.12
    const disc = new Mesh(new CircleGeometry(0.45, 24), solid('#16d9ff', 0.8))
    disc.position.z = 0.1
    g.add(pad, ring, disc)
  })
  place(c.p.length - 1, (g) => {
    const pad = new Mesh(new CylinderGeometry(1.15, 1.25, 0.16, 6).rotateX(Math.PI / 2), solid('#5a2a20'))
    const hut = new Mesh(new CylinderGeometry(0.62, 0.8, 0.9, 6).rotateX(Math.PI / 2), solid('#ff5426', 0.25))
    hut.position.z = 0.5
    const roof = new Mesh(new ConeGeometry(0.72, 0.5, 6).rotateX(Math.PI / 2), solid('#ffd9c8'))
    roof.position.z = 1.2
    g.add(pad, hut, roof)
  })
  gl.render(scene, cam)
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const pen = must(canvas.getContext('2d'))
  pen.drawImage(gl.domElement, 0, 0)
  const on = (v: Vector3): [number, number] => {
    const q = v.clone().project(cam)
    return [((q.x + 1) / 2) * W, ((1 - q.y) / 2) * H]
  }
  if (labels) {
    const items: Array<{ at: [number, number]; text: string; color: string; hid: boolean }> = [
      {
        at: on(c.p[0]!.clone().addScaledVector(c.n[0]!, u * 0.4)),
        text: 'They land here',
        color: '#16d9ff',
        hid: false,
      },
      {
        at: on(c.p[c.p.length - 1]!.clone().addScaledVector(c.n[c.p.length - 1]!, u * 1.2)),
        text: 'Your base',
        color: '#ff7a52',
        hid: false,
      },
    ]
    for (const { p, n } of highlights(trip)) {
      // Where the piece is best seen.
      let best = (p.from + p.to) >> 1
      if ((seen[best] ?? 0) === 0) {
        for (let k = p.from; k <= p.to; k++) {
          if (
            (seen[k] ?? 0) !== 0 &&
            ((seen[best] ?? 0) === 0 || Math.abs(k - (p.from + p.to) / 2) < Math.abs(best - (p.from + p.to) / 2))
          ) {
            best = k
          }
        }
      }
      items.push({
        at: on(c.p[best]!),
        text: `${n}  ${words(trip, p)}`,
        color: '#ffffff',
        hid: (seen[best] ?? 0) === 0,
      })
    }
    const [size1, line] = [Math.round(H / 46), Math.round(H / 30)]
    pen.font = `600 ${size1}px "Avenir Next", sans-serif`
    const mid = items.reduce((a, q) => a + q.at[0], 0) / items.length
    for (const right of [false, true]) {
      const list = items.filter((q) => q.at[0] > mid === right).sort((a, b) => a.at[1] - b.at[1])
      let y = H * 0.12
      const ys = list.map((q) => (y = Math.max(y + line * 1.35, q.at[1])))
      const over = ys.length !== 0 ? ys[ys.length - 1]! - H * 0.95 : 0
      if (over > 0) {
        for (let k = ys.length - 1, lim = H * 0.95; k >= 0; k--, lim -= line * 1.35) {
          ys[k] = Math.min(ys[k]!, lim)
        }
      }
      list.forEach((q, k) => {
        const w = pen.measureText(q.text).width
        const x = right ? W - w - 26 : 26
        pen.strokeStyle = q.color
        pen.globalAlpha = q.hid ? 0.5 : 0.85
        pen.lineWidth = 1.6
        pen.beginPath()
        pen.moveTo(...q.at)
        pen.lineTo(right ? x - 12 : x + w + 12, ys[k]!)
        pen.stroke()
        pen.beginPath()
        pen.arc(...q.at, 5, 0, 7)
        pen.fillStyle = q.color
        pen.fill()
        pen.globalAlpha = 0.86
        pen.fillStyle = '#0c1226'
        pen.beginPath()
        pen.roundRect(x - 12, ys[k]! - line / 2, w + 24, line, 7)
        pen.fill()
        pen.globalAlpha = 1
        pen.fillStyle = q.color
        pen.textBaseline = 'middle'
        pen.fillText(q.text, x, ys[k]! + 1)
      })
    }
  }
  pen.textBaseline = 'alphabetic'
  pen.fillStyle = '#fff'
  pen.font = `700 ${Math.round(H / 26)}px "Avenir Next", sans-serif`
  pen.fillText(title, 26, H / 18)
  if (note) {
    pen.font = `500 ${Math.round(H / 56)}px "Avenir Next", sans-serif`
    pen.fillStyle = '#9fb0d8'
    pen.fillText(note, 26, H / 18 + H / 38)
  }
  // The geometry of the course stays: it is drawn from two sides.
  for (const j of junk) {
    if (j !== c.decks && j !== c.frame && j !== c.holes) {
      j.dispose()
    }
  }
  return canvas
}

/** All pictures of the roads of one part: one large picture each with the other side in a corner, or all of them small. */
export const sheets = (
  part: Body,
  tracks: Array<Track>,
  small: boolean,
  base: string,
): Array<{ file: string; url: string; info: string }> => {
  const out: Array<{ file: string; url: string; info: string }> = []
  const page = document.createElement('canvas')
  const [w, h] = [1000, 640]
  page.width = w * 2
  page.height = h * Math.ceil(tracks.length / 2)
  tracks.forEach((t, k) => {
    const s = frameOf(part, t.setup, t.r)
    const c = course(part, s, pathOf(t.trip), t.u)
    const [a, b] = angles(part, s, c)
    const o = t.trip.notes
    const info = `${t.score.toFixed(0)} ${t.setup} u${t.u.toFixed(1)} long ${o.length.toFixed(0)} cover ${(o.cover ?? 0).toFixed(1)} plain ${o.plain.toFixed(0)} pins ${o.pins} rim ${o.rim.toFixed(2)} spread ${o.spread.toFixed(2)} passed ${o.passed} seen ${(a.share * 100).toFixed(0)}% floats ${c.floats} clips ${c.clips}`
    const all = `${info} | ${t.trip.pieces.map((p) => `${p.type}:${p.value.toFixed(0)}`).join(' ')}`
    if (small) {
      must(page.getContext('2d')).drawImage(
        poster(part, s, c, t.trip, { W: w, H: h, dir: a.dir, seen: a.seen, title: `${base} #${k + 1}`, note: info }),
        (k % 2) * w,
        Math.floor(k / 2) * h,
      )
      out.push({ file: `${base} top`, url: '', info: all })
      return
    }
    // The road large, and beside it the other side and what is on the way.
    const [W, H, side] = [1720, 1240, 680]
    const canvas = document.createElement('canvas')
    canvas.width = W + side
    canvas.height = H
    const pen = must(canvas.getContext('2d'))
    pen.fillStyle = '#111830'
    pen.fillRect(0, 0, W + side, H)
    pen.drawImage(poster(part, s, c, t.trip, { W, H, dir: a.dir, seen: a.seen, title: '' }), 0, 0)
    pen.drawImage(
      poster(part, s, c, t.trip, { W: side - 40, H: 520, dir: b.dir, seen: b.seen, title: '', labels: false }),
      W + 20,
      H - 540,
    )
    const say = (text: string, x: number, y: number, size: number, color: string, weight = 600) => {
      pen.font = `${weight} ${size}px "Avenir Next", sans-serif`
      pen.fillStyle = color
      pen.fillText(text, x, y)
    }
    say(t.name ?? `${k + 1}`, W + 34, 84, 58, '#ffffff', 700)
    say(`${base}, ${t.level?.toLowerCase() ?? ''}`, W + 34, 130, 28, '#9fb0d8')
    say(
      `${SIDES[t.setup] ?? 'the shaft, lying down'}, road ${o.length.toFixed(0)} long`,
      W + 34,
      168,
      22,
      '#6f80aa',
      500,
    )
    let y = 232
    say('They land here', W + 34, y, 28, '#16d9ff')
    for (const { p, n } of highlights(t.trip)) {
      say(`${n}   ${words(t.trip, p)}`, W + 34, (y += 48), 28, '#ffffff')
    }
    say('Your base', W + 34, y + 48, 28, '#ff7a52')
    say('From the other side', W + 34, H - 556, 20, '#6f80aa', 500)
    out.push({
      file: `${base} ${k + 1}`,
      url: canvas.toDataURL('image/jpeg', 0.88),
      info: `${t.name ?? ''} (${t.level ?? ''}) ${all}`,
    })
  })
  if (small) {
    const url = page.toDataURL('image/jpeg', 0.85)
    for (const o of out) {
      o.url = url
    }
  }
  return out
}
