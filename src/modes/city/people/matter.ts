import { type Material, MeshStandardMaterial } from 'three'
import { relight } from '../render/shade'
import { INK, MOVED, SKIN } from './moved'

/*
 * What people are made of, as light sees it: skin with blood in it, cotton, wool, denim, leather, hair that shines across the strand. One material for all of it; every corner says
 * which it is (`aStuff`, see STUFF in figure.ts). Works with three's own lights indoors, and with the city's (`u`) in the street.
 */

const PARS = /* glsl */ `
varying float vStuff; varying vec3 vRest; varying vec3 vFlow;
float pHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float pNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(pHash(i), pHash(i + vec2(1., 0.)), f.x), mix(pHash(i + vec2(0., 1.)), pHash(i + 1.), f.x), f.y); }
bool pIs(float k){ return abs(vStuff - k) < .5; }
// How much of a pattern this fine is left at this distance.
float pFine(float w){ float f = length(fwidth(vRest)); return 1. - smoothstep(w * .25, w * .8, f); }
float pHair = 0., pFuzz = 0., pSkin = 0., pSun = 1.;
`
/** Color and roughness. */
const SURFACE = /* glsl */ `
float pRough = .9, pMetal = 0., pH = 0.;
{
  vec2 w = vFlow.xy;
  if (pIs(0.)) { pRough = .5; pSkin = 1.; diffuseColor.rgb *= .97 + .03 * pNoise(vRest.xz * 60.) + .03 * pNoise(vRest.yz * 60.); }
  else if (pIs(1.) || pIs(10.)) { float f = pFine(.0024); pFuzz = .55; vec2 q = w * 2300.; float n = sin(q.x) * sin(q.y); pH = n * .00012 * f; diffuseColor.rgb *= 1. + .05 * f * n + .06 * (pNoise(w * 70.) - .5); if (pIs(10.)) { pRough = .42; pFuzz = .2; } }
  else if (pIs(2.)) { pFuzz = .8; pRough = 1.; vec2 q = w * vec2(84., 112.); float v = abs(fract(q.x + .5) - .5); float r = fract(q.y + v * .9); float f = pFine(.008); float s = (1. - abs(r * 2. - 1.)) * smoothstep(.5, .36, v) * smoothstep(0., .1, v); pH = s * .0012 * f; diffuseColor.rgb *= mix(.95, .8 + .3 * s, f); }
  else if (pIs(3.)) { pRough = .88; pFuzz = .3; float f = pFine(.0024); float t = sin((w.x + w.y * .8) * 2300.); pH = t * .00012 * f; float n = pNoise(w * 45.); diffuseColor.rgb *= .93 + .1 * n + .05 * f * t; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))) * 1.25 + .02, .16 * n); }
  else if (pIs(4.)) { pRough = .36; float n = pNoise(vRest.xz * 330. + vRest.y * 290.); pH = n * .0003 * pFine(.004); pRough += .16 * pNoise(vRest.xy * 50. + vRest.z * 40.); }
  else if (pIs(5.)) { pHair = 1.; pRough = .72; vec3 t = normalize(vFlow + 1e-5); vec3 a = normalize(cross(t, abs(t.z) > .8 ? vec3(1., 0., 0.) : vec3(0., 0., 1.))); vec3 b = cross(t, a); float n = pNoise(vec2(dot(vRest, a) * 420. + dot(vRest, b) * 390., dot(vRest, t) * 14.)); float n2 = pNoise(vec2(dot(vRest, a) * 130. - dot(vRest, b) * 150., dot(vRest, t) * 7.)); float f = pFine(.006); pH = n * .00035 * f; diffuseColor.rgb *= .8 + .22 * n2 + .2 * mix(.5, n, f); }
  else if (pIs(6.)) { pRough = .3; pMetal = .9; }
  else if (pIs(7.)) { pRough = .12; }
  else if (pIs(8.)) { pRough = 1.; }
  else if (pIs(9.)) { pRough = .72; }
  else if (pIs(11.)) { pRough = .22; }
  else if (pIs(12.)) { pFuzz = .9; pRough = .97; float n = pNoise(w * 520.); float f = pFine(.004); pH = n * .00018 * f; diffuseColor.rgb *= .95 + .1 * mix(.5, n, f) * pNoise(w * 120.) + .02; }
}
`
const BUMP = /* glsl */ `
if (pH != 0.) { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); vec3 g = sign(det) * (dFdx(pH) * r1 + dFdy(pH) * r2); normal = normalize(abs(det) * normal - g); }
`
/** After the lamps: `SUN` is where the light comes from in view space, `SUNCOL` how strong. */
const GLOW = /* glsl */ `
{
  vec3 V = normalize(vViewPosition); float nv = clamp(dot(normal, V), 0., 1.), nl = dot(normal, SUN);
  if (pSkin > .5) {
    // Light goes in and comes out red a little way into the shade, and shines through where it is thin.
    float soft = clamp((nl + .42) / 1.42, 0., 1.) - max(nl, 0.);
    EXTRA += diffuseColor.rgb * vec3(1., .36, .22) * SUNCOL * soft * WARM * SHADE;
    EXTRA += diffuseColor.rgb * vec3(.9, .34, .22) * AMBIENT * pow(1. - nv, 2.2) * .55;
  } else if (pFuzz > 0.) EXTRA += diffuseColor.rgb * (AMBIENT + SUNCOL * .12 * max(nl + .3, 0.)) * pow(1. - nv, 2.6) * pFuzz * .8;
  if (pHair > .5) {
    vec3 T = normalize((viewMatrix * vec4(HAIRWAY, 0.)).xyz), H = normalize(V + SUN);
    float j = (pNoise(vRest.xy * 160. + vRest.z * 30.) - .5) * .22;
    float a = dot(normalize(T + normal * (.12 + j)), H), b = dot(normalize(T - normal * (.16 - j)), H);
    float s1 = pow(sqrt(max(0., 1. - a * a)), 90.), s2 = pow(sqrt(max(0., 1. - b * b)), 22.);
    EXTRA += ((vec3(.012) + diffuseColor.rgb * .35) * s1 + diffuseColor.rgb * .5 * s2) * SUNCOL * clamp(nl * 1.6 + .3, 0., 1.) * SHADE;
    EXTRA += diffuseColor.rgb * AMBIENT * pow(1. - nv, 3.) * .5;
  }
}
`
/** `flow` is turned along with whatever turns the normal. `quick`: how much of it is gone in the next picture (see resolve.ts). `warm`: by night, as if somebody held a light to them. */
export const matter = (
  u: object | null,
  more: {
    quick?: { value: number } | undefined
    sheer?: { value: number } | undefined
    many?: Record<string, { value: unknown }>
    warm?: number | undefined
  } = {},
) => {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })
  m.onBeforeCompile = (s) => {
    s.uniforms.pQuick = more.quick ?? { value: 0 }
    // One looks through whoever is right in front of the camera.
    if (more.sheer) {
      s.uniforms.pSheer = more.sheer
    }
    // A crowd: each has their own colors, and all of them take their moves from one picture.
    if (more.many) {
      Object.assign(s.uniforms, more.many)
    }
    if (more.many) {
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nattribute vec4 aTone; attribute vec3 aFlow; varying float vStuff; varying vec3 vRest; varying vec3 vFlow; varying vec3 vWay; varying float vFade; varying float vGone;\n${SKIN}\n${INK}`,
        )
        .replace('#include <color_vertex>', 'vColor = vec4(aTone.rgb * 1.6 * inkOf(aTone.a * 255.), 1.);')
        .replace(
          '#include <beginnormal_vertex>',
          `vec3 pWay = aFlow; vec3 cP = position; vec3 objectNormal = normal; ${MOVED}`,
        )
        .replace(
          '#include <begin_vertex>',
          'vec3 transformed = cP; vStuff = aStuff; vRest = position; vFlow = aFlow; vWay = mat3(modelMatrix) * pWay; vFade = aForm.z; vGone = aForm.w;',
        )
    } else {
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float aStuff; attribute vec3 aFlow; varying float vStuff; varying vec3 vRest; varying vec3 vFlow; varying vec3 vWay;',
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        vStuff = aStuff; vRest = position; vFlow = aFlow; vWay = aFlow;
        #ifdef USE_SKINNING
        vWay = (skinMatrix * vec4(vWay, 0.)).xyz;
        #endif
        vWay = mat3(modelMatrix) * vWay;`,
        )
    }
    const f = (g: string, o: Record<string, string>) => Object.entries(o).reduce((t, [a, b]) => t.replaceAll(a, b), g)
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vWay; ${more.many ? 'varying float vFade, vGone;' : `uniform float pQuick;${more.sheer ? ' uniform float pSheer;' : ''}`}\n${PARS}`,
      )
      .replace(
        '#include <color_fragment>',
        `${more.many ? 'if (vFade != 0.) { float door = cityDoor(gl_FragCoord.xy); if (vFade > 0. ? door >= vFade : door < 1. + vFade) discard; }' : more.sheer ? 'if (pSheer < 1. && cityDoor(gl_FragCoord.xy) >= pSheer) discard;' : ''}\n#include <color_fragment>\n${SURFACE}`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pMetal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${BUMP}`)
    const warm = more.warm ?? 0
    if (warm !== 0) {
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;')
        .replace(
          '#include <emissivemap_fragment>',
          `totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .66, .4) * uNight * ${warm.toFixed(3)};`,
        )
    }
    if (u) {
      // The city's light asks for `pSun` before it is there.
      relight(s, u)
      const L = '+ skyFlash(diffuseColor.rgb, cN, vWP);'
      s.fragmentShader = s.fragmentShader
        .replace(
          L,
          `${L}\n{ ${f(GLOW, { SUNCOL: 'uSunCol', SUN: '(viewMatrix * vec4(uSunDir, 0.)).xyz', AMBIENT: 'mix(uAmbSide, uAmbUp, max(cN.z, 0.))', EXTRA: 'reflectedLight.directDiffuse', SHADE: 'pSun', WARM: '.62', HAIRWAY: 'normalize(vWay)' })}\nif (pIs(8.)) reflectedLight.directDiffuse += vec3(.35) + uSunCol * .3 + uAmbUp * .5; }`,
        )
        .replace('nl > -.35 * cityLeaf ? sunShade', 'nl > -.42 ? sunShade')
        .replace('vec3 F0 = mix(vec3(cityF0)', 'pSun = shade; vec3 F0 = mix(vec3(cityF0)')
    } else {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>\n${f(GLOW, { SUNCOL: 'directionalLights[0].color', SUN: 'directionalLights[0].direction', AMBIENT: 'hemisphereLights[0].skyColor * .5', EXTRA: 'reflectedLight.directDiffuse', SHADE: '1.', WARM: '.42', HAIRWAY: 'normalize(vWay)' })}\nif (pIs(8.)) reflectedLight.directDiffuse += vec3(1.6);`,
      )
    }
    s.fragmentShader = s.fragmentShader.replace(
      '#include <dithering_fragment>',
      '#include <dithering_fragment>\ngl_FragColor.a *= 1. - ' + (more.many ? 'vGone;' : 'pQuick;'),
    )
  }
  m.customProgramCacheKey = () =>
    `people-${u ? 'out' : 'in'}${more.many ? '-many' : ''}${more.sheer ? '-sheer' : ''}${more.warm ?? ''}`
  return m as Material
}
