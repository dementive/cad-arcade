/*
 * A festival of lights. Every light there is, is one instance of one small ball (with a soft halo that is one instance of one square), so a thousand bulbs, garlands,
 * climbing lights, candles on paper boats, are a few draws. They switch on in a wave from the middle of the town outwards, and off again the same way.
 */

import { keysOf, must } from '../../../core/must'
import { floats, smooth } from './bits'
import { paint } from '../render/kit'
import { merge } from '../render/models'
import { shine } from '../render/resolve'
import { Wires, BULBS, WIRE, WOOD, yieldEvery, ANIMALS, boatHull } from './festoon-parts'
import type { Event, Here } from './here'
import { near } from './near'
import {
  type BufferGeometry,
  type Group,
  Color,
  Vector3,
  type InstancedMesh,
  Matrix4,
  CylinderGeometry,
  IcosahedronGeometry,
  ShaderMaterial,
  DoubleSide,
  InstancedMesh as InstancedMeshClass,
  PlaneGeometry,
} from 'three'

export const festoon: Event = {
  id: 'lights',
  label: 'City lights',
  icon: 'lightbulb-filament',
  tone: 'gold',
  hours: [18.5, 2],
  at: 20.5,
  weight: 1,
  *open(h: Here, group: Group) {
    const { rng } = h
    const mid = h.top.core[0] ?? h.top.main.spot
    const lights: Array<{ x: number; y: number; z: number; r: number; c: Color; d: number; ph: number; kind: number }> =
      []
    const wires = new Wires()
    const col = BULBS.map((c) => new Color(c))
    const add = (x: number, y: number, z: number, r: number, kind: number, c: Color) =>
      lights.push({ x, y, z, r, c, d: Math.hypot(x - mid[0], y - mid[1]), ph: rng.next(), kind })

    // Garlands over the streets: posts or walls on both sides, a line across and a line along each side.
    const streets = h.streets(3)
    const span = (a: Vector3, b: Vector3, sag: number, gap: number, c: Color, alt?: Color) => {
      const len = a.distanceTo(b)
      const n = Math.max(4, Math.round(len / gap))
      const at = (t: number) => new Vector3().lerpVectors(a, b, t).setZ(a.z + (b.z - a.z) * t - 4 * sag * t * (1 - t))
      let prev = at(0)
      for (let i = 1; i <= 10; i++) {
        const q = at(i / 10)
        wires.seg(prev, q, 0.007, WIRE)
        prev = q
      }
      for (let i = 1; i < n; i++) {
        const p = at(i / n)
        add(p.x, p.y, p.z - 0.06, 0.052, 0, alt && i % 3 === 0 ? alt : c)
      }
    }
    const post = (p: Vector3, top: number) => {
      wires.seg(p, new Vector3(p.x, p.y, top), 0.03, WOOD, 0.022)
      return new Vector3(p.x, p.y, top)
    }
    for (const [si, street] of streets.entries()) {
      let run = 0
      let nextAt = 3 + rng.next() * 3
      const attach: Array<[Vector3, Vector3]> = []
      for (let k = 1; k < street.length; k++) {
        const [a, b] = [street[k - 1]!, street[k]!]
        const seg = Math.hypot(b[0] - a[0], b[1] - a[1])
        run += seg
        if (run < nextAt) {
          continue
        }
        nextAt = run + 7 + rng.next() * 3
        const [tx, ty] = [(b[0] - a[0]) / (seg !== 0 ? seg : 1), (b[1] - a[1]) / (seg !== 0 ? seg : 1)]
        const sides = [1, -1].map((s) => {
          const [px, py, pz] = [b[0] - ty * 1.15 * s, b[1] + tx * 1.15 * s, b[2]]
          const roof = h.above(px, py)
          // Against a wall where a house stands there, else on a post of our own.
          if (roof > pz + 1.3 && Number.isFinite(roof)) {
            return new Vector3(px, py, pz + 1.3)
          }
          if (!Number.isFinite(roof) && h.ground(px, py) === null) {
            return null
          }
          return post(new Vector3(px, py, pz), pz + 1.45)
        })
        if (sides[0] && sides[1]) {
          attach.push([sides[0], sides[1]])
        }
        if (yieldEvery(si + k, 40)) {
          yield
        }
      }
      const c = col[si % col.length]!
      attach.forEach(([l, r], i) => {
        span(l, r, 0.3, 0.22, col[(si + i) % 3 === 2 ? 3 : 0]!, col[4 + (i % 2)])
        if (i > 0) {
          span(attach[i - 1]![0], l, 0.7, 0.5, c)
          span(attach[i - 1]![1], r, 0.7, 0.5, c)
        }
      })
    }
    yield

    // Trees: a spiral of small lights up the biggest ones near the town.
    const feet = h.w.forest.feet
      .filter((f) => f.h > 0 && Math.hypot(f.x - mid[0], f.y - mid[1]) < 150)
      .sort((a, b) => b.h * b.r - a.h * a.r)
    const chosen: typeof feet = []
    for (const f of feet) {
      if (chosen.length >= 7) {
        break
      }
      if (chosen.every((o) => Math.hypot(o.x - f.x, o.y - f.y) > 5)) {
        chosen.push(f)
      }
    }
    for (const f of chosen) {
      const n = Math.min(90, Math.round(24 + f.h * 18))
      const turns = 2.5 + f.h * 0.6
      const c0 = col[0]!,
        c1 = col[3]!
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1)
        const a = t * turns * 6.2832 + f.x
        const rad = Math.max(0.05, f.r * (0.95 - 0.7 * t)) + 0.08
        add(
          f.x + Math.cos(a) * rad,
          f.y + Math.sin(a) * rad,
          f.z + f.h * (0.14 + 0.78 * t),
          0.036,
          1,
          i % 4 === 0 ? c1 : c0,
        )
      }
    }
    yield

    // Boats: candles on paper boats, in the open water.
    const ponds = h.waters(2.2, 6, 0.5)
    const boats: Array<{
      cx: number
      cy: number
      z: number
      r: number
      a: number
      yaw: number
      ph: number
      light: number
      pastel: Color
    }> = []
    const hold: Array<() => void> = []
    for (const p of ponds) {
      hold.push(h.hold(p))
      // A fifth of what would fit, never closer than 0.75: placed by dart throwing.
      const want = Math.min(40, Math.floor((Math.PI * p.r * p.r * 0.14) / 0.16), 64 - boats.length)
      const placed: Array<[number, number]> = []
      for (let tries = 0; tries < want * 40 && placed.length < want; tries++) {
        const r = Math.sqrt(rng.next()) * (p.r - 0.9)
        const a = rng.next() * 6.2832
        const [x, y] = [Math.cos(a) * r, Math.sin(a) * r]
        // Not within 0.75 of any other boat, on this water or the water that overlaps it.
        if (
          placed.some(([qx, qy]) => Math.hypot(qx - x, qy - y) < 0.75) ||
          boats.some(
            (o) => Math.hypot(o.cx + Math.cos(o.a) * o.r - (p.x + x), o.cy + Math.sin(o.a) * o.r - (p.y + y)) < 0.75,
          )
        ) {
          continue
        }
        placed.push([x, y])
      }
      for (const [x, y] of placed) {
        boats.push({
          cx: p.x,
          cy: p.y,
          z: p.z,
          r: Math.hypot(x, y),
          a: Math.atan2(y, x),
          yaw: rng.next() * 6.2832,
          ph: rng.next(),
          light: lights.length,
          pastel: new Color().setHSL(0.02 + rng.next() * 0.12, 0.55, 0.8),
        })
        const q = boats[boats.length - 1]!
        add(p.x + x, p.y + y, p.z + 0.14, 0.012, 2, col[rng.next() < 0.7 ? 0 : 3]!)
        q.light = lights.length - 1
      }
      yield
    }
    // Lantern animals, in clearings, with people about.
    let spots = h.clearings(2.6, 3, 8)
    if (spots.length < 2) {
      spots = h.clearings(2.0, 3, 8)
    }
    const names = keysOf(ANIMALS).sort(() => rng.next() - 0.5)
    const animals: Array<{
      k: number
      ring: number
      x: number
      y: number
      z: number
      d: number
      paper: InstancedMesh
      accent: InstancedMesh | null
      base: Color
      acc: Color
      home: (() => void) | null
      yaw: number
    }> = []
    const statics: Array<BufferGeometry> = []
    const lamps: Array<[number, number, number]> = []
    for (const [i, sp] of spots.entries()) {
      const free = h.hold(sp)
      hold.push(free)
      const name = names[i % names.length]!
      const m = ANIMALS[name]()
      const yaw = rng.next() * 6.2832
      const [paper, accent, dark] = m.L.make()
      const k = Math.min(1, Math.max(0.62, sp.r / 2.9))
      const M = new Matrix4()
        .makeRotationZ(yaw)
        .scale(new Vector3(k, k, k))
        .setPosition(sp.x, sp.y, sp.z + 0.12 * k)
      const [pm, am] = [h.many(paper, 1), accent.index && accent.index.count > 0 ? h.many(accent, 1) : null]
      pm.setMatrixAt(0, M)
      pm.setColorAt(0, new Color(0, 0, 0))
      if (am) {
        am.setMatrixAt(0, M)
        am.setColorAt(0, new Color(0, 0, 0))
      }
      for (const q of [pm, am]) {
        if (q) {
          q.castShadow = false
          q.receiveShadow = false
          group.add(q)
        }
      }
      // A low round dais and a ring of small posts.
      statics.push(
        paint(
          new CylinderGeometry(1.35 * k, 1.45 * k, 0.12 * k, 28)
            .rotateX(Math.PI / 2)
            .translate(sp.x, sp.y, sp.z + 0.06 * k),
          '#5b4b3c',
        ),
        paint(
          new CylinderGeometry(1.05 * k, 1.15 * k, 0.07 * k, 28)
            .rotateX(Math.PI / 2)
            .translate(sp.x, sp.y, sp.z + 0.155 * k),
          '#8a7358',
        ),
      )
      dark
        .scale(k, k, k)
        .rotateZ(yaw)
        .translate(sp.x, sp.y, sp.z + 0.12 * k)
      statics.push(dark.index ? dark.toNonIndexed() : dark)
      animals.push({
        k,
        ring: sp.r * 0.9,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        d: Math.hypot(sp.x - mid[0], sp.y - mid[1]),
        paper: pm,
        accent: am,
        base: new Color(m.paper),
        acc: new Color(m.accent),
        home: null,
        yaw,
      })
      lamps.push([sp.x, sp.y, sp.z + 1.3 * k])
      yield
    }
    if (lights.length === 0 && animals.length === 0) {
      for (const f of hold) {
        f()
      }
      return null
    }

    // One ball for every light, and one square for the halo round it. Matrices stay; colors are what the wave changes.
    const N = lights.length
    const bulbs = N !== 0 ? h.many(paint(new IcosahedronGeometry(1, 1), '#ffffff', 2.3), N) : null
    const haloMat = shine(
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: { uNight: h.u.uNight },
        vertexShader:
          'varying vec2 vP; varying vec3 vC; void main(){ vec4 c = instanceMatrix * vec4(0., 0., 0., 1.); float s = length(instanceMatrix[0].xyz); vec4 mv = viewMatrix * c; mv.xy += position.xy * s * 12.; vP = position.xy; vC = instanceColor; gl_Position = projectionMatrix * mv; }',
        fragmentShader:
          'uniform float uNight; varying vec2 vP; varying vec3 vC; void main(){ float d = length(vP); float a = pow(max(0., 1. - d), 2.6) * .55 + pow(max(0., 1. - d * 3.), 2.) * .5; gl_FragColor = vec4(vC * a * (.25 + .75 * uNight), 1.); }',
      }),
    )
    const halo = bulbs ? new InstancedMeshClass(new PlaneGeometry(2, 2), haloMat, N) : null
    if (bulbs && halo) {
      bulbs.castShadow = bulbs.receiveShadow = false
      const at4 = new Matrix4()
      lights.forEach((q, i) => {
        at4.makeScale(q.r, q.r, q.r).setPosition(q.x, q.y, q.z)
        bulbs.setMatrixAt(i, at4)
        bulbs.setColorAt(i, q.c)
      })
      bulbs.instanceMatrix.setUsage(35048)
      must(bulbs.instanceColor, 'instanceColor').setUsage(35048)
      halo.instanceMatrix = bulbs.instanceMatrix
      halo.instanceColor = bulbs.instanceColor
      halo.frustumCulled = false
      halo.renderOrder = 6
      group.add(bulbs, halo)
    }
    // Wires and posts, the dais, the painted parts of the lanterns.
    if (wires.pos.length !== 0) {
      group.add(h.thing(wires.geometry()))
    }
    if (statics.length !== 0) {
      group.add(h.thing(merge(statics)))
    }
    // The boats.
    let hulls: InstancedMesh | null = null
    let glints: InstancedMesh | null = null
    const glintMat = shine(
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: { uTime: h.u.uTime },
        vertexShader: `varying vec2 vP; varying vec3 vC; varying float vS;
        void main(){
          vec4 c = instanceMatrix * vec4(0., 0., 0., 1.);
          vec3 to = cameraPosition - c.xyz; float dl = max(length(to.xy), .001); vec2 ax = to.xy / dl, pr = vec2(-ax.y, ax.x);
          float low = 1. - smoothstep(.15, 1.3, atan(to.z, dl));
          float ls = .1 + .32 * low, wd = .08 + .03 * low;
          vec3 w = c.xyz + vec3(ax * (ls * .8 + position.x * 2. * ls) + pr * position.y * 2. * wd, 0.);
          vP = position.xy * 2.; vC = instanceColor; vS = c.x * 7. + c.y * 3.;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
        }`,
        fragmentShader: `uniform float uTime; varying vec2 vP; varying vec3 vC; varying float vS;
        void main(){
          float along = vP.x * .5 + .5;
          float broken = .62 + .38 * sin(along * 15. - uTime * 1.6 + vS) * sin(along * 6. + uTime * .9 + vS * 2.);
          float a = pow(max(0., 1. - abs(vP.y)), 2.) * pow(max(0., 1. - abs(vP.x)), 1.4) * broken;
          a += pow(max(0., 1. - length(vP * vec2(1.6, 2.4))), 2.) * .6;
          gl_FragColor = vec4(vC * a, 1.);
        }`,
      }),
    )
    if (boats.length !== 0) {
      const hull = boatHull()
      hulls = h.many(hull, boats.length)
      hulls.castShadow = false
      boats.forEach((b, i) => must(hulls, 'hulls').setColorAt(i, b.pastel))
      hulls.instanceMatrix.setUsage(35048)
      group.add(hulls)
      // Each candle lays a warm streak on the water toward the eye, broken up by the ripples.
      glints = new InstancedMeshClass(new PlaneGeometry(1, 1), glintMat, boats.length)
      glints.frustumCulled = false
      glints.renderOrder = 5
      glints.instanceMatrix.setUsage(35048)
      boats.forEach((_, i) => must(glints, 'glints').setColorAt(i, new Color(0, 0, 0)))
      must(glints.instanceColor, 'instanceColor').setUsage(35048)
      group.add(glints)
    }
    yield* h.ready(group)

    h.say('Festival of lights tonight. The electrician signed off on every bulb, twice')
    const ground = h.ground(mid[0], mid[1]) ?? h.part.center.z
    const see = new Vector3(mid[0], mid[1], ground + 1.5)
    let t = 0
    const SPEED = 9,
      WIDTH = 14
    const far = Math.max(1, ...lights.map((q) => q.d), ...animals.map((q) => q.d))
    const HOLD = 100
    const END = HOLD + (far + WIDTH) / SPEED + 4
    const c3 = new Color()
    const cols = floats(bulbs?.instanceColor)
    const mats = floats(bulbs?.instanceMatrix)
    const bm = floats(hulls?.instanceMatrix)
    // Which lights stand nearest the middle, for the few lamps that light the street itself.
    const around = lights
      .map((q, i) => [q.d, i, q.kind] as const)
      .filter((q) => q[2] === 0)
      .sort((a, b) => a[0] - b[0])
    const lamp3: Array<number> = []
    for (const [, i] of around) {
      if (lamp3.length >= 3) {
        break
      }
      if (lamp3.every((j) => Math.hypot(lights[j]!.x - lights[i]!.x, lights[j]!.y - lights[i]!.y) > 9)) {
        lamp3.push(i)
      }
    }
    let frame = 0
    // A few lamps that follow the eye along the garlands, so that the street under it is lit; they glide, never jump.
    const slots = Array.from({ length: 4 }, () => ({
      at: new Vector3(),
      to: new Vector3(),
      d: 0,
      on: 0,
      k: 0,
      ready: false,
    }))
    const eye0 = new Vector3()
    const sweep = () => {
      const taken: Array<number> = []
      for (const sl of slots) {
        let [best, bd] = [-1, 60 * 60]
        for (const [, i] of around) {
          const q = lights[i]!
          const d2 = (q.x - eye0.x) ** 2 + (q.y - eye0.y) ** 2 + (q.z - eye0.z) ** 2
          if (d2 < bd && taken.every((j) => Math.hypot(lights[j]!.x - q.x, lights[j]!.y - q.y) > 5)) {
            best = i
            bd = d2
          }
        }
        if (best < 0) {
          sl.on = 0
          continue
        }
        taken.push(best)
        sl.d = lights[best]!.d
        sl.on = 1
        sl.to.set(lights[best]!.x, lights[best]!.y, lights[best]!.z - 0.3)
        if (!sl.ready) {
          sl.at.copy(sl.to)
          sl.ready = true
        }
      }
    }
    const onAt = (d: number) => smooth(0, WIDTH, (t - 2) * SPEED - d) * (1 - smooth(0, WIDTH, (t - HOLD) * SPEED - d))
    return {
      see: { target: see, distance: 34, up: 0.4 },
      update(dt, time, eye) {
        t += dt
        frame++
        // A quarter of the bulbs each frame: the wave and the twinkle are slow enough that nobody sees the steps.
        if (cols && mats && bulbs) {
          for (let i = frame & 3; i < N; i += 4) {
            const q = lights[i]!
            const on = onAt(q.d)
            const tw = 0.82 + 0.18 * Math.sin(time * (2.2 + q.ph * 2) + q.ph * 40)
            const k = (0.05 + 0.6 * on * tw) * (q.kind === 2 ? 1.2 : 1)
            cols[i * 3] = q.c.r * k
            cols[i * 3 + 1] = q.c.g * k
            cols[i * 3 + 2] = q.c.b * k
          }
          must(bulbs.instanceColor, 'instanceColor').needsUpdate = true
        }
        if (bm && hulls && mats) {
          // The whole flock drifts together, a slow circle a little wider than a boat; nobody changes places.
          const [sx, sy] = [0.3 * Math.sin(time * 0.06), 0.3 * Math.cos(time * 0.045)]
          for (let i = 0; i < boats.length; i++) {
            const b = boats[i]!
            const x = b.cx + Math.cos(b.a) * b.r + sx,
              y = b.cy + Math.sin(b.a) * b.r + sy
            const yaw = b.yaw + 0.18 * Math.sin(time * 0.5 + b.ph * 30)
            const z = b.z + 0.004 + 0.006 * Math.sin(time * 1.3 + b.ph * 50)
            const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
            const o = i * 16
            bm[o] = c
            bm[o + 1] = s
            bm[o + 2] = 0
            bm[o + 3] = 0
            bm[o + 4] = -s
            bm[o + 5] = c
            bm[o + 6] = 0
            bm[o + 7] = 0
            bm[o + 8] = 0
            bm[o + 9] = 0
            bm[o + 10] = 1
            bm[o + 11] = 0
            bm[o + 12] = x
            bm[o + 13] = y
            bm[o + 14] = z
            bm[o + 15] = 1
            const l = b.light * 16
            mats[l + 12] = x
            mats[l + 13] = y
            mats[l + 14] = z + 0.135
            if (glints) {
              const g = must(floats(glints.instanceMatrix), 'glint matrices')
              g[o] = 1
              g[o + 5] = 1
              g[o + 10] = 1
              g[o + 15] = 1
              g[o + 12] = x
              g[o + 13] = y
              g[o + 14] = b.z + 0.012
              const on = onAt(lights[b.light]!.d)
              const k = (0.05 + 0.5 * on * (0.85 + 0.15 * Math.sin(time * 3 + b.ph * 40))) * h.u.uNight.value
              glints.setColorAt(i, c3.copy(lights[b.light]!.c).multiplyScalar(k))
            }
          }
          hulls.instanceMatrix.needsUpdate = true
          if (glints) {
            glints.instanceMatrix.needsUpdate = true
            must(glints.instanceColor, 'instanceColor').needsUpdate = true
          }
          if (bulbs) {
            bulbs.instanceMatrix.needsUpdate = true
          }
        }
        for (const [i, a] of animals.entries()) {
          const on = onAt(a.d)
          const k = 0.04 + 0.16 * on * (0.94 + 0.06 * Math.sin(time * 3 + i * 2))
          for (const [mesh, base] of [
            [a.paper, a.base],
            [a.accent, a.acc],
          ] satisfies Array<[InstancedMesh | null, Color]>) {
            if (mesh?.instanceColor) {
              c3.copy(base).multiplyScalar(k)
              mesh.setColorAt(0, c3)
              mesh.instanceColor.needsUpdate = true
            }
          }
          if (!a.home && on > 0.25 && dt > 0) {
            const list = Array.from({ length: 8 }, (_, j) => {
              const ang = (j / 8) * 6.2832 + a.yaw + h.rng.next() * 0.4
              const r = a.ring * (0.82 + h.rng.next() * 0.18)
              return {
                x: a.x + Math.cos(ang) * r,
                y: a.y + Math.sin(ang) * r,
                z: a.z,
                h: ang + Math.PI,
                does: (['stand', 'talk', 'phone', 'wave', 'cheer', 'stand'] as const)[j % 6]!,
              }
            })
            a.home = h.gather(list)
          }
          h.lamp(a.x, a.y, a.z + 1.3 * a.k, '#ffb868', 1.1 * on, 7)
        }
        eye0.copy(eye)
        if (frame % 20 === 1) {
          sweep()
        }
        for (const sl of slots) {
          if (sl.ready) {
            sl.at.lerp(sl.to, 1 - Math.exp(-dt * 3))
            sl.k += (sl.on - sl.k) * (1 - Math.exp(-dt * 3))
            h.lamp(sl.at.x, sl.at.y, sl.at.z, '#ffc27a', 0.8 * onAt(sl.d) * sl.k, 9)
          }
        }
        for (const i of lamp3) {
          h.lamp(lights[i]!.x, lights[i]!.y, lights[i]!.z - 0.2, '#ffc27a', 0.9 * onAt(lights[i]!.d), 8)
        }
        return t < END
      },
      pick:
        animals.length !== 0
          ? (ray, wall) =>
              near(ray, wall, new Vector3(animals[0]!.x, animals[0]!.y, animals[0]!.z + 1.2 * animals[0]!.k), 1.5, {
                icon: 'lightbulb-filament',
                tone: 'gold',
                title: 'Paper lantern',
                sub: 'Bamboo, rice paper, one very patient volunteer',
                text: 'Every rib was cut to tolerance. Nobody will be told.',
              })
          : undefined,
      end: () => {
        haloMat.dispose()
        glintMat.dispose()
        for (const a of animals) {
          a.home?.()
        }
        for (const f of hold) {
          f()
        }
      },
    }
  },
}
