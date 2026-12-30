import type { Vector3 } from 'three'
import type { Track } from '../sim/geom'
import type { Here } from './here'

/**
 * A street that is closed for a show: the lanes along `track` are shut (no car plans a way over them, the same as when something falls on the town), cars that are on them drive on and leave
 * by the next turning, and `clear` takes off those that are still there, out of the picture. Parked cars stay.
 */
export const closeStreet = (h: Here, track: Track, reach = 2) => {
  const { net, cars } = h.w.sim
  const mine = net.lanes.filter(
    (l) =>
      !l.turn &&
      !l.shut &&
      l.lane.path.pts.filter((p) => track.nearest(p[0], p[1]).d < reach).length >=
        Math.max(2, l.lane.path.pts.length * 0.5),
  )
  let shut = false
  return {
    shut() {
      if (shut) {
        return
      }
      shut = true
      for (const l of mine) {
        l.shut = true
      }
      net.shutChanged()
      cars.detour()
    },
    /** Those on the street that are far from the eye. */
    clear(eye: Vector3, far = 25) {
      for (const v of cars.list) {
        if ((v.state !== 'lane' && v.state !== 'wait' && v.state !== 'move') || v.leave.length !== 0 || v.z < -99) {
          continue
        }
        if (Math.hypot(v.x - eye.x, v.y - eye.y, v.z - eye.z) < far || track.nearest(v.x, v.y).d > reach) {
          continue
        }
        cars.leaveAll(v)
        v.state = 'off'
        v.route = []
        v.z = -999
      }
    },
    open() {
      if (!shut) {
        return
      }
      shut = false
      for (const l of mine) {
        l.shut = false
      }
      net.shutChanged()
      cars.detour()
    },
  }
}
