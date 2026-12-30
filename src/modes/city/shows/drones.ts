import { shine } from '../render/resolve'
import {
  EDGE,
  LIFT_VIEW,
  type Stage,
  pad,
  SWIRL,
  gear,
  mill,
  nutAndBolt,
  heart,
  thePart,
  tolerance,
  smile,
  RISE,
  FLOW,
  HOLD,
  SINK,
  OUT,
  N,
  VERT,
  FRAG,
  FAR,
} from './drones-pictures'
import type { Event } from './here'
import { near } from './near'
import { TAU } from './strokes'
import { Vector2, Vector3, BufferGeometry, BufferAttribute, ShaderMaterial, Points, Color } from 'three'

/** Seven hundred twenty small lights that rise from a roof in a spiral and draw pictures over the town, one after another. */
export const drones: Event = {
  id: 'drones',
  label: 'Drone show',
  icon: 'drone',
  tone: '#6fd8ff',
  hours: [20.5, 1],
  at: 21.5,
  weight: 0.7,
  *open(h, group) {
    const { part } = h
    // The middle of the picture: over the town, well above whatever is highest, and far enough from us that the town lies below it and the sky behind (we look from the side the camera is on).
    const mid = h.top.core[0] ?? h.top.main.spot
    const [mx, my] = [
      Math.min(part.max.x - 12, Math.max(part.min.x + 12, mid[0])),
      Math.min(part.max.y - 12, Math.max(part.min.y + 12, mid[1])),
    ]
    // We look from the side that has the longest stretch of town behind the middle (up to seventy).
    const away = new Vector2()
    let reach = -1
    for (let i = 0; i < 12; i++) {
      const dir = new Vector2(Math.cos((i / 12) * TAU), Math.sin((i / 12) * TAU))
      let r = 0
      for (let t = 3; t < part.size.length(); t += 3) {
        if (h.above(mx + dir.x * t, my + dir.y * t) === -Infinity) {
          break
        }
        r = t
      }
      if (Math.min(r, 70) > Math.min(reach, 70)) {
        reach = r
        away.copy(dir)
      }
    }
    const [cx, cy] = [
      mx + away.x * Math.min(Math.max(0, reach - EDGE), reach * 0.75),
      my + away.y * Math.min(Math.max(0, reach - EDGE), reach * 0.75),
    ]
    let high = part.max.z
    for (let i = 0; i <= 40; i++) {
      for (let j = 0; j <= 20; j++) {
        high = Math.max(high, h.above(part.min.x + (part.size.x * i) / 40, part.min.y + (part.size.y * j) / 20))
      }
    }
    // Its half height (26), a margin of 6, and what the slant of our view takes off: the far edge of the town seems higher the farther behind the picture it is.
    const c = new Vector3(cx, cy, high + 32 + EDGE * Math.tan(LIFT_VIEW))
    // Where they start: the highest flat roof there is room on, else bare ground.
    const roof = h
      .roofs(12)
      .filter((q) => q.r >= 1.3)
      .sort((a, b) => b.z - a.z)[0]
    let free = () => {}
    let at: { x: number; y: number; z: number; r: number } | null = roof
      ? { x: roof.x, y: roof.y, z: roof.z, r: Math.min(3, roof.r * 0.8) }
      : null
    // Else a clearing (trees make room if they must), smaller and smaller.
    for (const r of [2.4, 2, 1.7, 1.3]) {
      if (at) {
        break
      }
      const [q] = h.clearings(r, 1, 0, true)
      if (q) {
        free = h.hold(q)
        at = { x: q.x, y: q.y, z: q.z, r: Math.min(3, q.r * 0.8) }
      }
    }
    if (!at) {
      const g = h.ground(part.center.x, part.center.y)
      if (g !== null) {
        at = { x: part.center.x, y: part.center.y, z: g, r: 1.3 }
      }
    }
    // Nothing at all: they rise from behind the rim, from beyond the edge toward the camera's side.
    if (!at) {
      const [ox, oy] = [
        part.center.x + Math.cos(Math.atan2(-away.y, -away.x)) * (Math.max(part.size.x, part.size.y) / 2 + 6),
        part.center.y + Math.sin(Math.atan2(-away.y, -away.x)) * (Math.max(part.size.x, part.size.y) / 2 + 6),
      ]
      at = { x: ox, y: oy, z: part.max.z - 6, r: 2 }
    }
    yield
    const stages: Array<Stage> = [pad(at.x, at.y, at.z + 0.1, at.r, c, SWIRL)]
    for (const build of [gear, mill, nutAndBolt, heart, () => thePart(h), tolerance, smile]) {
      stages.push(build())
      yield
    }
    stages.push(pad(at.x, at.y, at.z + 0.1, at.r, c, -SWIRL * 0.8))
    const last = stages.length - 1

    // When each change begins.
    const start: Array<number> = [0, 1.2]
    for (let k = 2; k <= last; k++) {
      start[k] = start[k - 1]! + (k === 2 ? RISE : FLOW) + HOLD
    }
    const flow = (k: number) => (k === 1 ? RISE : k === last ? SINK : FLOW)
    const out0 = start[last]! + SINK + 0.5
    const total = out0 + OUT

    const geometry = new BufferGeometry()
    const attr = (name: string, size: number) => {
      const a = new BufferAttribute(new Float32Array(N * size), size)
      geometry.setAttribute(name, a)
      return a
    }
    attr('position', 3)
    const [aFrom, aTo, aCf, aCt, aNf, aNt, aFl, aR] = [
      attr('aFrom', 3),
      attr('aTo', 3),
      attr('aCf', 3),
      attr('aCt', 3),
      attr('aNf', 3),
      attr('aNt', 3),
      attr('aFl', 2),
      attr('aR', 4),
    ]
    for (let i = 0; i < N; i++) {
      const [w1, w2] = [h.rng.next() * 2 - 1, h.rng.next() * 2 - 1]
      aR.array[i * 4] = Math.min(1, (i / N) * 0.7 + h.rng.next() * 0.3)
      aR.array[i * 4 + 1] = h.rng.next()
      aR.array[i * 4 + 2] = w1
      aR.array[i * 4 + 3] = w2
    }
    aR.needsUpdate = true
    const u = {
      uPixel: h.u.uPixel,
      uTime: h.u.uTime,
      uProg: { value: 0 },
      uSpan: { value: 0.38 },
      uHead: { value: 0 },
      uPad: { value: 1 },
      uSwirl: { value: SWIRL },
      uOn: { value: 0 },
      uOut: { value: 0 },
      uCore: { value: 0.075 },
      uKind: { value: new Vector2() },
      uClk: { value: new Vector2() },
      uWt: { value: new Vector2() },
      uC: { value: c },
    }
    const material = shine(
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: u,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        fog: false,
        toneMapped: false,
      }),
    )
    const points = new Points(geometry, material)
    points.frustumCulled = false
    points.renderOrder = 12
    group.add(points)
    yield* h.ready(points)

    let k = 0
    const load = (to: number) => {
      const [a, b] = [stages[to - 1]!, stages[to]!]
      aFrom.array.set(a.pos)
      aTo.array.set(b.pos)
      aCf.array.set(a.col)
      aCt.array.set(b.col)
      aNf.array.set(a.nrm)
      aNt.array.set(b.nrm)
      for (let i = 0; i < N; i++) {
        aFl.array[i * 2] = a.flag[i]!
        aFl.array[i * 2 + 1] = b.flag[i]!
      }
      aFrom.needsUpdate =
        aTo.needsUpdate =
        aCf.needsUpdate =
        aCt.needsUpdate =
        aNf.needsUpdate =
        aNt.needsUpdate =
        aFl.needsUpdate =
          true
      u.uKind.value.set(a.kind, b.kind)
      u.uWt.value.set(a.pic, b.pic)
      u.uPad.value = to === 1 ? 1 : to === last ? -1 : 0
      u.uSwirl.value = to === 1 ? SWIRL : to === last ? -SWIRL * 0.8 : 0
      u.uSpan.value = to === 1 || to === last ? 0.42 : 0.34
      k = to
    }
    load(1)
    const glow = new Color(1, 0.85, 0.6)
    const eyeAt = new Vector3()
    let t = 0
    let head = 0
    let first = true
    h.say('Drone show over town tonight. Position tolerance: plus or minus 0.01')
    return {
      see: { target: c.clone(), distance: FAR, up: LIFT_VIEW, turn: Math.atan2(-away.y, -away.x) },
      update(dt, _time, eye) {
        t += dt
        while (k < last && t >= start[k + 1]!) {
          load(k + 1)
        }
        const prog = Math.min(1, Math.max(0, (t - start[k]!) / flow(k)))
        u.uProg.value = prog
        u.uClk.value.set(t - start[k - 1]!, t - start[k]!)
        u.uOn.value = Math.min(1, t / 2.5)
        u.uOut.value = Math.min(1, Math.max(0, (t - out0) / OUT))
        // The pictures face whoever watches, and sway a little so that those at the side see them too.
        eyeAt.copy(eye).sub(c)
        const want = Math.atan2(eyeAt.x, -eyeAt.y)
        if (first) {
          head = want
          first = false
        }
        head += Math.atan2(Math.sin(want - head), Math.cos(want - head)) * (1 - Math.exp(-dt * 0.4))
        u.uHead.value = head + 0.62 * Math.sin(t * 0.3)
        // A soft light on the town from the middle of the picture's colour.
        const on = Math.min(1, t / 3, (total - t) / 3) * Math.min(1, Math.max(0, prog > 0.5 ? 1 : 0.4 + prog * 1.2))
        const [m0, m1] = [stages[k - 1]!.mean, stages[k]!.mean]
        glow.copy(m0).lerp(m1, prog * prog * (3 - 2 * prog))
        if (dt > 0 && on > 0) {
          const [w, z] = [h.night * on * Math.min(1, Math.max(0, u.uProg.value > 0 || k > 1 ? 1 : 0.3)), high + 12]
          h.motes.lamp(c.x, c.y, z, glow, 1.6 * w, 55)
          h.motes.lamp(c.x - 20, c.y + 6, z - 2, glow, 1.1 * w, 40)
          h.motes.lamp(c.x + 20, c.y - 6, z - 2, glow, 1.1 * w, 40)
        }
        return t < total
      },
      pick: (ray, wall) =>
        near(ray, wall, c, 24, {
          icon: 'drone',
          tone: 'sky',
          title: 'Drone show',
          sub: 'Seven hundred twenty, one pilot',
          text: 'Every drone holds its position to 0.01. The wind was not consulted.',
        }),
      end: () => {
        free()
        material.dispose()
      },
    }
  },
}
