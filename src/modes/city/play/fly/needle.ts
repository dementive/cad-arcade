import { Vector3 } from 'three'
import { clamp, smooth } from './wings'

/* The eye of the needle: whoever heads for a gap is held a little on the line that leads through it. Daring should mostly work. */
interface Way {
  path: Array<Vector3>
  mid: number
  at: Vector3
}
const _v = new Vector3()
/** Writes to `out` where to steer and says how firmly, 0 to 1. `sure`: the one that somebody has been sent to. */
export const needle = (
  ways: ReadonlyArray<Way>,
  p: Vector3,
  fwd: Vector3,
  ahead: number,
  out: Vector3,
  sure: Way | null = null,
) => {
  let best = 0
  for (const w of ways) {
    const far = w === sure ? 40 : 26
    const { path, mid } = w
    if (w.at.distanceToSquared(p) > far * far) continue
    const [a, b] = [Math.max(0, mid - 15), Math.min(path.length - 1, mid + 15)]
    let [i, near] = [a, 1e9]
    for (let k = a; k <= b; k++) {
      const d = path[k].distanceToSquared(p)
      if (d < near) {
        near = d
        i = k
      }
    }
    near = Math.sqrt(near)
    _v.subVectors(path[Math.min(b, i + 1)], path[Math.max(a, i - 1)])
    // Which way along it; from outside, the way that leads in.
    const s = near > 5 ? Math.sign(mid - i) || 1 : Math.sign(_v.dot(fwd)) || 1
    if ((i - mid) * s > 4) continue
    let k = i
    if (near > 5) k = clamp(mid - s * 10, a, b)
    else while (k + s >= a && k + s <= b && path[k].distanceTo(p) < ahead) k += s
    _v.subVectors(path[k], p)
    const d = _v.length()
    if (d < 0.5) continue
    const e = Math.acos(clamp(_v.dot(fwd) / d, -1, 1))
    const wide = w === sure ? 1.15 : 0.7
    const f = (1 - smooth(wide * 0.55, wide, e)) * (1 - smooth(far * 0.65, far, d))
    if (f > best) {
      best = f
      out.copy(path[k])
    }
  }
  return best
}
