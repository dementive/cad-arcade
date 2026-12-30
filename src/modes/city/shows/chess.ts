import { type Group, type BufferGeometry, InstancedMesh, Object3D, PlaneGeometry } from 'three'
import {
  at,
  ball,
  bed,
  bench,
  blk,
  canvas,
  cyl,
  ease,
  fuse,
  lantern,
  lathe,
  lectern,
  lit,
  mesh,
  people,
  rod,
  settle,
  skin,
  stuff,
  floods,
} from './fix'
import type { Fixture } from './here'
import { near } from './near'

/*
 * Chess on the ground, with pieces that are waist high: nuts, a castle nut, a drill, a center drill and two tool holders. A board of brushed aluminium, two old men on benches
 * and one miniature that is played to the end (Legall, 1750), then the pieces slide home and it starts again. White is at +y, in front; the a file is at +x.
 */
const S = 0.28
const W = 8 * S + 0.26
const BZ = 0.0775
const MOVES = ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'f1c4', 'c8g4', 'b1c3', 'g7g6', 'f3e5', 'g4d1', 'c4f7', 'e8e7', 'c3d5']
const SAN = ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'Bxd1', 'Bxf7+', 'Ke7', 'Nd5#']
type Kind = 'pawn' | 'rook' | 'knight' | 'bishop' | 'queen' | 'king'
const KINDS: Array<Kind> = ['pawn', 'rook', 'knight', 'bishop', 'queen', 'king']
const BACK: Array<Kind> = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook']

const colors = (dark: boolean) =>
  dark
    ? { body: '#25272b', metal: 0.7, rough: 0.34, trim: '#caa14a', slot: '#a9b0b6' }
    : { body: '#e4e1d8', metal: 0.8, rough: 0.28, trim: '#b5893a', slot: '#101113' }

/** One piece, foot on z = 0, the front toward +y. */
const piece = (kind: Kind, dark: boolean) => {
  const c = colors(dark)
  const g: Array<BufferGeometry> = []
  const body = (x: BufferGeometry) => g.push(skin(x, c.body, c.metal, c.rough))
  const trim = (x: BufferGeometry) => g.push(skin(x, c.trim, 0.9, 0.3))
  const slot = (x: BufferGeometry) => g.push(skin(x, c.slot, 0.2, 0.6))
  const foot = (r: number) =>
    body(
      lathe(
        [
          [0, 0],
          [r, 0],
          [r, 0.014],
          [r - 0.012, 0.022],
          [0, 0.022],
        ],
        40,
      ),
    )
  const hex = (r: number, z0: number, hh: number) =>
    body(
      cyl(r, r, hh, 6)
        .rotateZ(Math.PI / 6)
        .translate(0, 0, z0),
    )
  if (kind === 'pawn') {
    foot(0.1)
    hex(0.075, 0.022, 0.07)
    trim(
      lathe(
        [
          [0.06, 0.092],
          [0.066, 0.1],
          [0.056, 0.106],
          [0.05, 0.106],
        ],
        24,
      ),
    )
    body(ball(0.046, 20).scale(1, 1, 0.8).translate(0, 0, 0.1))
  } else if (kind === 'rook') {
    foot(0.11)
    hex(0.088, 0.022, 0.125)
    body(
      lathe(
        [
          [0.07, 0.147],
          [0.082, 0.152],
          [0.082, 0.157],
          [0.05, 0.16],
        ],
        6,
      ).rotateZ(Math.PI / 6),
    )
    slot(blk(0.2, 0.026, 0.05).translate(0, 0, 0.115))
    slot(blk(0.026, 0.2, 0.05).translate(0, 0, 0.115))
    trim(rod([-0.1, 0, 0.135], [0.1, 0, 0.135], 0.007, 6))
    trim(ball(0.014, 8).translate(0.1, 0, 0.135))
    trim(ball(0.014, 8).translate(-0.1, 0, 0.135))
  } else if (kind === 'knight') {
    // a horse: the neck is a bent hex key, the head a hex nut on its side (its hole is the eye), ears and a mane of small ball ends
    foot(0.11)
    hex(0.08, 0.022, 0.04)
    const P: Array<[number, number, number]> = [
      [0, -0.02, 0.06],
      [0, -0.045, 0.14],
      [0, -0.025, 0.205],
      [0, 0.03, 0.238],
      [0, 0.1, 0.2],
    ]
    for (let i = 1; i < P.length; i++) {
      body(rod(P[i - 1]!, P[i]!, 0.022, 6))
    }
    for (const q of P.slice(1, 4)) {
      body(ball(0.025, 8).translate(...q))
    }
    body(
      cyl(0.05, 0.05, 0.05, 6)
        .rotateY(Math.PI / 2)
        .translate(-0.025, 0.05, 0.222),
    )
    slot(
      cyl(0.016, 0.016, 0.056, 12)
        .rotateY(Math.PI / 2)
        .translate(-0.028, 0.055, 0.227),
    )
    trim(rod([0, 0.095, 0.2], [0, 0.112, 0.18], 0.019, 6))
    for (const s of [-1, 1]) {
      trim(rod([s * 0.014, 0.0, 0.255], [s * 0.016, -0.012, 0.296], 0.008, 6))
      trim(ball(0.009, 6).translate(s * 0.016, -0.012, 0.296))
    }
    for (let i = 0; i < 4; i++) {
      trim(ball(0.013, 8).translate(0, -0.055 + i * 0.006 - (i > 1 ? 0.01 : 0), 0.09 + i * 0.045))
    }
  } else if (kind === 'bishop') {
    foot(0.1)
    body(
      lathe(
        [
          [0.075, 0.022],
          [0.052, 0.04],
          [0.05, 0.12],
          [0.064, 0.13],
          [0.064, 0.16],
          [0.034, 0.205],
          [0.014, 0.236],
          [0, 0.24],
        ],
        36,
      ),
    )
    trim(
      lathe(
        [
          [0.052, 0.07],
          [0.056, 0.076],
          [0.052, 0.082],
        ],
        28,
      ),
    )
    slot(blk(0.016, 0.16, 0.012).rotateX(-0.62).translate(0, 0.03, 0.17))
  } else {
    const K = kind === 'king'
    const T = K ? 0.27 : 0.24
    foot(0.115)
    body(
      lathe(
        [
          [0.09, 0.022],
          [0.07, 0.04],
          [0.07, 0.11],
          [0.098, 0.125],
          [0.098, 0.15],
          [0.082, 0.165],
          [0.06, 0.17],
          [0.04, T - 0.01],
          [0.032, T],
        ],
        40,
      ),
    )
    trim(
      lathe(
        [
          [0.098, 0.133],
          [0.1, 0.138],
          [0.098, 0.143],
        ],
        40,
      ),
    )
    trim(
      lathe(
        [
          [0.072, 0.06],
          [0.076, 0.066],
          [0.072, 0.072],
        ],
        40,
      ),
    )
    if (K) {
      trim(ball(0.03, 14).translate(0, 0, T + 0.016))
      trim(blk(0.02, 0.02, 0.075, 0.004).translate(0, 0, T + 0.04))
      trim(blk(0.07, 0.02, 0.02, 0.004).translate(0, 0, T + 0.075))
    } else {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        trim(ball(0.017, 8).translate(Math.cos(a) * 0.042, Math.sin(a) * 0.042, T + 0.004))
      }
      trim(ball(0.026, 12).translate(0, 0, T + 0.02))
    }
  }
  return fuse(g)
}

/** The board and its border, drawn: brushed aluminium and dark anodized squares, letters and numbers. */
const boardPicture = (c: CanvasRenderingContext2D) => {
  const N = 2048
  const k = N / W
  let seed = 7
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const brush = (x: number, y: number, w: number, hh: number, base: string, a: string, b: string) => {
    c.fillStyle = base
    c.fillRect(x, y, w, hh)
    for (let i = 0; i < (w * hh) / 90; i++) {
      c.fillStyle = rnd() > 0.5 ? a : b
      c.fillRect(x + rnd() * w, y + rnd() * hh, 10 + rnd() * 50, 1)
    }
  }
  brush(0, 0, N, N, '#363029', 'rgba(255,255,255,.05)', 'rgba(0,0,0,.2)')
  for (let f = 0; f < 8; f++) {
    for (let r = 0; r < 8; r++) {
      const x = (0.13 + f * S) * k
      const y = (0.13 + (7 - r) * S) * k
      const dark = (f + r) % 2 === 0
      c.save()
      c.beginPath()
      c.rect(x, y, S * k, S * k)
      c.clip()
      if (dark) {
        brush(x, y, S * k, S * k, '#46423d', 'rgba(255,255,255,.06)', 'rgba(0,0,0,.22)')
      } else {
        brush(x, y, S * k, S * k, '#d8d3c6', 'rgba(255,255,255,.4)', 'rgba(90,80,60,.16)')
      }
      c.restore()
    }
  }
  c.strokeStyle = '#8a929a'
  c.lineWidth = 3
  c.strokeRect(0.13 * k, 0.13 * k, 8 * S * k, 8 * S * k)
  c.fillStyle = '#d8d3c6'
  c.font = `${0.06 * k}px Helvetica, Arial, sans-serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (let i = 0; i < 8; i++) {
    const p = (0.13 + (i + 0.5) * S) * k
    for (const q of [0.065 * k, (W - 0.065) * k]) {
      c.fillText('abcdefgh'[i]!, p, q)
      c.fillText(String(8 - i), q, p)
    }
  }
}

export const chess: Fixture = {
  id: 'chess',
  label: 'Outdoor chess',
  *raise(h, group: Group) {
    const spot = yield* settle(h, group, 'chess', 2.4)
    if (!spot) {
      return null
    }
    const u = h.u
    const main = stuff(u)
    const boardMap = canvas(2048, 2048, boardPicture)
    const boardMat = stuff(u, { map: boardMap })
    const S0: Array<BufferGeometry> = []
    const add = (g: BufferGeometry, color: string, metal = 0, rough = 0.55, glow = 0) => {
      S0.push(skin(g, color, metal, rough, glow))
    }

    // ---- paving, plinth, board
    add(
      lathe(
        [
          [0, -0.95],
          [2.4, -0.95],
          [2.4, 0.03],
          [2.36, 0.042],
          [0, 0.042],
        ],
        72,
      ),
      '#b3ad9f',
      0,
      0.9,
    )
    add(at(blk(2.56, 2.56, 0.034, 0.008, 0.02), 0, 0, 0.042), '#838a90', 0.8, 0.35)
    const plane = lit(new PlaneGeometry(W, W).rotateZ(Math.PI).translate(0, 0, BZ - 0.0005), '#ffffff', 0.12, 0.55)
    mesh(plane, boardMat, group)
    // the benches, a lectern, two lamps, beds
    const A = Math.PI / 2
    for (const s of [-1, 1]) {
      for (const g of bench(1.0)) {
        S0.push(at(g, s * 1.86, 0, 0.042, -s * A))
      }
    }
    for (const [x, y] of [
      [-1.55, -1.62],
      [1.6, 1.58],
    ] satisfies Array<[number, number]>) {
      for (const g of lantern(1.3)) {
        S0.push(at(g, x, y, 0.042))
      }
    }
    for (const [x, y] of [
      [-1.7, 1.55],
      [1.7, -1.55],
    ] satisfies Array<[number, number]>) {
      for (const g of bed(h, x, y, 0.3, 0.042)) {
        S0.push(g)
      }
    }
    const tag = lectern(
      u,
      [
        ['OUTDOOR CHESS', 44, 'bold'],
        ['Legall, 1750', 28, 'italic'],
        ['Touch a piece, move it. Not with a wrench', 22],
        ['Board: 6061, brushed', 24],
      ],
      0.7,
      0.3,
    )
    for (const g of tag.place(0.7, -1.78, 0.042, 0)) {
      S0.push(g)
    }
    group.add(tag.node)
    for (const g of floods(
      [
        [1.38, 1.38],
        [-1.38, 1.38],
        [1.38, -1.38],
        [-1.38, -1.38],
      ],
      0.042,
    )) {
      S0.push(g)
    }
    mesh(fuse(S0), main, group)
    yield

    // ---- the 32 pieces: one instanced mesh for each kind and side
    const geos: Array<InstancedMesh> = []
    const counts: Record<Kind, number> = { pawn: 8, rook: 2, knight: 2, bishop: 2, queen: 1, king: 1 }
    for (const dark of [false, true]) {
      for (const k of KINDS) {
        const m = new InstancedMesh(piece(k, dark), main, counts[k])
        m.castShadow = m.receiveShadow = true
        m.frustumCulled = false
        group.add(m)
        geos.push(m)
        yield
      }
    }
    // piece p: side p >> 4, then pawns 0..7 (rank 2 or 7), then the back rank a to h
    const P = 32
    const [mi, ii, yaw] = [new Uint8Array(P), new Uint8Array(P), new Float32Array(P)]
    const home = new Int8Array(P)
    const used: Record<string, number> = {}
    for (let p = 0; p < P; p++) {
      const dark = p >= 16
      const k = p % 16 < 8 ? 'pawn' : BACK[p % 8]!
      const sq = p % 16 < 8 ? (dark ? 6 : 1) * 8 + (p % 8) : (dark ? 7 : 0) * 8 + (p % 8) // rank * 8 + file
      home[p] = sq
      const key = `${String(dark)}${k}`
      ii[p] = used[key] ?? 0
      used[key] = ii[p]! + 1
      mi[p] = (dark ? 6 : 0) + KINDS.indexOf(k)
      yaw[p] = dark ? 0 : Math.PI
    }
    // where each piece is and where it goes: x, y, z, tilt
    const [from, to, cur] = [new Float32Array(P * 4), new Float32Array(P * 4), new Float32Array(P * 4)]
    const [t0, dur, hump] = [new Float32Array(P), new Float32Array(P), new Float32Array(P)]
    const sqx = (sq: number) => (3.5 - (sq % 8)) * S
    const sqy = (sq: number) => (3.5 - Math.floor(sq / 8)) * S
    const occ = new Int8Array(64).fill(-1)
    const place = (p: number, x: number, y: number, tilt: number, out: Float32Array) => {
      out[p * 4] = x
      out[p * 4 + 1] = y
      out[p * 4 + 2] = BZ
      out[p * 4 + 3] = tilt
    }
    for (let p = 0; p < P; p++) {
      occ[home[p]!] = p
      place(p, sqx(home[p]!), sqy(home[p]!), 0, cur)
    }
    const tray = [0, 0]
    const dummy = new Object3D()
    dummy.rotation.order = 'ZYX'
    const flush = (p: number) => {
      const o = p * 4
      dummy.position.set(cur[o]!, cur[o + 1]!, cur[o + 2]! + Math.sin(-cur[o + 3]!) * 0.045)
      dummy.rotation.set(cur[o + 3]!, 0, yaw[p]!)
      dummy.updateMatrix()
      geos[mi[p]!]!.setMatrixAt(ii[p]!, dummy.matrix)
      geos[mi[p]!]!.instanceMatrix.needsUpdate = true
    }
    for (let p = 0; p < P; p++) {
      flush(p)
    }
    const go = (p: number, x: number, y: number, tilt: number, now: number, secs: number, up: number) => {
      for (let q = 0; q < 4; q++) {
        from[p * 4 + q] = cur[p * 4 + q]!
      }
      place(p, x, y, tilt, to)
      t0[p] = now
      dur[p] = secs
      hump[p] = up
    }

    // ---- the game: think, take (if it takes), slide, and at the end tip the king and start over
    const kingBlack = 16 + 12
    let step = 0 // plies played
    let mode = 0 // 0 think, 1 taking, 2 moving, 3 mate, 4 topple, 5 rest, 6 home, 7 wait
    let next = 4
    let mover = -1
    let clock = 0
    const rnd = () => h.rng.next()
    const log = (s: number) => (s > 0 ? `Move ${Math.ceil(s / 2)}: ${SAN[s - 1] ?? ''}` : 'Setting up')
    const man = people(h, spot, [
      { x: -1.86, y: 0.02, z: 0.042 + 0.16 - 0.155, to: [0, 0], does: 'sit', who: 'he' },
      { x: 1.86, y: -0.02, z: 0.042 + 0.16 - 0.155, to: [0, 0], does: 'sit', who: 'he' },
      { x: -0.9, y: -1.75, z: 0.042, to: [-0.7, -0.5], does: 'think', who: 'she' },
      { x: 0.2, y: 1.72, z: 0.042, to: [0.2, 0.5], does: 'stand', who: 'he' },
      { x: 1.55, y: 1.15, z: 0.042, to: [1.0, 0.2], does: 'talk', who: 'she' },
      { x: 1.55, y: 0.85, z: 0.042, to: [1.0, 0.2], does: 'talk', who: 'he' },
    ])

    const flo = spot.at(0, 0, 0.35)
    const mid = spot.at(0, 0, 0.5)
    const l1 = spot.at(-1.55, -1.62, 1.3)
    const l2 = spot.at(1.6, 1.58, 1.3)
    const l3 = spot.at(0, 0, 1.0)
    return {
      see: { target: mid.clone(), turn: spot.front, distance: 5.9, up: 0.7 },
      update(dt, _time, eye) {
        man.tick(h.hour)
        const far = eye.distanceTo(mid)
        if (far > 90) {
          return true
        }
        if (far < 60) {
          h.lamp(flo.x, flo.y, flo.z, '#ffbf70', 1.05 * h.night, 5.5 * spot.k)
        }
        clock += dt
        const now = clock
        // pieces in flight
        for (let p = 0; p < P; p++) {
          if (dur[p]! <= 0) {
            continue
          }
          const f = Math.min(1, (now - t0[p]!) / dur[p]!)
          const e = ease(f)
          const o = p * 4
          cur[o] = from[o]! + (to[o]! - from[o]!) * e
          cur[o + 1] = from[o + 1]! + (to[o + 1]! - from[o + 1]!) * e
          cur[o + 2] = BZ + Math.sin(Math.PI * e) * hump[p]!
          cur[o + 3] = from[o + 3]! + (to[o + 3]! - from[o + 3]!) * e
          flush(p)
          if (f >= 1) {
            dur[p] = 0
          }
        }
        if (now >= next) {
          if (mode === 0 || mode === 1) {
            const m = MOVES[step]!
            const [a, b] = [
              (m.charCodeAt(1) - 49) * 8 + (m.charCodeAt(0) - 97),
              (m.charCodeAt(3) - 49) * 8 + (m.charCodeAt(2) - 97),
            ]
            mover = occ[a]!
            const taken = occ[b]!
            if (mode === 0 && taken >= 0) {
              // the taken piece goes to the side of the one that takes it
              const side = mover >= 16 ? 1 : 0
              go(taken, side !== 0 ? 1.45 : -1.45, -1.05 + tray[side]! * 0.24, 0, now, 1.3, 0.12)
              tray[side]!++
              occ[b] = -1
              mode = 1
              next = now + 1.0
            } else {
              const d = Math.hypot(sqx(b) - sqx(a), sqy(b) - sqy(a))
              const knight = KINDS[mi[mover]! % 6] === 'knight'
              go(mover, sqx(b), sqy(b), 0, now, 0.9 + d * 0.7, knight ? 0.11 : 0.045)
              occ[a] = -1
              occ[b] = mover
              step++
              mode = 2
              next = now + 0.9 + d * 0.7 + 0.2
            }
          } else if (mode === 2) {
            if (step >= MOVES.length) {
              mode = 3
              next = now + 1.6
            } else {
              mode = 0
              next = now + 6 + rnd() * 6
            }
          } else if (mode === 3) {
            const o = kingBlack * 4
            go(kingBlack, cur[o]!, cur[o + 1]!, -Math.PI / 2 + 0.08, now, 1.7, 0)
            mode = 4
            next = now + 2
          } else if (mode === 4) {
            mode = 5
            next = now + 14
          } else if (mode === 5) {
            // all the pieces slide home, a little after one another
            for (let p = 0; p < P; p++) {
              const q = (p * 7) % P
              go(p, sqx(home[p]!), sqy(home[p]!), 0, now + q * 0.07, 2.6, 0.04)
            }
            occ.fill(-1)
            for (let p = 0; p < P; p++) {
              occ[home[p]!] = p
            }
            tray[0] = tray[1] = 0
            step = 0
            mode = 6
            next = now + 5.5
          } else {
            mode = 0
            next = now + 5 + rnd() * 5
          }
        }
        if (far < 70) {
          h.lamp(l1.x, l1.y, l1.z, '#ffd49a', 0.8 * h.night, 4.5 * spot.k)
          h.lamp(l2.x, l2.y, l2.z, '#ffd49a', 0.8 * h.night, 4.5 * spot.k)
          h.lamp(l3.x, l3.y, l3.z, '#ffe6bf', 0.4 * h.night, 3.5 * spot.k)
        }
        return true
      },
      pick: (ray, wall) =>
        near(ray, wall, mid, 1.7 * spot.k, {
          icon: 'crown',
          tone: 'steel',
          title: 'Outdoor Chess',
          sub: 'Legall, 1750, played again and again',
          text: 'White gives up the queen and mates with three minor pieces. Black has taken the queen and, with it, the whole afternoon. The pieces are nuts, a drill, a center drill and two tool holders, and nobody knows which is the bishop.',
          live: () => log(step),
        }),
      end: () => {
        main.dispose()
        boardMat.dispose()
        boardMap.dispose()
        for (const m of geos) {
          m.geometry.dispose()
          m.dispose()
        }
        tag.sign.material.dispose()
        tag.sign.map.dispose()
        man()
      },
    }
  },
}
