import { once } from '../../../core/phone'
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from 'three'

/*
 * What the ground looks like close up and in the middle distance: one picture that repeats, with everything in it from a hand's width down to a crumb, and just as much of every size. The
 * graphics chip keeps smaller and smaller copies of it, so a size goes softly as it gets finer than the pixels, and the next larger one is there already. Laid down twice, thirty-two times
 * as large the second time, it looks equally rich from the roof of the sky down to the grass: nothing ever comes in all at once.
 */

const N = 1024
/** How many units one of it covers, the fine one and the wide one. */
const FINE = 1.64
const WIDE = 52.5

/** It is being drawn from the moment this is loaded, which is long before anybody looks at the ground. */
const drawn = new Promise<Array<Uint8Array>>((done) => {
  const w = new Worker(new URL('./grain.worker.ts', import.meta.url), { type: 'module' })
  w.onmessage = (e: MessageEvent<Array<Uint8Array>>) => {
    done(e.data)
    w.terminate()
  }
  w.postMessage(0)
})

/** Red and blue: chance of every size. Green: blades of grass, one over the other, in tufts. Alpha: crumbs and small stones, each of its own shade. */
export const grainMap = () => {
  const levels = Array.from({ length: Math.log2(N) + 1 }, (_, l) => new Uint8Array((N >> l) ** 2 * 4).fill(128))
  const t = new DataTexture(
    levels[0],
    N,
    N,
    RGBAFormat,
    UnsignedByteType,
    undefined,
    RepeatWrapping,
    RepeatWrapping,
    LinearFilter,
    LinearMipmapLinearFilter,
    8,
  )
  t.mipmaps = levels.map((data, l) => ({ data, width: N >> l, height: N >> l }))
  t.needsUpdate = true
  void drawn.then((all) => {
    all.forEach((l, i) => levels[i]!.set(l))
    once(t)
    t.needsUpdate = true
  })
  return t
}

/**
 * `grainFine` and `grainWide`: that picture at a place, each number round 0. And \`lines\`: how much of a pixel is covered by lines \`w\` wide at every whole number of x, for a pixel \`fw\`
 * wide: from far off it is a shade, and there is no distance at which the lines come or go.
 */
export const GRAIN = /* glsl */ `
uniform sampler2D uGrain;
vec4 grainFine(vec2 p){ return texture(uGrain, p * ${(1 / FINE).toFixed(5)}) - .502; }
vec4 grainWide(vec2 p){ return texture(uGrain, vec2(p.x * .8 + p.y * .6, p.y * .8 - p.x * .6) * ${(1 / WIDE).toFixed(6)} + .37) - .502; }
float lines(float x, float w, float fw){
  fw = max(fw, w * .25); float a = x + (w + fw) * .5, b = a - fw;
  return clamp((floor(a) * w + min(fract(a), w) - floor(b) * w - min(fract(b), w)) / fw, 0., 1.);
}
float joints(vec2 c, vec2 w, vec2 fw){ return 1. - (1. - lines(c.x, w.x, fw.x)) * (1. - lines(c.y, w.y, fw.y)); }
`
