/*
 * A night market in a clearing. Local frame: x along the lanes, y across them, z up; the origin is the middle of the whole. Stalls stand in rows with their fronts to the lane.
 * Everything that stands still is one piece, moved into the world once; lanterns, the cat's tail, steam and sparks are the only things that move.
 */

import { paint } from '../render/kit'
import { faces, box } from '../render/models'
import { Mesher, type V3, join, faded, smooth } from './bits'
import { fire } from './fire'
import type { Event } from './here'
import { near } from './near'
import {
  DEPTH,
  KINDS,
  type Kind,
  stall,
  FLAGS,
  lathe,
  ball,
  BOWL,
  LANTERNS,
  WIDTH,
  COUNTER,
  LENGTH,
} from './nightmarket-stalls'
import {
  type Group,
  Matrix4,
  Vector3,
  type BufferGeometry,
  IcosahedronGeometry,
  CylinderGeometry,
  SphereGeometry,
  InstancedBufferAttribute,
  Object3D,
  Color,
} from 'three'

export const nightmarket: Event = {
  id: 'nightmarket',
  label: 'Night market',
  icon: 'storefront',
  tone: '#ff9a4d',
  hours: [18, 0],
  at: 20.5,
  weight: 1,
  room: 1.8,
  *open(h, group: Group) {
    let q: ReturnType<typeof h.clearings>[number] | undefined
    let at = 3.5
    for (const r of [3.5, 3.1, 2.7, 2.35, 2.05, 1.8]) {
      ;[q] = h.clearings(r, 1, 0, true)
      at = r
      if (q) {
        break
      }
    }
    if (!q) {
      return null
    }
    const s = Math.min(1, at / 3.5)
    const free = h.hold(q)
    const th = h.rng.next() * Math.PI * 2
    const rows = s >= 0.8 ? 3 : 2
    const per = s >= 0.8 ? 5 : s >= 0.65 ? 4 : 3
    const pitch = 0.64
    // Rows: front edges across a lane of 0.72; the third stands back to back with the second.
    const y1 = -1.1
    const y2 = y1 + DEPTH + 0.72
    const y3 = y2 + DEPTH + 0.05
    const rowsAt: Array<{ y: number; face: number }> = [
      { y: y1, face: 1 },
      { y: y2, face: -1 },
      ...(rows > 2 ? [{ y: y3, face: 1 }] : []),
    ]
    const yMin = y1 - DEPTH / 2
    const yMax = rows > 2 ? y3 + DEPTH / 2 + 1.0 : y2 + DEPTH / 2 + 0.85
    const CY = (yMin + yMax) / 2
    const [co, si] = [Math.cos(th), Math.sin(th)]
    const M = new Matrix4()
      .makeTranslation(q.x, q.y, q.z)
      .multiply(new Matrix4().makeRotationZ(th))
      .multiply(new Matrix4().makeScale(s, s, s))
      .multiply(new Matrix4().makeTranslation(0, -CY, 0))
    const W = (x: number, y: number, z: number, out = new Vector3()) => out.set(x, y, z).applyMatrix4(M)
    const heading = (fx: number, fy: number) => Math.atan2(co * 0 + si * fx + co * fy, co * fx - si * fy)
    const rand = (() => {
      let a = Math.floor(h.rng.next() * 1e9)
      return () => {
        a = (a + 0x6d2b79f5) | 0
        let t = Math.imul(a ^ (a >>> 15), 1 | a)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
      }
    })()
    const parts: Array<BufferGeometry> = []
    const wire = new Mesher()
    const kinds = KINDS
    const first = Math.floor(rand() * KINDS.length)
    const spots: Array<{ x: number; y: number; face: number; kind: Kind }> = []
    let n = 0
    for (const row of rowsAt) {
      for (let i = 0; i < per; i++) {
        const kind = kinds[(first + n * 4 + Math.floor(n / KINDS.length)) % kinds.length]!
        const x = (i - (per - 1) / 2) * pitch
        spots.push({ x, y: row.y, face: row.face, kind })
        parts.push(
          stall(kind, n, rand)
            .rotateZ(row.face > 0 ? 0 : Math.PI)
            .translate(x, row.y, 0),
        )
        n++
        yield
      }
    }
    yield
    // Poles, and the garlands of bulbs that sag between them over the lanes.
    const bulbs: Array<BufferGeometry> = []
    const flags: Array<BufferGeometry> = []
    const bulb = (x: number, y: number, z: number) => {
      bulbs.push(paint(new IcosahedronGeometry(0.0105, 1).translate(x, y, z), '#ffe2a8', 3))
    }
    const string = (a: V3, b: V3, sag: number, gap = 0.072) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const k = Math.max(4, Math.round(len / 0.07))
      let prev: V3 = a
      for (let i = 1; i <= k; i++) {
        const t = i / k
        const p: V3 = [
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
          a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t),
        ]
        wire.tube(prev, p, 0.0018, '#2b2b2e', 0, 3)
        prev = p
      }
      const nf = Math.round(len / 0.085)
      for (let i = 0; i < nf; i++) {
        const t = (i + 0.5) / nf,
          t2 = (i + 1) / nf,
          t1 = i / nf
        const at = (u: number): V3 => [
          a[0] + (b[0] - a[0]) * u,
          a[1] + (b[1] - a[1]) * u,
          a[2] + (b[2] - a[2]) * u - sag * 4 * u * (1 - u) - 0.004,
        ]
        const [p0, p1, pm] = [at(t1 + 0.1 / nf), at(t2 - 0.1 / nf), at(t)]
        flags.push(
          faces(
            [p0, p1, [pm[0], pm[1], pm[2] - 0.036]],
            [
              [0, 1, 2],
              [2, 1, 0],
            ],
            FLAGS[(i + Math.floor(a[0] * 7)) % FLAGS.length]!,
          ),
        )
      }
      const nb = Math.max(2, Math.round(len / gap))
      for (let i = 0; i <= nb; i++) {
        const t = (i + 0.5) / (nb + 1)
        bulb(
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
          a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t) - 0.012,
        )
      }
    }
    const xEnd = ((per - 1) / 2) * pitch + 0.4
    const lanes =
      rows > 2
        ? [(y1 + DEPTH / 2 + y2 - DEPTH / 2) / 2, y3 + DEPTH / 2 + 0.42]
        : [(y1 + DEPTH / 2 + y2 - DEPTH / 2) / 2, y2 + DEPTH / 2 + 0.45]
    const pm = new Mesher()
    const poleTop = 0.8
    const poles: Array<[number, number]> = []
    for (const ly of lanes) {
      for (const px of [-xEnd, xEnd]) {
        poles.push([px, ly])
      }
    }
    for (const [px, py] of poles) {
      pm.tube([px, py, 0], [px, py, poleTop], 0.012, '#5a3f2a', 0, 6).tube(
        [px, py, poleTop - 0.05],
        [px + (px > 0 ? -0.05 : 0.05), py, poleTop + 0.02],
        0.006,
        '#5a3f2a',
        0,
        4,
      )
    }
    for (const ly of lanes) {
      yield
      string([-xEnd, ly, poleTop], [xEnd, ly, poleTop], 0.1)
      string([-xEnd, ly + 0.14, poleTop - 0.05], [xEnd, ly + 0.14, poleTop - 0.05], 0.09, 0.09)
    }
    // Across the first lane from each stall's front post to the other side, and a long string from the poles over the stalls.
    const [la, lb] = [y1 + DEPTH / 2 + 0.035, y2 - DEPTH / 2 - 0.035]
    for (let i = 0; i <= per; i++) {
      yield
      const x = (i - per / 2) * pitch
      string([x, la, 0.495], [x, lb, 0.495], 0.06, 0.08)
    }
    for (const px of [-xEnd, xEnd]) {
      yield
      string([px, lanes[0]!, poleTop], [px - Math.sign(px) * 0.3, la, 0.495], 0.04)
      string([px, lanes[0]!, poleTop], [px - Math.sign(px) * 0.3, lb, 0.495], 0.04)
    }
    if (rows > 2) {
      for (let i = 0; i <= per; i++) {
        yield
        const x = (i - per / 2) * pitch
        string([x, y3 + DEPTH / 2 + 0.035, 0.495], [x, lanes[1]! + 0.2, 0.62], 0.04, 0.09)
      }
    }
    // The lanterns that hang over the lanes and sway: where they hang from.
    const hang: Array<V3> = []
    for (let i = 0; i < per; i++) {
      const x = (i + 0.5 - per / 2) * pitch
      hang.push([x, la + (lb - la) * 0.5, 0.5 + 0.0], [x + 0.05, la + (lb - la) * 0.3, 0.52])
    }
    for (const [px, py] of poles) {
      hang.push([px, py + (py > 0 ? -0.04 : 0.04), poleTop - 0.06])
    }
    yield
    parts.push(pm.build(), wire.build())
    yield
    parts.push(join(bulbs), join(flags))
    yield
    // A table with stools, and the cooking fire at the end of the last lane.
    const fx = rows > 2 ? 0.95 : 0.9
    const fy = lanes[lanes.length - 1]! + (rows > 2 ? 0.2 : 0.25)
    const stove = [
      box(fx, fy, 0, 0.24, 0.24, 0.12, '#7a4a3a'),
      box(fx, fy, 0.12, 0.26, 0.26, 0.02, '#5a3a2e'),
      box(fx, fy - 0.121, 0.03, 0.12, 0.004, 0.06, '#15100c'),
      ...[0, 1, 2, 3].map((i) =>
        paint(
          new CylinderGeometry(0.012, 0.012, 0.035, 6)
            .rotateX(Math.PI / 2)
            .translate(fx + Math.cos(i * 1.57 + 0.78) * 0.09, fy + Math.sin(i * 1.57 + 0.78) * 0.09, 0.15),
          '#2b2b2e',
        ),
      ),
      lathe(
        [
          [0.001, 0],
          [0.04, 0.01],
          [0.08, 0.04],
          [0.105, 0.075],
          [0.11, 0.085],
          [0.1, 0.085],
          [0.075, 0.045],
          [0.04, 0.015],
        ],
        fx,
        fy,
        0.14,
        '#2a2b30',
      ),
      lathe(
        [
          [0.001, 0.025],
          [0.07, 0.05],
          [0.09, 0.07],
          [0.001, 0.074],
        ],
        fx,
        fy,
        0.14,
        '#6a3a1c',
      ),
      paint(new IcosahedronGeometry(0.07, 0).scale(1, 1, 0.3).translate(fx, fy, 0.135), '#d9480f', 2.2),
    ]
    parts.push(join(stove))
    const tables: Array<{ x: number; y: number }> = [
      { x: -0.5, y: fy + 0.1 },
      { x: 0.05, y: fy + 0.4 },
    ]
    for (const t of tables) {
      const tm = new Mesher()
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const) {
        tm.tube([t.x + a * 0.13, t.y + b * 0.1, 0], [t.x + a * 0.13, t.y + b * 0.1, 0.16], 0.007, '#6b4a30', 0, 5)
      }
      tm.tube([t.x, t.y, 0.16], [t.x, t.y, 0.46], 0.006, '#5a3f2a', 0, 5)
      for (let i = 0; i < 8; i++) {
        const a0 = (i / 8) * Math.PI * 2,
          a1 = ((i + 1) / 8) * Math.PI * 2
        parts.push(
          faces(
            [
              [t.x, t.y, 0.5],
              [t.x + Math.cos(a0) * 0.24, t.y + Math.sin(a0) * 0.24, 0.4],
              [t.x + Math.cos(a1) * 0.24, t.y + Math.sin(a1) * 0.24, 0.4],
            ],
            [
              [0, 1, 2],
              [2, 1, 0],
            ],
            i % 2 !== 0 ? '#f2e8d4' : '#c8402c',
          ),
        )
        parts.push(ball(t.x + Math.cos(a0) * 0.17, t.y + Math.sin(a0) * 0.17, 0.375, 0.009, '#ffe2a8', 3, 1))
      }
      parts.push(
        tm.build(),
        box(t.x, t.y, 0.16, 0.34, 0.26, 0.014, '#b3834f'),
        box(t.x, t.y, 0.174, 0.34, 0.26, 0.003, '#c63a2c'),
      )
      for (const [a, b] of [
        [-0.12, -0.19],
        [0.12, -0.19],
        [-0.12, 0.19],
        [0.12, 0.19],
      ] as const) {
        parts.push(
          paint(
            new CylinderGeometry(0.04, 0.036, 0.07, 8).rotateX(Math.PI / 2).translate(t.x + a, t.y + b, 0.07),
            '#7a5636',
          ),
        )
      }
      parts.push(
        lathe(BOWL, t.x - 0.08, t.y, 0.176, '#e8e2d4'),
        lathe(BOWL, t.x + 0.08, t.y + 0.03, 0.176, '#3d6a8f'),
        lathe(
          [
            [0.001, 0],
            [0.01, 0],
            [0.012, 0.03],
            [0.01, 0.03],
          ],
          t.x,
          t.y - 0.05,
          0.176,
          '#2f6f8f',
        ),
      )
    }
    // Crates and barrels piled at the ends of the rows.
    for (const sx of [-1, 1]) {
      const x = sx * (xEnd - 0.12)
      parts.push(
        box(x, y1, 0, 0.14, 0.12, 0.1, '#8a6238'),
        box(x + sx * 0.02, y1, 0.1, 0.12, 0.1, 0.09, '#9b7248'),
        paint(
          new CylinderGeometry(0.06, 0.06, 0.16, 12).rotateX(Math.PI / 2).translate(x - sx * 0.14, y1 + 0.02, 0.08),
          '#2f4f6f',
        ),
        paint(
          new CylinderGeometry(0.062, 0.062, 0.012, 12).rotateX(Math.PI / 2).translate(x - sx * 0.14, y1 + 0.02, 0.1),
          '#8d939b',
        ),
      )
    }
    yield
    // The market stands on a paved floor at the height of the clearing, its sides down to the lowest ground under it.
    const DZ = (q.z - q.low + 0.1) / s
    parts.push(box(0, (yMin + yMax) / 2, -DZ, 2 * xEnd + 0.2, yMax - yMin, DZ + 0.006, '#6e675d'))
    const [bake, G] = [(g: BufferGeometry) => g.applyMatrix4(M), join(parts)]
    yield
    const piece = faded(h, bake(G))
    group.add(piece.mesh)
    yield

    // ---- lanterns that sway, and the cat.
    const L = hang.length
    const lant = h.many(
      join([
        paint(new SphereGeometry(0.036, 12, 8).scale(1, 1, 0.92).translate(0, 0, -0.044), '#ffffff', 2.8),
        paint(new CylinderGeometry(0.014, 0.014, 0.006, 8).rotateX(Math.PI / 2).translate(0, 0, -0.004), '#3a2a1a'),
        paint(new CylinderGeometry(0.012, 0.012, 0.005, 8).rotateX(Math.PI / 2).translate(0, 0, -0.088), '#3a2a1a'),
        paint(new CylinderGeometry(0.0012, 0.0012, 0.03, 3).rotateX(Math.PI / 2).translate(0, 0, 0.012), '#2b2b2e'),
      ]),
      L,
    )
    lant.instanceColor = new InstancedBufferAttribute(new Float32Array(L * 3), 3)
    lant.castShadow = false
    const dummy = new Object3D()
    const col = new Color()
    hang.forEach((_p, i) => {
      lant.setColorAt(i, col.set(LANTERNS[i % LANTERNS.length]!))
    })
    const hangW = hang.map((p) => W(p[0], p[1], p[2]))
    group.add(lant)
    // The cat sits on the fish stall's counter, tail round its paws; the tail is the part that moves.
    const fishSpot = spots.find((p) => p.kind === 'fish') ?? spots[0]!
    const cat = join([
      paint(new SphereGeometry(0.02, 10, 8).scale(1, 0.85, 1.35).translate(0, 0, 0.03), '#d9863a'),
      paint(new SphereGeometry(0.0125, 8, 6).scale(0.8, 0.8, 1.1).translate(0.011, 0, 0.03), '#f2e8d4'),
      paint(new SphereGeometry(0.0155, 10, 8).translate(0.006, 0, 0.066), '#d9863a'),
      paint(new SphereGeometry(0.006, 6, 4).translate(0.019, 0, 0.062), '#f2e8d4'),
      ...[-1, 1].map((sd) =>
        paint(
          new CylinderGeometry(0.0001, 0.0065, 0.014, 4).rotateX(Math.PI / 2).translate(0.003, sd * 0.009, 0.0825),
          '#c4742c',
        ),
      ),
      ...[-1, 1].map((sd) =>
        paint(new SphereGeometry(0.0022, 4, 3).translate(0.0195, sd * 0.0062, 0.0685), '#9ae04a', 1.5),
      ),
      ...[-1, 1].map((sd) =>
        paint(new SphereGeometry(0.005, 6, 4).scale(1.3, 0.8, 0.7).translate(0.016, sd * 0.008, 0.004), '#f2e8d4'),
      ),
    ])
    const tail = h.thing(
      join([
        paint(
          new CylinderGeometry(0.0042, 0.003, 0.05, 6)
            .rotateX(Math.PI / 2)
            .translate(0, 0, 0.025)
            .rotateY(-0.55),
          '#c4742c',
        ),
        paint(new SphereGeometry(0.0032, 6, 4).translate(0, 0, 0.05).rotateY(-0.55), '#3a2a22'),
      ])
        .translate(-0.017, 0, 0.012)
        .scale(1.5, 1.5, 1.5),
    )
    const catAt = W(
      fishSpot.x + (fishSpot.face > 0 ? 1 : -1) * (WIDTH / 2 - 0.07),
      fishSpot.y + fishSpot.face * (DEPTH / 2 - 0.045),
      COUNTER + 0.014,
    )
    const catMesh = h.thing(cat.scale(1.5, 1.5, 1.5))
    for (const o of [catMesh, tail]) {
      o.scale.setScalar(s)
      o.castShadow = false
    }
    const catFace = heading(fishSpot.face > 0 ? -1 : 1, fishSpot.face * -0.4)
    catMesh.position.copy(catAt)
    catMesh.rotation.z = catFace
    tail.position.copy(catAt)
    tail.rotation.order = 'ZYX'
    group.add(catMesh, tail)
    yield

    // ---- fire, steam, people.
    const flames = [fire(h, 0, 0, 0, 0.5 * s), fire(h, 0, 0, 0, 0.36 * s)]
    const fp = W(fx, fy, 0.145)
    flames[0]!.mesh.position.copy(fp)
    flames[1]!.mesh.position.set(fp.x + 0.03 * s, fp.y - 0.02 * s, fp.z)
    for (const f of flames) {
      group.add(f.mesh)
      yield* h.ready(f.mesh)
    }
    const crowd: Array<{
      x: number
      y: number
      z: number
      h: number
      does: 'stand' | 'talk' | 'phone' | 'think' | 'wait' | 'wave' | 'push' | 'cheer' | 'old'
    }> = []
    const put = (x: number, y: number, face: [number, number], does: (typeof crowd)[number]['does'], z = 0) => {
      const p = W(x, y, z)
      crowd.push({ x: p.x, y: p.y, z: q.z + z * s, h: heading(face[0], face[1]), does })
    }
    spots.forEach((p, i) => {
      // The stallholder behind the counter, and somebody in front: a buyer, a person looking, or a queue.
      put(
        p.x + (rand() - 0.5) * 0.1,
        p.y - p.face * 0.0,
        [0, p.face],
        p.kind === 'noodles' || p.kind === 'grill' ? 'push' : i % 3 === 0 ? 'wave' : 'stand',
      )
      const fy2 = p.y + p.face * (DEPTH / 2 + 0.17)
      const r = rand()
      if (r < 0.6) {
        put(
          p.x + (rand() - 0.5) * 0.3,
          fy2,
          [0, -p.face],
          r < 0.25 ? 'think' : r < 0.4 ? 'talk' : r < 0.5 ? 'phone' : 'stand',
        )
      }
      if ((p.kind === 'noodles' || p.kind === 'grill') && s > 0.6) {
        for (let j = 1; j < 4; j++) {
          put(
            p.x + (j % 2 !== 0 ? 0.07 : -0.05) + (rand() - 0.5) * 0.04,
            fy2 + p.face * j * 0.17,
            [0.1 * (j % 2 !== 0 ? 1 : -1), -p.face],
            j === 3 ? 'talk' : 'wait',
          )
        }
      }
    })
    // Along the lanes: pairs talking, somebody photographing the lanterns, an old man with his shopping.
    for (let i = 0; i < Math.round(8 * s * (per / 5) + 2); i++) {
      const ly = lanes[i % lanes.length]! + (rand() - 0.5) * 0.14
      const lx = (rand() - 0.5) * 2 * (xEnd - 0.3)
      const r = rand()
      if (r < 0.45) {
        put(lx, ly, [1, 0.3], 'talk')
        put(lx + 0.12, ly + 0.02, [-1, -0.2], 'talk')
      } else {
        put(lx, ly, [rand() - 0.5, rand() - 0.5], r < 0.7 ? 'phone' : r < 0.85 ? 'old' : 'stand')
      }
    }
    // Round the fire: the cook, and the ones who eat at the tables.
    put(fx - 0.2, fy - 0.02, [1, 0.1], 'push')
    for (const t of tables) {
      put(t.x - 0.2, t.y, [1, 0], 'stand')
      put(t.x + 0.21, t.y + 0.04, [-1, 0], 'talk')
      if (s > 0.6) {
        put(t.x, t.y - 0.25, [0, 1], 'stand')
      }
    }
    const home = h.gather(crowd)
    yield

    let t = 0
    const target = W(0, lanes[0]!, 0.28)
    const lampA = W(0, lanes[0]!, 0.5)
    const lampB = W(0, lanes[lanes.length - 1]!, 0.5)
    const fireP = W(fx, fy, 0.3)
    const steamAt = spots
      .filter((p) => p.kind === 'noodles' || p.kind === 'grill')
      .map((p) =>
        W(p.x - (p.kind === 'noodles' ? 0.14 : 0.05) * p.face, p.y + p.face * (DEPTH / 2 - 0.05), COUNTER + 0.13),
      )
    h.say('Night market on the field. End mills by the pound, the fish is not for sale')
    return {
      // From one end of the lane, low enough to see in under the roofs.
      see: { target, distance: 4.4 * Math.max(0.7, s), up: 0.3, turn: th },
      update(dt, time, eye) {
        t += dt
        const up = smooth(0, 4, t) * (1 - smooth(LENGTH - 8, LENGTH, t))
        piece.fade(up)
        const wind = Math.sin(time * 0.37) * 0.5 + Math.sin(time * 0.91 + 1) * 0.3
        for (let i = 0; i < L; i++) {
          const [a, b] = [Math.sin(time * 1.3 + i * 1.7) * 0.1 + wind * 0.1, Math.cos(time * 1.1 + i * 2.3) * 0.08]
          dummy.position.copy(hangW[i]!)
          dummy.rotation.set(a, b, 0)
          dummy.scale.setScalar(s * Math.max(0.001, up))
          dummy.updateMatrix()
          lant.setMatrixAt(i, dummy.matrix)
        }
        lant.instanceMatrix.needsUpdate = true
        // The tail swishes a little behind the head's turn; now and again it is still.
        tail.position.copy(catAt)
        tail.rotation.set(0, 0, catFace + Math.sin(time * 1.6) * 0.5 * (0.5 + 0.5 * Math.sin(time * 0.3)))
        const burn = up * (0.9 + 0.1 * Math.sin(time * 3))
        flames.forEach((f, i) => f.tick(time, burn * (0.9 + 0.1 * Math.sin(time * 4 + i * 2)), eye))
        if (dt > 0 && up > 0.05) {
          h.motes.burst('spark', fp.x, fp.y, fp.z + 0.08 * s, dt * 7 * up, { v: [0, 0, 0.9], wide: 0.1 * s })
          h.motes.burst('ember', fp.x, fp.y, fp.z + 0.2 * s, dt * 4 * up, { v: [0, 0, 0.6] })
          h.motes.burst('grill', fp.x, fp.y, fp.z + 0.25 * s, dt * 1.5 * up, {
            v: [0, 0, 0.4],
            size: s,
            tint: '#ffd9a8',
          })
          for (const p of steamAt) {
            h.motes.burst('grill', p.x, p.y, p.z, dt * 1.6 * up, { v: [0, 0, 0.3], size: 0.7 * s, tint: '#ffe2b8' })
          }
        }
        const k = 0.88 + 0.08 * Math.sin(time * 9.1) + 0.05 * Math.sin(time * 23 + 1)
        const night = 0.25 + 0.75 * h.night
        h.lamp(fireP.x, fireP.y, fireP.z, '#ff9a48', 1.3 * k * up * night, 2.4 * s)
        h.lamp(lampA.x, lampA.y, lampA.z, '#ffb25c', 1.1 * up * night, 2.8 * s)
        h.lamp(lampB.x, lampB.y, lampB.z + 0.1, '#ffb25c', 1.0 * up * night, 2.6 * s)
        return t < LENGTH
      },
      pick: (ray, wall) =>
        near(ray, wall, target, 1.6 * s, {
          icon: 'storefront',
          tone: 'orange',
          title: 'Night market',
          sub: 'Noodles, lanterns, end mills by the pound',
          text: 'The tool stall prices by weight. The customer asked if the scale is calibrated. The seller asked if the customer is.',
        }),
      end() {
        home()
        for (const f of flames) {
          f.dispose()
        }
        free()
      },
    }
  },
}
