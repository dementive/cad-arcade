// Films the clips for the README: docs/readme/<name>.webp (and <name>-still.webp where a still is better than a frame).
//   PORT=5330 node scripts/readme-media.mjs [kart,skate,fit,wars,stock,line]     KEEP=1 keeps the frames, OUT=… another folder
process.env.OUT ??= 'docs/readme'
import { readFileSync } from 'node:fs'
const { studio } = await import('./film.mjs')

const which = (process.argv[2] ?? 'kart,skate,fit,wars,stock,line').split(',')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const N = (name, d) => Number(process.env[name] ?? d)

/** What is in the way of a good picture: menus, buttons, banners. Each game keeps what makes it understandable. */
const CITY = '.back,.mute,.modes,.bleft,.build .tools,.build .bhint'
const HIDE = {
  build: CITY,
  fly: CITY + ',.fly .hint,.fly .keys',
  drive: CITY,
  arcade: '.nothing',
  skate: '.back,.mute,.sk-order,.sk-goals,.sk-clock,.sk-how,.sk-photo,.sk-toasts,.sk-snaps,.sk-keys',
  fit: '.back,.mute,.fit .bottom,.fit .far,.fit .where,.fit .hint,.fit .said,.fit .news,.fit .hold,.fit .over',
  wars: '.back,.mute,.wars .note,.wars .hint,.wars .bubble,.wars .corner,.wars .front,.wars footer .orders,.wars footer .workers,.wars footer .next,.wars footer .right',
  stock: '.back,.mute,.stock .radio,.stock .sign,.stock .hint,.stock .keys,.stock .where',
  line: '.back,.mute,.line .chat,.line .tag,.line .hud .hint,.line .hud .side,.line .hud .says,.line .hud .shop,.line .hud .go,.line .hud .strip',
  kart: '.kart .back,.kart .mute,.kart .big,.kart .radio,.kart .sign,.kart .board,.kart .skip,.kart .splat,.kart .warn,.kart .slot small',
}

/** The games draw a little less sharply when frames come late while loading: held frames bring the sharpness back. */
const sharp = async (p, want = 1.45) => {
  for (let i = 0; i < 40; i++) {
    const have = await p.evaluate(() => {
      const c = document.querySelector('canvas')
      return c.width / c.clientWidth
    })
    if (have >= want) return have
    await p.skip(1.5)
  }
  console.log(
    '  sharpness stays',
    await p.evaluate(() => {
      const c = document.querySelector('canvas')
      return c.width / c.clientWidth
    }),
  )
}

/** Waits until the loading picture has gone. */
const loaded = async (p) => {
  for (let i = 0; i < 30; i++) {
    if (await p.evaluate(() => !document.querySelector('.getting'))) return
    await p.skip(0.5)
    await p.wait(0.3)
  }
  console.log('  still loading')
}

const scenes = {
  // The front page: a still, the whole grid of game cards in view.
  arcade: {
    size: { width: 1600, height: 1000, scale: 2 },
    open: '',
    ready: () => document.querySelectorAll('.cards .card').length >= 7,
    async setup(p) {
      await p.wait(6)
    },
    still: { out: 1600, q: 82 },
  },
  line: {
    size: { width: 1100, height: 620, scale: 1.6 },
    open: 'mode=line&go',
    ready: () => window.__line && document.querySelector('.line .hud'),
    async setup(p) {
      await p.wait(1)
      await sharp(p)
      await p.evaluate(() => {
        __line.world.sim.cash = 90000
      })
      // A dozen weapons, two of each kind, close together where the road has good places: the real build, on the spots the road offers.
      const where = await p.evaluate(
        ([count]) => {
          const { world } = window.__line
          const { sim, route } = world
          const { spots, u } = route
          const dense = (q) => spots.filter((o) => o.p.distanceTo(q.p) < 7 * u).length
          const centre = spots.reduce((best, q) => (dense(q) > dense(best) ? q : best), spots[0])
          const chosen = []
          for (const q of [...spots].sort((a, b) => a.p.distanceTo(centre.p) - b.p.distanceTo(centre.p))) {
            if (chosen.length >= count) break
            if (chosen.every((o) => o.p.distanceTo(q.p) > 1.7 * u)) chosen.push(q)
          }
          const ids = ['regret', 'tide', 'tuesday', 'shy', 'choir', 'needle']
          chosen.forEach((q, i) => sim.build(ids[i % ids.length], q))
          // How far along the road they are.
          let s = 0
          let near = Infinity
          route.p.forEach((q, i) => {
            const d = q.distanceTo(centre.p)
            if (d < near) [near, s] = [d, (i / (route.p.length - 1)) * route.length]
          })
          return { n: sim.arms.length, s, length: route.length }
        },
        [N('ARMS', 12)],
      )
      console.log('  weapons', where.n, 'at', where.s.toFixed(0), 'of', where.length.toFixed(0))
      await p.skip(1)
      await p.evaluate(
        (wave) => {
          window.__line.world.sim.wave = wave
        },
        N('WAVE', 14),
      )
      await p.keyboard.press('Space')
      // On until the first of them is a little way before the weapons.
      for (let i = 0; i < 80; i++) {
        if (
          await p.evaluate(
            (s) => window.__line.world.sim.aliens.some((a) => a.s > s - 10 * window.__line.world.route.u),
            where.s,
          )
        )
          break
        await p.skip(0.5)
      }
      await p.evaluate(
        ([LERP, near, shift]) => {
          // The camera is ours from here: it stays on the middle of the weapons.
          const L = window.__line
          L.controls.enableDamping = false
          // The place where most of the weapons stand together: the weapon with the most others within `near` u, and those others.
          const u = L.world.route.u
          const ps = L.world.sim.arms.map((a) => a.site.p)
          const crowd = ps.map((q) => ps.filter((o) => o.distanceTo(q) < near * u))
          const best = crowd.reduce((m, c) => (c.length > m.length ? c : m), crowd[0])
          const mid = best.reduce((m, q) => m.add(q), ps[0].clone().multiplyScalar(0)).multiplyScalar(1 / best.length)
          // A little towards the road they guard, where the aliens come.
          const road = L.world.route.p.reduce((r, q) => (q.distanceTo(mid) < r.distanceTo(mid) ? q : r))
          mid.lerp(road, LERP)
          // And to where the camera stands, which lifts them up the picture.
          const away = L.camera.position.clone().sub(L.controls.target)
          away.addScaledVector(L.world.route.up, -away.dot(L.world.route.up)).normalize()
          mid.addScaledVector(away, shift * u)
          window.__look = { mid, v: L.camera.position.clone().sub(L.controls.target), up: L.world.route.up.clone() }
        },
        [N('LERP', 0.1), N('NEAR', 5), N('SHIFT', 2)],
      )
      await p.skip(N('FROM', 5))
      await sharp(p)
    },
    each: (p) => (t, u) =>
      p.evaluate(
        ([u, turn, zoom, low]) => {
          const L = window.__line
          const o = window.__look
          // Lower than the game's own view, so that the weapons are seen from the side as well.
          const high = o.up.clone().multiplyScalar(o.v.dot(o.up))
          const v = o.v
            .clone()
            .sub(high)
            .addScaledVector(o.up, o.v.dot(o.up) * low)
            .multiplyScalar(zoom)
            .applyAxisAngle(o.up, turn * (u - 0.5))
          L.controls.target.copy(o.mid)
          L.camera.position.copy(o.mid).add(v)
          L.camera.lookAt(o.mid)
        },
        [u, N('TURN', 0.4), N('ZOOM', 0.24), N('LOW', 0.75)],
      ),
    film: { seconds: N('SECS', 6) },
  },
  stock: {
    size: { width: 1100, height: 620, scale: 1.6 },
    open: 'mode=stock&play',
    ready: () => window.__stock && window.__arcade,
    async setup(p) {
      await p.wait(1)
      // The machine in the middle of the bar, fully fitted out, with the bot at the controls and the camera a little closer.
      await p.evaluate(
        ([x, y, reach]) => {
          const g = window.__stock
          g.max()
          g.warp(x, y, 3)
          // Straight down with the drill going, round the part's own metal (kinds 2 and 3), which it cannot cut.
          const [W, H, SHELL, HARD] = [64, 262, 2, 3]
          g.bot.act = () => {
            const { sim } = g
            const [x, y] = [Math.floor(sim.x), Math.floor(sim.y)]
            let best = { dx: 0, cost: Infinity }
            for (let dx = -5; dx <= 5; dx++) {
              let cost = Math.abs(dx) * 0.3
              for (let dy = 1; dy <= 7; dy++) {
                const kind = sim.world.kind[x + dx + Math.min(H - 1, y + dy) * W]
                if (kind === SHELL || kind === HARD) cost += (8 - dy) * 3
              }
              if (cost < best.cost) best = { dx, cost }
            }
            return { x: Math.max(-1, Math.min(1, (x + best.dx + 0.5 - sim.x) * 2)), up: 0, down: true }
          }
          g.auto = true
          g.view.reach = () => reach
          g.view.live.draw = () => {}
        },
        [N('X', 9), N('Y', 120), N('REACH', 9)],
      )
      await sharp(p)
      await p.skip(N('FROM', 2))
    },
    film: { seconds: N('SECS', 6) },
  },
  fit: {
    size: { width: 1100, height: 620, scale: 1.6 },
    open: 'mode=fit&go&auto',
    ready: () => window.__fit && window.__arcade?.phase === 'play',
    async setup(p) {
      await p.wait(1)
      // A round of its own: few rivals, so that every shop owns whole faces; somebody sensible plays your side; the camera is ours.
      await p.evaluate(
        ([seed, crowd, far, tilt]) => {
          const { play, world } = window.__fit
          play.begin(1, crowd, seed)
          play.lend()
          play.start()
          play.fly = null
          world.drawFar = () => {}
          play.home(true)
          const s = play.here()
          window.__orbit = { theta: s.theta, radius: s.radius * far, phi: tilt ?? s.phi }
          s.radius = window.__orbit.radius
          s.phi = window.__orbit.phi
          play.place(s, play.controls.target)
        },
        [N('SEED', 7), N('CROWD', 0), N('FAR', 0.72), process.env.TILT ? N('TILT') : null],
      )
      await p.skip(N('FROM', 50))
    },
    each: (p) => (t, u) =>
      p.evaluate(
        ([u, turn]) => {
          const { play } = window.__fit
          const o = window.__orbit
          const s = play.here()
          Object.assign(s, { theta: o.theta + turn * u, radius: o.radius, phi: o.phi })
          play.place(s, play.controls.target)
        },
        [u, N('TURN', 0.55)],
      ),
    film: { seconds: N('SECS', 6), speed: N('SPEED', 6), q: 48 },
  },
  wars: {
    size: { width: 1100, height: 620, scale: 1.6 },
    open: 'mode=wars&go&auto=2',
    ready: () => window.__wars?.view && window.__arcade?.time > 0.5,
    async setup(p) {
      await p.wait(1)
      await p.evaluate(
        ([crowd]) => {
          __wars.sim.muster(crowd)
        },
        [N('CROWD', 40)],
      )
      await p.evaluate(
        ([age]) => {
          for (const x of __wars.sim.sides) {
            x.age = age
            x.money = 900 * age
          }
        },
        [N('AGE', 2)],
      )
      await p.evaluate(() => window.__three().setDpr(1.5))
      await p.skip(N('FROM', 22))
      await p.evaluate(() => {
        __wars.link.follow = false
        window.__mid = null
      })
    },
    each: (p) => async (t, u) => {
      // The special goes off a little way in, when it is charged.
      if (u > N('SPECIAL', 0.3) && !p.fired && (await p.evaluate(() => window.__arcade.sides[0].charge >= 1))) {
        p.fired = true
        await p.keyboard.press('Space')
      }
      await p.evaluate(
        ([u, dist, up, turn, aim]) => {
          const w = __wars
          const { sim } = w
          const L = w.arena.L
          const [a, b] = [sim.front(0), sim.front(1)]
          const mid = !a && !b ? L / 2 : !b ? a + 8 : !a ? L - b - 6 : (a + L - b) / 2
          window.__mid =
            window.__mid === null || window.__mid === undefined ? mid : window.__mid + (mid - window.__mid) * 0.1
          const q = w.place(window.__mid, 0)
          w.controls.current.target.copy(q)
          const d0 = (window.__d ??= w.camera.position.clone().sub(w.controls.current.target).setZ(0).normalize())
          const ang = turn * (u - 0.5)
          const [c, s] = [Math.cos(ang), Math.sin(ang)]
          const [dx, dy] = [d0.x * c - d0.y * s, d0.x * s + d0.y * c]
          w.camera.position.set(q.x + dx * dist, q.y + dy * dist, q.z + up)
          w.camera.lookAt(q.x - dx * aim, q.y - dy * aim, q.z)
        },
        [u, N('DIST', 125), N('UP', 100), N('TURN', 0.5), N('AIM', 14)],
      )
    },
    film: { seconds: N('SECS', 5), speed: 1, q: 42 },
  },
  skate: {
    size: { width: 960, height: 540, scale: 1.6 },
    open: 'mode=skate&auto=1',
    ready: () => window.__skate,
    async setup(p) {
      await p.wait(N('WAIT', 3))
      // A line played by thumbs (scripts/readme-skate-tape.json): flip, grind, manuals. The tape is run-length packed.
      const tape = JSON.parse(readFileSync(new URL('./readme-skate-tape.json', import.meta.url), 'utf8'))
      await p.evaluate(() => __hold(true))
      await p.evaluate((tape) => {
        const { sim, script, rig } = window.__skate
        const V = sim.p.constructor
        const dir = new V(Math.cos(tape.way), Math.sin(tape.way), 0)
        sim.reset(5)
        sim.place(new V(...tape.from), dir)
        sim.v.copy(dir).multiplyScalar(tape.speed * 2.5)
        rig.started = false
        const none = {
          x: 0,
          y: 0,
          spin: 0,
          jump: false,
          flip: false,
          grab: false,
          grind: false,
          manual: false,
          revert: false,
          nollie: false,
        }
        const steps = tape.runs.flatMap(([n, held]) => Array.from({ length: n }, () => ({ ...none, ...held })))
        let n = 0
        script.play = () => {
          window.__tape = n
          return steps[n++] ?? none
        }
      }, tape)
      // However the page was loading, the line starts from the same step: wait until the tape has been played to where the film begins.
      for (let i = 0; i < 200 && (await p.evaluate(() => window.__tape ?? 0)) < N('FROM', 2.3) * 240; i++)
        await p.skip(0.1)
      return (await p.evaluate(() => document.body.innerText)).includes('7.7 mm Air')
    },
    film: { seconds: N('SECS', 5.6) },
  },
  kart: {
    size: { width: 1100, height: 620, scale: 1.6 },
    open: 'mode=kart&auto&skip',
    ready: () => window.__kart,
    async setup(p) {
      await p.wait(1.5)
      await p.evaluate(
        (skill) => {
          const k = window.__kart
          k.view.close = true
          // The others are a little quicker than the autopilot, so that the pack is in the picture.
          for (const x of k.game.karts) if (!x.human) x.skill *= skill
        },
        N('SK', 1.12),
      )
      await p.evaluate((at) => window.__kart.sim(at, true), N('AT', 44))
      // Something in the slot for the first picture; the autopilot uses it a moment later.
      await p.evaluate((item) => {
        const me = window.__kart.game.player
        me.item = item
        me.uses = 3
        me.think = 99
      }, process.env.ITEM ?? 'feed3')
    },
    film: { seconds: N('SECS', 6) },
  },
}

/** Runs code inside Tiny City's game, with the usual handles at hand. */
const inGame = (p, body, ...a) =>
  p.evaluate(new Function('a', `return (async()=>{const g=window.__game,l=g.land,T=g.town,H=g.hands;${body}})()`), a)
/** One building put down with the pointer, as a person would, on a place the rules like, near where the camera looks. */
const put = async (p, kind, near = 7, best = false) => {
  const at = await inGame(
    p,
    `g.pick(a[0]);const R=await import('/src/modes/city/play/build/rules.ts');const s=R.seek(T,a[0],200,window.__rnd??=((s)=>()=>{s=(s+0x6d2b79f5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296})(a[3]),a[2],.8,{x:g.eye.at.x,y:g.eye.at.y,r:a[1]});if(!s)return null;const V=g.eye.at.clone();V.set(s.i.x,s.i.y,l.over(s.i.x,s.i.y));const o=H.screen(V);return document.elementFromPoint(o[0],o[1])===g.stage.el?o:null`,
    kind,
    near,
    best,
    N('SEED', 7),
  )
  if (!at) return false
  await p.mouse.move(at[0], at[1], { steps: 3 })
  await p.evaluate(() => window.__tick(40))
  const was = await inGame(p, 'return T.items.size')
  await p.mouse.down()
  await p.evaluate(() => window.__tick(40))
  await p.mouse.up()
  await p.evaluate(() => window.__tick(40))
  return (await inGame(p, 'return T.items.size')) > was
}
const HOMES = [
  'house',
  'manor',
  'cabin',
  'farm',
  'inn',
  'house',
  'manor',
  'cabin',
  'bakery',
  'smithy',
  'market',
  'chapel',
  'hall',
  'farm',
]

Object.assign(scenes, {
  // Houses going up one after another, on a green level place, with the camera turning slowly round them.
  build: {
    size: { width: 960, height: 540, scale: 1.5 },
    open: 'mode=city&play=build',
    ready: () => window.__game && window.__city,
    async setup(p) {
      await p.wait(4)
      await p.evaluate(() => __hold(true))
      await inGame(p, 'g.mode(false)')
      await p.skip(1)
      // A wide green lawn with a bright sky over it, found by looking at the level places of the part.
      const b = [N('PX', 109), N('PY', 20), N('YAW', 0.4)]
      console.log('  place', b.map((v) => v.toFixed(1)).join(' '))
      await inGame(
        p,
        'g.eye.set(a[0],a[1],a[2],a[3],a[4],true)',
        b[0],
        b[1],
        N('FAR', 28),
        N('YAW', b[2]),
        N('TILT', 0.92),
      )
      await p.skip(1.5)
      // A village is there already.
      let n = 0
      for (let i = 0; i < 30 && n < N('VILLAGE', 7); i++)
        if (await put(p, HOMES[n], N('NEAR', 9))) {
          n++
          await p.skip(0.5)
        }
      console.log('  village', n)
      await p.skip(1.5)
      p.base = { b, yaw: N('YAW', b[2]) }
      p.made = 0
    },
    each: (p) => async (t, u) => {
      const { b, yaw } = p.base
      // One more every so often, from the start.
      const due = Math.min(N('MORE', 6), Math.floor((u * N('SECS', 5.5) - 0.2) / N('GAP', 0.85)) + 1)
      while (p.made < due) {
        p.made++
        await put(p, HOMES[N('VILLAGE', 7) + p.made - 1], N('NEAR', 9))
      }
      await inGame(
        p,
        'g.eye.set(a[0],a[1],a[2],a[3],a[4],true)',
        b[0],
        b[1],
        N('FAR', 28),
        yaw + N('TURN', 0.5) * (u - 0.3),
        N('TILT', 0.92),
      )
    },
    film: { seconds: N('SECS', 5.5), out: 640, q: 74 },
  },
})

Object.assign(scenes, {
  // The air pirates game, flown by a test pilot that steers with the stick only: chase camera, rings, targets, tracers.
  fly: {
    size: { width: 960, height: 540, scale: 1.5 },
    open: 'mode=city&play=fly&fly=pirates',
    ready: () => window.__game?.sub?.ready,
    async setup(p) {
      await p.wait(3)
      // The city is built in slices by the clock: finish it before the clock is held.
      await p.evaluate(() => window.__game.air.drawAll())
      await p.evaluate(() => __hold(true))
      await p.evaluate(
        async (skill) => {
          const g = window.__game
          const bots = await import('/src/modes/city/play/fly/bot.ts')
          const bot = new bots.PirateBot(g.sub, skill)
          const orig = g.sub.frame.bind(g.sub)
          g.sub.frame = (dt) => {
            bot.step(dt)
            orig(dt)
          }
          window.__bot = bot
        },
        N('SKILL', 0.9),
      )
      await p.skip(N('FROM', 3))
      await sharp(p, N('WANT', 1.0))
    },
    film: { seconds: N('SECS', 5), out: 640, q: 68 },
  },
})

Object.assign(scenes, {
  // The car through town: a parcel run, steered by a driver that follows the way the game shows (pushes W, A, D, Space and Shift like a person would).
  drive: {
    size: { width: 960, height: 540, scale: 1.5 },
    open: 'mode=city&play=drive',
    ready: () => window.__game?.drive?.rig,
    async setup(p) {
      await p.wait(3)
      await p.evaluate(() => __hold(true))
      await p.evaluate(
        ([gain, ahead, slide, boost]) => {
          const g = window.__game
          const d = g.drive
          const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
          const step = d.step.bind(d)
          window.__drive = { err: 0, aim: null }
          d.step = (dt, go) => {
            const r = d.rig
            const line = d.way?.line
            if (line?.length) {
              const speed = Math.hypot(r.v.x, r.v.y)
              const far = Math.max(2.4, speed * ahead)
              let k = d.way.i
              while (k < line.length - 1 && Math.hypot(line[k].x - r.p.x, line[k].y - r.p.y) < far) k++
              const err = wrap(Math.atan2(line[k].y - r.p.y, line[k].x - r.p.x) - r.h)
              window.__drive = { err, aim: [line[k].x, line[k].y], speed }
              go.x = Math.max(-1, Math.min(1, err * gain))
              go.y = Math.abs(err) > 1.4 ? 0.4 : 1
              go.hand = Math.abs(err) > slide && speed > 3
              go.boost = Math.abs(err) < boost && speed > 3
              if (window.__dbg && (window.__n = (window.__n ?? 0) + 1) % 12 === 0)
                window.__dbg.push([
                  +r.p.x.toFixed(1),
                  +r.p.y.toFixed(1),
                  +r.h.toFixed(2),
                  +err.toFixed(2),
                  +line[k].x.toFixed(1),
                  +line[k].y.toFixed(1),
                  +go.x.toFixed(2),
                  +speed.toFixed(1),
                  d.way.i,
                  line.length,
                ])
            } else {
              go.y = 1
            }
            step(dt, go)
          }
          g.parcels()
        },
        [N('GAIN', 1.8), N('AHEAD', 0.6), N('SLIDE', 0.55), N('BOOST', 0.12)],
      )
      await p.skip(N('FROM', 3))
      await sharp(p, N('WANT', 1.0))
    },
    film: { seconds: N('SECS', 5.5), out: 640, q: 68 },
  },
})

for (const name of which) {
  const sc = scenes[name]
  const t0 = Date.now()
  // A take that is not the one that was written (the skater's first seconds depend on how the page happened to load) is thrown away and tried again.
  let s
  let p
  for (let take = 1; ; take++) {
    s = await studio({ ...sc.size, ...(process.env.VW && { width: N('VW'), height: N('VH') }) })
    p = await s.open(sc.open)
    await p.waitForFunction(sc.ready, null, { timeout: 120_000 })
    await p.addStyleTag({ content: `${HIDE[name]}{display:none!important}` })
    await loaded(p)
    if ((await sc.setup(p)) !== false) break
    if (take >= 8) throw new Error(`${name}: no good take in ${take} tries`)
    console.log('  take', take, 'was not the one, again')
    await s.close()
  }
  if (sc.still) {
    await p.still(name, sc.still)
    await s.close()
    continue
  }
  console.log(
    '  sharpness',
    (
      await p.evaluate(() => {
        const c = document.querySelector('canvas')
        return c.width / c.clientWidth
      })
    ).toFixed(2),
  )
  await p.film(name, {
    ...sc.film,
    each: sc.each?.(p),
    q: N('Q', sc.film.q ?? 62),
    ...(process.env.FPS && { fps: N('FPS') }),
    ...(process.env.SPEED && { speed: N('SPEED') }),
    ...(process.env.OUTW && { out: N('OUTW') }),
  })
  console.log(name, `${((Date.now() - t0) / 1000).toFixed(0)} s`)
  await s.close()
}
