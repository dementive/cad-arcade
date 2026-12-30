/*
 * Down, along, up, round and down again. The whole circuit is worked out before anybody boards: where the wheels are,
 * how the nose points and how far it leans, for every half unit of the way. Of the circuits a runway allows, the first
 * that keeps every bit of the aeroplane clear of everything else is the one that is flown.
 */

/** A runway: both ends, the height of its tarmac, and which side the buildings are on. */
export interface Strip {
  a: [number, number]
  b: [number, number]
  z: number
  side: [number, number]
}
/** Where the middle of the aeroplane is and how it lies: heading, nose up, left wing down. */
export interface Pose {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  bank: number
  /** The main wheels above the tarmac. */ up: number
}

/** From the middle of the aeroplane to where its main wheels touch the ground: behind, and below. */
export const GEAR = { back: 0.2, down: 0.46 }
/** What sticks out, from the middle: nose, tail, wing tips, the engines, the tips of the tail. */
const OUTLINE: Array<[number, number, number]> = [
  [1.7, 0, -0.1],
  [1.1, 0, -0.27],
  [0, 0, -0.27],
  [-1.2, 0, -0.25],
  [-2.25, 0, 0],
  [-0.8, 1.97, -0.03],
  [-0.8, -1.97, -0.03],
  [-0.55, 1.97, -0.03],
  [-0.55, -1.97, -0.03],
  [0, 1, -0.12],
  [0, -1, -0.12],
  [0.5, 0.78, -0.36],
  [0.5, -0.78, -0.36],
  [0.09, 0.78, -0.36],
  [0.09, -0.78, -0.36],
  [-2.1, 0.73, 0.1],
  [-2.1, -0.73, 0.1],
]

const STEP = 0.5
const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t))
  return k * k * (3 - 2 * k)
}
/** What `smooth` adds up to. */
const area = (t: number) => (t <= 0 ? 0 : t >= 1 ? t - 0.5 : t * t * t - (t * t * t * t) / 2)

interface Plan {
  flip: boolean
  turn: 1 | -1
  radius: number
  /** Where it is down and where it is off, as shares of the runway. */ down: number
  off: number
  out: number
  back: number
  climb: number
  sink: number
  high: number
}

export class Flight {
  /** Every half unit of the way, from the touchdown on. */
  way: Array<Pose> = []
  length = 0
  /** Once round, in seconds. */
  time = 0
  /** How much room there is everywhere, beyond what there should be. Less than nothing is too close. */
  spare = -Infinity
  /** Where the wheels leave the ground, along the way. */
  lift = 0
  private when: Array<number> = []

  /** `top`: the highest thing at a place. `most`: how high there is anything to see it by. */
  constructor(strip: Strip, top: (x: number, y: number) => number, most: number) {
    const long = Math.hypot(strip.b[0] - strip.a[0], strip.b[1] - strip.a[1])
    const [dx, dy] = [(strip.b[0] - strip.a[0]) / long, (strip.b[1] - strip.a[1]) / long]
    /** Away from the buildings, if that is where the drop is. */
    const left = -dy * strip.side[0] + dx * strip.side[1] > 0 ? 1 : -1
    const high = Math.max(9, Math.min(16, most - strip.z))
    // A quick look in long strides, then properly.
    const fly = (q: Plan) => {
      if (!this.draw(strip, long, q, top, this.spare, 5)) {
        return false
      }
      const f = this.draw(strip, long, q, top, this.spare)
      if (f && f.spare > this.spare) {
        Object.assign(this, f)
      }
      return this.spare >= 0
    }
    const wide = () => {
      for (const away of [true, false]) {
        for (const [climb, sink] of [
          [0.2, 0.15],
          [0.27, 0.2],
          [0.36, 0.28],
        ] satisfies Array<[number, number]>) {
          for (const flip of [false, true]) {
            for (const radius of [24, 32]) {
              for (const [out, back] of [
                [8, 34],
                [22, 48],
                [48, 70],
              ] satisfies Array<[number, number]>) {
                if (
                  fly({
                    flip,
                    turn: (away ? -left : left) * (flip ? -1 : 1) < 0 ? -1 : 1,
                    radius,
                    down: 0.1,
                    off: 0.74,
                    out,
                    back,
                    climb,
                    sink,
                    high,
                  })
                ) {
                  return true
                }
              }
            }
          }
        }
      }
      return false
    }
    // Between walls: turn before the end of the runway, tightly, and stay under or get over whatever there is.
    if (!wide()) {
      for (const h of [13, 18, 9, 24, 30, 36]) {
        for (const [climb, sink] of [
          [0.2, 0.17],
          [0.3, 0.26],
          [0.42, 0.36],
        ] satisfies Array<[number, number]>) {
          for (const turn of [1, -1] as const) {
            for (const flip of [false, true]) {
              for (const radius of [14, 18, 24]) {
                for (const [down, off] of [
                  [0.12, 0.6],
                  [0.3, 0.75],
                  [0.22, 0.55],
                  [0.32, 0.62],
                ] satisfies Array<[number, number]>) {
                  for (const out of [-28, -18, -6, 8]) {
                    for (const back of [-14, -4, 8, 24]) {
                      if (fly({ flip, turn, radius, down, off, out, back, climb, sink, high: h })) {
                        this.pace()
                        return
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
    this.pace()
  }

  private draw(strip: Strip, long: number, q: Plan, top: (x: number, y: number) => number, least: number, stride = 1) {
    const [a, b] = q.flip ? [strip.b, strip.a] : [strip.a, strip.b]
    const [dx, dy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]
    // On the ground: down on the numbers, off with a fifth of the runway to spare.
    const down = Math.max(4, long * q.down)
    const lift = long * q.off - down
    const straight = long + q.out + q.back
    // Into a turn and out of it gradually, as wings do.
    const ease = 16
    const turn = Math.PI * q.radius + ease
    const total = Math.round((2 * (straight + turn)) / STEP) * STEP
    const first = long - down + q.out
    // Not while the wheels are still on the ground.
    if (first < lift || q.back + down < 6) {
      return null
    }
    const bend = (s: number) => (s < 0 || s > turn ? 0 : Math.min(1, s / ease, (turn - s) / ease) / q.radius)
    // The way up, and the way down with a flare at the end of it.
    const [soft, level, flare] = [15, 22, 13]
    const fit = (k: number, r0: number, r1: number) => Math.min(k, (q.high * 0.98) / ((r0 + r1) / 2))
    const [up, sink] = [fit(q.climb, soft, level), fit(q.sink, flare, level)]
    const hold = [q.high / up - (soft + level) / 2, q.high / sink - (flare + level) / 2]
    if (
      lift + soft + hold[0]! + level > total * 0.6 ||
      flare + hold[1]! + level > total * 0.6 ||
      lift + soft + hold[0]! + 2 * level + hold[1]! + flare > total
    ) {
      return null
    }
    /** Height and slope, `s` from where it leaves zero. */
    const rise = (s: number, k: number, r0: number, r1: number, h: number): [number, number] => {
      if (s <= 0) {
        return [0, 0]
      }
      const t = s - r0 - h
      return [k * (r0 * area(s / r0) - r1 * area(t / r1)), k * (smooth(s / r0) - smooth(t / r1))]
    }
    const n = Math.round(total / STEP)
    const way: Array<Pose> = []
    let [x, y, yaw] = [a[0] + dx * down, a[1] + dy * down, Math.atan2(dy, dx)]
    let spare = Infinity
    for (let i = 0; i < n; i += stride) {
      const s = i * STEP
      const k = bend(s - first) + bend(s - first - turn - straight)
      const [h0, g0] = rise(s - lift, up, soft, level, hold[0]!)
      const [h1, g1] = rise(total - s, sink, flare, level, hold[1]!)
      const climbing = s < lift + soft + hold[0]! + level + 1
      const [h, g] = climbing ? [h0, g0] : [h1, -g1]
      // The nose comes up before the wheels do, and stays up a moment after they are down.
      const nose = climbing
        ? 0.125 * smooth((s - lift + 6) / 6) * (1 - 0.75 * smooth((s - lift) / soft)) + 0.095 * (1 - smooth(s / 6))
        : 0.03 + 0.065 * smooth((s - total + flare) / (flare * 0.8))
      const pitch = Math.atan(g) + nose * (s > lift + soft && climbing ? 1 - smooth((s - lift - 60) / 40) * 0.5 : 1)
      const bank = -q.turn * k * q.radius * (0.46 * Math.min(1, 30 / q.radius))
      const p: Pose = {
        x,
        y,
        z: strip.z + h + GEAR.back * Math.sin(pitch) + GEAR.down * Math.cos(pitch),
        yaw,
        pitch,
        bank,
        up: h,
      }
      way.push(p)
      if (stride > 1 || i % 2 === 0) {
        spare = Math.min(spare, this.room(p, strip, top))
      }
      if (spare < least) {
        return null
      }
      const mid = yaw + (q.turn * k * STEP * stride) / 2
      x += Math.cos(mid) * STEP * stride
      y += Math.sin(mid) * STEP * stride
      yaw += q.turn * k * STEP * stride
    }
    // It ends where it began, but for a hair, which is spread out.
    const [ex, ey] = [x - way[0]!.x, y - way[0]!.y]
    way.forEach((p, i) => {
      p.x -= (ex * i) / n
      p.y -= (ey * i) / n
    })
    return { way, length: total, lift, spare }
  }

  /** How far the lowest of it is over the highest thing below, less what it should be at that height. */
  private room(p: Pose, strip: Strip, top: (x: number, y: number) => number) {
    let least = Infinity
    const want = Math.min(1.4, p.up * 0.35)
    for (const [u, v, w] of OUTLINE) {
      const [x, y, z] = place(p, u, v, w)
      const t = top(x, y)
      // On the runway itself there is only the runway.
      if (p.up < 0.6 && t < strip.z + 0.3) {
        continue
      }
      least = Math.min(least, z - t - want)
    }
    return least
  }

  /** How fast it goes where, and so when it is where. */
  private pace() {
    const n = this.way.length
    if (n === 0) {
      return
    }
    const v = this.way.map((p, i) => {
      const s = i * STEP
      if (s < this.lift) {
        const t = s / this.lift
        return t < 0.55 ? 12 - 7 * smooth(t / 0.5) : 5 + 9 * smooth((t - 0.55) / 0.45)
      }
      return s < this.lift + 90 ? 14 + 7 * smooth(p.up / 9) : 12 + 9 * smooth(p.up / 11)
    })
    // Nobody spills anything.
    for (const way of [1, -1]) {
      for (let i = 0; i < n * 2; i++) {
        const [q, r] = way > 0 ? [i % n, (i + 1) % n] : [n - 1 - (i % n), (2 * n - 2 - (i % n)) % n]
        v[r] = Math.min(v[r]!, Math.sqrt(v[q]! * v[q]! + 2 * 5 * STEP))
      }
    }
    this.when = [0]
    for (let i = 0; i < n; i++) {
      this.when.push(this.when[i]! + (2 * STEP) / (v[i]! + v[(i + 1) % n]!))
    }
    this.time = this.when[n]!
  }

  /** Where one is `t` seconds after touching down. */
  at(t: number, out: Pose): Pose {
    const n = this.way.length
    const u = ((t % this.time) + this.time) % this.time
    let [lo, hi] = [0, n]
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1
      if (this.when[m]! <= u) {
        lo = m
      } else {
        hi = m
      }
    }
    const k = (u - this.when[lo]!) / (this.when[lo + 1]! - this.when[lo]!)
    const [p, q] = [this.way[lo]!, this.way[(lo + 1) % n]!]
    for (const f of ['x', 'y', 'z', 'pitch', 'bank', 'up'] as const) {
      out[f] = p[f] + (q[f] - p[f]) * k
    }
    out.yaw = p.yaw + Math.atan2(Math.sin(q.yaw - p.yaw), Math.cos(q.yaw - p.yaw)) * k
    return out
  }
}

/** Where a point of the aeroplane is in the world. */
export const place = (p: Pose, u: number, v: number, w: number): [number, number, number] => {
  const [cb, sb, cp, sp, cy, sy] = [
    Math.cos(p.bank),
    Math.sin(p.bank),
    Math.cos(p.pitch),
    Math.sin(p.pitch),
    Math.cos(p.yaw),
    Math.sin(p.yaw),
  ]
  const [v1, w1] = [v * cb - w * sb, v * sb + w * cb]
  const [u2, w2] = [u * cp - w1 * sp, u * sp + w1 * cp]
  return [p.x + u2 * cy - v1 * sy, p.y + u2 * sy + v1 * cy, p.z + w2]
}
