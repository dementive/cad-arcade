import { BufferAttribute, BufferGeometry, type Mesh as MeshType, Mesh, type Vector3 } from 'three'
import { glowing, NOISE } from './bits'
import type { Here } from './here'

/** Three crossed strips, each cut in a few rows so that the tips can lick about: x across, z up. */
const strips = () => {
  const [cols, rows] = [4, 10]
  const [p, a, ix]: [Array<number>, Array<number>, Array<number>] = [[], [], []]
  for (let s = 0; s < 3; s++) {
    const t = (s / 3) * Math.PI
    const base = p.length / 3
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const u = (i / cols) * 2 - 1
        const v = j / rows
        p.push((u * Math.cos(t)) / 2, (u * Math.sin(t)) / 2, v)
        a.push(u, v, s)
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = base + j * (cols + 1) + i
        ix.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3))
  g.setAttribute('aUv', new BufferAttribute(new Float32Array(a), 3))
  g.setIndex(ix)
  return g
}

const VERT = /* glsl */ `
attribute vec3 aUv; uniform float uTime, uSeed, uOn; varying vec3 vUv;
void main(){
  vUv = aUv;
  vec3 p = position; float v = aUv.y, s = aUv.z * 2.7 + uSeed;
  // The whole thing leans and breathes; the tips go furthest.
  p.x += (sin(uTime * 2.3 + s + v * 3.) * .13 + sin(uTime * 5.1 + s * 2.) * .05) * v * v;
  p.y += (cos(uTime * 1.9 + s * 1.3 + v * 2.7) * .13 + sin(uTime * 4.3 + s) * .04) * v * v;
  p.z *= uOn * (1. + .07 * sin(uTime * 7. + s * 3.) + .05 * sin(uTime * 13.1 + s));
  p.xy *= mix(.55, 1., uOn);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`
const FRAG = /* glsl */ `
${NOISE}
varying vec3 vUv; uniform float uTime, uSeed, uOn;
void main(){
  float u = vUv.x, v = vUv.y, sd = vUv.z * 7.3 + uSeed, t = uTime;
  // Turbulence rising through it, faster the higher it is.
  vec2 q = vec2(u * 1.5 + sd, v * 1.7 - t * 1.75);
  float n1 = fbm2(q), n2 = fbm2(q * 1.9 + vec2(4.1 - t * .3, -t * .9));
  float lick = (n1 - .5) * 1.35 * v + (sin(t * 3.1 + sd) * .16 + sin(t * 5.3 + sd * 2.) * .08) * v;
  float x = u - lick;
  // A few tongues: the body narrows up, and the noise cuts it into separate ones.
  float width = (1. - pow(v, .8)) * (.4 + .6 * n2);
  float body = smoothstep(width, width * .12, abs(x));
  float heat = body * (1.12 - v * .95) - (1. - n1) * v * .55 + .12;
  float a = smoothstep(.04, .34, heat);
  // Orange through most of the tongue, red at the edge and the tips; yellow and nearly white only at the very foot.
  float k = clamp(heat * 1.3, 0., 1.);
  float low = 1. - smoothstep(0., .3, v);
  vec3 col = mix(vec3(.8, .06, .01), vec3(1., .36, .03), smoothstep(.05, .5, k * (1.25 - v * .75)));
  col = mix(col, vec3(1., .62, .1), smoothstep(.55, 1., k) * low);
  col = mix(col, vec3(1., .9, .55), smoothstep(.12, 0., v) * smoothstep(.5, 1., k));
  float soft = smoothstep(0., .1, v) * (1. - smoothstep(.86, 1., v)) * smoothstep(1., .72, abs(u));
  gl_FragColor = vec4(col * (.55 + .8 * k), a * soft * uOn * .95);
}`

export interface Fire {
  mesh: MeshType
  /** Once a frame. `on`: 0 not burning, 1 all of it; it leans to face the eye, which is what makes three strips look like one fire. */
  tick: (time: number, on: number, eye: Vector3) => void
  dispose: () => void
}
/** Tongues of fire, `size` tall, standing at a place: add `mesh` to the group, `yield* h.ready(mesh)`, then `tick` it every frame. Adds light only; the lamp is for whoever lit it. */
export const fire = (h: Here, x: number, y: number, z: number, size: number): Fire => {
  const material = glowing({ uTime: h.u.uTime, uSeed: { value: Math.random() * 40 }, uOn: { value: 0 } }, VERT, FRAG)
  const mesh = new Mesh(strips(), material)
  mesh.position.set(x, y, z)
  mesh.scale.set(size * 0.72, size * 0.72, size)
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  return {
    mesh,
    tick(_time, on, eye) {
      material.uniforms.uOn.value = on
      mesh.visible = on > 0.002
      mesh.rotation.z = Math.atan2(eye.y - mesh.position.y, eye.x - mesh.position.x) - Math.PI / 2
    },
    dispose() {
      material.dispose()
      mesh.geometry.dispose()
    },
  }
}
