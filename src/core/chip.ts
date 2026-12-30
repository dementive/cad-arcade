import { InstancedMesh, type Material, type Object3D, type WebGLRenderer, type WebGLRenderTarget } from 'three'
import { idle } from './spare'

/*
 * Talking to the graphics chip without waiting for it. In Firefox the page hands its orders to another process, and any
 * question (is this shader ready? what is in this picture?) is only answered once all orders before it are carried out:
 * asked in the middle of a frame, it costs that frame. So: ask with a mark, and look at the mark later.
 */
const contextOf = (gl: WebGLRenderer) => {
  const c = gl.getContext()
  return c instanceof WebGL2RenderingContext ? c : null
}
/** A mark behind everything ordered so far. */
const markOf = (c: WebGL2RenderingContext) => {
  const mark = c.fenceSync(c.SYNC_GPU_COMMANDS_COMPLETE, 0)
  c.flush()
  return mark
}
const passed = (c: WebGL2RenderingContext, mark: WebGLSync) => c.getSyncParameter(mark, c.SYNC_STATUS) === c.SIGNALED

/** When the graphics chip has got as far as this. */
export const reached = async (gl: WebGLRenderer) => {
  const c = contextOf(gl)
  const mark = c && markOf(c)
  if (!c || !mark) {
    return
  }
  for (let i = 0; i < 600 && !passed(c, mark) && !c.isContextLost(); i++) {
    await new Promise((go) => setTimeout(go, i < 6 ? 1 : 12))
  }
  c.deleteSync(mark)
}

/** Until every shader asked for is there. The mark comes first: Firefox answers only when all it was told before is done. */
export const linked = async (gl: WebGLRenderer) => {
  await reached(gl)
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `isReady` is missing from three's types
  const programs = (gl.info.programs ?? []) as unknown as Array<{ isReady: () => boolean }>
  for (let i = 0; i < 900 && !programs.every((p) => p.isReady()); i++) {
    await new Promise((go) => setTimeout(go, 10))
  }
}

/** Thrown through three.js out of a draw whose shader is not ready. */
const LATE = new Error('This shader is not ready')
/** So many new shaders are first used in one frame. */
const MOST = 2
interface Soft {
  c: WebGL2RenderingContext
  /** Ordered and never used: with the mark behind it, or none so far. */
  pending: Map<WebGLProgram, WebGLSync | null>
  on: boolean
  /** Something was left out of this picture. */
  short: boolean
  left: number
  after: () => void
}
const softs = new WeakMap<WebGLRenderer, Soft>()
const softOf = (gl: WebGLRenderer) => {
  const known = softs.get(gl)
  if (known) {
    return known
  }
  const c = contextOf(gl)
  if (!c) {
    return null
  }
  // Three.js would ask for the log of every shader, and wait for it.
  gl.debug.checkShaderErrors = false
  const parallel = c.getExtension('KHR_parallel_shader_compile')
  const pending: Soft['pending'] = new Map()
  const ready = (p: WebGLProgram, mark: WebGLSync | null) =>
    parallel ? param(p, parallel.COMPLETION_STATUS_KHR) === true : mark !== null && passed(c, mark)
  const forget = (p: WebGLProgram) => {
    const mark = pending.get(p) ?? null
    pending.delete(p)
    // Several can have the same one.
    if (mark && !Array.from(pending.values()).includes(mark)) {
      c.deleteSync(mark)
    }
  }
  const soft: Soft = {
    c,
    pending,
    on: false,
    short: false,
    left: MOST,
    after: () => {
      // Shadows that are only drawn when something moves: once more, with all of it.
      if (soft.short && !gl.shadowMap.autoUpdate) {
        gl.shadowMap.needsUpdate = true
      }
      if (parallel || !Array.from(pending.values()).includes(null)) {
        return
      }
      const mark = markOf(c)
      for (const [p, m] of pending) {
        if (!m) {
          pending.set(p, mark)
        }
      }
    },
  }
  const link = c.linkProgram.bind(c)
  c.linkProgram = (p) => {
    link(p)
    pending.set(p, null)
  }
  const param = c.getProgramParameter.bind(c)
  // The first thing three.js asks of a new shader, before it draws with it.
  c.getProgramParameter = (p: WebGLProgram, what: GLenum): unknown => {
    if (pending.has(p) && what !== parallel?.COMPLETION_STATUS_KHR) {
      if (soft.on && (soft.left <= 0 || !ready(p, pending.get(p) ?? null))) {
        throw LATE
      }
      soft.left--
      forget(p)
      if (param(p, c.LINK_STATUS) !== true && !c.isContextLost()) {
        console.error('A shader does not work', c.getProgramInfoLog(p))
      }
    }
    return param(p, what)
  }
  const direct = gl.renderBufferDirect.bind(gl)
  gl.renderBufferDirect = (...a) => {
    if (!soft.on) {
      direct(...a)
      return
    }
    try {
      direct(...a)
    } catch (e) {
      if (e !== LATE) {
        throw e
      }
      soft.short = true
    }
  }
  softs.set(gl, soft)
  return soft
}
/**
 * Draws, and leaves out what has no shader yet: it is there a few frames later, and no frame waits for it. Only for
 * what is drawn again every frame. A picture that is taken once has to be complete.
 */
export const softly = (gl: WebGLRenderer, draw: () => void) => {
  const soft = softOf(gl)
  if (!soft || soft.on) {
    draw()
    return
  }
  soft.left = MOST
  soft.on = true
  soft.short = false
  try {
    draw()
  } finally {
    soft.on = false
    soft.after()
  }
}

/**
 * Reads a small picture of floats, four to a pixel, now and then. Even when it is there, fetching it takes as long as the
 * other process needs for the frame it is at, so that is done between two frames.
 */
export class Peek {
  private readonly c: WebGL2RenderingContext | null
  private mark: WebGLSync | null = null
  private buffer: WebGLBuffer | null = null
  /** How many frames it waits for a quiet one. The first few times nobody can wait: the picture is not in focus yet. */
  private patience = 0
  private readonly gl: WebGLRenderer
  private readonly out: Float32Array<ArrayBuffer>
  private readonly got: (out: Float32Array) => void
  constructor(gl: WebGLRenderer, size: number, got: (out: Float32Array) => void) {
    this.gl = gl
    this.c = contextOf(gl)
    this.out = new Float32Array(size * 4)
    this.got = got
  }
  get busy() {
    return this.mark !== null
  }
  ask(target: WebGLRenderTarget) {
    const { c, out } = this
    if (!c || this.mark) {
      return
    }
    this.gl.setRenderTarget(target)
    if (this.buffer) {
      c.bindBuffer(c.PIXEL_PACK_BUFFER, this.buffer)
    } else {
      this.buffer = c.createBuffer()
      c.bindBuffer(c.PIXEL_PACK_BUFFER, this.buffer)
      c.bufferData(c.PIXEL_PACK_BUFFER, out.byteLength, c.STREAM_READ)
    }
    c.readPixels(0, 0, target.width, target.height, c.RGBA, c.FLOAT, 0)
    c.bindBuffer(c.PIXEL_PACK_BUFFER, null)
    this.mark = markOf(c)
    void this.look(this.mark)
  }
  private async look(mark: WebGLSync | null) {
    const { c, out } = this
    if (!c || !mark) {
      return
    }
    // Fetched when all of a frame is drawn and nothing of the next is ordered yet: only then is there nothing to wait for.
    for (let i = 0; !c.isContextLost(); i++) {
      await idle()
      // Thrown away meanwhile.
      if (this.mark !== mark) {
        return
      }
      if (passed(c, mark) && (i >= this.patience || (await this.rests(c)))) {
        break
      }
    }
    if (this.mark !== mark) {
      return
    }
    c.deleteSync(mark)
    this.mark = null
    c.bindBuffer(c.PIXEL_PACK_BUFFER, this.buffer)
    c.getBufferSubData(c.PIXEL_PACK_BUFFER, 0, out)
    c.bindBuffer(c.PIXEL_PACK_BUFFER, null)
    this.patience = Math.min(12, this.patience + 3)
    this.got(out)
  }
  /** Does the chip run out of work before the next frame begins? */
  private async rests(c: WebGL2RenderingContext) {
    const frame = document.timeline.currentTime
    const end = markOf(c)
    if (!end) {
      return true
    }
    let done = false
    while (!done && document.timeline.currentTime === frame) {
      await new Promise((go) => setTimeout(go, 1))
      done = passed(c, end)
    }
    c.deleteSync(end)
    return done && document.timeline.currentTime === frame
  }
  dispose() {
    this.c?.deleteSync(this.mark)
    this.c?.deleteBuffer(this.buffer)
    this.mark = this.buffer = null
  }
}

interface Drawn {
  object: Object3D
  material: Material & { id: number }
  groupOrder: number
  renderOrder: number
  z: number
  id: number
}
/** Which version of its shader a thing needs: the ones with a color each, with places only, or just one. */
const version = ({ object: o }: Drawn) => (o instanceof InstancedMesh ? (o.instanceColor ? 2 : 1) : 0)
/**
 * What shares a shader is drawn together. three.js forgets that things with a color each need another one, and looks it
 * up again at every change.
 */
export const together = (gl: WebGLRenderer) =>
  gl.setOpaqueSort((a: Drawn, b: Drawn) => {
    if (a.groupOrder !== b.groupOrder) {
      return a.groupOrder - b.groupOrder
    }
    if (a.renderOrder !== b.renderOrder) {
      return a.renderOrder - b.renderOrder
    }
    const v = version(a) - version(b)
    if (v !== 0) {
      return v
    }
    if (a.material !== b.material) {
      return a.material.id - b.material.id
    }
    return a.z !== b.z ? a.z - b.z : a.id - b.id
  })
