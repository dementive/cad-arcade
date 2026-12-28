import { type BufferGeometry, ConeGeometry, DoubleSide, Group, Mesh, Vector3, ShaderMaterial } from 'three'
import { at, ball, blk, coil, cyl, ease, fuse, lathe, mesh, rod, skin, stuff, tube, type V3 } from './fix'
import type { Fixture } from './here'
import { near } from './near'
import { shine } from '../render/resolve'

/*
 * An architect's lamp the size of a crane, clamped to the edge of the part, its arm over the roofs. Model frame: origin on the ground at the edge, +y in toward the town, z up.
 */
const ENAMEL = '#b3261e'
const BRASS = '#c99a3e'
const STEEL = '#c9ced3'
const GREEN = '#2f3b36'

/** One arm: two bars, a boss at each corner, two springs between. Along +y from the origin; the pivots are along x. */
const arm = (L: number) => {
  const g: Array<BufferGeometry> = []
  for (const z of [-0.3, 0.3]) {
    g.push(skin(rod([0, 0, z], [0, L, z], 0.14, 10), '#d6dade', 0.9, 0.22))
    for (const y of [0, L]) g.push(skin(at(cyl(0.2, 0.2, 0.5, 20), -0.25, y, z, 0, 0, Math.PI / 2), BRASS, 0.9, 0.28))
  }
  for (const y of [0, L]) g.push(skin(blk(0.14, 0.34, 0.8, 0.03).translate(0, y, -0.4), '#8a9096', 0.8, 0.35))
  for (const x of [-0.22, 0.22]) {
    g.push(skin(coil(L * 0.72, 0.13, Math.round(L * 3.0), 0.035).translate(x, L * 0.14, 0), '#aeb4ba', 1, 0.3))
    g.push(skin(rod([x, 0.1, 0], [x, L * 0.14, 0], 0.02, 5), '#aeb4ba', 1, 0.3))
    g.push(skin(rod([x, L * 0.86, 0], [x, L - 0.1, 0], 0.02, 5), '#aeb4ba', 1, 0.3))
  }
  return g
}
const arms = (a: Array<BufferGeometry>, L: number, rise: number, x: number, y: number, z: number) => {
  for (const g of arm(L)) a.push(at(g.clone(), x, y, z, 0, rise))
}

interface Pose {
  a1: number
  l1: number
  a2: number
  l2: number
}
const POSES: Array<Pose> = []
for (const l1 of [9, 11, 13])
  for (const a1 of [58, 66, 74, 82])
    for (const l2 of [9, 12, 14])
      for (const a2 of [14, 4, -6, -16]) POSES.push({ a1: (a1 * Math.PI) / 180, l1, a2: (a2 * Math.PI) / 180, l2 })

export const desklamp: Fixture = {
  id: 'desklamp',
  label: 'Desk lamp',
  *raise(h, group: Group) {
    const [mx, my] = h.top.core[0] ?? h.top.main.spot
    // the edge points of the part: from outside, in, to where its ground begins; the ones near the town first
    const cands: Array<{ x: number; y: number; z: number; d: number }> = []
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2
      const o = h.rim(a, 0)
      const [c, s] = [Math.cos(a), Math.sin(a)]
      for (let k = 0; k < 160; k++) {
        const [x, y] = [o.x - c * k * 0.4, o.y - s * k * 0.4]
        const g = h.ground(x, y)
        if (g !== null) {
          // a little inside, so that the clamp has ground under it
          const [x1, y1] = [x - c * 0.9, y - s * 0.9]
          const g1 = h.ground(x1, y1)
          if (g1 !== null && Math.abs(g1 - g) < 0.6)
            cands.push({ x: x1, y: y1, z: Math.max(g, g1), d: Math.hypot(x1 - mx, y1 - my) })
          break
        }
      }
      yield
    }
    cands.sort((p, q) => p.d - q.d)
    if (!cands.length) return null
    // a pose of the arm that is over the town and clear of everything that stands up, for the first edge point that has one
    const K = 1.3
    const R = (x: number, y: number, rot: number, lx: number, ly: number): [number, number] => [
      x + K * (lx * Math.cos(rot) - ly * Math.sin(rot)),
      y + K * (lx * Math.sin(rot) + ly * Math.cos(rot)),
    ]
    const J1 = 2.7
    let pick: { c: (typeof cands)[0]; p: Pose; rot: number; bad: number } | null = null
    for (const c of cands.slice(0, 12)) {
      const phi = Math.atan2(my - c.y, mx - c.x)
      const rot = phi - Math.PI / 2
      for (const p of POSES) {
        const reach = p.l1 * Math.cos(p.a1) + p.l2 * Math.cos(p.a2)
        if (reach * K < 14 || reach * K > 20.5) continue
        let bad = 0
        const sample = (ly: number, z: number, rad: number) => {
          for (const dx of [0, rad, -rad]) {
            const [x, y] = R(c.x, c.y, rot, dx, ly)
            bad += Math.max(0, h.above(x, y) + 0.8 - z)
          }
        }
        const j2: [number, number] = [0.4 + p.l1 * Math.cos(p.a1), J1 + p.l1 * Math.sin(p.a1)]
        for (let t = 0; t <= p.l1; t += 0.8)
          sample(0.4 + t * Math.cos(p.a1) + 0, c.z + K * (J1 + t * Math.sin(p.a1)), 0.5)
        for (let t = 0; t <= p.l2; t += 0.8)
          sample(j2[0] + t * Math.cos(p.a2), c.z + K * (j2[1] + t * Math.sin(p.a2)), 0.5)
        const hy = j2[0] + p.l2 * Math.cos(p.a2)
        const hz = c.z + K * (j2[1] + p.l2 * Math.sin(p.a2) - 2.6)
        for (const dy of [-1.4, 0, 1.4]) sample(hy + dy, hz, 1.4)
        // a lower arm is better than a high one
        const score = bad * 10 + hz * 0.02 + Math.abs(reach * K - 17) * 0.05
        if (!pick || score < pick.bad) pick = { c, p, rot, bad: score }
      }
      if (pick && pick.bad < 1) break
      yield
    }
    if (!pick) return null
    const { c, p, rot } = pick
    group.position.set(c.x, c.y, c.z)
    group.rotation.z = rot
    group.scale.setScalar(K)
    const u = h.u
    const main = stuff(u)
    const pulse = { value: 0 }
    const lampMat = stuff(u, { pulse })
    const S: Array<BufferGeometry> = []
    const add = (g: BufferGeometry, color: string, metal = 0, rough = 0.55, glow = 0) => {
      S.push(skin(g, color, metal, rough, glow))
    }

    // ---- the clamp: a C round the edge, a pad and a screw on top, a turntable and the column
    add(at(blk(1.5, 1.6, 0.34, 0.06, 0.1), 0, 0.5, 0), GREEN, 0.5, 0.45)
    add(at(blk(1.1, 0.34, 3.0, 0.06), 0, -0.62, -2.6), GREEN, 0.5, 0.45)
    add(at(blk(1.0, 1.5, 0.3, 0.05), 0, 0.1, -2.7), GREEN, 0.5, 0.45)
    add(at(cyl(0.12, 0.12, 1.2, 12), 0, 0.5, 0.34), STEEL, 1, 0.25)
    add(at(cyl(0.07, 0.07, 1.4, 8), -0.7, 0.5, 1.4, 0, 0, Math.PI / 2), STEEL, 1, 0.25)
    for (const s of [-1, 1]) add(ball(0.13, 10).translate(s * 0.7, 0.5, 1.4), '#222', 0.2, 0.5)
    add(at(cyl(0.8, 0.8, 0.2, 40), 0, 0.5, 0.34), '#1f2a26', 0.6, 0.4)
    add(at(cyl(0.3, 0.26, J1 - 0.55, 24), 0, 0.5, 0.54), '#d8dce0', 0.9, 0.2)
    add(at(cyl(0.45, 0.45, 0.3, 24), 0, 0.5, J1 - 0.45), BRASS, 0.9, 0.28)
    // ---- the two arms, each a parallelogram with its springs
    const [x1, y1] = [0, 0.5]
    arms(S, p.l1, p.a1, x1, y1, J1)
    const j2: [number, number] = [y1 + p.l1 * Math.cos(p.a1), J1 + p.l1 * Math.sin(p.a1)]
    arms(S, p.l2, p.a2, 0, j2[0], j2[1])
    const j3: [number, number] = [j2[0] + p.l2 * Math.cos(p.a2), j2[1] + p.l2 * Math.sin(p.a2)]
    // the elbow knob, a lock lever
    add(at(cyl(0.34, 0.34, 0.2, 24), 0.32, j2[0], j2[1], 0, 0, Math.PI / 2), BRASS, 0.9, 0.28)
    add(ball(0.24, 12).translate(0.62, j2[0], j2[1]), '#222', 0.2, 0.5)
    // ---- the cable: down the outside of the edge, in a slow loop, to a plug
    const cab: Array<V3> = [
      [0.45, 0.2, 0.5],
      [0.7, -0.5, 0.2],
      [0.9, -1.0, -1.2],
      [0.6, -1.15, -3.5],
      [0.2, -1.2, -6.2],
      [-0.2, -1.1, -8.4],
      [-0.3, -1.0, -10.2],
    ]
    const plug = new Group()
    plug.position.set(0.45, 0.2, 0.5)
    mesh(
      fuse([
        skin(
          tube(
            cab.map(([x, y, z]) => [x - 0.45, y - 0.2, z - 0.5] as V3),
            0.07,
            60,
            6,
          ),
          '#17191b',
          0.1,
          0.7,
        ),
        skin(blk(0.34, 0.5, 0.7, 0.05).translate(-0.75, -1.2, -11.4), '#17191b', 0.1, 0.7),
        skin(rod([-0.75, -1.2, -11.4], [-0.75, -1.2, -12.1], 0.03, 5), '#cfd3d6', 1, 0.3),
      ]),
      main,
      plug,
    )
    group.add(plug)
    mesh(fuse(S), main, group)

    // ---- the head: yoke, shade, bulb; it turns on its pivot
    const head = new Group()
    head.position.set(0, j3[0], j3[1])
    const hs: Array<BufferGeometry> = []
    hs.push(skin(at(cyl(0.3, 0.3, 0.5, 20), -0.25, 0, 0, 0, 0, Math.PI / 2), BRASS, 0.9, 0.28))
    hs.push(skin(at(cyl(0.16, 0.16, 0.65, 14), 0, 0, -0.62), '#d8dce0', 0.9, 0.2))
    hs.push(skin(at(cyl(0.34, 0.34, 0.2, 20), 0, 0, -1.2), BRASS, 0.9, 0.28))
    const shade = [
      [0, 1.75],
      [0.34, 1.7],
      [0.82, 1.48],
      [1.25, 0.95],
      [1.55, 0.35],
      [1.62, 0.03],
      [1.58, 0],
    ] as Array<[number, number]>
    hs.push(skin(at(lathe(shade, 56), 0, 0, -3.0), ENAMEL, 0.15, 0.1))
    hs.push(
      skin(
        at(
          lathe(
            [
              [1.58, 0],
              [1.62, 0.03],
              [1.64, 0.0],
              [1.6, -0.03],
            ],
            56,
          ),
          0,
          0,
          -3.0,
        ),
        BRASS,
        0.9,
        0.3,
      ),
    )
    hs.push(skin(at(cyl(0.2, 0.2, 0.6, 16), 0, 0, -1.4), '#d8dce0', 0.9, 0.2))
    const inner: Array<BufferGeometry> = [
      skin(
        at(
          lathe(
            [
              [1.5, 0.0],
              [1.46, 0.36],
              [1.18, 0.92],
              [0.78, 1.44],
              [0.3, 1.66],
              [0, 1.7],
            ].reverse() as Array<[number, number]>,
            56,
          ),
          0,
          0,
          -3.0,
        ),
        '#fff1d6',
        0,
        0.9,
        2.1,
      ),
      skin(ball(0.5, 20).translate(0, 0, -2.55), '#fff6e2', 0, 0.3, 2.4),
      skin(cyl(0.2, 0.2, 0.34, 14).translate(0, 0, -2.2), '#cfd3d6', 1, 0.3),
    ]
    mesh(fuse(hs), main, head)
    mesh(fuse(inner), lampMat, head, false)
    // a faint cone of light below the shade, and nothing else of it
    const cone = new Mesh(
      new ConeGeometry(11, 24, 40, 1, true).rotateX(Math.PI / 2).translate(0, 0, -12 - 2.3),
      shine(
        new ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: DoubleSide,
          uniforms: { uOn: { value: 0 } },
          vertexShader:
            'varying vec3 vN, vV; varying float vD; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vD = clamp((-position.z - 2.3) / 24., 0., 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
          // Thick in the middle, gone at its sides and long before the ground: light in the air has no edge.
          fragmentShader:
            'uniform float uOn; varying vec3 vN, vV; varying float vD; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(1.1, .78, .45), uOn * .1 * f * f * f * (1. - vD) * (1. - vD) * smoothstep(0., .04, vD)); }',
        }),
      ),
    )
    head.add(cone)
    group.add(head)

    // where the bulb is, in the city, and a point for the card
    const bulb = new Vector3()
    group.updateWorldMatrix(true, true)
    const headAt = head.localToWorld(new Vector3(0, 0, -2.2))
    const mid = group.localToWorld(new Vector3(0, (0.5 + j3[0]) / 2, (J1 + j3[1]) / 2))
    // for the pictures: look at the head from the side
    const all = window as unknown as {
      __fixtures?: Record<string, [number, number, number, number]>
      __turn?: Record<string, number>
    }
    ;(all.__fixtures ??= {}).desklamp = [headAt.x, headAt.y, headAt.z, 6]
    ;(all.__turn ??= {}).desklamp = rot
    const edge = group.localToWorld(new Vector3(0, 0, 3))

    // ---- every frame
    let on = h.night > 0.5 ? 1 : 0
    let [yaw, pitch, wy, wp, wait] = [0, 0, 0, 0, 5]
    let t = 0
    return {
      see: {
        target: new Vector3(headAt.x, headAt.y, headAt.z).lerp(mid, 0.35).setZ(headAt.z - 2),
        turn: rot + Math.PI * 0.78,
        distance: 34,
        up: 0.3,
      },
      update(dt, time, eye) {
        const far = eye.distanceTo(mid)
        if (far > 220) return true
        t += dt
        // on at dusk (slowly: a few minutes of the city's day), off at dawn
        const want = h.hour >= 17.5 || h.hour < 6.2 ? 1 : 0
        on += (want - on) * Math.min(1, dt * 0.18)
        if (on < 0.002 && want === 0) on = 0
        pulse.value = on
        ;(cone.material as ShaderMaterial).uniforms.uOn.value = on
        cone.visible = on > 0.01
        // now and then the head looks for something, and comes back
        wait -= dt
        if (wait <= 0) {
          wy = (Math.random() - 0.5) * 0.9
          wp = (Math.random() - 0.5) * 0.25
          wait = 5 + Math.random() * 9
        }
        const k = Math.min(1, dt * 0.7)
        yaw += (wy - yaw) * ease(k) * 0.9
        pitch += (wp - pitch) * ease(k) * 0.9
        head.rotation.set(pitch, 0, yaw, 'ZYX')
        // the plug swings on its cable
        plug.rotation.set(Math.sin(t * 0.5) * 0.02, 0, Math.sin(t * 0.37 + 1) * 0.015)
        if (on > 0.02 && far < 190) {
          head.localToWorld(bulb.set(0, 0, -2.3))
          h.lamp(bulb.x, bulb.y, bulb.z - 1, '#ffcf8a', 1.2 * on, 24)
          if (dt > 0 && far < 90 && Math.random() < dt * 3)
            h.motes.burst('firefly', bulb.x, bulb.y, bulb.z, 1, { tint: '#ffe6b8', wide: 0.9, size: 0.7 })
        }
        void time
        return true
      },
      pick: (ray, wall) =>
        near(ray, wall, headAt, 4.5, {
          icon: 'lightbulb',
          tone: 'orange',
          title: 'Desk Lamp',
          sub: 'Clamped to the edge of the part',
          text: 'Somebody is still working up there.',
        }),
      end: () => {
        main.dispose()
        lampMat.dispose()
        ;(cone.material as ShaderMaterial).dispose()
        void edge
      },
    }
  },
}
