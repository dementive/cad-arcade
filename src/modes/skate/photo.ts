// Takes a small picture of the game on the frame just drawn, for the results card.

import { isRecord, must } from '../../core/must'
import { type WebGLRenderer, WebGLRenderTarget } from 'three'

/** The framebuffer three.js made for a render target. */
const framebufferOf = (gl: WebGLRenderer, target: WebGLRenderTarget): WebGLFramebuffer => {
  const made: unknown = gl.properties.get(target)
  if (isRecord(made) && made.__webglFramebuffer instanceof WebGLFramebuffer) {
    return made.__webglFramebuffer
  }
  throw new Error('the render target has no framebuffer yet')
}

export const PHOTO = { width: 570, height: 384 }

/**
 * Keeps a piece of the frame just drawn, `left`, `bottom`, `width` and `height` in pixels of the canvas, as a picture
 * with an address. The graphics chip copies it small and hands it over when it has time, so no frame waits for it.
 */
export const photographer = (gl: WebGLRenderer) => {
  const { width: W, height: H } = PHOTO
  const small = new WebGLRenderTarget(W, H, { depthBuffer: false })
  gl.initRenderTarget(small)
  const shoot = async (left: number, bottom: number, width: number, height: number) => {
    const c = gl.getContext()
    if (!(c instanceof WebGL2RenderingContext)) {
      throw new Error('the photographer needs WebGL 2')
    }
    const { state } = gl
    state.setScissorTest(false)
    state.bindFramebuffer(c.READ_FRAMEBUFFER, null)
    state.bindFramebuffer(c.DRAW_FRAMEBUFFER, framebufferOf(gl, small))
    // Upside down, because that is how pictures are kept.
    c.blitFramebuffer(left, bottom, left + width, bottom + height, 0, H, W, 0, c.COLOR_BUFFER_BIT, c.LINEAR)
    state.bindFramebuffer(c.FRAMEBUFFER, null)
    const pixels = new Uint8ClampedArray(W * H * 4)
    await gl.readRenderTargetPixelsAsync(small, 0, 0, W, H, pixels)
    for (let i = 3; i < pixels.length; i += 4) {
      pixels[i] = 255
    }
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    must(canvas.getContext('2d')).putImageData(new ImageData(pixels, W, H), 0, 0)
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.86))
    return blob && URL.createObjectURL(blob)
  }
  return { shoot, dispose: () => small.dispose() }
}
