import { or } from '../../../core/must'
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshStandardMaterial } from 'three'
import { SOIL_MAP } from '../biomes/soil'
import type { GroundUniforms } from '../ground/ground'
import type { Uniforms } from '../render/kit'
import { type Pond, shoreOf, type Stream } from '../ground/land'
import { NOISE, relight } from '../render/shade'
import type { Sea } from '.'
import { BED } from './floor'
import { iced } from './frost'
import { asWater, ICE } from './surface'
import { SHEETS } from './waves'

/** Streams, as ribbons that run downhill. `aRun`: across from the middle, along, how long the water has been on its way, and how wide it is from the middle to a side. */
export const streamMesh = (
  streams: Array<Stream>,
  ponds: Array<Pond>,
  u: Uniforms,
  sea: Sea,
  glow: GroundUniforms,
  climate: (x: number, y: number, z: number) => number,
) => {
  const pos: Array<number> = []
  const run: Array<number> = []
  const way: Array<number> = []
  const index: Array<number> = []
  for (const [n, q] of streams.entries()) {
    let along = n * 7.3
    let took = n * 3.1
    const base = pos.length / 3
    const last = q.path.length - 1
    q.path.forEach(([x, y, z], i) => {
      // In a lake it goes on below the surface, so that it ends at the shore.
      const lake = ponds.find((p) => Math.abs(p.z - z) < 0.6 && shoreOf(p, x, y) < -0.06)
      if (lake) {
        z = Math.min(z, lake.z - 0.05)
      }
      const [a, b] = [q.path[Math.max(0, i - 1)]!, q.path[Math.min(last, i + 1)]!]
      const l = or(Math.hypot(b[0] - a[0], b[1] - a[1]), 1)
      const [dx, dy, dz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]
      if (i !== 0) {
        const p = q.path[i - 1]!
        const d = Math.hypot(x - p[0], y - p[1], z - p[2])
        along += d
        // Faster where it is steep, and where it is narrow.
        took +=
          (d / (0.34 + 2 * Math.sqrt(Math.max(0, Math.min(1.2, -dz))))) *
          Math.min(1.3, Math.max(0.6, q.half[i]! / 0.34))
      }
      // Past the water's edge, under the bank. Across in five, or it would be flat.
      const w = q.half[i]! + 0.12
      for (let k = 0; k < 5; k++) {
        const s = k / 2 - 1
        pos.push(x - dy * w * s, y + dx * w * s, z)
        run.push(w * s, along, took, q.half[i]!)
        way.push(dx, dy, dz)
      }
      if (i !== 0) {
        for (let k = 0; k < 4; k++) {
          const m = base + i * 5 + k
          index.push(m - 5, m - 4, m + 1, m - 5, m + 1, m)
        }
      }
    })
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('aRun', new BufferAttribute(new Float32Array(run), 4))
  g.setAttribute('aWay', new BufferAttribute(new Float32Array(way), 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const show = iced(g)
  let k = 0
  for (const q of streams) {
    const [x, y, z] = q.path[q.path.length >> 1]!
    const n = q.path.length * 5
    sea.frost.add({ x, y, z, wide: 0.5, climate: climate(x, y, z) }, show(Array.from({ length: n }, (_, i) => k + i)))
    k += n
  }
  const m = new MeshStandardMaterial({
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 aRun, aIce; attribute vec3 aWay; varying vec4 vRun, vIce; varying vec3 vWay, vWN, vL;',
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vWN = mat3(modelMatrix) * normal; vRun = aRun; vIce = aIce; vWay = aWay; vL = transformed;
        // Where it is steep the ground has corners that would cut through: it counts as a little nearer than it is.
        vec4 fore = projectionMatrix * vec4(mvPosition.xyz * (1. - (.01 + .2 * smoothstep(.02, .25, 1. - abs(vWN.z))) / length(mvPosition.xyz)), 1.);
        gl_Position.z = fore.z / fore.w * gl_Position.w;`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        'void main() {',
        `varying vec4 vRun, vIce; varying vec3 vWay, vWN, vL; uniform float uNight, uTime, uPixel; uniform lowp sampler2DArray uFloor;\n${NOISE}\n${SOIL_MAP}\nvoid main() {`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = .1; cityDeep = .5;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.;')
      .replace('#include <normal_fragment_maps>', 'normal = (viewMatrix * vec4(0., 0., 1., 0.)).xyz;')
    relight(s, { ...u, ...glow, ...sea.look }, 'vec4(transformed, 1.)', { most: 7 })
    asWater(
      s,
      ICE,
      `
      Wet w; w.milk = vec4(0.); vec2 p = vL.xy;
      float far = length(cameraPosition - P) * uPixel, px = far / sqrt(max(V.z, .1));
      vec3 way = normalize(vWay), side = vec3(-way.y, way.x, 0.); float across = vRun.x, along = vRun.y, now = vRun.z - uTime, half_ = max(vRun.w, .03);
      float steep = clamp(-vWay.z, 0., 1.4), rush = smoothstep(.06, .55, steep), edge = 1. - smoothstep(half_ * .25, half_, abs(across));
      vec4 rim = soilAt(p, 5.); w.own = soilAt(p, 6.).rgb; w.own = mix(w.own, vec3(.06, .16, .17), .35);
      // It runs: every ripple comes down with it, faster in the middle, and over the stones there are waves that stay where they are.
      vec2 q = vec2(across * 1.3, now * .8 + abs(across) * .5);
      vec2 a = texture(uWaves, q / ${SHEETS[1].wide}).ba, b = texture(uWaves, q * vec2(1.9, 1.1) / ${SHEETS[1].wide} + .37).ba, c = texture(uWaves, vec2(across * 1.6, along * .9 + now * .06) / ${SHEETS[1].wide}).ba;
      float up = 1.2 + .8 * uSteep.y; float loud = (.11 + .3 * rush) / sqrt(uSteep.y) * (1. - .6 * smoothstep(.03, .16, px));
      vec2 r = (a + b * .8 + c * .9) * loud * .55;
      w.rough = .002 + .05 * rush + .012 * smoothstep(.01, .12, px);
      vec3 N = normalize(normalize(vWN * sign(vWN.z + 1e-4)) + side * r.x + way * r.y);
      w.lean = N.xy / max(N.z, .35);
      // Stones just under it: water heaps up before them, and a white tail hangs behind.
      float tail = 0.;
      { float cell = along / .55; for (float k = 0.; k < 2.; k++) { float id = floor(cell) - k; vec2 h = vec2(h21(vec2(id, 3.)), h21(vec2(id, 9.))); if (h.x > .72) continue;
        vec2 d = vec2(across - (h.y - .5) * half_ * 1.3, along - (id + h.x) * .55); float l = .16 + .5 * rush; tail = max(tail, smoothstep(.05 + .05 * d.y / l, .0, abs(d.x)) * smoothstep(-.02, .03, d.y) * smoothstep(l, 0., d.y)); } }
      float white = max(max(rush * .8, tail * (.45 + .5 * rush)), smoothstep(.55, .0, edge) * (.12 + .4 * rush) * step(.02, abs(across))) + (vn(vec2(across * 6., now * 2.2)) - .5) * (.3 + .75 * rush);
      vec2 f = vec2(across * 1.4, now * .62); float much = clamp(white, 0., .86);
      w.foam = much < .05 ? 0. : froth(f, much, px * .6) * (.6 + .3 * rush); w.thick = frothy;
      w.deep = .03 + (.13 + .06 * (1. - rush)) * edge;
      vec3 T = refract(-V, normalize(vec3(w.lean * .7, 1.)), .75); vec2 g = p + T.xy / -T.z * w.deep;
      vec4 lie = texture(uFloor, vec3(g * 1.25 / ${BED}, 0.));
      vec3 sand = rim.rgb * .62; w.bed = mix(sand, mix(vec3(dot(sand, vec3(.33))), sand, .4) * .75, lie.g) * lie.r * 1.6;
      float net = texture(uFloor, vec3((g + way.xy * now * .3) / ${(SHEETS[1].wide * 1.5).toFixed(3)}, 3.)).r * 5.;
      w.bed *= mix(1., .78 + .3 * net, .8 * smoothstep(.1, .4, uSunDir.z) * skySun);
      if (vIce.x > .003) { float off = max(half_ - abs(across), 0.), set = iceOver(w, p, V, vIce, off, off, px); w.lean += set * vWN.xy / max(vWN.z, .35); w.thick = frothy; }
      return wetLight(w, P, V);`,
    )
  }
  m.customProgramCacheKey = () => 'stream'
  const mesh = new Mesh(g, m)
  mesh.receiveShadow = true
  return mesh
}
