import { BONE } from './rig.ts'

/* How the crowd stands, on the GPU: bones from a picture of all moves, a place in the street, and ten colors each. */

export const SKIN = /* glsl */ `
uniform highp sampler2D uMoves; uniform vec4 uShut[18];
attribute vec4 aBones, aHold, aPlace, aForm, aMove, aAlso; attribute float aStuff;
void cLine(ivec4 id, vec4 hold, float row, float w, inout vec4 a, inout vec4 b, inout vec4 c) {
  int y = int(row + .5);
  for (int i = 0; i < 4; i++) {
    float q = hold[i] * w;
    if (q > 0.) { int x = id[i] * 3; a += q * texelFetch(uMoves, ivec2(x, y), 0); b += q * texelFetch(uMoves, ivec2(x + 1, y), 0); c += q * texelFetch(uMoves, ivec2(x + 2, y), 0); }
  }
}
`
/** Turns `cP`, `objectNormal` and `pWay` from how they were made to how they are now. */
export const MOVED = /* glsl */ `
{
  ivec4 id = ivec4(aBones + .5); vec4 hold = aHold / max(dot(aHold, vec4(1.)), .001);
  if (id.x == ${BONE.LIDS} || id.x == ${BONE.LIDS + 1}) {
    float wink = fract(aAlso.w); int k = (int(aAlso.w) * 2 + id.x - ${BONE.LIDS}) * 3;
    if (wink > .001) {
      vec4 p = vec4(cP, 1.), n = vec4(objectNormal, 0.);
      cP = mix(cP, vec3(dot(uShut[k], p), dot(uShut[k + 1], p), dot(uShut[k + 2], p)), wink);
      objectNormal = mix(objectNormal, vec3(dot(uShut[k], n), dot(uShut[k + 1], n), dot(uShut[k + 2], n)), wink);
    }
    id = ivec4(${BONE.HEAD}); hold = vec4(1., 0., 0., 0.);
  }
  vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.);
  float w = 1. - aMove.w;
  if (w > 0.) { cLine(id, hold, aMove.x, w * (1. - aMove.z), a, b, c); cLine(id, hold, aMove.y, w * aMove.z, a, b, c); }
  if (aMove.w > 0.) { cLine(id, hold, aAlso.x, aMove.w * (1. - aAlso.z), a, b, c); cLine(id, hold, aAlso.y, aMove.w * aAlso.z, a, b, c); }
  vec4 p = vec4(cP, 1.);
  cP = vec3(dot(a, p), dot(b, p), dot(c, p)) * vec3(aForm.xx, aForm.y);
  objectNormal = vec3(dot(a.xyz, objectNormal), dot(b.xyz, objectNormal), dot(c.xyz, objectNormal)) / vec3(aForm.xx, aForm.y);
  pWay = vec3(dot(a.xyz, pWay), dot(b.xyz, pWay), dot(c.xyz, pWay));
  float co = cos(aPlace.w), si = sin(aPlace.w); mat2 turn = mat2(co, si, -si, co);
  cP.xy = turn * cP.xy; objectNormal.xy = turn * objectNormal.xy; pWay.xy = turn * pWay.xy;
  cP += aPlace.xyz; objectNormal = normalize(objectNormal);
}
`
export const INK = /* glsl */ `
attribute vec4 aInkA, aInkB, aInkC;
vec3 inkOf(float slot) {
  int i = int(slot + .5) - 1;
  if (i < 0) return vec3(1.);
  float v = i < 4 ? aInkA[i] : i < 8 ? aInkB[i - 4] : aInkC[i - 8];
  vec3 c = vec3(floor(v / 65536.), mod(floor(v / 256.), 256.), mod(v, 256.)) / 255.;
  return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c));
}
`
