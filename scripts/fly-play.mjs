// Bots that play the flying games by the stick, faster than the clock, and say how it went.
//   PORT=5330 node scripts/fly-play.mjs paper "Lego,Simple Cube" [throws]      node scripts/fly-play.mjs pirates "Lego" [jobs]      add BROWSER=firefox
import { BUILT_IN, browser, open, partOf, parts } from './lib/page.mjs'
const [game = 'paper', which = 'Lego', most = '40'] = process.argv.slice(2)
const b = await browser(process.env.BROWSER ?? 'chromium')
const list = which === 'all' ? [...BUILT_IN, ...(await parts())] : which.split(',')
for (const name of list) {
  let page
  try {
    page = await open(b, name.includes('/') ? name : await partOf(name), {
      play: 'fly',
      more: `&fly=${game}`,
      width: 960,
      height: 600,
    })
    await page.evaluate(async (game) => {
      const g = window.__game
      const t = Date.now()
      g.air.drawAll()
      while (game === 'paper' ? g.sub.state === 'load' || !g.sub.setupDone : !g.sub.ready) {
        if (Date.now() - t > 90000) {
          throw new Error('never ready')
        }
        await new Promise((r) => setTimeout(r, 50))
      }
    }, game)
    if (game === 'paper' && process.env.HAVE) {
      await page.evaluate((n) => {
        const s = window.__game.sub
        for (let i = 0; i < n && i < s.lost.length; i++) {
          if (!s.lost[i].got) {
            s.found(i)
          }
        }
      }, +process.env.HAVE)
    }
    const r = await page.evaluate(
      async ([game, most, skill, secs]) => {
        const g = window.__game
        const bots = await import('/src/modes/city/play/fly/bot.ts')
        const bot = game === 'paper' ? new bots.PaperBot(g.sub, skill) : new bots.PirateBot(g.sub, skill)
        window.__bot = bot
        const cam = { n: 0, hidden: 0, wall: 0, out: 0, longest: 0 }
        let run = 0
        const until = Date.now() + secs * 1000
        const over = () =>
          game === 'paper' ? bot.log.length >= most || (g.sub.kept.done && bot.log.length > 0) : bot.over(most)
        while (Date.now() < until && !over()) {
          for (let k = 0; k < 90; k++) {
            bot.step(1 / 60)
            g.sub.frame(1 / 60)
            // Is the plane in the picture, and the camera out of the walls?
            if (
              k % 6 === 0 &&
              (game === 'paper' ? g.sub.state === 'fly' : !g.sub.hang && !g.sub.seat && g.sub.down <= 0)
            ) {
              const c = g.stage.camera
              const b = game === 'paper' ? g.sub.plane : g.sub.me.body
              cam.n++
              if (!g.air.solid.sees(c.position, b.p, 0.05)) {
                cam.hidden++
                run++
                cam.longest = Math.max(cam.longest, run / 10)
              } else {
                run = 0
              }
              if (!g.air.solid.free(c.position, 0.12)) {
                cam.wall++
              }
              const v = b.p.clone().project(c)
              if (Math.abs(v.x) > 0.9 || Math.abs(v.y) > 0.9 || v.z > 1) {
                cam.out++
              }
            }
          }
          await new Promise((r) => setTimeout(r, 0))
        }
        const s = g.sub
        return {
          cam: `camera: plane hidden ${((100 * cam.hidden) / cam.n).toFixed(2)} % (longest ${cam.longest} s), in a wall ${((100 * cam.wall) / cam.n).toFixed(2)} %, out of the picture ${((100 * cam.out) / cam.n).toFixed(2)} %`,
          log: bot.log,
          buys: bot.buys,
          secs: bot.secs,
          more:
            game === 'paper'
              ? {
                  lost: s.lost.length,
                  lifts: s.lifts.length,
                  targets: s.targets.length,
                  nuts: s.nuts.length,
                  gaps: g.air.chart.gaps.length,
                  done: s.kept.done,
                  left: s.lost
                    .filter((l) => !l.got)
                    .map((l) => `${l.feature?.kind ?? 'x'}@${l.at.toArray().map(Math.round)}`),
                }
              : bot.more(),
        }
      },
      [game, +most, +(process.env.SKILL ?? 0.8), +(process.env.SECS ?? 70)],
    )
    console.log(`${name.split('/').pop()} | ${JSON.stringify(r.more).slice(0, 330)}`)
    console.log('   ', r.cam)
    if (game === 'paper') {
      const l = r.log
      const sum = (k) => l.reduce((a, x) => a + x[k], 0)
      if (l.length) {
        console.log(
          `   ${l.length} throws in ${Math.round(r.secs / 60)} min, ${(r.secs / l.length).toFixed(0)} s each | far ${Math.round(sum('far') / l.length)} | sheets ${l.at(-1).sheets} | earned ${sum('total')} | gaps ${(sum('gaps') / l.length).toFixed(1)} nuts ${(sum('nuts') / l.length).toFixed(0)} orders ${l.at(-1).orders}`,
        )
      }
      console.log('    buys', r.buys.join(' | '))
      if (process.env.LOG) {
        for (const x of l.slice(0, +process.env.LOG)) {
          console.log(
            '     ',
            x.throws,
            `${x.secs}s t${x.time} far ${x.far} $${x.total} pay ${x.pay} bonus ${x.bonus} x${x.mult} gaps ${x.gaps} nuts ${x.nuts} lifts ${x.lifts} ${x.land} sheets ${x.sheets}`,
          )
        }
      }
    } else {
      for (const x of r.log) {
        console.log('     ', x)
      }
    }
  } catch (e) {
    console.log(name, 'FAILED', e.message.split('\n')[0].slice(0, 200))
  }
  if (page?.errors.size) {
    console.log('   errors:', [...page.errors.keys()].slice(0, 3).join(' | ').slice(0, 300))
  }
  await Promise.race([page?.context().close(), new Promise((r) => setTimeout(r, 6000))])
}
// A browser that does not want to go is not waited for.
await Promise.race([b.close(), new Promise((r) => setTimeout(r, 6000))])
process.exit(0)
