// The room around the park: a workshop built from simple parts, drawn once into a cube for the backdrop and every reflection.

import { must } from '../../core/must'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  BackSide,
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CubeCamera,
  CylinderGeometry,
  ExtrudeGeometry,
  Fog,
  Group,
  HalfFloatType,
  InstancedMesh,
  LatheGeometry,
  LinearFilter,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLCubeRenderTarget,
} from 'three'
import { DRAWERS, drawingNotes } from '../../core/adverts'
import { factsOf, steady } from '../../core/shoptalk'
import { CORAL, CREAM, INK, plyMaterial, type ParkUniforms, SUNNY, TEAL } from './look'
import { endMill } from './kit'
import type { Ready } from './crossing'
import { seeded } from './random'
import type { Pause } from './site'
import { finished, PLAIN, weld } from './weld'
import { FINISHES, notesOf } from './words'
import { hexNut, SUN } from './world'

/** The room, far enough away to be a blur: drawn once into a cube, for the backdrop and for every reflection. */
const room = () => {
  const scene = new Scene()
  const trash: Array<{ dispose: () => void }> = []
  const put = (g: BufferGeometry, color: string, x: number, y: number, z: number, glow = 1, turn = 0) => {
    const m = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(glow) })
    const mesh = new Mesh(g, m)
    mesh.position.set(x, y, z)
    mesh.rotation.z = turn
    scene.add(mesh)
    trash.push(g, m)
    return mesh
  }
  const block = (w: number, d: number, h: number, color: string, x: number, y: number, z: number, glow = 1, turn = 0) =>
    put(new BoxGeometry(w, d, h), color, x, y, z + h / 2, glow, turn)
  const r = seeded(5)
  // Shell
  const shell = put(new BoxGeometry(2600, 2600, 1500), '#b9bcbc', 0, 0, 350, 0.62)
  shell.material.side = BackSide
  block(2600, 2600, 10, '#77726c', 0, 0, -410, 0.5)
  block(2590, 2590, 10, '#aeb4ba', 0, 0, 1080, 0.55)
  block(2580, 20, 330, '#2f6f6c', 0, 1285, -400, 0.8)
  block(20, 2580, 330, '#2f6f6c', 1285, 0, -400, 0.8)
  // Window wall, where the sun comes from
  for (const [wx, wy, turn, n] of [
    [-1270, -300, 0, 3],
    [-300, -1270, Math.PI / 2, 3],
  ] as const) {
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * 620
      const [x = 0, y = 0] = turn !== 0 ? [wx + o, wy] : [wx, wy + o]
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 4; b++) {
          const s = (a - 1) * 172
          const low = b / 3
          put(
            new BoxGeometry(turn !== 0 ? 158 : 8, turn !== 0 ? 8 : 158, 158),
            low > 0.6 ? '#fff1d8' : low > 0.3 ? '#ffe0b0' : '#ffc98a',
            x + (turn !== 0 ? s : 0),
            y + (turn !== 0 ? 0 : s),
            20 + b * 172,
            5.2,
          )
        }
      }
    }
  }
  // Tube lights
  for (let i = -2; i <= 2; i++) {
    for (const y of [-500, 100, 700]) {
      block(330, 26, 12, '#fff6e8', i * 480, y, 1040, 7)
    }
  }
  // A machining centre with its light on
  block(760, 420, 900, '#e9ebee', 380, 1080, -400, 0.95)
  block(440, 10, 430, '#24303c', 300, 865, -60, 1)
  block(400, 10, 340, '#bfe3ff', 300, 862, -20, 1.5)
  block(760, 12, 60, CORAL, 380, 864, 420, 1.1)
  block(130, 40, 300, '#39414e', 650, 850, -60, 1)
  block(100, 10, 80, '#7dffcf', 650, 828, 130, 1.6)
  for (const [i, c] of ['#ff3b30', '#ffb400', '#34e27a'].entries()) {
    put(new CylinderGeometry(16, 16, 50, 16).rotateX(Math.PI / 2), c, 720, 1000, 530 + i * 54, i === 2 ? 4 : 0.9)
  }
  // Red tool chest
  block(330, 200, 560, '#c4281c', -420, 1140, -400, 0.9)
  for (let i = 0; i < 6; i++) {
    block(290, 8, 6, '#ffd9cf', -420, 1036, -340 + i * 84, 1)
  }
  // Pegboard with outlines of everything
  block(16, 900, 560, '#d9b27a', 1262, 200, 60, 0.85)
  const tools = ['#2b2f3a', '#e4572e', '#17786f', '#f2b134', '#2b2f3a', '#5b6472']
  for (let i = 0; i < 26; i++) {
    block(8, 14 + r() * 26, 60 + r() * 150, tools[(r() * 6) | 0]!, 1246, -200 + r() * 800, 120 + r() * 330, 1)
  }
  // Shelves of bins
  for (let s = 0; s < 4; s++) {
    block(200, 800, 10, '#5b4a3c', 1160, -700, -330 + s * 210, 0.8)
    for (let i = 0; i < 7; i++) {
      block(
        120,
        88,
        110 + r() * 40,
        ['#ffc531', '#2a9d8f', '#e4572e', '#3a6ea5'][(r() * 4) | 0]!,
        1150,
        -1050 + i * 112,
        -318 + s * 210,
        0.85,
      )
    }
  }
  // A roll door and a poster
  block(620, 12, 760, '#b7bcc0', -900, 1270, -400, 0.7)
  for (let i = 0; i < 12; i++) {
    block(620, 6, 5, '#70767c', -900, 1262, -380 + i * 62, 0.8)
  }
  block(180, 8, 250, SUNNY, -60, 1272, 240, 0.9)
  block(120, 6, 120, INK, -60, 1266, 300, 1)
  return { scene, dispose: () => trash.forEach((t) => t.dispose()) }
}

const drawn = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(must(c.getContext('2d')))
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** The drawing of the very part you are skating, three views and a title block. */
const blueprint = (park: Ready) =>
  drawn(1600, 1131, (g) => {
    const { part } = park
    g.fillStyle = '#1f5c93'
    g.fillRect(0, 0, 1600, 1131)
    g.strokeStyle = '#ffffff16'
    for (let i = 0; i < 1600; i += 40) {
      g.strokeRect(i, -5, 40, 1200)
    }
    for (let i = 0; i < 1131; i += 40) {
      g.strokeRect(-5, i, 1700, 40)
    }
    g.strokeStyle = '#eaf4ff'
    g.lineWidth = 4
    g.strokeRect(30, 30, 1540, 1071)
    const p = park.drawn.edges
    const s = Math.min(760 / part.size.x, 560 / part.size.y)
    const view = (x: number, y: number, a: 0 | 1 | 2, b: 0 | 1 | 2) => {
      const lo = [part.min.x, part.min.y, part.min.z]
      const size = [part.size.x, part.size.y, part.size.z]
      g.lineWidth = 2
      g.beginPath()
      for (let i = 0; i < p.length / 6 && i < 30000; i++) {
        g.moveTo(x + (p[i * 6 + a]! - lo[a]!) * s, y + (size[b]! - (p[i * 6 + b]! - lo[b]!)) * s)
        g.lineTo(x + (p[i * 6 + 3 + a]! - lo[a]!) * s, y + (size[b]! - (p[i * 6 + 3 + b]! - lo[b]!)) * s)
      }
      g.stroke()
    }
    view(90, 90, 0, 1)
    view(90, Math.min(840, 140 + part.size.y * s), 0, 2)
    view(160 + part.size.x * s, 90, 1, 2)
    g.fillStyle = '#eaf4ff'
    g.lineWidth = 4
    g.strokeRect(1010, 860, 560, 241)
    g.font = '700 30px "Courier New", monospace'
    g.fillText(
      'DWG: ' +
        part.name
          .replace(/\.[a-z0-9]+$/i, '')
          .toUpperCase()
          .slice(0, 26),
      1030,
      910,
    )
    g.fillText(
      `SIZE: ${part.size
        .toArray()
        .map((x) => (x / part.scale).toFixed(1))
        .join(' x ')} mm`,
      1030,
      965,
    )
    g.fillText(steady(FINISHES, part.name.length), 1030, 1020)
    g.fillText('BREAK ALL EDGES (GRIND)', 1030, 1075)
    g.font = '700 22px "Courier New", monospace'
    drawingNotes(part.name.length + 2).forEach((text, i) => g.fillText(text, 1000, 660 + i * 32, 570))
  })

/** The bench and what lies on it, made one thing at a time. */
export const benchOf = async (park: Ready, uniforms: ParkUniforms, pause: Pause) => {
  const { bounds, groundZ, part, k, arena, field } = park
  const group = new Group()
  const trash = new Set<{ dispose: () => void }>()
  // Park units in a real millimetre: the tools are as big as they would really be beside this part.
  const u = Math.min(5, Math.max(0.6, part.scale * k))
  const low = part.min.z * k
  const deckZ = groundZ - 5
  const benchZ = arena ? Math.min(low, deckZ) : groundZ
  const cx = (bounds.min.x + bounds.max.x) / 2
  const cy = (bounds.min.y + bounds.max.y) / 2
  const hx = arena ? ((field.nx - 1) * field.cell) / 2 - 2 * field.cell : (bounds.max.x - bounds.min.x) / 2
  const hy = arena ? ((field.ny - 1) * field.cell) / 2 - 2 * field.cell : (bounds.max.y - bounds.min.y) / 2
  const mat = (color: string, metalness: number, roughness: number, extra = {}) => {
    const m = new MeshStandardMaterial({
      color,
      metalness,
      roughness,
      name: 'map' in extra || 'side' in extra ? '' : PLAIN,
      ...extra,
    })
    trash.add(m)
    return m
  }
  const mesh = (g: BufferGeometry, m: Material | Array<Material>, x = 0, y = 0, z = 0) => {
    const o = new Mesh(g, m)
    o.position.set(x, y, z)
    o.castShadow = o.receiveShadow = true
    trash.add(g)
    return o
  }

  // ---- The bench
  const top = drawn(1024, 1024, (g) => {
    const r = seeded(8)
    for (let i = 0; i < 8; i++) {
      g.fillStyle = `hsl(${24 + r() * 7} ${38 + r() * 10}% ${27 + r() * 9}%)`
      g.fillRect(0, i * 128, 1024, 128)
      for (let j = 0; j < 260; j++) {
        g.globalAlpha = 0.05 + r() * 0.09
        g.fillStyle = r() < 0.6 ? '#1d0f08' : '#d9a06a'
        g.fillRect(r() * 1024 - 200, i * 128 + r() * 128, 200 + r() * 600, 0.6 + r() * 2)
      }
      g.globalAlpha = 1
      g.fillStyle = '#170c07'
      g.fillRect(0, i * 128, 1024, 3)
    }
  })
  top.wrapS = top.wrapT = RepeatWrapping
  top.repeat.set(5, 4)
  trash.add(top)
  const bench = mesh(new BoxGeometry(3400, 2700, 60), mat('#ffffff', 0, 0.55, { map: top }), cx, cy, benchZ - 30.3)
  group.add(bench)

  await pause()
  // ---- Green cutting mat under a part that lies on the bench
  if (!arena) {
    const w = hx * 2 + 190
    const h = hy * 2 + 170
    const t = drawn(2048, Math.round((2048 * h) / w), (g) => {
      const { width: W, height: H } = g.canvas
      g.fillStyle = '#0f6b60'
      g.fillRect(0, 0, W, H)
      const mm = (W / w) * u
      for (let i = 0; i * mm * 5 < Math.max(W, H); i++) {
        g.fillStyle = i % 10 !== 0 ? (i % 2 !== 0 ? '#ffffff14' : '#ffffff3a') : '#f4e27abb'
        g.fillRect(i * mm * 5, 0, i % 10 !== 0 ? 1.5 : 3, H)
        g.fillRect(0, i * mm * 5, W, i % 10 !== 0 ? 1.5 : 3)
      }
      const r = seeded(4)
      g.strokeStyle = '#06433c'
      for (let i = 0; i < 50; i++) {
        g.beginPath()
        const x = r() * W
        const y = r() * H
        g.moveTo(x, y)
        g.lineTo(x + r() * 500 - 250, y + r() * 300 - 150)
        g.stroke()
      }
    })
    trash.add(t)
    group.add(mesh(new BoxGeometry(w, h, 2), mat('#ffffff', 0, 0.75, { map: t }), cx, cy, benchZ - 1.05))
  } else {
    // The deck, in its form boards, on legs if the part is tall.
    const ply = plyMaterial(uniforms, park)
    trash.add(ply)
    const slab = mesh(new BoxGeometry(hx * 2, hy * 2, 5).translate(cx, cy, groundZ - 2.5), ply)
    group.add(slab)
    for (const [w, d, x, y] of [
      [hx * 2 + 5, 2.5, 0, hy + 1.2],
      [hx * 2 + 5, 2.5, 0, -hy - 1.2],
      [2.5, hy * 2, hx + 1.2, 0],
      [2.5, hy * 2, -hx - 1.2, 0],
    ] as const) {
      group.add(mesh(new BoxGeometry(w, d, 21.5).translate(cx + x, cy + y, groundZ + 5), ply))
    }
    const tall = deckZ - benchZ
    if (tall > 3) {
      const post = mat('#c99a63', 0, 0.7)
      for (const x of [-0.94, -0.32, 0.32, 0.94]) {
        for (const y of [-0.92, 0, 0.92]) {
          if (Math.abs(x) > 0.5 || y !== 0) {
            group.add(mesh(new BoxGeometry(9, 9, tall), post, cx + x * hx, cy + y * hy, benchZ + tall / 2))
          }
        }
      }
    }
  }

  await pause()
  // ---- Tools, at true size
  const std = { vertexColors: true }
  const steel = mat('#c9d0da', 0.95, 0.28)
  const dark = mat('#23252e', 0.4, 0.45)
  const things: Array<{ make: () => Group; r: number }> = []
  const thing = (r: number, make: (g: Group) => void) =>
    things.push({
      r: r * u,
      make: () => {
        const g = new Group()
        make(g)
        g.scale.setScalar(u)
        return g
      },
    })
  // The tool chest. Nothing is in the drawer it says.
  thing(132, (g) => {
    const face = drawn(1024, 640, (c) => {
      c.fillStyle = '#b3262b'
      c.fillRect(0, 0, 1024, 640)
      steady(DRAWERS, part.name.length).forEach((label, i) => {
        c.fillStyle = '#c93238'
        c.fillRect(24, 20 + i * 154, 976, 140)
        c.fillStyle = '#d5d9e0'
        c.fillRect(60, 32 + i * 154, 904, 20)
        c.fillStyle = CREAM
        c.fillRect(262, 72 + i * 154, 500, 70)
        c.fillStyle = INK
        c.font = '700 50px "Courier New", monospace'
        c.textAlign = 'center'
        c.fillText(label, 512, 124 + i * 154, 470)
      })
    })
    trash.add(face)
    const red = mat('#b3262b', 0.1, 0.35)
    const front = mat('#ffffff', 0.1, 0.35, { map: face })
    g.add(mesh(new BoxGeometry(210, 130, 130), red, 0, 0, 65))
    for (const s of [-1, 1]) {
      g.add(mesh(new PlaneGeometry(208, 128).rotateX(Math.PI / 2).rotateZ(s > 0 ? Math.PI : 0), front, 0, s * 65.4, 65))
    }
    g.add(mesh(new CylinderGeometry(4, 4, 90, 16).rotateZ(Math.PI / 2), steel, 0, 0, 142))
    for (const x of [-42, 42]) {
      g.add(mesh(new BoxGeometry(6, 8, 14), steel, x, 0, 135))
    }
  })
  // Coffee, obviously.
  thing(62, (g) => {
    const side = drawn(1024, 400, (c) => {
      c.fillStyle = CORAL
      c.fillRect(0, 0, 1024, 400)
      c.fillStyle = CREAM
      c.font = '900 74px Impact, "Arial Black", sans-serif'
      c.textAlign = 'center'
      for (const x of [256, 768]) {
        c.fillText("WORLD'S", x, 120)
        c.fillText('OKAYEST', x, 205)
        c.fillText('MACHINIST', x, 290)
      }
    })
    trash.add(side)
    const glaze = mat('#ffffff', 0, 0.22, { map: side })
    const red = mat(CORAL, 0, 0.22, { side: 2 })
    g.add(mesh(new CylinderGeometry(41, 41, 90, 56, 1, true).rotateX(Math.PI / 2), glaze, 0, 0, 48))
    g.add(
      mesh(
        new LatheGeometry(
          [
            [0, 3],
            [41, 3],
          ].map(([x, y]) => new Vector2(x, y)),
          40,
        ).rotateX(Math.PI / 2),
        red,
      ),
    )
    g.add(mesh(new CylinderGeometry(38, 38, 88, 48, 1, true).rotateX(Math.PI / 2), red, 0, 0, 49))
    g.add(mesh(new TorusGeometry(39.5, 1.6, 10, 56), red, 0, 0, 93))
    g.add(mesh(new CylinderGeometry(38, 38, 1, 40).rotateX(Math.PI / 2), mat('#2a1409', 0, 0.08), 0, 0, 78))
    g.add(mesh(new TorusGeometry(25, 6, 12, 30, Math.PI).rotateZ(-Math.PI / 2).rotateX(Math.PI / 2), red, 40, 0, 48))
  })
  // A pencil
  thing(92, (g) => {
    const hex = new CylinderGeometry(3.6, 3.6, 140, 6).rotateX(Math.PI / 2).rotateY(Math.PI / 2)
    g.add(mesh(hex, mat(SUNNY, 0, 0.35), 0, 0, 3.3))
    g.add(mesh(new CylinderGeometry(3.6, 0.9, 16, 12).rotateZ(Math.PI / 2), mat('#e5b981', 0, 0.8), -78, 0, 3.3))
    g.add(mesh(new CylinderGeometry(0.95, 0.1, 5, 10).rotateZ(Math.PI / 2), dark, -88, 0, 3.3))
    g.add(mesh(new CylinderGeometry(3.8, 3.8, 13, 20).rotateZ(Math.PI / 2), mat('#d6b36a', 0.9, 0.3), 76, 0, 3.6))
    g.add(mesh(new CylinderGeometry(3.6, 3.6, 9, 20).rotateZ(Math.PI / 2), mat('#ff7f93', 0, 0.8), 87, 0, 3.6))
  })
  // Digital calipers
  thing(125, (g) => {
    const beam = drawn(2048, 140, (c) => {
      c.fillStyle = '#cfd5dc'
      c.fillRect(0, 0, 2048, 140)
      c.fillStyle = '#1d2027'
      c.font = '700 34px Helvetica, sans-serif'
      for (let i = 0; i <= 150; i++) {
        const x = 330 + i * 11
        c.fillRect(x, 96, 2, i % 10 !== 0 ? (i % 5 !== 0 ? 18 : 28) : 44)
        if (i % 10 === 0) {
          c.fillText(String(i / 10), x - 10, 84)
        }
      }
    })
    trash.add(beam)
    const bar = mat('#ffffff', 0.85, 0.32, { map: beam })
    g.add(mesh(new BoxGeometry(228, 16, 3.6), [steel, steel, steel, steel, bar, steel], 0, 0, 4.6))
    const jaw = (dir: number) => {
      const s = new Shape([
        new Vector2(0, 8),
        new Vector2(0, -48),
        new Vector2(dir * 5, -44),
        new Vector2(dir * 21, -12),
        new Vector2(dir * 21, 24),
        new Vector2(dir * 7, 24),
        new Vector2(0, 30),
      ])
      return new ExtrudeGeometry(s, { depth: 3.6, bevelEnabled: false })
    }
    g.add(mesh(jaw(-1), steel, -94, 0, 2.8))
    g.add(mesh(jaw(1), steel, -58, 0, 2.8))
    g.add(mesh(new BoxGeometry(76, 27, 9), dark, -20, 0, 6.5))
    const lcd = drawn(256, 96, (c) => {
      c.fillStyle = '#c3d1bd'
      c.fillRect(0, 0, 256, 96)
      c.fillStyle = '#14201a'
      c.font = '700 70px "Courier New", monospace'
      c.fillText('36.00', 18, 70)
    })
    trash.add(lcd)
    g.add(mesh(new PlaneGeometry(46, 15), mat('#ffffff', 0, 0.3, { map: lcd }), -27, 1, 11.1))
    g.add(mesh(new CylinderGeometry(3, 3, 2, 16).rotateX(Math.PI / 2), mat(SUNNY, 0, 0.4), 8, 5, 11))
    g.add(mesh(new CylinderGeometry(3, 3, 2, 16).rotateX(Math.PI / 2), mat(CORAL, 0, 0.4), 8, -6, 11))
  })
  // Cutters, standing up
  for (const [r, flute, shank, color] of [
    [6, 28, 48, '#f0b429'],
    [10, 40, 56, '#c9d1de'],
    [4, 20, 38, '#7d6bff'],
    [8, 34, 50, '#3d4454'],
  ] as const) {
    thing(r + 6, (g) => g.add(mesh(endMill(r, flute, shank), mat(color, 0.9, 0.26, std))))
  }
  // Steel rule
  thing(80, (g) => {
    const t = drawn(2048, 260, (c) => {
      c.fillStyle = '#c4c9cf'
      c.fillRect(0, 0, 2048, 260)
      c.fillStyle = '#16181e'
      c.font = '700 60px Helvetica, sans-serif'
      for (let i = 0; i <= 150; i++) {
        const x = 24 + i * 13.33
        c.fillRect(x, 0, 2.5, i % 10 !== 0 ? (i % 5 !== 0 ? 44 : 64) : 92)
        if (i % 10 === 0) {
          c.fillText(String(i / 10), x + 7, 150)
        }
      }
      c.fillText('BURR & SONS  STAINLESS', 900, 235)
    })
    trash.add(t)
    g.add(
      mesh(
        new BoxGeometry(153, 19, 0.8),
        [steel, steel, steel, steel, mat('#ffffff', 0.85, 0.35, { map: t }), steel],
        0,
        0,
        0.4,
      ),
    )
  })
  // Hardware
  thing(16, (g) => {
    g.add(mesh(hexNut(7.4, 6.5), mat('#d8dde5', 0.95, 0.3), 0, 0, 0.5))
    g.add(mesh(hexNut(7.4, 6.5), mat('#d9a441', 0.95, 0.3), 13, 9, 0.5))
  })
  thing(28, (g) => {
    // A cap screw on its side.
    const head = new CylinderGeometry(6.5, 6.5, 8, 36).rotateZ(Math.PI / 2)
    g.add(mesh(head, dark, -20, 0, 6.5))
    g.add(mesh(new CylinderGeometry(4, 4, 32, 24).rotateZ(Math.PI / 2), dark, 0, 0, 6.5))
    for (let i = 0; i < 15; i++) {
      g.add(mesh(new TorusGeometry(4, 0.45, 6, 24).rotateY(Math.PI / 2 + 0.05), dark, -8 + i * 1.6, 0, 6.5))
    }
  })
  // Hex key
  thing(50, (g) => {
    const blk = mat('#30333d', 0.75, 0.35)
    g.add(mesh(new CylinderGeometry(3, 3, 80, 6).rotateZ(Math.PI / 2), blk, 0, 0, 3))
    g.add(mesh(new CylinderGeometry(3, 3, 28, 6), blk, 40, 14, 3))
    g.add(mesh(new SphereGeometry(3.4, 12, 8), blk, 40, 0, 3))
  })
  // Sticky note
  thing(54, (g) => {
    const t = drawn(512, 512, (c) => {
      c.fillStyle = '#ffe066'
      c.fillRect(0, 0, 512, 512)
      c.fillStyle = '#2b2f55'
      c.font = '700 60px "Marker Felt", "Comic Sans MS", cursive'
      steady(notesOf(factsOf(part)), part.name.length).forEach((l, i) => c.fillText(l, 60, 130 + i * 88))
    })
    trash.add(t)
    g.add(mesh(new PlaneGeometry(76, 76), mat('#ffffff', 0, 0.9, { map: t }), 0, 0, 0.5))
  })
  // A spool of tape
  thing(40, (g) => {
    g.add(mesh(new CylinderGeometry(30, 30, 24, 48).rotateX(Math.PI / 2), mat('#2f6fd0', 0, 0.5), 0, 0, 12))
    g.add(mesh(new CylinderGeometry(20, 20, 24.6, 40).rotateX(Math.PI / 2), mat('#d9b98c', 0, 0.9), 0, 0, 12))
    g.add(mesh(new CylinderGeometry(17.5, 17.5, 25, 40).rotateX(Math.PI / 2), mat('#1a1420', 0, 1), 0, 0, 12))
  })
  thing(26, (g) => {
    // Pushpin, for the drawing.
    g.add(mesh(new CylinderGeometry(4, 6, 12, 20).rotateX(Math.PI / 2), mat(TEAL, 0, 0.3), 0, 0, 12))
    g.add(mesh(new CylinderGeometry(7, 7, 2, 24).rotateX(Math.PI / 2), mat(TEAL, 0, 0.3), 0, 0, 19))
    g.add(mesh(new ConeGeometry(0.8, 9, 8).rotateX(-Math.PI / 2), steel, 0, 0, 3))
  })

  // Set them out round the park, big ones behind, nothing touching.
  const placed: Array<{ x: number; y: number; r: number }> = []
  const random = seeded(14)
  for (const t of things) {
    await pause()
    const g = t.make()
    let best: { x: number; y: number } | null = null
    let least = Infinity
    for (let n = 0; n < 240; n++) {
      const angle = random() * 6.283
      const reach = random() * 330
      const x = Math.cos(angle)
      const y = Math.sin(angle)
      const edge = Math.min(
        (hx + t.r + 12) / Math.max(1e-3, Math.abs(x)),
        (hy + t.r + 12) / Math.max(1e-3, Math.abs(y)),
      )
      const d = edge + reach
      if (d > 1100 || placed.some((p) => Math.hypot(p.x - x * d, p.y - y * d) < p.r + t.r + 5)) {
        continue
      }
      // Tall things stay out of the sun's way.
      const cost = d + (t.r > 40 && x * SUN.x + y * SUN.y > 0.2 ? 300 : 0)
      if (cost < least) {
        least = cost
        best = { x: x * d, y: y * d }
      }
    }
    if (!best) {
      continue
    }
    placed.push({ ...best, r: t.r })
    g.position.set(cx + best.x, cy + best.y, benchZ)
    g.rotation.z = random() * 6.283
    group.add(g)
  }
  await pause()
  // The drawing lies under it all.
  const print = blueprint(park)
  trash.add(print)
  const paper = mesh(
    new PlaneGeometry(420 * u, 297 * u),
    mat('#ffffff', 0, 0.85, { map: print }),
    cx + hx * 0.3,
    cy + hy + 100 * Math.min(u, 2.5),
    benchZ + 0.2,
  )
  paper.rotation.z = -0.12
  paper.castShadow = false
  group.add(paper)
  await pause()
  // Nothing here ever moves: whatever has no picture on it is drawn in one go.
  const all = weld(group, finished(mat('#ffffff', 1, 1)))
  if (all) {
    trash.add(all.geometry)
  }
  group.traverse((o) => {
    o.updateMatrix()
    o.matrixAutoUpdate = false
  })
  return { group, dispose: () => trash.forEach((t) => t.dispose()) }
}

export type Bench = Awaited<ReturnType<typeof benchOf>>

const pose = new Matrix4()
const size = new Vector3()

export const Shop = ({ bench }: { bench: Bench }) => {
  'use no memo' // sets up the three.js scene in an effect
  const { gl, scene } = useThree()
  useEffect(() => {
    const { scene: shop, dispose } = room()
    const cube = new WebGLCubeRenderTarget(512, {
      type: HalfFloatType,
      generateMipmaps: false,
      minFilter: LinearFilter,
    })
    const tone = gl.toneMapping
    gl.toneMapping = 0
    new CubeCamera(1, 6000, cube).update(gl, shop)
    const pmrem = new PMREMGenerator(gl)
    const env = pmrem.fromCubemap(cube.texture)
    scene.environment = env.texture
    scene.environmentIntensity = 0.7
    // Blurring the room for every pixel of every frame is work: once is enough.
    const far = new WebGLCubeRenderTarget(256, { type: HalfFloatType, generateMipmaps: false, minFilter: LinearFilter })
    const blur = new Scene()
    blur.background = env.texture
    blur.backgroundBlurriness = 0.22
    new CubeCamera(1, 10, far).update(gl, blur)
    gl.toneMapping = tone
    scene.background = far.texture
    scene.backgroundIntensity = 0.75
    scene.fog = new Fog('#c3b5a4', 420, 2600)
    dispose()
    pmrem.dispose()
    return () => {
      scene.environment = null
      scene.background = null
      scene.fog = null
      cube.dispose()
      env.dispose()
      far.dispose()
    }
  }, [gl, scene])

  // Dust in the window light.
  const motes = useMemo(() => {
    const r = seeded(3)
    const all = new InstancedMesh(
      new CircleGeometry(0.05, 8),
      new MeshBasicMaterial({ color: '#ffe6bd', transparent: true, opacity: 0.4, depthWrite: false }),
      220,
    )
    all.frustumCulled = false
    const each = Array.from({ length: all.count }, () => ({
      p: new Vector3(r() * 120 - 60, r() * 120 - 60, r() * 46),
      v: new Vector3(r() - 0.5, r() - 0.5, r() * 0.6 - 0.2).multiplyScalar(3),
    }))
    const dispose = () => {
      all.geometry.dispose()
      all.material.dispose()
      all.dispose()
    }
    return { all, each, dispose }
  }, [])
  useEffect(() => motes.dispose, [motes])
  useFrame(({ camera }, dt) => {
    const wrap = (x: number, c: number, h: number) => c + ((((x - c + h) % (2 * h)) + 2 * h) % (2 * h)) - h
    const { all, each } = motes
    each.forEach(({ p, v }, i) => {
      p.addScaledVector(v, Math.min(dt, 0.05))
      p.set(wrap(p.x, camera.position.x, 60), wrap(p.y, camera.position.y, 60), wrap(p.z, camera.position.z, 23))
      // Never in your eye.
      all.setMatrixAt(
        i,
        pose.compose(p, camera.quaternion, size.setScalar(p.distanceToSquared(camera.position) > 60 ? 1 : 0)),
      )
    })
    all.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <primitive object={bench.group} />
      <primitive object={motes.all} />
    </>
  )
}
