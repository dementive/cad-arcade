// How the map is painted: the shaders that colour each cell, the little person and the room the metal reflects.
import {
  type BufferGeometry,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  Color,
  CylinderGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  type WebGLRenderer,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FINE, NONE } from './map'

/*
 * The part is one mesh. What each cell looks like is in a small picture, one column per cell, and the colours of the
 * sides in another, so a whole map that changes hands costs nothing but those few numbers.
 *   row 0: whose it is, who is taking it (both + 1), how far their paint has run in mm, how lit up it is
 *   row 1: where the paint comes in, and how much of it is taken, 0 to 1
 *   row 2: in trouble, part of the feature shown, would be taken, stepped back
 */
export const HEAD_V = /* glsl */ `#include <common>
attribute vec4 aNear; attribute vec4 aSide; attribute vec2 aWho;
uniform highp sampler2D uCells; uniform highp sampler2D uPaint;
varying vec4 vNear; varying float vShade; varying vec3 vAt; varying vec3 vFace;
flat varying vec4 vNow; flat varying vec4 vNew; flat varying vec4 vFrom; flat varying vec4 vEdge; flat varying vec4 vEdge2; flat varying vec4 vMood; flat varying vec3 vMine;`
export const PLACE_V = /* glsl */ `#include <begin_vertex>
int me = int(aWho.x + .5);
vec4 st = texelFetch(uCells, ivec2(me, 0), 0);
vec4 fr = texelFetch(uCells, ivec2(me, 1), 0);
vMood = texelFetch(uCells, ivec2(me, 2), 0);
vNow = texelFetch(uPaint, ivec2(int(st.x + .5), 0), 0);
vNew = texelFetch(uPaint, ivec2(int(st.y + .5), 0), 0);
vFrom = vec4(fr.xyz, st.z);
vMine = vec3(st.x == 1. ? 1. : 0., st.y == 1. ? 1. : 0., st.w);
for (int k = 0; k < 4; k++) {
  float who = k == 0 ? aSide.x : k == 1 ? aSide.y : k == 2 ? aSide.z : aSide.w;
  float a = 0., b = 0.;
  if (who < ${NONE - 1}.) {
    vec4 o = texelFetch(uCells, ivec2(int(who + .5), 0), 0);
    float d = o.y > 0. ? texelFetch(uCells, ivec2(int(who + .5), 1), 0).w : 0.;
    a = o.x == st.x ? (o.y > 0. && o.y != st.x ? d : 0.) : (o.y == st.x ? 1. - d : 1.);
    b = o.x == st.y ? 0. : (o.y == st.y ? 1. - d : 1.);
  }
  if (k == 0) { vEdge.x = a; vEdge2.x = b; } else if (k == 1) { vEdge.y = a; vEdge2.y = b; } else if (k == 2) { vEdge.z = a; vEdge2.z = b; } else { vEdge.w = a; vEdge2.w = b; }
}
vNear = aNear / ${FINE}.; vShade = aWho.y / 255.; vAt = position; vFace = normal;`
export const HEAD_F = /* glsl */ `#include <common>
uniform float uTime; uniform vec3 uYou;
varying vec4 vNear; varying float vShade; varying vec3 vAt; varying vec3 vFace;
flat varying vec4 vNow; flat varying vec4 vNew; flat varying vec4 vFrom; flat varying vec4 vEdge; flat varying vec4 vEdge2; flat varying vec4 vMood; flat varying vec3 vMine;
float h31(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n31(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }`

/** Little person, 1 high, in a hard hat. `aTint` is where the side's colour goes. */
export const personShape = () => {
  const bits: Array<BufferGeometry> = []
  const add = (g: BufferGeometry, tint: number) => {
    g.deleteAttribute('uv')
    const n = g.getAttribute('position').count
    g.setAttribute('aTint', new BufferAttribute(new Float32Array(n).fill(tint), 1))
    bits.push(g.index ? g.toNonIndexed() : g)
  }
  const lift = (g: BufferGeometry, z: number) => g.rotateX(Math.PI / 2).translate(0, 0, z)
  add(lift(new CylinderGeometry(0.15, 0.25, 0.5, 9), 0.27), 1)
  add(new SphereGeometry(0.17, 10, 7).translate(0, 0, 0.62), 0)
  add(lift(new SphereGeometry(0.2, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0.66), 1)
  add(lift(new CylinderGeometry(0.27, 0.27, 0.035, 12), 0.67), 1)
  return mergeGeometries(bits)
}

/** What the metal reflects: soft boxes all round, so that no side of the part ever goes black. */
export const makeLight = (gl: WebGLRenderer) => {
  const room = new Scene()
  const box = new BoxGeometry(1, 1, 1)
  const mats: Array<MeshBasicMaterial> = []
  const add = (at: [number, number, number], size: [number, number, number], color: string, power: number) => {
    const m = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: BackSide })
    if (size[0] < 90) {
      m.side = DoubleSide
    }
    mats.push(m)
    const mesh = new Mesh(box, m)
    mesh.position.set(...at)
    mesh.scale.set(...size)
    room.add(mesh)
  }
  add([0, 0, 0], [100, 100, 100], '#4b566e', 0.62)
  for (const x of [-24, 0, 24]) {
    add([x, 0, 44], [9, 70, 1], '#ffffff', 5.5)
  }
  add([-46, -10, 12], [1, 46, 26], '#dbe9ff', 2.6)
  add([46, 14, 8], [1, 40, 24], '#ffdcb0', 2)
  add([6, -46, 10], [46, 1, 18], '#f2f6ff', 1.7)
  add([-6, 46, 10], [50, 1, 22], '#c9d8ff', 1.8)
  add([0, 0, -46], [60, 40, 1], '#a9bbdd', 1.6)
  const pmrem = new PMREMGenerator(gl)
  const target = pmrem.fromScene(room, 0.03, 1, 200)
  pmrem.dispose()
  mats.forEach((m) => m.dispose())
  box.dispose()
  return target
}
