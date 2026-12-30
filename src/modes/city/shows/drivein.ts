/*
 * A drive-in on a field: a big screen on a frame of timber and steel at one end, a projection booth at the other with a faint beam to the screen, rows of parked cars with people
 * on chairs and on the bonnets between them, a popcorn stand. The film is drawn by the screen's own shader, twenty-four pictures a second.
 * Local frame: the screen at y = 0 facing +y, the cars facing it, the booth behind them; x across.
 */

import { must } from '../../../core/must'
import { Rng } from '../streets/grid'
import { paint } from '../render/kit'
import { box, carGeometry, hatchGeometry, vanGeometry } from '../render/models'
import { sitting } from '../people/still'
import { Mesher, faded, join, type V3, glowing, smooth } from './bits'
import {
  siding,
  tiles,
  text,
  SCREEN_VERT,
  FILM_FRAG,
  BEAM_VERT,
  BEAM_FRAG,
  h1,
  CARS,
  parked,
  LENGTH,
  SHIRTS,
  FILM,
} from './drivein-parts'
import type { Event } from './here'
import { near } from './near'
import {
  type Group,
  Matrix4,
  Vector3,
  BufferGeometry,
  CylinderGeometry,
  BoxGeometry,
  IcosahedronGeometry,
  BufferAttribute,
  ShaderMaterial,
  DoubleSide,
  Mesh,
  InstancedBufferAttribute,
  Color,
  Object3D,
} from 'three'

export const drivein: Event = {
  id: 'drivein',
  label: 'Drive-in movie',
  icon: 'film-slate',
  tone: '#9fb4d6',
  hours: [20, 2],
  at: 22,
  weight: 1,
  room: 2.4,
  *open(h, group: Group) {
    // Sizes are fixed (cars and people do not shrink), so what changes with the room is how many rows and how wide.
    let q: ReturnType<typeof h.clearings>[number] | undefined
    let at = 4.5
    for (const r of [4.5, 4.2, 3.9, 3.6, 3.3, 3.1, 2.8, 2.6, 2.4]) {
      ;[q] = h.clearings(r, 1, 0, true)
      at = r
      if (q) {
        break
      }
    }
    if (!q) {
      return null
    }
    const big = at >= 4.2
    const mid = at >= 3.6
    const tiny = at < 3.1
    const rowCars = big ? [5, 6, 5] : mid ? [4, 5, 4] : tiny ? [3, 2] : [4, 4]
    const PITCH = 0.92
    const bx = tiny ? 0.55 : 0
    const SW = big ? 3.0 : mid ? 2.7 : tiny ? 2.0 : 2.4
    const SH = SW * 0.43
    const SZ = 0.42
    const rowY = rowCars.map((_, i) => (tiny ? 1.3 : 1.65) + i * (tiny ? 1.05 : 1.15))
    const boothY = rowY[rowY.length - 1]! + (tiny ? 1.05 : 1.25)
    const CY = (-0.7 + boothY + 0.3) / 2
    const free = h.hold(q)
    const th = Math.PI + (h.rng.next() - 0.5) * 0.5
    const [co, si] = [Math.cos(th), Math.sin(th)]
    const M = new Matrix4()
      .makeTranslation(q.x, q.y, q.z)
      .multiply(new Matrix4().makeRotationZ(th))
      .multiply(new Matrix4().makeTranslation(0, -CY, 0))
    const W = (x: number, y: number, z: number, out = new Vector3()) => out.set(x, y, z).applyMatrix4(M)
    /** The ground below the floor level of the clearing (negative or 0) at a place: what stands loose stands on it, the screen, the booth and the stand are let down to it. */
    const gz = (x: number, y: number) => {
      const w = W(x, y, 0)
      return (h.ground(w.x, w.y) ?? q.z) - q.z
    }
    const DZ = q.z - q.low + 0.1
    const heading = (fx: number, fy: number) => Math.atan2(si * fx + co * fy, co * fx - si * fy)

    // ---- the screen and its frame, the booth, the popcorn stand, the speaker posts.
    const parts: Array<BufferGeometry> = []
    const t = new Mesher()
    const top = SZ + SH
    for (const x of [-SW / 2 - 0.06, -SW / 6, SW / 6, SW / 2 + 0.06]) {
      parts.push(box(x, -0.16, -DZ, 0.1, 0.1, top + 0.15 + DZ, '#6b4a30'))
      // Raked struts down to the ground behind.
      t.tube([x, -0.16, top - 0.1], [x * 1.12, -1.25, gz(x * 1.12, -1.25)], 0.024, '#7a5636', 0, 6)
      t.tube([x, -0.16, top * 0.45], [x * 1.12, -0.8, gz(x * 1.12, -0.8)], 0.014, '#7a5636', 0, 5)
    }
    for (const z of [SZ - 0.04, SZ + SH * 0.5, top + 0.02]) {
      parts.push(box(0, -0.1, z, SW + 0.3, 0.04, 0.06, '#7a5636'))
    }
    t.truss([-SW / 2 - 0.2, -0.2, top + 0.2], [SW / 2 + 0.2, -0.2, top + 0.2], 0.12, '#8a9098')
    for (let i = 0; i < 6; i++) {
      const x = -SW / 2 + (i + 0.5) * (SW / 6)
      t.tube([x, -0.16, top + 0.15], [x * 1.0, -0.2, top + 0.2], 0.008, '#8a9098')
    }
    // The screen's own border and the lamps along its top; a skirt below.
    parts.push(
      box(0, -0.065, SZ - 0.045, SW + 0.12, 0.03, 0.045, '#e8e2d2'),
      box(0, -0.065, top, SW + 0.12, 0.03, 0.045, '#e8e2d2'),
      box(-SW / 2 - 0.045, -0.065, SZ - 0.045, 0.045, 0.03, SH + 0.09, '#e8e2d2'),
      box(SW / 2 + 0.045, -0.065, SZ - 0.045, 0.045, 0.03, SH + 0.09, '#e8e2d2'),
    )
    parts.push(box(0, -0.07, -DZ, SW + 0.2, 0.06, SZ - 0.04 + DZ, '#2a2c31'))
    for (let i = 0; i < 9; i++) {
      parts.push(
        box(-SW / 2 + 0.1 + i * ((SW - 0.2) / 8), 0.0, top + 0.055, 0.05, 0.05, 0.035, '#fff0cc', 2.6),
        box(-SW / 2 + 0.1 + i * ((SW - 0.2) / 8), -0.03, top + 0.04, 0.06, 0.06, 0.03, '#2b2e33'),
      )
    }
    // A catwalk plank along the back of the top beam.
    parts.push(box(0, -0.3, top + 0.12, SW + 0.5, 0.14, 0.02, '#6b4a30'))
    for (const x of [-SW / 2 - 0.2, SW / 2 + 0.2]) {
      t.tube([x, -0.3, top + 0.12], [x, -0.3, top + 0.3], 0.006, '#8a9098')
    }
    // The booth: board and batten, a tiled roof, a lit window on the screen side and a door on the other, neon along the eaves.
    const booth: Array<BufferGeometry> = [
      ...siding(bx, boothY, 0.5, 0.4, 0.34, '#2f5a48', ['#dcd3bf', '#d3c9b2', '#e2dac8'], 1),
      ...tiles(bx, boothY, 0.6, 0.48, 0.34, ['#9a4a30', '#8a4128', '#a85a3a']),
    ]
    const bt = new Mesher()
    booth.push(
      box(bx, boothY - 0.203, 0.17, 0.22, 0.004, 0.12, '#ffe6b0', 2.4),
      box(bx, boothY - 0.206, 0.105, 0.26, 0.012, 0.014, '#2f5a48'),
      box(bx, boothY - 0.206, 0.295, 0.26, 0.012, 0.014, '#2f5a48'),
      box(bx - 0.125, boothY - 0.206, 0.105, 0.014, 0.012, 0.21, '#2f5a48'),
      box(bx + 0.125, boothY - 0.206, 0.105, 0.014, 0.012, 0.21, '#2f5a48'),
    )
    booth.push(
      box(bx + 0.13, boothY + 0.206, 0.0, 0.11, 0.014, 0.25, '#5a3f2a'),
      box(bx + 0.13, boothY + 0.214, 0.0, 0.126, 0.01, 0.012, '#2f5a48'),
      box(bx + 0.17, boothY + 0.216, 0.12, 0.014, 0.014, 0.014, '#e8c070', 1.5),
      box(bx - 0.1, boothY + 0.206, 0.17, 0.12, 0.012, 0.11, '#2a3f55', 0.6),
      box(bx - 0.1, boothY + 0.212, 0.165, 0.14, 0.008, 0.012, '#2f5a48'),
      box(bx - 0.1, boothY + 0.212, 0.27, 0.14, 0.008, 0.012, '#2f5a48'),
      box(bx - 0.254, boothY, 0.17, 0.012, 0.14, 0.11, '#2a3f55', 0.6),
      box(bx + 0.254, boothY, 0.17, 0.012, 0.14, 0.11, '#2a3f55', 0.6),
      box(bx + 0.13, boothY + 0.25, 0.0, 0.2, 0.1, 0.014, '#6b4a30'),
      box(bx + 0.13, boothY + 0.3, 0.0, 0.2, 0.01, 0.01, '#6b4a30'),
    )
    // A projector lens and a vent pipe.
    booth.push(
      paint(
        new CylinderGeometry(0.032, 0.032, 0.05, 10).rotateX(Math.PI / 2).translate(bx, boothY - 0.222, 0.17),
        '#1b1d20',
      ),
      paint(
        new CylinderGeometry(0.022, 0.022, 0.006, 10).rotateX(Math.PI / 2).translate(bx, boothY - 0.249, 0.17),
        '#cfe0ff',
        2.6,
      ),
    )
    bt.tube([bx - 0.17, boothY + 0.05, 0.38], [bx - 0.17, boothY + 0.05, 0.52], 0.012, '#6a6f77', 0, 8)
    booth.push(
      paint(
        new CylinderGeometry(0.02, 0.014, 0.02, 8).rotateX(Math.PI / 2).translate(bx - 0.17, boothY + 0.05, 0.53),
        '#4a4f57',
      ),
    )
    // Neon along the eaves, cyan on the booth.
    booth.push(
      box(bx, boothY - 0.242, 0.332, 0.6, 0.008, 0.008, '#58e0ff', 3),
      box(bx, boothY + 0.242, 0.332, 0.6, 0.008, 0.008, '#58e0ff', 3),
      box(bx - 0.302, boothY, 0.332, 0.008, 0.48, 0.008, '#58e0ff', 3),
      box(bx + 0.302, boothY, 0.332, 0.008, 0.48, 0.008, '#58e0ff', 3),
    )
    parts.push(...[...booth, bt.build()].map((g) => g.translate(0, 0, gz(bx, boothY))))
    // Popcorn stand: it faces the field behind the cars, with a lit window, a menu board, a striped awning, neon and its bucket on the roof.
    const px = tiny ? -0.45 : -(big ? 2.1 : mid ? 1.85 : 1.6)
    const py = boothY - 0.15
    const FY = py + 0.25
    const stand: Array<BufferGeometry> = [
      ...siding(px, py, 0.7, 0.5, 0.36, '#a83a2a', ['#e6d8b4', '#dccdaa', '#ebdfc0'], 2),
      ...tiles(px, py, 0.8, 0.58, 0.36, ['#3d4048', '#34373e', '#464a53']),
    ]
    stand.push(
      box(px, FY + 0.004, 0.11, 0.38, 0.006, 0.17, '#ffd9a0', 2.4),
      box(px, FY + 0.008, 0.095, 0.42, 0.012, 0.014, '#a83a2a'),
      box(px, FY + 0.008, 0.28, 0.42, 0.012, 0.014, '#a83a2a'),
      box(px - 0.205, FY + 0.008, 0.095, 0.014, 0.012, 0.2, '#a83a2a'),
      box(px + 0.205, FY + 0.008, 0.095, 0.014, 0.012, 0.2, '#a83a2a'),
    )
    // The counter, a till and a stack of buckets in the window.
    stand.push(
      box(px, FY + 0.06, 0.085, 0.5, 0.12, 0.016, '#8a6a44'),
      box(px + 0.1, FY + 0.06, 0.1, 0.07, 0.05, 0.04, '#3a3d45'),
      paint(
        new CylinderGeometry(0.03, 0.022, 0.06, 10).rotateX(Math.PI / 2).translate(px - 0.1, FY + 0.06, 0.13),
        '#f2eee2',
      ),
    )
    // A menu board with a few lines, and a poster of the film.
    stand.push(
      box(px - 0.275, FY + 0.012, 0.12, 0.15, 0.012, 0.18, '#24272c'),
      box(px - 0.275, FY + 0.02, 0.3, 0.15, 0.012, 0.012, '#a83a2a'),
    )
    for (let i = 0; i < 5; i++) {
      stand.push(
        box(
          px - 0.275 - 0.02 + (i % 2) * 0.012,
          FY + 0.021,
          0.14 + i * 0.03,
          0.08 - (i % 3) * 0.015,
          0.004,
          0.009,
          '#efe8d4',
        ),
        box(px - 0.275 + 0.052, FY + 0.021, 0.14 + i * 0.03, 0.018, 0.004, 0.009, '#e8c070'),
      )
    }
    stand.push(
      box(px + 0.275, FY + 0.012, 0.12, 0.14, 0.01, 0.19, '#e6dcc0'),
      box(px + 0.275, FY + 0.019, 0.15, 0.1, 0.004, 0.12, '#1b1d20'),
      paint(
        new CylinderGeometry(0.022, 0.022, 0.004, 14).rotateX(Math.PI / 2).translate(px + 0.275, FY + 0.022, 0.23),
        '#d8d2c4',
      ),
      box(px + 0.275, FY + 0.021, 0.16, 0.06, 0.004, 0.03, '#b8392b'),
    )
    // The awning: stripes sloping down over the window.
    for (let i = 0; i < 12; i++) {
      stand.push(
        paint(
          new BoxGeometry(0.0617, 0.2, 0.008).rotateX(-0.42).translate(px - 0.339 + i * 0.0617 + 0.0308, FY + 0.1, 0.3),
          i % 2 !== 0 ? '#f2eee2' : '#b8392b',
        ),
        paint(
          new BoxGeometry(0.0617, 0.026, 0.008).translate(px - 0.339 + i * 0.0617 + 0.0308, FY + 0.19, 0.2),
          i % 2 !== 0 ? '#f2eee2' : '#b8392b',
        ),
      )
    }
    for (const sx of [-1, 1]) {
      stand.push(box(px + sx * 0.37, FY + 0.17, 0.0, 0.012, 0.012, 0.22, '#8a6a44'))
    }
    // Side and back: windows, a door.
    stand.push(
      box(px + 0.27, py - 0.254, 0.0, 0.11, 0.012, 0.24, '#5a3f2a'),
      box(px - 0.2, py - 0.254, 0.17, 0.12, 0.012, 0.1, '#2a3f55', 0.6),
      box(px - 0.354, py, 0.17, 0.012, 0.14, 0.11, '#2a3f55', 0.6),
      box(px + 0.354, py, 0.17, 0.012, 0.14, 0.11, '#2a3f55', 0.6),
    )
    // Neon: pink along the eaves and a bucket outlined in light on the roof.
    stand.push(
      box(px, FY + 0.045, 0.365, 0.8, 0.008, 0.008, '#ff4f9a', 3),
      box(px - 0.4, py - 0.01, 0.365, 0.008, 0.5, 0.008, '#ff4f9a', 3),
      box(px + 0.4, py - 0.01, 0.365, 0.008, 0.5, 0.008, '#ff4f9a', 3),
    )
    stand.push(paint(new CylinderGeometry(0.1, 0.075, 0.2, 14).rotateX(Math.PI / 2).translate(px, py, 0.5), '#f2eee2'))
    for (let i = 0; i < 7; i++) {
      stand.push(paint(new BoxGeometry(0.03, 0.002, 0.19).translate(px - 0.09 + i * 0.03, py - 0.0, 0.5), '#b8392b'))
    }
    // The corn heaped on the bucket: matte, pale, lit by the stand's own lamp.
    const corn = new Rng(7)
    for (let i = 0; i < 26; i++) {
      const a = corn.next() * 6.283
      const r = Math.sqrt(corn.next()) * 0.085
      const z = 0.61 + (0.085 - r) * 0.5 + corn.next() * 0.02
      stand.push(
        paint(
          new IcosahedronGeometry(0.02 + corn.next() * 0.008, 0)
            .scale(1, 1, 0.85)
            .rotateZ(i)
            .rotateX(i * 0.7)
            .translate(px + Math.cos(a) * r, py + Math.sin(a) * r, z),
          ['#f4e8bf', '#ecdcaa', '#f8f0d4', '#e2c98c'][i % 4]!,
        ),
      )
    }
    for (let i = 0; i < 4; i++) {
      stand.push(
        paint(
          new IcosahedronGeometry(0.018, 0).translate(
            px + Math.cos(i * 2.1) * 0.11,
            py + Math.sin(i * 2.1) * 0.11,
            0.41,
          ),
          '#f4e8bf',
        ),
      )
    }
    parts.push(...stand.map((g) => g.translate(0, 0, gz(px, py))))
    // Speaker posts between the cars.
    const posts = new Mesher()
    const slots: Array<{ x: number; y: number; row: number }> = []
    rowCars.forEach((n, r) => {
      for (let i = 0; i < n; i++) {
        slots.push({ x: (i - (n - 1) / 2) * PITCH, y: rowY[r]!, row: r })
      }
    })
    rowCars.forEach((n, r) => {
      for (let i = 0; i < n + 1; i++) {
        const x = (i - n / 2) * PITCH
        posts.tube(
          [x, rowY[r]! - 0.1, gz(x, rowY[r]! - 0.1)],
          [x, rowY[r]! - 0.1, gz(x, rowY[r]! - 0.1) + 0.2],
          0.006,
          '#6a6f77',
          0,
          5,
        )
        parts.push(box(x + 0.02, rowY[r]! - 0.1, gz(x, rowY[r]! - 0.1) + 0.15, 0.05, 0.03, 0.05, '#2b2e33'))
      }
    })
    parts.push(posts.build(), t.build())
    yield
    const structure = faded(h, join(parts).applyMatrix4(M))
    group.add(structure.mesh)
    yield

    // ---- the screen.
    const aspect = SW / SH
    const tex = text()
    const on = { value: 0 }
    const clock = { value: 0 }
    const bright = { value: 0 }
    const screenGeo = (() => {
      const n = 32
      const [p, uv, ix]: [Array<number>, Array<number>, Array<number>] = [[], [], []]
      for (let i = 0; i <= n; i++) {
        const u = i / n
        const x = (0.5 - u) * SW
        p.push(x, 0.1 * (x / (SW / 2)) ** 2 * 0.5 - 0.04, SZ, x, 0.1 * (x / (SW / 2)) ** 2 * 0.5 - 0.04, SZ + SH)
        uv.push(u, 0, u, 1)
        if (i !== 0) {
          const k = i * 2
          ix.push(k - 2, k - 1, k, k - 1, k + 1, k)
        }
      }
      const g = new BufferGeometry()
      g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3))
      g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
      g.setIndex(ix)
      return g.applyMatrix4(M)
    })()
    const screenMat = new ShaderMaterial({
      uniforms: { uT: clock, uOn: on, tText: { value: tex } },
      vertexShader: SCREEN_VERT,
      fragmentShader: FILM_FRAG(aspect),
      side: DoubleSide,
    })
    const screen = new Mesh(screenGeo, screenMat)
    screen.frustumCulled = false
    group.add(screen)
    // The beam: a faint pyramid from the lens to the corners of the picture.
    const beamGeo = (() => {
      const lens: V3 = [bx, boothY - 0.25, 0.17]
      const c: Array<V3> = [
        [-SW / 2, 0.0, SZ],
        [SW / 2, 0.0, SZ],
        [SW / 2, 0.0, SZ + SH],
        [-SW / 2, 0.0, SZ + SH],
      ]
      const v: Array<number> = []
      const uvs: Array<number> = []
      const nrm: Array<number> = []
      for (let i = 0; i < 4; i++) {
        const [a, b] = [c[i]!, c[(i + 1) % 4]!]
        v.push(...lens, ...a, ...b)
        uvs.push(0, 0, 1, 0, 1, 0)
        const e1 = [a[0] - lens[0], a[1] - lens[1], a[2] - lens[2]]
        const e2 = [b[0] - lens[0], b[1] - lens[1], b[2] - lens[2]]
        const n = [
          e1[1]! * e2[2]! - e1[2]! * e2[1]!,
          e1[2]! * e2[0]! - e1[0]! * e2[2]!,
          e1[0]! * e2[1]! - e1[1]! * e2[0]!,
        ]
        const l = Math.hypot(...n)
        for (let k = 0; k < 3; k++) {
          nrm.push(n[0]! / l, n[1]! / l, n[2]! / l)
        }
      }
      const g = new BufferGeometry()
      g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3))
      g.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
      g.setAttribute('normal', new BufferAttribute(new Float32Array(nrm), 3))
      return g.applyMatrix4(M)
    })()
    const travel = W(0, -1, 0)
      .sub(W(0, 0, 0))
      .normalize()
    const beamMat = glowing(
      { uTime: h.u.uTime, uBright: bright, uOn: on, uTravel: { value: travel } },
      BEAM_VERT,
      BEAM_FRAG,
    )
    const beam = new Mesh(beamGeo, beamMat)
    beam.frustumCulled = false
    beam.renderOrder = 4
    group.add(beam)
    yield* h.ready(screen)
    yield* h.ready(beam)
    yield

    // ---- the cars, which drive in and park.
    const types = [carGeometry, hatchGeometry, vanGeometry] as const
    const mine = slots.map((s, i) => ({
      ...s,
      kind: h1(i * 3.7) < 0.65 ? 0 : h1(i * 3.7) < 0.9 ? 1 : 2,
      color: CARS[Math.floor(h1(i * 9.1) * CARS.length)]!,
      i,
    }))
    const fleets = types.map((make, k) => {
      const list = mine.filter((c) => c.kind === k)
      const geo = parked(make())
      const fade = new InstancedBufferAttribute(new Float32Array(Math.max(1, list.length)), 1)
      geo.setAttribute('aFade', fade)
      const mesh = h.many(geo, Math.max(1, list.length))
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(Math.max(1, list.length) * 3), 3)
      mesh.count = list.length
      const col = new Color()
      list.forEach((c, i) => mesh.setColorAt(i, col.set(c.color)))
      mesh.castShadow = true
      group.add(mesh)
      return { mesh, list, fade }
    })
    // Which order they arrive in: the front row first, so that nobody drives through a parked car.
    const order = [...mine].sort((a, b) => (a.row - b.row !== 0 ? a.row - b.row : h1(a.i * 5.3) - h1(b.i * 5.3)))
    const when = new Map(order.map((c, n) => [c.i, 1.5 + n * 1.35 + h1(c.i * 2.2) * 0.5]))
    const leaves = new Map(order.map((c, n) => [c.i, LENGTH - 24 + (order.length - 1 - n) * 0.8]))
    const dummy = new Object3D()
    const start = (c: (typeof mine)[number]): [number, number] => [c.x + (c.x >= 0 ? 1 : -1) * 1.1, boothY + 1.8]
    const p0 = new Vector3()
    const place = (c: (typeof mine)[number], u: number, out: Vector3) => {
      // A curve from outside, in behind the booth's side and down the aisle, into the slot; u 0 to 1. Gives the way it points as well.
      const [sx, sy] = start(c)
      const k = u
      const mx = c.x
      const my = c.y + 1.3
      const x = (1 - k) * (1 - k) * sx + 2 * (1 - k) * k * mx + k * k * c.x
      const y = (1 - k) * (1 - k) * sy + 2 * (1 - k) * k * my + k * k * c.y
      const dx = 2 * (1 - k) * (mx - sx) + 2 * k * (c.x - mx)
      const dy = 2 * (1 - k) * (my - sy) + 2 * k * (c.y - my)
      return out.set(x, y, Math.atan2(dy, dx))
    }
    const wp = new Vector3()
    const parkZ = new Map(
      mine.map((c) => {
        const w = W(c.x, c.y, 0)
        return [c.i, h.ground(w.x, w.y) ?? q.z] as const
      }),
    )

    // ---- chairs and the people on them, and blankets.
    const furniture: Array<BufferGeometry> = []
    const seats: Array<{ x: number; y: number; z: number; shirt: string }> = []
    const rnd = h.rng
    for (const c of mine) {
      const mark = furniture.length
      const chairs = new Mesher()
      const lift = gz(c.x + 0.4, c.y)
      for (const sd of [1]) {
        const gx = c.x + sd * 0.4
        const take = rnd.next()
        if (take < 0.12) {
          continue
        }
        const n = take < 0.55 ? 2 : 1
        for (let k = 0; k < n; k++) {
          const x = gx + (n === 2 ? (k - 0.5) * 0.17 : 0)
          const y = c.y + 0.03 + (k !== 0 ? 0.02 : 0)
          // A folding chair, its back to the cars behind.
          const col = ['#2f6f8f', '#b8392b', '#3f7a4f', '#d8a838', '#4d5f8f'][Math.floor(rnd.next() * 5)]!
          chairs
            .tube([x - 0.045, y - 0.045, 0], [x - 0.045, y - 0.045, 0.07], 0.005, '#8a9098', 0, 4)
            .tube([x + 0.045, y - 0.045, 0], [x + 0.045, y - 0.045, 0.07], 0.005, '#8a9098', 0, 4)
            .tube([x - 0.045, y + 0.055, 0], [x - 0.045, y + 0.055, 0.07], 0.005, '#8a9098', 0, 4)
            .tube([x + 0.045, y + 0.055, 0], [x + 0.045, y + 0.055, 0.07], 0.005, '#8a9098', 0, 4)
          chairs
            .tube([x - 0.045, y + 0.055, 0.07], [x - 0.045, y + 0.075, 0.16], 0.005, '#8a9098', 0, 4)
            .tube([x + 0.045, y + 0.055, 0.07], [x + 0.045, y + 0.075, 0.16], 0.005, '#8a9098', 0, 4)
          furniture.push(
            box(x, y, 0.07, 0.11, 0.115, 0.008, col),
            paint(new BoxGeometry(0.11, 0.008, 0.085).rotateX(-0.12).translate(x, y + 0.068, 0.12), col),
          )
          seats.push({ x, y, z: 0.078 + lift, shirt: SHIRTS[Math.floor(rnd.next() * SHIRTS.length)]! })
        }
        // A blanket in front of the chairs, with a basket on it.
        if (rnd.next() < 0.55) {
          const bc = ['#b8392b', '#3f7a4f', '#2f5d8a', '#d8a838'][Math.floor(rnd.next() * 4)]!
          furniture.push(
            box(gx, c.y - 0.2, 0.001, 0.3, 0.26, 0.006, bc),
            box(gx, c.y - 0.2, 0.007, 0.3, 0.05, 0.002, '#f2eee2'),
            box(gx - 0.05, c.y - 0.19, 0.007, 0.07, 0.05, 0.04, '#a8794c'),
          )
        }
      }
      furniture.push(chairs.build())
      for (const g of furniture.splice(mark)) {
        furniture.push(g.translate(0, 0, lift))
      }
    }
    yield
    const people: Array<BufferGeometry> = []
    for (const s of seats) {
      // They face the screen, which is towards -y: `sitting` faces +x.
      people.push(
        sitting(0, 0, s.z, s.shirt, { fine: 1 })
          .rotateZ(-Math.PI / 2)
          .translate(s.x, s.y, 0),
      )
      if (people.length % 3 === 0) {
        yield
      }
    }
    const seated = faded(
      h,
      join([
        ...furniture,
        ...(people.length !== 0 ? people : [box(0, 0, -5, 0.01, 0.01, 0.01, '#000000')]),
      ]).applyMatrix4(M),
    )
    group.add(seated.mesh)
    yield

    // ---- the people on their feet and on the bonnets.
    const crowd: Array<{
      x: number
      y: number
      z: number
      h: number
      does: 'stand' | 'talk' | 'sit' | 'cheer' | 'phone' | 'wait' | 'wave'
    }> = []
    const put = (x: number, y: number, face: [number, number], does: (typeof crowd)[number]['does'], z = 0) => {
      const p = W(x, y, 0)
      crowd.push({ x: p.x, y: p.y, z: (h.ground(p.x, p.y) ?? q.z) + z, h: heading(face[0], face[1]), does })
    }
    for (const c of mine) {
      const r = rnd.next()
      // On the bonnet, legs over the front, looking at the screen.
      if (r < 0.28 && c.kind !== 2) {
        put(c.x + (rnd.next() - 0.5) * 0.1, c.y - 0.3, [0, -1], 'sit', 0.07)
      } else if (r < 0.5) {
        put(c.x - 0.25, c.y - 0.35, [rnd.next() - 0.5, -1], rnd.next() < 0.5 ? 'talk' : 'stand')
      }
    }
    for (let i = 0; i < 4; i++) {
      put(
        px - 0.12 + (i % 2) * 0.1,
        py + 0.5 + Math.floor(i / 2) * 0.17 + (i > 2 ? 0.08 : 0),
        [0.1, -1],
        i % 3 === 0 ? 'talk' : 'wait',
      )
    }
    put(bx + 0.4, boothY - 0.4, [0, 1], 'stand')
    put(-SW / 2 - 0.2, 0.7, [0.4, -1], 'stand')
    const home = h.gather(crowd)
    yield

    let tt = 0
    const look = W(0, CY - 0.3, 0.5)
    const snack = W(px, py + 0.5, 0.3)
    const lampA = W(0, 1.0, SZ + SH * 0.5)
    const lampB = W(0, rowY[Math.min(1, rowY.length - 1)]! - 0.2, 0.5)
    h.say('Drive-in tonight: Attack of the 50 mm Face Mill. Bring your own coolant')
    return {
      see: { target: look, distance: 8.2, up: 0.3, turn: th + Math.PI / 2 },
      update(dt) {
        tt += dt
        const out = 1 - smooth(LENGTH - 5, LENGTH - 0.5, tt)
        structure.fade(Math.min(smooth(0, 3.5, tt), out))
        seated.fade(Math.min(smooth(24, 30, tt), out))
        // The film runs from when the lights go down.
        const run = smooth(14, 19, tt) * out
        on.value = run
        clock.value = Math.max(0, tt - 18)
        const ft = Math.floor(clock.value * 24) / 24
        const fr = Math.floor(clock.value * 24)
        // How bright the picture is: the leader dim, the title dimmer, the film itself with its flashes, the end dark.
        const f = ft % FILM
        let base = f < 6 ? 0.45 : f < 7 ? 0.05 : f < 15 ? 0.28 : f < 54 ? 0.34 : f < 62 ? 0.25 : 0
        if (f > 28 && f < 46) {
          for (let i = 0; i < 4; i++) {
            const ts = 28.5 + i * 4.9 + i * i * 0.35
            if (f > ts) {
              base += 0.8 * Math.exp(-(f - ts) * 8)
            }
          }
        }
        if (f >= 15 && f < 54) {
          base *= 0.6 + 0.5 * (f > 20 && f < 50 ? 1 : 0.7)
        }
        const level = base * (0.8 + 0.4 * h1(fr * 1.7)) * run
        bright.value = Math.min(1.2, level * 2.2 + 0.1 * run)
        // Cars drive in one after the other, and out again at the end of it.
        for (const fl of fleets) {
          fl.list.forEach((c, k) => {
            const arrive = must(when.get(c.i))
            const leave = must(leaves.get(c.i))
            let u = smooth(0, 1, (tt - arrive) / 5.5)
            let fade = smooth(arrive, arrive + 1.4, tt)
            if (tt > leave) {
              u = 1 - smooth(0, 1, (tt - leave) / 5.5)
              fade = 1 - smooth(leave + 3.4, leave + 5.4, tt)
            }
            // Ease in and out: the same smooth step again takes the corners off.
            const e = u * u * (3 - 2 * u)
            place(c, Math.min(1, Math.max(0, e)), p0)
            W(p0.x, p0.y, 0, wp)
            wp.z = e > 0.999 && tt < leave ? must(parkZ.get(c.i)) : (h.ground(wp.x, wp.y) ?? wp.z)
            dummy.position.copy(wp)
            dummy.rotation.set(0, 0, p0.z + th)
            dummy.scale.setScalar(1)
            dummy.updateMatrix()
            fl.mesh.setMatrixAt(k, dummy.matrix)
            const v = fade >= 0.999 ? 0 : Math.max(1e-4, fade)
            if (fl.fade.getX(k) !== v) {
              fl.fade.setX(k, v)
              fl.fade.needsUpdate = true
            }
          })
          fl.mesh.instanceMatrix.needsUpdate = true
        }
        // The picture lights the cars and the people in front of it.
        const night = 0.15 + 0.85 * h.night
        h.lamp(lampA.x, lampA.y, lampA.z, '#c8d8ff', Math.min(2.4, level * 4.6) * night, 4.2)
        h.lamp(snack.x, snack.y, snack.z, '#ffd9a0', 0.9 * night, 1.4)
        h.lamp(lampB.x, lampB.y, lampB.z, '#b8c8f0', Math.min(1.5, level * 2.8) * night, 3.2)
        return tt < LENGTH
      },
      pick: (ray, wall) =>
        near(ray, wall, look, 1.8, {
          icon: 'film-slate',
          tone: 'steel',
          title: 'Attack of the 50 mm Face Mill',
          sub: 'Drive-in, one screen, no refunds',
          text: 'The monster is a face mill. Everybody agrees the finish is excellent, and that the surface speed is a worry.',
        }),
      end() {
        home()
        screenMat.dispose()
        beamMat.dispose()
        tex.dispose()
        free()
      },
    }
  },
}
