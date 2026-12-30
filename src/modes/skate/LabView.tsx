// The feel lab's scene and panel: station picker, stepping and readouts for tuning the skating.

import { must } from '../../core/must'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PlaneGeometry,
  Points,
  PointsMaterial,
  RepeatWrapping,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Texture,
  Vector3,
} from 'three'
import type { Controls } from './controls'
import { LAB } from './lab'
import type { Station } from './park'
import type { Sim } from './sim'
import { M } from './tune'

/** What the lab draws that has a geometry and a material of its own. */
const drawn = (o: Object3D): o is Mesh | Sprite | Points | LineSegments =>
  o instanceof Mesh || o instanceof Sprite || o instanceof Points || o instanceof LineSegments

/** What the lab's panel and the game share. */
export const bench = {
  /** Speed of time. */
  slow: 1,
  held: false,
  /** Let this many steps through while held. */
  steps: 0,
  station: 0,
  trail: true,
  clear: false,
  out: null as HTMLElement | null,
}
const SPEEDS = [1, 0.5, 0.25, 0.1]
const TRAIL = 3000
const COLORS = { ride: [0.1, 0.75, 1], air: [1, 0.8, 0.1], grind: [1, 0.3, 0.75], bail: [1, 0.15, 0.1] } as const

const paint = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(must(c.getContext('2d')))
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}
/** A line of text that always faces you, `tall` metres high. */
const sign = (text: string, tall: number, color = '#fff') => {
  const map = paint(512, 64, (g) => {
    g.font = '700 44px system-ui, sans-serif'
    g.textAlign = 'center'
    g.lineWidth = 9
    g.strokeStyle = '#1b1430'
    g.lineJoin = 'round'
    g.strokeText(text, 256, 47)
    g.fillStyle = color
    g.fillText(text, 256, 47)
  })
  const s = new Sprite(new SpriteMaterial({ map, depthWrite: false }))
  s.scale.set(tall * 8 * M, tall * M, 1)
  return s
}

/** Metre lines on the ground, measuring poles by the ramps, and a line in the air wherever the skater has been. */
export const LabWorld = ({ sim }: { sim: Sim }) => {
  'use no memo' // changes three.js objects and the live game in frames
  const made = useMemo(() => {
    const group = new Group()
    const z = sim.park.floorZ
    const grid = paint(640, 640, (g) => {
      g.strokeStyle = '#1b1430'
      for (let i = 0; i <= 5; i++) {
        g.globalAlpha = i % 5 !== 0 ? 0.28 : 0.75
        g.lineWidth = i % 5 !== 0 ? 3 : 8
        g.beginPath()
        g.moveTo(i * 128, 0)
        g.lineTo(i * 128, 640)
        g.moveTo(0, i * 128)
        g.lineTo(640, i * 128)
        g.stroke()
      }
    })
    grid.wrapS = grid.wrapT = RepeatWrapping
    grid.repeat.set(LAB.x / 5, LAB.y / 5)
    const floor = new Mesh(
      new PlaneGeometry(LAB.x * M, LAB.y * M),
      new MeshBasicMaterial({
        map: grid,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    )
    floor.position.z = z + 0.02
    group.add(floor)
    const ruler = paint(128, 2048, (g) => {
      g.font = '800 88px system-ui, sans-serif'
      g.textAlign = 'center'
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 !== 0 ? '#fff3df' : '#ff5a3c'
        g.fillRect(0, 2048 - (i + 1) * 256, 128, 256)
        g.fillStyle = '#1b1430'
        g.fillRect(0, 2048 - i * 256 - 132, 40, 8)
        g.fillText(String(i + 1), 64, 2048 - i * 256 - 170)
      }
    })
    const pole = new PlaneGeometry(0.5 * M, 8 * M)
    const poleMaterial = new MeshBasicMaterial({ map: ruler, side: DoubleSide })
    for (const [x, y] of [
      [-50, 10.5],
      [-28, 10.5],
      [-3, 11.5],
      [18, 10.5],
      [49.3, -22.5],
      [36, -5],
    ] as const) {
      const m = new Mesh(pole, poleMaterial)
      m.rotation.x = Math.PI / 2
      m.position.set(x * M, y * M, z + 4 * M)
      group.add(m)
    }
    for (const s of sim.park.stations ?? []) {
      const label = sign(s.name, 0.7, '#ffc531')
      label.position.copy(s.p).addScaledVector(s.direction, 3 * M).z += 0.4 * M
      group.add(label)
    }
    const line = new BufferGeometry()
    line.setAttribute('position', new BufferAttribute(new Float32Array(TRAIL * 6), 3))
    line.setAttribute('color', new BufferAttribute(new Float32Array(TRAIL * 6), 3))
    const trail = new LineSegments(line, new LineBasicMaterial({ vertexColors: true, toneMapped: false }))
    const dot = new BufferGeometry()
    dot.setAttribute('position', new BufferAttribute(new Float32Array(600 * 3), 3))
    // One every tenth of a second.
    const dots = new Points(dot, new PointsMaterial({ color: '#ffffff', size: 5, sizeAttenuation: false }))
    trail.frustumCulled = dots.frustumCulled = false
    group.add(trail, dots)
    return { group, trail, dots, tops: new Array<Sprite>() }
  }, [sim])
  useEffect(
    () => () =>
      made.group.traverse((o) => {
        if (!drawn(o)) {
          return
        }
        o.geometry.dispose()
        for (const m of [o.material].flat()) {
          if ('map' in m && m.map instanceof Texture) {
            m.map.dispose()
          }
          m.dispose()
        }
      }),
    [made],
  )
  const track = useMemo(
    () => ({
      last: new Vector3(1e9),
      n: 0,
      dots: 0,
      tenth: -1,
      air: { from: 0, top: new Vector3(), at: 0, spin: 0 },
      was: 'ride',
      text: '-',
      flip: 0,
      flipAt: -1,
      best: 0,
    }),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- a new sim starts a new track
    [sim],
  )
  useFrame(() => {
    const t = track
    if (bench.clear) {
      bench.clear = false
      t.n = t.dots = 0
      made.trail.geometry.getAttribute('position').array.fill(0)
      made.dots.geometry.getAttribute('position').array.fill(0)
      for (const s of made.tops.splice(0)) {
        made.group.remove(s)
      }
    }
    made.trail.visible = made.dots.visible = bench.trail
    const here = sim.p
    const step = t.last.distanceTo(here)
    if (step > 0.02) {
      if (step < 8) {
        const at = made.trail.geometry.getAttribute('position')
        const color = made.trail.geometry.getAttribute('color')
        const i = (t.n++ % TRAIL) * 2
        const [r, g, b] = COLORS[sim.mode]
        at.setXYZ(i, t.last.x, t.last.y, t.last.z + 0.1)
        at.setXYZ(i + 1, here.x, here.y, here.z + 0.1)
        for (const k of [i, i + 1]) {
          color.setXYZ(k, r, g, b)
        }
        at.needsUpdate = color.needsUpdate = true
      }
      t.last.copy(here)
    }
    const tenth = Math.floor(sim.time * 10)
    if (tenth !== t.tenth) {
      t.tenth = tenth
      const at = made.dots.geometry.getAttribute('position')
      at.setXYZ(t.dots++ % 600, here.x, here.y, here.z + 0.1)
      at.needsUpdate = true
    }
    // The last flight, in numbers, left hanging at its top.
    if (sim.mode === 'air') {
      if (t.was !== 'air') {
        t.air = { from: here.z, top: here.clone(), at: sim.time, spin: 0 }
      }
      if (here.z > t.air.top.z) {
        t.air.top.copy(here)
      }
      t.air.spin = sim.spin
      if (sim.flip && t.flipAt < 0) {
        t.flipAt = sim.time
      }
      if (!sim.flip && t.flipAt >= 0) {
        t.flip = sim.time - t.flipAt
        t.flipAt = -1
      }
    } else if (t.was === 'air') {
      const high = (t.air.top.z - t.air.from) / M
      const time = sim.time - t.air.at
      t.flipAt = -1
      if (time > 0.12) {
        const off =
          sim.v.length() > 1
            ? (Math.acos(Math.min(1, Math.abs(sim.v.dot(sim.nose)) / sim.v.length())) * 180) / Math.PI
            : 0
        t.text = `${high.toFixed(2)} m, ${time.toFixed(2)} s, ${Math.abs((t.air.spin * 180) / Math.PI).toFixed(0)}°, landed ${sim.mode === 'bail' ? 'badly' : `${off.toFixed(0)}° off`}`
        const label = sign(`${high.toFixed(2)} m  ${time.toFixed(2)} s`, 0.5)
        label.position.copy(t.air.top).z += 1
        made.group.add(label)
        made.tops.push(label)
        if (made.tops.length > 8) {
          made.group.remove(must(made.tops.shift()))
        }
      }
    }
    t.was = sim.mode
    for (const s of made.tops) {
      s.visible = bench.trail
    }
    if (!bench.out) {
      return
    }
    const speed = sim.v.length() / M
    const height = (here.z - sim.park.floorZ) / M
    const { input: i } = sim
    const keys = [
      i.x !== 0 && `x ${i.x.toFixed(2)}`,
      i.y !== 0 && `y ${i.y.toFixed(2)}`,
      i.spin !== 0 && `spin ${i.spin}`,
      i.jump && 'jump',
      i.flip && 'flip',
      i.grab && 'grab',
      i.grind && 'grind',
      i.manual && 'manual',
      i.nollie && 'nollie',
    ]
      .filter(Boolean)
      .join(', ')
    const rows = [
      `${speed.toFixed(1)} m/s, ${(speed * 3.6).toFixed(0)} km/h`,
      `${height.toFixed(2)} m`,
      sim.mode === 'air' ? `${sim.modeTime.toFixed(2)} s` : sim.manual ? 'manual' : sim.mode,
      sim.mode === 'air'
        ? `${((sim.spin * 180) / Math.PI).toFixed(0)}°, ${((sim.spinRate * 180) / Math.PI).toFixed(0)}°/s`
        : '-',
      // Per kilogram: what is left after a ramp says whether speed came from nowhere.
      `${(speed ** 2 / 2 + (sim.k.gravity / M) * height).toFixed(0)} J/kg`,
      t.text,
      t.flip !== 0 ? `${t.flip.toFixed(2)} s` : '-',
      keys || '-',
    ]
    const cells = bench.out.children
    rows.forEach((r, n) => {
      if (cells[n]!.textContent !== r) {
        cells[n]!.textContent = r
      }
    })
  })
  return <primitive object={made.group} />
}

/** Stations, time and numbers. */
export const LabPanel = ({
  stations,
  sim,
  controls,
  redraw,
}: {
  stations: Array<Station>
  sim: () => Sim | undefined
  controls: Controls
  redraw: () => void
}) => {
  'use no memo' // reads and moves the live run
  const go = (i: number) => {
    const s = sim()
    const at = stations[i]!
    if (!s) {
      return
    }
    bench.station = i
    s.place(at.p, at.direction)
    controls.clear()
    redraw()
  }
  return (
    <aside className="sk-lab sk-plain">
      <div className="spots">
        {stations.map((s, i) => (
          <button
            key={s.name}
            type="button"
            aria-pressed={bench.station === i}
            onClick={(e) => {
              e.currentTarget.blur()
              go(i)
            }}
          >
            {i < 9 ? `${i + 1} ` : ''}
            {s.name}
          </button>
        ))}
      </div>
      <dl>
        {['Speed', 'Height', 'Now', 'Spin', 'Energy', 'Last air', 'Last flip', 'Input'].map((n) => (
          <dt key={n}>{n}</dt>
        ))}
        <div ref={(el) => void (bench.out = el)}>
          {Array.from({ length: 8 }, (_, i) => (
            <dd key={i} />
          ))}
        </div>
      </dl>
      <div className="time">
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={!bench.held && bench.slow === s}
            onClick={(e) => {
              e.currentTarget.blur()
              Object.assign(bench, { slow: s, held: false })
              redraw()
            }}
          >
            {s === 1 ? '1×' : `1/${1 / s}`}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={bench.held}
          onClick={(e) => {
            e.currentTarget.blur()
            bench.held = !bench.held
            redraw()
          }}
        >
          Hold
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur()
            Object.assign(bench, { held: true, steps: bench.steps + 4 })
            redraw()
          }}
        >
          Step
        </button>
        <button
          type="button"
          aria-pressed={bench.trail}
          onClick={(e) => {
            e.currentTarget.blur()
            bench.trail = !bench.trail
            redraw()
          }}
        >
          Trail
        </button>
        <button type="button" onClick={(e) => (e.currentTarget.blur(), (bench.clear = true))}>
          Clear
        </button>
      </div>
      <small>1 to 9 stations, R again, , and . slower and faster, / hold, T tuning</small>
    </aside>
  )
}
/** The lab's own keys. */
export const labKeys = (sim: Sim, c: Controls, redraw: () => void) => {
  const stations = sim.park.stations ?? []
  let moved = false
  for (let i = 0; i < Math.min(9, stations.length); i++) {
    if (!c.hit(`Digit${i + 1}`)) {
      continue
    }
    bench.station = i
    sim.place(stations[i]!.p, stations[i]!.direction)
    c.clear()
    redraw()
    moved = true
  }
  const at = SPEEDS.indexOf(bench.slow)
  if (c.hit('Comma')) {
    Object.assign(bench, { slow: SPEEDS[Math.min(SPEEDS.length - 1, at + 1)], held: false })
    redraw()
  }
  if (c.hit('Period')) {
    Object.assign(bench, { slow: SPEEDS[Math.max(0, at - 1)], held: false })
    redraw()
  }
  if (c.hit('Slash')) {
    bench.held = !bench.held
    redraw()
  }
  return moved
}
