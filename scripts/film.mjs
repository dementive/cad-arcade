// Films a page frame by frame. The page's clock only moves when the camera has finished, so the film is smooth however busy the computer is.
// const s = await studio(); const p = await s.open('mode=kart'); await p.wait(3); await p.film('kart', { seconds: 5, each: async (t) => {} }); await s.close()
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { base, chrome } from './lib/page.mjs'

export const folder = process.env.OUT ?? 'public/readme'

/** Pictures to an animated AVIF. */
export const encode = (input, fps, filter, file, q = 33) =>
  execFileSync(
    process.env.FFMPEG ?? 'ffmpeg',
    [
      '-y',
      '-v',
      'error',
      '-framerate',
      String(fps),
      '-i',
      input,
      '-vf',
      filter,
      '-c:v',
      'libsvtav1',
      '-preset',
      process.env.PRESET ?? '5',
    ].concat([
      '-crf',
      String(q),
      '-g',
      '60',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      file,
    ]),
    { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, SVT_LOG: '1' } },
  )

/** Takes over the clock and the frames of a page. Everything runs as usual until `__hold`. */
const clock = () => {
  const real = {
    raf: window.requestAnimationFrame.bind(window),
    now: performance.now.bind(performance),
    date: Date.now.bind(Date),
  }
  let [held, at, day, id] = [false, 0, 0, 1]
  let queue = new Map()
  const run = (t) => {
    const now = queue
    queue = new Map()
    for (const f of now.values()) {
      try {
        f(t)
      } catch (e) {
        console.error(e)
      }
    }
  }
  const pump = () => {
    if (!held) {
      run(real.now())
    }
    real.raf(pump)
  }
  real.raf(pump)
  window.requestAnimationFrame = (f) => {
    queue.set(++id, f)
    return id
  }
  window.cancelAnimationFrame = (n) => {
    queue.delete(n)
  }
  performance.now = () => (held ? at : real.now())
  // Games that read the frame time from the document's timeline (skate) must see the stepped time too.
  const timeline = Object.getOwnPropertyDescriptor(AnimationTimeline.prototype, 'currentTime')?.get
  if (timeline) {
    Object.defineProperty(document.timeline, 'currentTime', {
      configurable: true,
      get: () => (held ? at : timeline.call(document.timeline)),
    })
  }
  Date.now = () => (held ? day : real.date())
  window.__hold = (on) => {
    if (on === held) {
      return
    }
    at = real.now()
    day = real.date()
    held = on
    for (const a of document.getAnimations()) {
      on ? a.pause() : a.play()
    }
  }
  window.__tick = (ms) => {
    at += ms
    day += ms
    for (const a of document.getAnimations()) {
      a.pause()
      a.currentTime = (Number(a.currentTime) || 0) + ms
    }
    run(at)
  }
}

export const studio = async ({ width = 1200, height = 675, scale = 2 } = {}) => {
  const b = await chrome()
  const parts = (await fetch(`${base}/parts`).then((r) => r.json())).files
  const open = async (url, part = '') => {
    const p = await (await b.newContext({ viewport: { width, height }, deviceScaleFactor: scale })).newPage()
    p.on('pageerror', (e) => console.log('  ERROR', e.message.slice(0, 200)))
    await p.addInitScript(clock)
    const file = part && (parts.find((f) => f.toLowerCase().includes(part.toLowerCase())) ?? '')
    if (part && !file) {
      throw new Error(`no part like ${part}`)
    }
    await p.goto(`${base}/?${url}${file ? `&part=${encodeURIComponent(file)}` : ''}`)
    if (url.includes('mode=')) {
      await p.waitForSelector('canvas', { timeout: 120_000 })
    }
    p.wait = (s) => p.waitForTimeout(s * 1000)
    /** Seconds of the page's own time, as fast as it goes. */
    p.skip = async (s) => {
      await p.evaluate(
        async (n) => {
          window.__hold(true)
          for (let i = 0; i < n; i++) {
            window.__tick(1000 / 30)
            if (i % 4 === 0) {
              await new Promise((r) => setTimeout(r))
            }
          }
        },
        Math.round(s * 30),
      )
    }
    /** One picture. */
    p.still = async (name, { out = 1600, q = 82 } = {}) => {
      const dir = mkdtempSync(join(tmpdir(), 'film-'))
      await p.screenshot({ path: join(dir, 'a.png') })
      execFileSync('sips', ['-Z', String(out), join(dir, 'a.png')], { stdio: 'ignore' })
      mkdirSync(folder, { recursive: true })
      execFileSync(
        'img2webp',
        ['-lossy', '-q', String(q), '-m', '6', join(dir, 'a.png'), '-o', `${folder}/${name}.webp`],
        { stdio: 'ignore' },
      )
      rmSync(dir, { recursive: true })
      console.log(name, `${Math.round(statSync(`${folder}/${name}.webp`).size / 1024)} KB`)
    }
    /**
     * `seconds` of film, `out` pixels wide, as an animated AVIF, and one frame of it as a still for browsers without AVIF.
     * `each` is called before every picture with the time so far; `speed` 2 is twice as fast as life. The last half second
     * fades into the first, so the film has no seam. KEEP=<folder> keeps the frames there. Needs ffmpeg with libsvtav1 (FFMPEG=<path>).
     */
    p.film = async (
      name,
      {
        seconds = 6,
        fps = Number(process.env.FPS ?? 30),
        out = 1440,
        q = 33,
        speed = 1,
        each,
        fade = 0.5,
        at = 0.5,
      } = {},
    ) => {
      const dir = process.env.KEEP ? join(process.env.KEEP, name) : mkdtempSync(join(tmpdir(), 'film-'))
      rmSync(dir, { recursive: true, force: true })
      mkdirSync(dir, { recursive: true })
      await p.evaluate(() => window.__hold(true))
      const count = Math.round((seconds + fade) * fps)
      const steps = Math.max(1, Math.round((60 * speed) / fps))
      for (let i = 0; i < count; i++) {
        await each?.(i / fps, i / count)
        await p.evaluate(
          async ([n, ms]) => {
            for (let k = 0; k < n; k++) {
              window.__tick(ms)
              await new Promise((r) => setTimeout(r))
            }
          },
          [steps, (1000 * speed) / fps / steps],
        )
        await p.screenshot({ path: join(dir, `${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 97 })
      }
      mkdirSync(folder, { recursive: true })
      const size = `scale=${out}:-2:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p`
      const loop = fade
        ? `split[a][b];[a]trim=start=${fade},setpts=PTS-STARTPTS[a];[b]trim=end=${fade},setpts=PTS-STARTPTS[b];[a][b]xfade=duration=${fade}:offset=${seconds - fade}`
        : 'null'
      encode(join(dir, '%04d.jpg'), fps, `${size},${loop}`, `${folder}/${name}.avif`, q)
      const still = join(dir, `${String(Math.floor(count * at)).padStart(4, '0')}.jpg`)
      execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', String(out), '0', still, '-o', `${folder}/${name}.webp`])
      if (!process.env.KEEP) {
        rmSync(dir, { recursive: true })
      }
      console.log(name, `${count} frames, ${(statSync(`${folder}/${name}.avif`).size / 1048576).toFixed(1)} MB`)
    }
    return p
  }
  return { open, close: () => b.close() }
}
