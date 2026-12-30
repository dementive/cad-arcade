import { hue, Mk, type Piece, place } from './scenes-kit'

/** Pigeons: standing, with the wings up, and with the wings down. Feet at z = 0, beak along +x, 0.07 long. */
const shapes = () => {
  const make = (wing: number) => {
    const mk = new Mk()
    const [g, d, s] = ['#8e949c', '#5f656d', '#3d8a7a']
    mk.ball(0, 0, 0.032, 0.038, 0.021, 0.021, g, 0, 10)
    mk.ball(0.028, 0, 0.036, 0.02, 0.019, 0.019, hue(g, '#ffffff', 0.12), 0, 8)
    mk.ball(0.03, 0, 0.04, 0.014, 0.0165, 0.012, s, 0, 7)
    mk.ball(0.047, 0, 0.056, 0.011, 0.01, 0.0105, hue(g, '#aab0b8', 0.2), 0, 8)
    mk.plank([0.055, 0, 0.056], [0.066, 0, 0.0545], 0.004, 0.003, '#d8cdb8', 0, 0.0008)
    for (const k of [-1, 1]) {
      mk.ball(0.052, k * 0.0085, 0.0585, 0.0023, 0.0015, 0.0023, '#e07a2a', 0, 4)
    }
    mk.plank([-0.03, 0, 0.034], [-0.07, 0, 0.026], 0.016, 0.003, d, 0, 0.001)
    if (wing === 0) {
      for (const k of [-1, 1]) {
        mk.ball(-0.006, k * 0.0185, 0.036, 0.03, 0.005, 0.014, d, 0, 8)
      }
      for (const k of [-1, 1]) {
        mk.rod([0.0, k * 0.007, 0.018], [0.002, k * 0.007, 0.0], 0.0013, '#c06a6a', 0.001, 0, 4)
        mk.plank([0.002, k * 0.007, 0.001], [0.012, k * 0.007, 0.001], 0.003, 0.0012, '#c06a6a')
      }
    } else {
      for (const k of [-1, 1]) {
        const up = wing > 0 ? 0.04 : -0.012
        mk.plank([-0.004, k * 0.016, 0.038], [-0.012, k * 0.075, 0.038 + up], 0.038, 0.003, d, 0, 0.001)
        mk.plank([-0.012, k * 0.075, 0.038 + up], [-0.02, k * 0.1, 0.038 + up * 1.5], 0.024, 0.002, g, 0, 0.0008)
      }
      for (const k of [-1, 1]) {
        mk.rod([0.0, k * 0.007, 0.018], [-0.01, k * 0.007, 0.006], 0.0012, '#c06a6a', 0.001, 0, 4)
      }
    }
    return mk.geometry()
  }
  return { stand: make(0), up: make(1), down: make(-1) }
}

/**
 * A few pigeons pecking about on the ground around (cx, cy). Now and then one flies up and lands again somewhere near; the whole lot goes up together a little less often.
 * Returns the pieces; `ground` is the z of the ground.
 */
export const pigeons = (n: number, cx: number, cy: number, radius: number, seed: number, ground = 0): Array<Piece> => {
  const G = shapes()
  let rs = seed * 9301 + 49297
  const rnd = () => {
    rs = (rs * 9301 + 49297) % 233280
    return rs / 233280
  }
  let scare = 1e9
  const birds = Array.from({ length: n }, () => ({
    x: cx + (rnd() - 0.5) * radius,
    y: cy + (rnd() - 0.5) * radius,
    tx: 0,
    ty: 0,
    yaw: rnd() * 6.28,
    t0: rnd() * 3,
    mode: 0 as 0 | 1 | 2,
    fromx: 0,
    fromy: 0,
    fly0: 0,
    flyT: 0,
    peak: 0,
    peck: rnd() * 6,
    next: 3 + rnd() * 9,
    hop: 0,
    last: 0,
    reacted: 0,
  }))
  return birds.map((b, i): Piece => ({
    geo: G.stand,
    at: [b.x, b.y, ground],
    run: (m, t) => {
      const now = t.time
      if (i === 0 && now > scare + 0.5) {
        scare = now + 14 + rnd() * 22
      }
      if (b.last === 0) {
        b.last = now
        if (scare > 1e8) {
          scare = now + 6 + rnd() * 10
        }
      }
      const dt = Math.min(0.1, Math.max(0, now - b.last))
      b.last = now
      const go = (x: number, y: number) => {
        b.mode = 1
        b.fromx = b.x
        b.fromy = b.y
        b.tx = x
        b.ty = y
        b.fly0 = now
        b.flyT = 1.5 + rnd() * 1.6
        b.peak = 0.3 + rnd() * 0.45
        b.yaw = Math.atan2(y - b.y, x - b.x)
      }
      if (b.mode === 0) {
        b.next -= dt
        // Everybody goes when one goes: a scare.
        if (b.next < 0 || (now >= scare && b.reacted !== scare)) {
          b.reacted = scare
          const a = rnd() * 6.28
          const r = radius * (0.5 + rnd() * 0.6)
          go(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
          b.next = 5 + rnd() * 14
        } else {
          b.peck += dt
          // Walk a few steps, peck a few times, look about.
          const q = (b.peck * 1.15 + i * 0.37) % 6
          const walking = q > 4.2
          if (walking) {
            if (Math.hypot(b.tx - b.x, b.ty - b.y) < 0.01) {
              const a = rnd() * 6.28
              b.tx = cx + Math.cos(a) * radius * rnd()
              b.ty = cy + Math.sin(a) * radius * rnd()
            }
            const a = Math.atan2(b.ty - b.y, b.tx - b.x)
            b.yaw += (((a - b.yaw + 9.42) % 6.2832) - 3.1416) * Math.min(1, dt * 6)
            b.x += Math.cos(b.yaw) * dt * 0.09
            b.y += Math.sin(b.yaw) * dt * 0.09
          }
          const pecking = !walking ? Math.max(0, Math.sin(q * 5.2 + i)) : 0
          place(
            m,
            b.x,
            b.y,
            ground + 0.0 + (walking ? 0.002 * Math.abs(Math.sin(now * 9 + i)) : 0),
            b.yaw,
            0.55 * pecking * pecking,
            0,
          )
          if (m.geometry !== G.stand) {
            m.geometry = G.stand
          }
        }
      }
      if (b.mode === 1) {
        const u = Math.min(1, (now - b.fly0) / b.flyT)
        const e = u * u * (3 - 2 * u)
        const x = b.fromx + (b.tx - b.fromx) * e
        const y = b.fromy + (b.ty - b.fromy) * e
        const z = ground + b.peak * Math.sin(Math.PI * Math.min(1, u * 1.05)) ** 0.8
        b.x = x
        b.y = y
        const flap = u < 0.85 ? Math.sin(now * 38 + i) > 0 : u > 0.93
        const g = u > 0.97 ? G.stand : flap ? G.up : G.down
        if (m.geometry !== g) {
          m.geometry = g
        }
        place(m, x, y, z, b.yaw, u < 0.2 ? -0.5 : u > 0.8 ? 0.4 : 0, 0)
        if (u >= 1) {
          b.mode = 0
          b.tx = b.x
          b.ty = b.y
          b.peck = rnd() * 4
        }
      }
    },
  }))
}
