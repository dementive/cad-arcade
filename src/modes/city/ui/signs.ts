/** Everything in the city that can be read, on one sheet: big boards are 512 by 256, long ones 512 by 128, small ones half a long one. */
import { TOUCH } from '../../../core/phone'
import { must, or } from '../../../core/must'
import type { Steps } from '../plan/pace'
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DynamicDrawUsage,
  Group,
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
import { ADVERTS } from '../../../core/adverts'
import { fit, PAINTS } from '../../../core/lettering'
import { allFor, fill, fits, holidays, steady, type Words } from '../../../core/shoptalk'
import type { Level } from '../plan/build'
import { loreBoards } from '../plan/lore'
import { HITS, type Uniforms } from '../render/shaders'
import { thereness } from '../render/lods'
import { relight } from '../render/shade'
import type { StreetMap } from '../streets/streetmap'
import { BUS_ENDS, BUS_LINES, doorName } from './words'
const [W, H] = [4096, 2688]
/** How large it is really painted. */
const FINE = TOUCH ? 0.5 : 1
type Size = 'big' | 'long' | 'small'
type Pen = CanvasRenderingContext2D
interface Cell {
  x: number
  y: number
  w: number
  h: number
}
class Sheet {
  canvas = Object.assign(document.createElement('canvas'), { width: W * FINE, height: H * FINE })
  g: Pen = must(this.canvas.getContext('2d'))
  private big = 0
  private long = 0
  private half: Cell | null = null
  private readonly seen = new Map<string, Cell>()
  constructor() {
    this.g.scale(FINE, FINE)
    this.g.fillStyle = '#4a4d54'
    this.g.fillRect(0, 0, W, H)
  }
  /** The same sign is only painted once. Null when the sheet is full. */
  add(key: string, size: Size, draw: (g: Pen, w: number, h: number) => void): Cell | null {
    const old = this.seen.get(key)
    if (old) {
      return old
    }
    // Boards fill the sheet from the top, long ones from the bottom. One long row is left plain, for posts and backs.
    let cell = size === 'small' ? this.half : null
    this.half = cell ? null : this.half
    if (!cell) {
      const n = size === 'big' ? this.big++ : this.long++
      if (n >= (size === 'big' ? 48 : 64)) {
        return null
      }
      cell =
        size === 'big'
          ? { x: (n % 8) * 512, y: Math.floor(n / 8) * 256, w: 512, h: 256 }
          : { x: (n % 8) * 512, y: H - 256 - Math.floor(n / 8) * 128, w: 512, h: 128 }
      if (size === 'small') {
        this.half = { ...cell, x: cell.x + 256, w: 256 }
        cell.w = 256
      }
    }
    const { g } = this
    g.save()
    g.translate(cell.x, cell.y)
    g.beginPath()
    g.rect(0, 0, cell.w, cell.h)
    g.clip()
    draw(g, cell.w, cell.h)
    g.restore()
    this.seen.set(key, cell)
    return cell
  }
}
const PLAIN = { x: 40, y: H - 90, w: 20, h: 20 }
const BLACK = '"Arial Black", "Avenir Next Condensed", Impact, sans-serif'
const SANS = '"Avenir Next Condensed", "Arial Narrow", system-ui, sans-serif'

const board = (g: Pen, w: number, h: number, bg: string, fg: string, head: string, line = '', font = BLACK) => {
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  g.strokeStyle = g.fillStyle = fg
  // Laid out for a board 512 wide.
  const k = w / 512
  g.lineWidth = 5 * k
  g.strokeRect(9 * k, 9 * k, w - 18 * k, h - 18 * k)
  fit(g, head, 24 * k, 20 * k, w - 48 * k, line ? h * 0.46 : h - 40 * k, `900 $ ${font}`, 2)
  if (line) {
    fit(g, line, 24 * k, h * 0.55, w - 48 * k, h * 0.35, `700 $ ${SANS}`, 2)
  }
}

/** What people paint on a hoarding. */
const HOARDINGS: Array<[string, string]> = [
  ['PHASE 2', 'On time since the date was removed'],
  ['COMING SOON', 'A second setup'],
  ['HARD HATS', 'Must be worn. Ideally on the head'],
  ['CONSIDERATE BUILDERS', 'We think about you. Then we drill'],
  ['THIS SITE HAS WORKED', '0 days without a revision'],
  ['ARTIST’S IMPRESSION', 'The artist has not seen the drawing'],
]
const STONES = [
  ['M3', 'So close to the bottom'],
  ['¼-20', 'He went in straight'],
  ['M2', 'Taken by a gentle hand'],
  ['HERE LIES HALF OF M6', 'The other half is in the part'],
  ['REAMER, 8H7', 'Used once as a drill'],
  ['5/16', 'Metric hole. Nobody told him'],
]
/** Yellow, triangular in spirit. */
const WARNINGS: Array<[string, string]> = [
  ['UNGUARDED EDGE', 'It is on the drawing'],
  ['NO THROUGH ROAD', 'Blind hole'],
  ['CAUTION', 'Surface may be flat'],
  ['SLOW', 'F200 past the school'],
  ['MIND YOUR HEAD', 'Spindle clearance: some'],
  ['DIVERSION', 'Follow the leader line'],
  ['WEIGHT LIMIT', 'You. Yes, you'],
  ['NO CLIMB MILLING', 'Between 10 p.m. and 6 a.m.'],
  ['BEWARE', 'Of the burr'],
  ['ROAD WORKS', 'Sometimes'],
]
const FACTS: Array<[string, string]> = [
  ['WELCOME TO {name}', '{size}. Please drive within it'],
  ['{holes} HOLES', 'You are now leaving one'],
  ['Ø{bore} VIEWPOINT', 'Bring somebody to hold on to'],
  ['Ø{tiny} MUSEUM', 'The smallest hole in town. Seats one'],
  ['THIN WALL {wall} mm', 'No heavy vehicles, no heavy sighs'],
  ['{corners} SHARP CORNERS', 'And not one end mill to blame'],
  ['THE {pocket} mm POCKET', 'Way down: yes. Way up: ask'],
  ['{mass} TOTAL', 'Including you. Thank you for waiting'],
  ['{same} HOLES OF Ø{samed}', 'Yours is the other one'],
  ['{faces} FACES', 'Smile, one of them is watching'],
]
const FESTIVE: Array<[string, string]> = [
  ['MERRY CHRISTMAS', 'Unless otherwise specified'],
  ['SANTA STOP HERE', 'Chimney is H7. You are not h6'],
  ['NEW YEAR SALE', 'Last year’s revision, 50% off'],
  ['LIGHTS SWITCHED ON', 'By the night shift, by accident'],
]
const MENUS: Array<[string, string]> = [
  ['TODAY: SOUP', 'Same soup. Topped up'],
  ['PUB TRIVIA 8 PM', 'Bring your own bore gauge'],
  ['COFFEE', 'Drip, flood or mist'],
  ['PIE', 'π, to three places'],
  ['NO GARY', 'Not after last time'],
  ['OPEN', 'Within limits'],
  ['HALF PRICE', 'Slightly undersize'],
  ['TRY OUR', 'Chips. The potato ones'],
]
const VANS: Array<[string, string]> = [
  ['OVERHANG & SONS', 'LONG LOADS, SHORT PRAYERS'],
  ['POST & PROCESSOR', 'IT LEFT HERE FINE'],
  ['BURR & SON', 'EMERGENCY DEBURRING'],
  ['LAST HOLE TAPS', 'EXTRACTION. DAY AND NIGHT'],
  ['DRIP & TRAY', 'COOLANT. SOUP. NEVER BOTH'],
  ['TRAM & TRAM', 'WE WILL SQUARE YOU UP'],
  ['SHIM DIRECT', 'A LITTLE SOMETHING UNDERNEATH'],
  ['NO TOOLS LEFT', 'IN THIS VAN OVERNIGHT, GARY'],
]
/** At the foot of things with names. */
const PLAQUES: Record<string, string> = {
  'City Hall': '0.01 taller than the drawing',
  'Tolerance Primary School': 'Class size 30, +0/−1',
  'Cemetery of Broken Taps': 'No drilling',
  'Lake Coolant': 'No swimming, no sipping',
  'Big Bore': 'Wound by hand, reamed to size',
  'Temple of Datum A': 'You are here. Everything is from here',
  'Home of FC Runout': 'Est. off-center',
  'Monument to the First End Mill': 'He plunged, so we could pocket',
  'Our Lady of Perpetual Rework': 'Sunday: op 10, op 20, tea',
  'Phase 2 (delayed since Phase 1)': 'Mind the gap in funding',
  'Castle Counterbore': 'Seat of the Duke of M8',
  'Bearing Fair': 'You must be this tall, ±0.1',
  'Coolant Springs': 'Shower first. And after',
  'Zero-Zero International (G54)': 'Departures. G55 is next door',
  'Spindle Aerospace': 'Stand back 3 mm',
  'Runout Raceway': 'All corners radiused',
}

/** One readable thing. It faces along (nx, ny); `z` is its lower edge. */
interface Sign {
  x: number
  y: number
  z: number
  nx: number
  ny: number
  w: number
  h: number
  cell: Cell
  /** Posts down to here. */
  foot?: number | undefined
  /** Read from both sides. */
  twice?: boolean | undefined
  /** Lights up at night: 1 for a lit board, 0 for paint. */
  glow: number
}
/** A front door and what is behind it, from whichever description of the city there is. */
interface Front {
  id: number
  use: string
  name: string
  /** On the wall, at pavement height. */
  x: number
  y: number
  z: number
  nx: number
  ny: number
  /** How wide the wall is, and how high the building. */
  wide: number
  high: number
}

const hash = (i: number) => (Math.imul(i + 7, 2654435761) >>> 0) % 100003

/** The doors of the city. `map` is the shared street map; without one, the spots the builders left will do. */
const fronts = (level: Level, map?: StreetMap): Array<Front> => {
  if (map) {
    return map.buildings.map((b) => {
      let best = { d: Infinity, x: b.door.x, y: b.door.y, nx: 0, ny: -1, wide: 1 }
      b.footprint.forEach(([ax, ay], i) => {
        const [bx, by] = b.footprint[(i + 1) % b.footprint.length]!
        const long = or(Math.hypot(bx - ax, by - ay), 1)
        const [dx, dy] = [(bx - ax) / long, (by - ay) / long]
        const s = Math.min(long, Math.max(0, (b.door.x - ax) * dx + (b.door.y - ay) * dy))
        const d = Math.hypot(ax + dx * s - b.door.x, ay + dy * s - b.door.y)
        // Anticlockwise, so out is to the right.
        if (d < best.d) {
          best = { d, x: ax + dx * s, y: ay + dy * s, nx: dy, ny: -dx, wide: long }
        }
      })
      return {
        id: b.id,
        use: b.use,
        name: b.name,
        x: best.x,
        y: best.y,
        z: b.z,
        nx: best.nx,
        ny: best.ny,
        wide: best.wide,
        high: b.height,
      }
    })
  }
  return level.spots.flatMap((s, id) => {
    if (!s.door || s.bracket) {
      return []
    }
    const [dx, dy] = [s.door[0] - s.x, s.door[1] - s.y]
    const d = Math.hypot(dx, dy)
    return d > 0.2
      ? [
          {
            id,
            use: s.kind,
            name: s.name ?? '',
            x: s.x + (dx / d) * (d - 0.12),
            y: s.y + (dy / d) * (d - 0.12),
            z: s.z,
            nx: dx / d,
            ny: dy / d,
            wide: s.r * 1.6,
            high: s.h,
          },
        ]
      : []
  })
}

const within = (p: Array<[number, number]>, x: number, y: number) =>
  p.reduce((q, [ax, ay], i) => {
    const [bx, by] = p[(i + 1) % p.length]!
    return ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax) ? !q : q
  }, false)
/** Decides what is written where. No drawing on the ground: everything stands beside a door, a road or a landmark. */
function* compose(level: Level, part: Words, sheet: Sheet, map?: StreetMap): Steps<Array<Sign>> {
  const talk: Words = { ...part, ...level.talk }
  const out: Array<Sign> = []
  const room = (x: number, y: number, r: number) => out.every((s) => Math.hypot(s.x - x, s.y - y) > r)
  const level0 = (x: number, y: number, z: number) => Math.abs(level.field.heightAt(x, y) - z) < 0.12
  const built = (x: number, y: number, r: number) =>
    map
      ? map.buildings.some((b) => b.footprint.some(([a, c]) => Math.hypot(a - x, c - y) < r))
      : level.spots.some((s) => Math.hypot(s.x - x, s.y - y) < s.r + r)
  // Where people and cars go, in squares of one unit, so nothing is planted in their way.
  const busy = new Map<string, Array<[number, number, number, number]>>()
  const mark = (pts: ReadonlyArray<ReadonlyArray<number>>, r: number) =>
    pts.forEach((b, i) => {
      const a = pts[Math.max(0, i - 1)]!
      const n = Math.max(1, Math.ceil(Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!) / 0.25))
      for (let j = 1; j <= n; j++) {
        const [x = 0, y = 0, z = 0] = [0, 1, 2].map((c) => a[c]! + ((b[c]! - a[c]!) * j) / n)
        const key = `${Math.floor(x)},${Math.floor(y)}`
        const list = busy.get(key)
        if (list) {
          list.push([x, y, z, r])
        } else {
          busy.set(key, [[x, y, z, r]])
        }
      }
    })
  if (map) {
    for (const l of map.lanes) {
      mark(l.path.pts, l.width / 2 + 0.08)
    }
    for (const l of map.walks) {
      if (l.kind !== 'lift' && !l.tunnel) {
        mark(l.path.pts, l.width / 2 + 0.03)
      }
    }
    for (const p of map.parking) {
      mark([[p.x, p.y, p.z]], 0.55)
    }
    for (const b of map.buildings) {
      mark(
        [...b.footprint, b.footprint[0]!].map(([x, y]) => [x, y, b.z]),
        0.15,
      )
    }
    for (const s of level.stops) {
      if (s.shelter) {
        mark([[s.shelter[0], s.shelter[1], s.z]], 1)
      }
    }
  }
  /** Out of everybody's way, all along a board this wide that faces (nx, ny). */
  const free = (x: number, y: number, z: number, nx: number, ny: number, w: number) =>
    [-0.5, -0.25, 0, 0.25, 0.5].every((k) => {
      const [u, v] = [x - ny * k * w, y + nx * k * w]
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          if (
            busy
              .get(`${Math.floor(u) + i},${Math.floor(v) + j}`)
              ?.some((q) => Math.abs(q[2] - z) < 1.2 && Math.hypot(q[0] - u, q[1] - v) < q[3])
          ) {
            return false
          }
        }
      }
      return true
    })
  yield
  const doors = fronts(level, map)
  let turn = 0
  /** The next of a list, no two the same until it runs out. */
  const next = <T>(list: ReadonlyArray<T>) => steady(list, turn++)
  const count = (n: number) => {
    turn = n
  }

  /** On the railway line nobody stops to read. */
  const track = (x: number, y: number) =>
    level.rail?.some((q, i, all) => {
      const b = all[(i + 1) % all.length]!
      const [dx, dy] = [b[0] - q[0], b[1] - q[1]]
      const f = Math.min(
        1,
        Math.max(0, ((x - q[0]) * dx + (y - q[1]) * dy) / (dx * dx + dy * dy !== 0 ? dx * dx + dy * dy : 1)),
      )
      return Math.hypot(q[0] + dx * f - x, q[1] + dy * f - y) < 1.9
    })
  // What the town wants written down comes first: when it was founded, how narrow it is, what it was cut with.
  // Those on walls first, so that nothing is stood in front of them.
  for (const q of [...level.notices.filter((n) => n.wall), ...level.notices.filter((n) => !n.wall)]) {
    yield
    const [w, h] = [q.w, q.w / 2]
    const paint = () =>
      sheet.add(`note ${q.head} ${q.line} ${q.rows?.join() ?? ''}`, q.w < 0.4 ? 'small' : 'big', (g, cw, ch) => {
        if (!q.rows) {
          board(g, cw, ch, q.paint[0], q.paint[1], q.head, q.line)
          return
        }
        board(g, cw, ch, q.paint[0], q.paint[1], '', '')
        fit(g, q.head, 24, 16, cw - 48, 44, `900 $ ${BLACK}`, 1)
        const tall = Math.min(q.rows.length < 4 ? 58 : 38, (ch - 78) / q.rows.length)
        q.rows.forEach((t, i) => fit(g, t, 28, 64 + i * tall, cw - 56, tall - 4, `700 $ ${SANS}`, 1))
      })
    if (q.wall) {
      const cell = paint()
      if (cell) {
        out.push({
          x: q.x,
          y: q.y,
          z: q.z,
          nx: q.wall[0],
          ny: q.wall[1],
          w,
          h: q.w < 0.4 ? w / 2 : h,
          cell,
          glow: 0.35,
        })
      }
      continue
    }
    // As near as there is room, facing whoever goes by.
    const near =
      map?.walks.filter((l) => !l.tunnel && l.kind !== 'lift' && Math.abs(l.path.pts[0]![2] - q.z) < 0.6) ?? []
    if (map) {
      spiral: for (let far = 0.4; far < 20; far += far < 8 ? 0.35 : 0.8) {
        for (let i = 0; i < 14; i++) {
          const [x, y] = [q.x + Math.cos(i * 0.4488 + far) * far, q.y + Math.sin(i * 0.4488 + far) * far]
          if (!level0(x, y, q.z - 0.11) && !level0(x, y, q.z)) {
            continue
          }
          if (
            !free(x, y, q.z, 0, 0, 0) ||
            !room(x, y, 1.25) ||
            track(x, y) ||
            level.waters.some((v) => v.loops.reduce((c, p) => c !== within(p, x, y), false)) ||
            map.buildings.some(
              (b) =>
                Math.abs(b.z - q.z) < 1 &&
                Math.abs(b.door.x - x) + Math.abs(b.door.y - y) < 12 &&
                within(b.footprint, x, y),
            )
          ) {
            continue
          }
          let [d, nx, ny] = [Infinity, 0, -1]
          for (const l of near) {
            for (const p of l.path.pts) {
              const e = Math.hypot(p[0] - x, p[1] - y)
              if (e < d && e > 0.05) {
                d = e
                nx = (p[0] - x) / e
                ny = (p[1] - y) / e
              }
            }
          }
          if ((d > 45 && d < Infinity) || !free(x, y, q.z, nx, ny, w)) {
            continue
          }
          if (
            [0.5, 1.1].some((k) =>
              map.buildings.some(
                (b) =>
                  Math.abs(b.z - q.z) < 1 &&
                  Math.abs(b.door.x - x) + Math.abs(b.door.y - y) < 12 &&
                  within(b.footprint, x + nx * k, y + ny * k),
              ),
            )
          ) {
            continue
          }
          if (
            level.kit.trees.some(([a, b, s]) => {
              const along = (a - x) * nx + (b - y) * ny
              return along > -0.3 && along < 3 && Math.abs((a - x) * ny - (b - y) * nx) < w * 0.4 + s * 0.3
            })
          ) {
            continue
          }
          const cell = paint()
          if (cell) {
            out.push({ x, y, z: q.z + 0.3, nx, ny, w, h, cell, foot: q.z - 0.02, glow: 0.5 })
          }
          break spiral
        }
      }
    }
  }

  // Over the doors, sticking out so they can be read along the street, and flat where the wall is wide enough.
  const names = doors
    .filter((d) => level.titled.has(d.id) || !['home', 'cliff', 'landmark'].includes(d.use))
    .sort((a, b) => +level.titled.has(b.id) - +level.titled.has(a.id))
  for (const d of names) {
    yield
    const own = map && level.titled.get(d.id)
    if (d.use === 'office' && d.id % 3 !== 0 && !own) {
      continue
    }
    const dice = hash(d.id)
    const name = own ?? doorName(d.use, dice)
    const [bg = '', fg = ''] = steady(PAINTS, name.length * 3 + d.use.length)
    const cell = sheet.add(`door ${name}`, 'long', (g, w, h) => {
      g.fillStyle = bg
      g.fillRect(0, 0, w, h)
      g.fillStyle = fg
      fit(g, name.toUpperCase(), 18, 12, w - 36, h - 24, `900 $ ${SANS}`, name.length > 20 ? 2 : 1)
    })
    if (!cell) {
      continue
    }
    const wide = Math.min(d.wide * 0.9, 0.84)
    // A name of its own goes over the awning, bigger.
    out.push(
      own
        ? {
            x: d.x + d.nx * 0.3,
            y: d.y + d.ny * 0.3,
            z: d.z + 0.66,
            nx: d.nx,
            ny: d.ny,
            w: 1.28,
            h: 0.32,
            cell,
            glow: 0.9,
          }
        : {
            x: d.x + d.nx * 0.05,
            y: d.y + d.ny * 0.05,
            z: d.z + 0.47,
            nx: d.nx,
            ny: d.ny,
            w: wide,
            h: wide / 4,
            cell,
            glow: 0.8,
          },
    )
  }
  // A board on the pavement by some of the shops and cafés.
  count(0)
  for (const d of names.filter((q) => (q.use === 'shop' || q.use === 'cafe') && q.id % 3 === 0)) {
    yield
    const [tx, ty] = [-d.ny, d.nx]
    const [x, y] = [d.x + tx * d.wide * 0.34 + d.nx * 0.16, d.y + ty * d.wide * 0.34 + d.ny * 0.16]
    if (!level0(x, y, d.z) || !room(x, y, 0.3)) {
      continue
    }
    const [head, line] = next(MENUS)
    const cell = sheet.add(`menu ${head}`, 'small', (g, w, h) =>
      board(g, w, h, '#23272c', '#f3efe2', head, line, '"Marker Felt", "Bradley Hand", cursive'),
    )
    if (cell) {
      out.push({ x, y, z: d.z + 0.03, nx: d.nx, ny: d.ny, w: 0.3, h: 0.15, cell, foot: d.z, twice: true, glow: 0 })
    }
  }

  // Beside the roads: adverts on the big ones, warnings on the small ones, facts about the place on the way in.
  const roads: Array<{ x: number; y: number; z: number; dx: number; dy: number; off: number; big: boolean }> = []
  const roadAt = (
    pts: ReadonlyArray<ReadonlyArray<number>>,
    f: number,
    z: number | null,
    off: number,
    big: boolean,
  ) => {
    const i = Math.max(1, Math.min(pts.length - 1, Math.round(f * (pts.length - 1))))
    const [a, b] = [pts[i - 1]!, pts[i]!]
    const l = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!)
    if (l > 1e-4) {
      roads.push({
        x: (a[0]! + b[0]!) / 2,
        y: (a[1]! + b[1]!) / 2,
        z: z ?? b[2]!,
        dx: (b[0]! - a[0]!) / l,
        dy: (b[1]! - a[1]!) / l,
        off,
        big,
      })
    }
  }
  if (map) {
    for (const l of map.lanes) {
      if (l.kind === 'road' && l.path.length > 3) {
        for (let s = 2; s < l.path.length - 2; s += 3) {
          roadAt(l.path.pts, s / l.path.length, null, l.width / 2 + 0.5, true)
        }
      }
    }
  } else {
    for (const e of level.net.edges) {
      if (!e.bridge && e.length > 3) {
        for (const f of [0.3, 0.65]) {
          roadAt(e.path, f, e.z, e.half + 0.42, e.rank === 'avenue' || e.rank === 'street')
        }
      }
    }
  }
  const near = (x: number, y: number) => Math.min(...roads.map((r) => Math.hypot(r.x - x, r.y - y)))
  const facts = allFor(
    FACTS.slice(1).map(([a, b]) => `${a}|${b}`),
    talk,
  )
    .map((l) => fill(l, talk).split('|'))
    .filter(([a = '']) => a.length < 34)
  // Its own features first, where the Toolpath API has said something about them.
  const own = loreBoards(talk)
  for (let i = own.length - 1; i > 0; i--) {
    const j = hash(i * 7 + own.length) % (i + 1)
    ;[own[i], own[j]] = [own[j]!, own[i]!]
  }
  facts.unshift(...own.slice(0, 9))
  const greet = FACTS[0]!
  if (fits(greet[0] + greet[1], talk)) {
    facts.unshift([fill(greet[0], talk).toUpperCase(), fill(greet[1], talk)])
  }
  const ads = holidays()
    ? [...FESTIVE, ...ADVERTS.map((a) => [a.who, a.is === 'film' ? `${a.line}. In cinemas` : a.line])]
    : ADVERTS.map((a) => [a.who, a.is === 'film' ? `${a.line}. In cinemas` : a.line])
  const seed = talk.name?.length ?? 3
  let [boards, warned, told] = [0, 0, 0]
  // Spread over the whole city, not all in the first street.
  const order = roads.map((r, i) => ({ r, k: hash(i * 13) })).sort((a, b) => a.k - b.k)
  for (const { r } of order) {
    yield
    // A big board where there is room for one, else a small one.
    here: for (const large of map && r.big && boards < 12 ? [true, false] : [r.big && boards < 12]) {
      for (const side of [1, -1]) {
        const [w, h] = large ? [1.7, 0.85] : [0.62, 0.31]
        // Traffic on this side comes from behind the board's back: it faces them.
        const [nx, ny] = [-r.dx * side, -r.dy * side]
        // Behind the pavement, however wide that is here.
        let off = r.off + (large ? 0.55 : 0)
        if (map) {
          let i = 0
          while (i++ < 14 && !free(r.x + r.dy * side * off, r.y - r.dx * side * off, r.z, nx, ny, w)) {
            off += 0.15
          }
          if (i > 14) {
            continue
          }
          // Nor behind a tree.
          const [px, py] = [r.x + r.dy * side * off, r.y - r.dx * side * off]
          if (
            level.kit.trees.some(([a, b, s]) => {
              const far = (a - px) * nx + (b - py) * ny
              return (
                far > -0.35 && far < (large ? 5 : 2.6) && Math.abs((a - px) * ny - (b - py) * nx) < w * 0.4 + s * 0.3
              )
            })
          ) {
            continue
          }
          // Not in the gap between two houses, where nobody can read it.
          if (
            [0.6, 1.3, 2.1, 3, 4, 5].slice(0, large ? 6 : 4).some((k) =>
              [-0.6, 0, 0.6].some((u) => {
                const [a, b] = [
                  r.x + r.dy * side * off + nx * k - ny * u * w,
                  r.y - r.dx * side * off + ny * k + nx * u * w,
                ]
                return (
                  !level0(a, b, r.z) ||
                  map.buildings.some(
                    (q) =>
                      Math.abs(q.z - r.z) < 1 &&
                      Math.abs(q.door.x - a) + Math.abs(q.door.y - b) < 9 &&
                      within(q.footprint, a, b),
                  )
                )
              }),
            )
          ) {
            continue
          }
        }
        const [x, y] = [r.x + r.dy * side * off, r.y - r.dx * side * off]
        if (!large && warned > 13 && told >= facts.length) {
          continue
        }
        const legs = [-1, 0, 1].every((k) => level0(x - ny * k * w * 0.5, y + nx * k * w * 0.5, r.z))
        if (
          !legs ||
          !room(x, y, large ? 9 : 5) ||
          built(x, y, large ? 0.75 : 0.25) ||
          near(x, y) < off - 0.1 ||
          track(x, y)
        ) {
          continue
        }
        const tell = told < facts.length && (told < 1 || (large ? boards : warned) % 3 === 2)
        const [head = '', line] = tell
          ? facts[told]!
          : large
            ? steady(ads, boards * 5 + seed)
            : steady(WARNINGS, warned + seed)
        const paint = tell ? ['#1f5a3c', '#f4f1e6'] : large ? steady(PAINTS, boards + seed) : ['#ffc21a', '#17181c']
        const cell = sheet.add(`road ${head}`, 'big', (g, cw, ch) => board(g, cw, ch, paint[0]!, paint[1]!, head, line))
        if (!cell) {
          continue
        }
        if (tell) {
          told++
        } else if (large) {
          boards++
        } else {
          warned++
        }
        out.push({ x, y, z: r.z + (large ? 0.8 : 0.42), nx, ny, w, h, cell, foot: r.z, glow: large ? 1 : 0.35 })
        break here
      }
    }
  }

  // Building sites get hoardings, all the way round.
  count(seed)
  for (const c of level.cranes) {
    for (const a of [0.4, 2.0, 3.6, 5.2]) {
      const [nx, ny] = [Math.cos(a), Math.sin(a)]
      const [x, y] = [c.x + nx * 1.1, c.y + ny * 1.1]
      if (!level0(x, y, c.z) || !free(x, y, c.z, nx, ny, 1)) {
        continue
      }
      const [head, line] = next(HOARDINGS)
      const cell = sheet.add(`site ${head}`, 'big', (g, w, h) => board(g, w, h, '#f2efe4', '#c8462c', head, line))
      if (cell) {
        out.push({ x, y, z: c.z + 0.02, nx, ny, w: 1, h: 0.5, cell, foot: c.z, glow: 0.2 })
      }
    }
  }

  // Something to read in front of anything with a name.
  for (const s of level.spots) {
    yield
    if (s.kind !== 'landmark' || !s.name) {
      continue
    }
    const said = PLAQUES[s.name] ?? (/Farm/.test(s.name) ? 'Eggs. 100% inspected' : null)
    if (!said) {
      continue
    }
    const towards = roads.reduce<{ d: number; x: number; y: number }>(
      (q, r) => {
        const d = Math.hypot(r.x - s.x, r.y - s.y)
        return d < q.d ? { d, x: r.x, y: r.y } : q
      },
      { d: Infinity, x: s.x, y: s.y - 1 },
    )
    const l = or(Math.hypot(towards.x - s.x, towards.y - s.y), 1)
    const [nx, ny] = [(towards.x - s.x) / l, (towards.y - s.y) / l]
    for (const far of [s.r + 0.25, s.r + 0.7, s.r * 0.75]) {
      const [x, y] = [s.x + nx * far, s.y + ny * far]
      if (
        !level0(x, y, s.z) ||
        !room(x, y, 0.6) ||
        near(x, y) < 0.8 ||
        !free(x, y, s.z, nx, ny, 0.6) ||
        map?.buildings.some((b) => Math.abs(b.z - s.z) < 1 && within(b.footprint, x, y))
      ) {
        continue
      }
      const cell = sheet.add(`plaque ${s.name}`, 'big', (g, w, h) =>
        board(g, w, h, '#1c3f6e', '#f7f2e2', must(s.name, 'name').replace(/ \(.*\)/, ''), said),
      )
      if (cell) {
        out.push({ x, y, z: s.z + 0.2, nx, ny, w: 0.6, h: 0.3, cell, foot: s.z, glow: 0.35 })
      }
      break
    }
    if (s.name === 'Cemetery of Broken Taps') {
      STONES.forEach(([head = '', line], i) => {
        const a = i * 1.047 + 0.5
        const [x, y] = [s.x + Math.cos(a) * 0.9, s.y + Math.sin(a) * 0.9]
        if (!level0(x, y, s.z)) {
          return
        }
        const cell = sheet.add(`stone ${head}`, 'small', (g, w, h) =>
          board(g, w, h, '#c9c7bf', '#2e2d2a', head, line, 'Georgia, serif'),
        )
        if (cell) {
          out.push({ x, y, z: s.z, nx, ny, w: 0.34, h: 0.17, cell, foot: s.z, glow: 0 })
        }
      })
    }
  }

  // The bus stops say where the bus thinks it is going.
  // On the front of the shelter's roof, where there is one.
  const roofs = map
    ? level.stops.flatMap((s) =>
        s.shelter
          ? [{ x: s.shelter[0], y: s.shelter[1], z: s.z, nx: Math.sin(s.shelter[2]), ny: -Math.cos(s.shelter[2]) }]
          : [],
      )
    : []
  const stops = map
    ? map.stops
        .filter((s) => s.kind === 'bus')
        .map((s) => {
          const l = map.walks[s.link]!
          const p =
            l.path.pts[
              Math.min(l.path.pts.length - 1, Math.round((s.linkS / l.path.length) * (l.path.pts.length - 1)))
            ]!
          const lane = map.lanes[s.lane]!.path.pts[0]!
          const d = or(Math.hypot(lane[0] - p[0], lane[1] - p[1]), 1)
          return { x: p[0], y: p[1], z: p[2], nx: (lane[0] - p[0]) / d, ny: (lane[1] - p[1]) / d, name: s.name }
        })
    : level.stops.map((s) => {
        const e = level.net.edges[s.edge]!
        const m = e.path[e.path.length >> 1]!
        const d = or(Math.hypot(m[0] - s.x, m[1] - s.y), 1)
        return { x: s.x, y: s.y, z: s.z, nx: (m[0] - s.x) / d, ny: (m[1] - s.y) / d, name: s.name }
      })
  if (map) {
    roofs.forEach((s, i) => {
      const line = `${steady(BUS_LINES, i)}  ${steady(BUS_ENDS, i)}`
      const cell = sheet.add(`bus ${line}`, 'long', (g, w, h) => board(g, w, h, '#14202e', '#ffcf5a', line, '', SANS))
      if (cell) {
        out.push({
          x: s.x + s.nx * 0.2,
          y: s.y + s.ny * 0.2,
          z: s.z + 0.53,
          nx: s.nx,
          ny: s.ny,
          w: 0.8,
          h: 0.2,
          cell,
          twice: true,
          glow: 1,
        })
      }
    })
  } else {
    stops.forEach((s, i) => {
      const line = `${steady(BUS_LINES, i)}  ${steady(BUS_ENDS, i)}`
      const cell = sheet.add(`bus ${line}`, 'long', (g, w, h) => board(g, w, h, '#14202e', '#ffcf5a', line, '', SANS))
      const [x, y] = [s.x - s.ny * 1.02, s.y + s.nx * 1.02]
      if (cell && level0(x, y, s.z)) {
        out.push({ x, y, z: s.z + 0.5, nx: s.nx, ny: s.ny, w: 0.6, h: 0.15, cell, foot: s.z, twice: true, glow: 1 })
      }
    })
  }
  return out
}

const uvOf = (c: Cell) =>
  [(c.x + 1.5) / W, 1 - (c.y + c.h - 1.5) / H, (c.x + c.w - 1.5) / W, 1 - (c.y + 1.5) / H] as const
const ALIVE = /* glsl */ `
  attribute vec4 aFoot; varying float vGlow; varying vec2 vUvS; uniform float uGrow; uniform vec3 uCenter; uniform vec4 uHit[${HITS}]; uniform float uHitR[${HITS}];
  float standing(vec3 p){
    float k = smoothstep(0., .5, uGrow - 1.2 - length(p - uCenter) * .02);
    for (int i = 0; i < ${HITS}; i++) { float t = uHit[i].w; if (t >= 0. && distance(p, uHit[i].xyz) < uHitR[i]) k = min(k, max(1. - smoothstep(0., .3, t), smoothstep(16., 17., t))); }
    return k;
  }`
const paper = (u: Uniforms, map: CanvasTexture, moving: boolean) => {
  const m = new MeshStandardMaterial({ map, roughness: 0.6 })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${moving ? 'attribute vec4 aCell; attribute float aFade; varying float vFade; varying float vGlow; varying vec2 vUvS;' : ALIVE}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n${moving ? 'vUvS = mix(aCell.xy, aCell.zw, uv); vGlow = .55; vFade = aFade;' : 'vUvS = uv; vGlow = aFoot.w; transformed = mix(aFoot.xyz, transformed, standing(aFoot.xyz));'}`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying float vGlow; varying vec2 vUvS; uniform float uNight;${moving ? 'varying float vFade;' : ''}`,
      )
      .replace(
        '#include <map_fragment>',
        `${moving ? 'if (cityDoor(gl_FragCoord.xy) >= vFade) discard; ' : ''}vec4 ink = texture2D(map, vUvS); diffuseColor *= ink; cityF0 = .04;`,
      )
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += ink.rgb * vGlow * uNight * .75;')
    relight(s, u)
  }
  m.customProgramCacheKey = () => `signs-${String(moving)}`
  return m
}

/** All standing signs as one mesh. */
const raise = (signs: Array<Sign>) => {
  const pos: Array<number> = []
  const normal: Array<number> = []
  const uv: Array<number> = []
  const foot: Array<number> = []
  const index: Array<number> = []
  const quad = (
    p: Array<[number, number, number]>,
    n: [number, number, number],
    c: Cell,
    base: [number, number, number, number],
  ) => {
    const o = pos.length / 3
    const [u0, v0, u1, v1] = uvOf(c)
    p.forEach((q) => {
      pos.push(...q)
      normal.push(...n)
      foot.push(...base)
    })
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1)
    index.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  for (const s of signs) {
    const { x, y, z, nx, ny, w, h } = s
    // Along the board, left to right for the reader.
    const [tx, ty] = [-ny, nx]
    const base = [x, y, s.foot ?? z, 0] satisfies [number, number, number, number]
    const at = (a: number, d: number, up: number): [number, number, number] => [
      x + tx * a + nx * d,
      y + ty * a + ny * d,
      up,
    ]
    const box = (a0: number, a1: number, d0: number, d1: number, z0: number, z1: number) => {
      quad([at(a0, d1, z0), at(a1, d1, z0), at(a1, d1, z1), at(a0, d1, z1)], [nx, ny, 0], PLAIN, base)
      quad([at(a1, d0, z0), at(a0, d0, z0), at(a0, d0, z1), at(a1, d0, z1)], [-nx, -ny, 0], PLAIN, base)
      quad([at(a1, d1, z0), at(a1, d0, z0), at(a1, d0, z1), at(a1, d1, z1)], [tx, ty, 0], PLAIN, base)
      quad([at(a0, d0, z0), at(a0, d1, z0), at(a0, d1, z1), at(a0, d0, z1)], [-tx, -ty, 0], PLAIN, base)
      quad([at(a0, d1, z1), at(a1, d1, z1), at(a1, d0, z1), at(a0, d0, z1)], [0, 0, 1], PLAIN, base)
    }
    const thick = Math.min(0.05, h * 0.1)
    box(-w / 2, w / 2, -thick, 0, z, z + h)
    const lit = [base[0], base[1], base[2], s.glow] satisfies typeof base
    quad(
      [at(-w / 2, 0.004, z), at(w / 2, 0.004, z), at(w / 2, 0.004, z + h), at(-w / 2, 0.004, z + h)],
      [nx, ny, 0],
      s.cell,
      lit,
    )
    if (s.twice) {
      quad(
        [
          at(w / 2, -thick - 0.004, z),
          at(-w / 2, -thick - 0.004, z),
          at(-w / 2, -thick - 0.004, z + h),
          at(w / 2, -thick - 0.004, z + h),
        ],
        [-nx, -ny, 0],
        s.cell,
        lit,
      )
    }
    if (s.foot !== undefined && z - s.foot > 0.08) {
      const p = Math.max(0.012, w * 0.018)
      for (const a of w > 0.5 ? [-w * 0.36, w * 0.36] : [0]) {
        box(a - p, a + p, -thick * 0.8, -thick * 0.2, s.foot - 0.02, z)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setAttribute('aFoot', new BufferAttribute(new Float32Array(foot), 4))
  g.setIndex(index)
  return g
}

/** Anything on wheels that somebody could paint a name on. */
export interface Painted {
  id: number
  kind: string
  mode?: string | undefined
  x: number
  y: number
  z: number
  heading: number
  pitch: number
}
const MOST = 72
const REACH = 66
const p_ = new Vector3()
const q_ = new Quaternion()
const t_ = new Quaternion()
const s_ = new Vector3()
const o_ = new Vector3()
const m_ = new Matrix4()
const Z = new Vector3(0, 0, 1)
const Y = new Vector3(0, 1, 0)
/** Where the paint goes, in the vehicle's own axes: along, across, up, which way it faces, width, height. */
const SPOTS: Record<string, Array<[number, number, number, number, number, number]>> = {
  van: [
    [-0.14, 0.218, 0.29, Math.PI, 0.62, 0.155],
    [-0.14, -0.218, 0.29, 0, 0.62, 0.155],
  ],
  bus: [
    [0, 0.232, 0.352, Math.PI, 0.36, 0.09],
    [0, -0.232, 0.352, 0, 0.36, 0.09],
    [0.972, 0, 0.388, Math.PI / 2, 0.3, 0.075],
    [-0.972, 0, 0.36, -Math.PI / 2, 0.3, 0.075],
  ],
}

/**
 * Every sign in the city. Make one from a level (and its street map, when it has one), put `group` in the scene and call
 * `update` once a frame with whatever drives about. Nothing here moves, blocks or changes anything else.
 */
export class Signs {
  group = new Group()
  /** For looking at them one by one. */
  list: Array<Sign> = []
  private readonly vans: Array<readonly [number, number, number, number]> = []
  private readonly buses: Array<readonly [number, number, number, number]> = []
  private moving!: InstancedMesh
  private cells!: InstancedBufferAttribute
  private readonly fade = new InstancedBufferAttribute(new Float32Array(MOST), 1)
  private readonly u: Uniforms
  constructor(u: Uniforms) {
    this.u = u
  }
  /** Paints the boards and puts them up. */
  *put(level: Level, talk: Words, map?: StreetMap): Steps {
    const { u } = this
    const sheet = new Sheet()
    yield
    VANS.forEach(([who, line], i) => {
      const [bg = '', fg = ''] = PAINTS[(i * 3 + 1) % PAINTS.length]!
      const c = sheet.add(`van ${who}`, 'long', (g, w, h) => board(g, w, h, bg, fg, who, line, SANS))
      if (c) {
        this.vans.push(uvOf(c))
      }
    })
    for (let i = 0; i < 6; i++) {
      const c = sheet.add(`front ${i}`, 'long', (g, w, h) => {
        g.fillStyle = '#101418'
        g.fillRect(0, 0, w, h)
        g.fillStyle = '#ffc93c'
        fit(
          g,
          `${steady(BUS_LINES, i)} ${steady(BUS_ENDS, i * 2)}`.toUpperCase(),
          14,
          10,
          w - 28,
          h - 20,
          `800 $ ${SANS}`,
          2,
        )
      })
      if (c) {
        this.buses.push(uvOf(c))
      }
    }
    yield
    this.list = yield* compose(level, talk, sheet, map)
    const map2 = new CanvasTexture(sheet.canvas)
    map2.colorSpace = SRGBColorSpace
    map2.anisotropy = 8
    const mesh = new Mesh(raise(this.list), paper(u, map2, false))
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.name = 'signs'
    const plane = new PlaneGeometry(1, 1).rotateX(Math.PI / 2)
    this.cells = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4)
    this.cells.setUsage(DynamicDrawUsage)
    plane.setAttribute('aCell', this.cells)
    plane.setAttribute('aFade', this.fade)
    this.moving = new InstancedMesh(plane, paper(u, map2, true), MOST)
    this.moving.instanceMatrix.setUsage(DynamicDrawUsage)
    this.moving.frustumCulled = false
    this.moving.receiveShadow = true
    this.moving.count = 0
    this.group.add(mesh, this.moving)
  }
  update(eye: Vector3, ...fleets: Array<ReadonlyArray<Painted>>) {
    let n = 0
    for (const cars of fleets) {
      for (const c of cars) {
        const spots = SPOTS[c.kind]
        if (
          !spots ||
          c.mode === 'off' ||
          n + spots.length > MOST ||
          Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z) > REACH
        ) {
          continue
        }
        const there = thereness(Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z), REACH)
        const kinds = c.kind === 'van' ? this.vans : this.buses
        const cell = kinds[hash(c.id) % kinds.length]!
        q_.setFromAxisAngle(Z, c.heading).multiply(t_.setFromAxisAngle(Y, -c.pitch))
        for (const [a, b, up, turn, w, h] of spots) {
          o_.set(a, b, up).applyQuaternion(q_)
          this.moving.setMatrixAt(
            n,
            m_.compose(p_.set(c.x, c.y, c.z).add(o_), t_.setFromAxisAngle(Z, turn).premultiply(q_), s_.set(w, 1, h)),
          )
          this.fade.setX(n, there)
          this.cells.setXYZW(n++, ...cell)
        }
      }
    }
    this.moving.count = n
    this.moving.visible = n > 0
    if (n === 0) {
      return
    }
    this.moving.instanceMatrix.needsUpdate = true
    this.cells.needsUpdate = this.fade.needsUpdate = true
  }
}
