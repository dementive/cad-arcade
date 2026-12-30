// Plays Build with a real pointer. PORT=5330 node scripts/build-play.mjs <what> [part…]
//   hands   houses, paths, knobs, wheel, keys, undo, all with the pointer
//   round   a round through the display: packs clicked, places found by the rules, put down by hand (PACKS=6)
//   person  a whole round with the eyes on the screen only: looks at some places, takes the best, moves on (PACKS=15, LOOKS=12, NEXT=1 to go on to the next part)
//   keep    saved, read back, 60 undos and redos, leaving and coming back, both modes
//   bot     whole rounds without a pointer: random, careless, fair, careful (ROUNDS=1)
//   all     every part: does it start, is there room, two packs
//   fps     hundreds of houses, timed (through the fps lock)
// BROWSER=chromium for the other one; Firefox otherwise, with a home of its own. SHOTS=dir for pictures.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { base, browser as launch, parts as listParts } from './lib/page.mjs'

const [what = 'hands', ...names] = process.argv.slice(2)
const dir = process.env.SHOTS
const short = (part) => part.split('/').pop().replace(/\W+/g, '_').slice(0, 20)
if (dir) {
  mkdirSync(dir, { recursive: true })
}
const browser = await launch(process.env.BROWSER === 'chromium' ? 'chromium' : 'firefox')
const list = await listParts()
const parts =
  what === 'all' && !names.length
    ? ['', ...list]
    : (names.length ? names : ['Lego', 'Simple Cube']).map(
        (n) =>
          list.find((f) => f.toLowerCase().endsWith(`/${n.toLowerCase()}.step`)) ??
          list.find((f) => f.toLowerCase().includes(n.toLowerCase())) ??
          '',
      )
let bad = 0
const say = (ok, text) => {
  if (!ok) {
    bad++
  }
  console.log(`  ${ok ? '✓' : '✗'} ${text}`)
}

const open = async (part, size = {}) => {
  const page = await browser.newPage({
    viewport: { width: size.w ?? 1280, height: size.h ?? 800 },
    deviceScaleFactor: size.dpr ?? 1,
  })
  page.wrong = []
  // Somebody may be at work on the files: what runs, runs on.
  await page.addInitScript(() => {
    window.WebSocket = class {
      addEventListener() {}
      send() {}
      close() {}
    }
  })
  page.on('pageerror', (e) => page.wrong.push(String(e.stack ?? e).slice(0, 300)))
  page.on(
    'console',
    (m) => m.type() === 'error' && !/favicon/.test(m.text()) && page.wrong.push(m.text().slice(0, 300)),
  )
  await page.goto(`${base}/?mode=city&play=build${part ? `&part=${encodeURIComponent(part)}` : ''}`)
  await page.waitForFunction(() => window.__game && window.__city, null, { timeout: 240_000 })
  await page.waitForTimeout(600)
  return page
}
const ev = (page, body, ...a) =>
  page.evaluate(
    `(async()=>{const a=${JSON.stringify(a)};const g=window.__game,w=g.stage.world,l=g.land,T=g.town,H=g.hands;${body}})()`,
  )
const wait = (page, ms) => page.waitForTimeout(ms)
const shot = async (page, name) => {
  if (dir) {
    await page.screenshot({ path: join(dir, `${name}.png`) })
  }
}
/** A place on the ground, seen from here. */
const see = (page, x, y, z = 0) =>
  ev(page, 'const V=g.eye.at.clone();V.set(a[0],a[1],l.over(a[0],a[1])+a[2]);return H.screen(V)', x, y, z)
/** The middle of a level, dry place, with the camera over it. */
const goto = (page, need = 9, far = 24) =>
  ev(
    page,
    `let b=[0,0,-1];for(let i=0;i<9000;i++){const x=l.min.x+Math.random()*(l.max.x-l.min.x),y=l.min.y+Math.random()*(l.max.y-l.min.y);const q=Math.min(l.of(l.shore,x,y),l.of(l.brink,x,y),l.of(l.wall,x,y));if(!(l.at(x,y)>-Infinity)||q<b[2])continue;let s=0;for(let k=0;k<12;k++)s=Math.max(s,l.steep(x+Math.cos(k)*q*.6,y+Math.sin(k)*q*.6));if(s>.3)continue;b=[x,y,q];if(q>a[0])break}g.eye.set(b[0],b[1],a[1],.4,.8,true);await new Promise(r=>setTimeout(r,1100));return b`,
    need,
    far,
  )
const pull = async (page, o, a, b, { wheel = 0, steps = 8 } = {}) => {
  const [x0, y0] = await see(page, o[0] + a[0], o[1] + a[1])
  const [x1, y1] = await see(page, o[0] + b[0], o[1] + b[1])
  await page.mouse.move(x0, y0, { steps: 4 })
  await wait(page, 60)
  await page.mouse.down()
  await wait(page, 40)
  await page.mouse.move(x1, y1, { steps })
  await wait(page, 60)
  for (let i = 0; i < Math.abs(wheel); i++) {
    await page.mouse.wheel(0, wheel > 0 ? -100 : 100)
    await wait(page, 120)
  }
  await page.mouse.up()
  await wait(page, 120)
}
const count = (page) => ev(page, 'return [T.items.size,T.ways.size]')
const inHand = async (page, tool) => {
  await ev(page, 'if(g.tool!==a[0])g.pick(a[0])', tool)
  await wait(page, 60)
}

const jobs = {
  async hands(part) {
    const page = await open(part)
    await page.getByRole('button', { name: 'Free', exact: true }).click()
    await wait(page, 300)
    const o = await goto(page)
    await inHand(page, 'house')
    await pull(page, o, [-3, 1.5], [0.6, 1.7])
    const first = await ev(page, 'const i=[...T.items.values()][0];return i&&[i.l,i.h,i.id]')
    say(first && first[0] > 3, `a house is pulled out: ${first?.[0].toFixed(2)} long`)
    await pull(page, o, [1.6, 1.6], [4.2, 1.7], { wheel: 2 })
    const second = await ev(page, 'const i=[...T.items.values()][1];return i&&[i.l,i.h]')
    say(second?.[1] >= 3, `the wheel adds floors: ${second?.[1]}`)
    await inHand(page, 'path')
    await pull(page, o, [-5, -1], [5, -1.2], { steps: 16 })
    await pull(page, o, [-1.4, -1], [-1.3, 0.75], { steps: 8 })
    say((await count(page))[1] === 2, 'two paths are drawn')
    const doors = await ev(page, 'return [...T.links.values()].reduce((s,q)=>s+q.doors.length,0)')
    say(doors > 0, `doors turned to a path: ${doors}`)
    await wait(page, 700)
    await shot(page, 'hands-1')
    // Hover: knobs. Pull the one at the end.
    await inHand(page, '')
    await ev(page, 'g.tool="";g.tell()')
    const at = await ev(
      page,
      'const i=T.items.get(a[0]);const V=g.eye.at.clone();V.set(i.x,i.y,i.z+.8);return H.screen(V)',
      first[2],
    )
    await page.mouse.move(at[0], at[1], { steps: 5 })
    await wait(page, 250)
    const knob = await ev(
      page,
      'const k=H.knobs.find(k=>/^l/.test(k.id)||k.id[0]==="e")??H.knobs[0];return k&&[k.sx,k.sy,k.id,H.knobs.map(k=>k.id).join()]',
    )
    say(!!knob, `knobs show: ${knob?.[3]}`)
    if (knob) {
      await page.mouse.move(knob[0], knob[1], { steps: 4 })
      await page.mouse.down()
      await page.mouse.move(knob[0] - 50, knob[1] + 8, { steps: 6 })
      await page.mouse.up()
      await wait(page, 200)
      const i = await ev(page, 'const i=T.items.get(a[0]);return [i.l,i.d,i.h,i.turn]', first[2])
      say(JSON.stringify(i) !== JSON.stringify([first[0]]), `pulled by a knob: ${i.map((v) => v.toFixed(2))}`)
    }
    // Carried by its middle.
    const was = await ev(
      page,
      'const i=T.items.get(a[0]);const V=g.eye.at.clone();V.set(i.x,i.y,i.z+.8);return [...H.screen(V),i.x,i.y]',
      first[2],
    )
    await page.mouse.move(was[0], was[1], { steps: 3 })
    await page.mouse.down()
    await page.mouse.move(was[0] + 30, was[1] - 60, { steps: 8 })
    await page.mouse.up()
    await wait(page, 200)
    const now = await ev(page, 'const i=T.items.get(a[0]);return [i.x,i.y]', first[2])
    if (process.env.TALK) {
      console.log(o, was, now, await ev(page, 'return [g.eye.at.x,g.eye.at.y,g.eye.far,g.eye.yaw,g.eye.tilt,H.why]'))
    }
    say(
      Math.hypot(now[0] - was[3], now[1] - was[4]) > 0.4,
      `carried ${Math.hypot(now[0] - was[3], now[1] - was[4]).toFixed(1)} away`,
    )
    const n = await ev(page, 'return g.done.length')
    for (let i = 0; i < n; i++) {
      await page.keyboard.press('z')
      await wait(page, 40)
    }
    say((await count(page)).join() === '0,0', `${n} undos: nothing is left`)
    for (let i = 0; i < n; i++) {
      await page.keyboard.press('y')
      await wait(page, 40)
    }
    say((await count(page)).join() === '2,2', 'and all of it comes back')
    // The camera with the right button, the wheel and the keys, and nothing is built by it.
    const eye = await ev(page, 'return [g.eye.yaw,g.eye.far,g.eye.at.x,g.eye.at.y]')
    await page.mouse.move(640, 400)
    await page.mouse.down({ button: 'right' })
    await page.mouse.move(800, 420, { steps: 8 })
    await page.mouse.up({ button: 'right' })
    await page.mouse.wheel(0, 300)
    await page.keyboard.down('w')
    await wait(page, 400)
    await page.keyboard.up('w')
    await wait(page, 400)
    const eye2 = await ev(page, 'return [g.eye.yaw,g.eye.far,g.eye.at.x,g.eye.at.y]')
    say(
      Math.abs(eye2[0] - eye[0]) > 0.2 &&
        Math.abs(eye2[1] - eye[1]) > 0.5 &&
        Math.hypot(eye2[2] - eye[2], eye2[3] - eye[3]) > 0.5,
      'camera: turned, zoomed, moved',
    )
    say((await count(page)).join() === '2,2', 'and nothing was built by that')
    const q = await goto(page)
    await inHand(page, 'house')
    // Down, along and up again faster than a picture.
    const [fx, fy] = await see(page, q[0] - 3, q[1]),
      [gx, gy] = await see(page, q[0] + 1.2, q[1])
    await page.mouse.move(fx, fy, { steps: 3 })
    await wait(page, 150)
    const flick = await page.evaluate(
      ([x, y, u, v]) => {
        const el = document.elementFromPoint(x, y)
        el.setPointerCapture = () => {}
        const go = (type, a, b, buttons) =>
          el.dispatchEvent(
            new PointerEvent(type, {
              clientX: a,
              clientY: b,
              pointerId: 1,
              button: type === 'pointermove' ? -1 : 0,
              buttons,
              bubbles: true,
              isPrimary: true,
              pointerType: 'mouse',
            }),
          )
        go('pointerdown', x, y, 1)
        for (let k = 1; k < 5; k++) {
          go('pointermove', x + ((u - x) * k) / 4, y + ((v - y) * k) / 4, 1)
        }
        go('pointerup', u, v, 0)
        const i = [...window.__game.town.items.values()].pop()
        return i.l
      },
      [fx, fy, gx, gy],
    )
    say(flick > 3.4, `a flick faster than a picture: ${flick.toFixed(2)} long`)
    await wait(page, 600)
    await shot(page, 'hands-2')
    return page
  },
  async round(part) {
    const page = await open(part, { w: 1440, h: 900 })
    const packs = +(process.env.PACKS ?? 5)
    let miss = 0
    let put = 0
    for (let i = 0; i < 400; i++) {
      const s = await ev(
        page,
        'return [g.round.packs,!!g.round.offer,g.ended,g.tool,g.round.score,g.round.goal,T.items.size]',
      )
      if (s[2] || (s[0] >= packs && s[1])) {
        break
      }
      if (s[1]) {
        await page
          .locator('.boffer > button')
          .nth(i % 2)
          .click()
        await wait(page, 300)
        continue
      }
      const p = await ev(
        page,
        `const R=await import('/src/modes/city/play/build/rules.ts');if(!g.tool)return null;const s=R.seek(T,g.tool,160,Math.random,true,.8);if(!s)return null;if((await import('/src/modes/city/play/build/pieces.ts')).KINDS[g.tool].on==='cliff'){const q=s.i.turn-1.5708;g.eye.set(s.i.x-Math.cos(q)*1.5,s.i.y-Math.sin(q)*1.5,26,Math.atan2(Math.cos(q),-Math.sin(q)),.42,true);await new Promise(r=>setTimeout(r,900))}else if(Math.hypot(s.i.x-g.eye.at.x,s.i.y-g.eye.at.y)>9){g.eye.set(s.i.x,s.i.y,22,g.eye.yaw,.95,true);await new Promise(r=>setTimeout(r,900))}const V=g.eye.at.clone();const k=(await import('/src/modes/city/play/build/pieces.ts')).KINDS[g.tool];const c=Math.cos(s.i.turn+1.5708),n=Math.sin(s.i.turn+1.5708);if(k.on==='cliff')V.set(s.i.x+c*s.i.d*.5,s.i.y+n*s.i.d*.5,s.i.z+.4);else V.set(s.i.x,s.i.y,l.over(s.i.x,s.i.y));return V.z>-1e6?[...H.screen(V),s.v]:null`,
      )
      if (!p) {
        const next = await ev(
          page,
          'const d=g.round.deck.map(q=>q[0]);const k=d[(d.indexOf(g.tool)+1)%d.length];if(k&&k!==g.tool){g.pick(k);return k}return null',
        )
        if (!next || ++miss > 12) {
          break
        }
        continue
      }
      await page.mouse.move(p[0], p[1], { steps: 5 })
      await wait(page, 90)
      const why =
        process.env.TALK &&
        (await ev(
          page,
          'const h=H.aimed;return [g.tool,H.why||(H.ghost?"fits":"no ghost"),h?.item?.kind,H.moving,H.over,document.elementFromPoint(H.px,H.py)?.className||"canvas",a.map(Math.round).join()]',
          p[0],
          p[1],
        ))
      await page.mouse.down()
      await wait(page, 50)
      await page.mouse.up()
      await wait(page, 160)
      const n = await ev(page, 'return T.items.size')
      if (n > s[6]) {
        put++
        if (put === 7) {
          await shot(page, `round-${short(part)}-1`)
        }
      } else {
        if (why) {
          console.log('  miss:', JSON.stringify(why))
        }
        if (++miss > 25) {
          break
        }
      }
    }
    const s = await ev(
      page,
      'return {packs:g.round.packs,score:g.round.score,n:T.items.size,ended:g.ended,deck:g.round.deck.join(" ")}',
    )
    say(
      s.packs >= Math.min(packs, 3),
      `${s.packs} packs, ${s.score} points, ${s.n} buildings by hand, ${miss} misses${s.ended ? ', over' : ''}`,
    )
    await wait(page, 900)
    await shot(page, `round-${short(part)}-2`)
    return page
  },
  async person(part) {
    const page = await open(part, { w: 1440, h: 900 })
    const [packs, looks] = [+(process.env.PACKS ?? 15), +(process.env.LOOKS ?? 12)]
    const [no, by] = [{}, {}]
    let [put, lost, seen, shut, moves, dry] = [0, 0, 0, 0, 0, 0]
    /** Two fingers: many small steps. */
    const swipe = async (dx, dy) => {
      for (let i = 0; i < 12; i++) {
        await page.mouse.wheel(dx / 12, dy / 12)
        await wait(page, 12)
      }
      await wait(page, 250)
      moves++
    }
    const t0 = Date.now()
    const time = +(process.env.TIME ?? 420) * 1000
    const marks = []
    for (let i = 0; i < 900 && Date.now() - t0 < time; i++) {
      const s = await ev(
        page,
        'return {packs:g.round.packs,offer:!!g.round.offer,ended:g.ended,tool:g.tool,score:g.round.score,goal:g.round.goal,n:T.items.size,cheer:g.cheer,deck:g.round.deck}',
      )
      if (s.ended) {
        break
      }
      if (s.offer) {
        marks.push(`${s.packs}:${s.score}`)
        if (s.packs === 1 || s.packs % 5 === 0) {
          await shot(page, `person-${short(part)}-${s.packs}`)
        }
        if (s.cheer) {
          await wait(page, 1400)
          await shot(page, `person-${short(part)}-pass`)
          if (process.env.NEXT) {
            await page.getByRole('button', { name: 'Next part' }).click()
            await page.waitForTimeout(3000)
            await page.waitForFunction(() => window.__game && window.__city, null, { timeout: 240_000 })
            await wait(page, 2500)
            await shot(page, `person-${short(part)}-next`)
            say(
              !part || !decodeURIComponent(page.url()).includes(part),
              `on to ${decodeURIComponent(new URL(page.url()).searchParams.get('part') ?? '')}`,
            )
            break
          }
        }
        if (s.packs >= packs) {
          break
        }
        await page
          .locator('.boffer > button')
          .nth(i % 2)
          .click()
        await wait(page, 420)
        if (process.env.HOME1 && s.packs % 3 === 2) {
          await page.keyboard.press('c')
          await wait(page, 900)
        }
        continue
      }
      // Somewhere in the picture where nothing lies over it.
      let best = null
      for (let k = 0; k < looks; k++) {
        const [x, y] =
          k < 3 && best === null && process.env.NEAR
            ? [720, 420]
            : [140 + Math.random() * 1160, 130 + Math.random() * 540]
        await page.mouse.move(x, y, { steps: 2 })
        await wait(page, 55)
        const q = await ev(
          page,
          'if(document.elementFromPoint(a[0],a[1])!==g.stage.el)return null;return {why:H.ghost?H.why:H.aimed?.item?"house":H.aimed?"none":"sky",v:g.worth}',
          x,
          y,
        )
        if (!q || q.why === 'sky') {
          continue
        }
        seen++
        if (q.why) {
          shut++
          no[q.why] = (no[q.why] ?? 0) + 1
          const b = (by[s.tool] ??= [0, 0])
          b[0]++
          b[1]++
          continue
        }
        ;(by[s.tool] ??= [0, 0])[1]++
        if (!best || q.v > best.v) {
          best = { x, y, v: q.v }
        }
      }
      if (!best || (best.v < 3 && dry < 2)) {
        dry++
        // Nothing here: on.
        if (dry > 5) {
          await page.keyboard.press('c')
          await wait(page, 1200)
        } else if (dry % 2) {
          await swipe((Math.random() - 0.5) * 700, (Math.random() - 0.5) * 500)
        } else {
          await page.keyboard.down('e')
          await wait(page, 500)
          await page.keyboard.up('e')
          await wait(page, 200)
          moves++
        }
        if (!best && dry > 3) {
          const k = s.deck[Math.floor(Math.random() * s.deck.length)]?.[0]
          if (k && k !== s.tool) {
            await ev(page, 'g.pick(a[0])', k)
          }
        }
        if (dry > 24) {
          break
        }
        if (!best) {
          continue
        }
        continue
      }
      dry = 0
      await page.mouse.move(best.x, best.y, { steps: 5 })
      await wait(page, 120)
      await page.mouse.down()
      await wait(page, 50)
      if (s.tool === 'house' && Math.random() < 0.5) {
        await page.mouse.move(best.x + 60 * (Math.random() < 0.5 ? -1 : 1), best.y + 8, { steps: 6 })
      }
      await page.mouse.up()
      await wait(page, 260)
      if ((await count(page))[0] > s.n) {
        put++
      } else {
        lost++
        if (process.env.TALK) {
          console.log('  lost', s.tool, await ev(page, 'return [H.why,g.say,H.aimed?.item?.kind]'))
        }
      }
    }
    const s = await ev(
      page,
      'return {packs:g.round.packs,score:g.round.score,n:T.items.size,ended:g.ended,passed:g.round.passed,deck:g.round.deck.join(" "),why:g.endedWhy}',
    )
    say(
      s.packs >= Math.min(packs, 15) || s.ended || process.env.NEXT,
      `${s.packs} packs, ${s.score} points, ${s.n} buildings${s.passed ? ', passed' : ''}${s.ended ? `, over ${s.why}` : ''}, in ${Math.round((Date.now() - t0) / 1000)} s, ${moves} moves of the camera`,
    )
    say(
      !lost,
      `clicks: ${put} built, ${lost} lost; ${Math.round((100 * shut) / Math.max(1, seen))}% of ${seen} places looked at were refused: ${Object.entries(
        no,
      )
        .sort((x, y) => y[1] - x[1])
        .map(([k, v]) => `${k} ${v}`)
        .join(', ')}`,
    )
    console.log(
      '  refused by piece:',
      Object.entries(by)
        .filter(([, v]) => v[1] > 7)
        .sort((x, y) => y[1][0] / y[1][1] - x[1][0] / x[1][1])
        .slice(0, 12)
        .map(([k, v]) => `${k} ${Math.round((100 * v[0]) / v[1])}%`)
        .join(', '),
    )
    console.log('  score at each pack:', marks.join(' '))
    await wait(page, 900)
    await shot(page, `person-${short(part)}-end`)
    return page
  },
  async keep(part) {
    const page = await open(part)
    await ev(page, 'localStorage.clear()')
    await page.reload()
    await page.waitForFunction(() => window.__game && window.__city, null, { timeout: 240_000 })
    await wait(page, 500)
    await page.keyboard.press('1')
    await wait(page, 300)
    say(await ev(page, 'return g.round.packs===1&&g.round.deck.length>0'), 'key 1 takes the first pack')
    const o = await goto(page, 9, 24)
    await ev(
      page,
      `const R=await import('/src/modes/city/play/build/rules.ts');for(let i=0;i<3;i++){const s=R.seek(T,g.tool,200,Math.random,true,.8,{x:a[0],y:a[1],r:9});if(!s)break;const it={...s.i,id:T.next++};T.put(it);g.placed(it)}`,
      ...o,
    )
    const kept = await ev(page, 'g.save();return [T.items.size,g.round.score,g.round.packs]')
    await page.getByRole('button', { name: 'Free', exact: true }).click()
    await wait(page, 300)
    say((await count(page))[0] === 0, 'the other town is empty')
    await inHand(page, 'house')
    const o2 = await goto(page, 12, 34)
    // Sixty things, done and undone.
    const n = await ev(
      page,
      `const {lookFor}=await import('/src/modes/city/play/build/style.ts');let n=0;for(let i=0;i<90&&n<62;i++){const x=a[0]+(i%9-4)*3.1,y=a[1]+(Math.floor(i/9)-4)*3.1;if(!(l.at(x,y)>-Infinity))continue;const id=T.next++;if(i%7===6)T.draw({id,kind:'path',pts:[x-1,y,x+1.4,y+.3],w:.74,h:1,look:lookFor('downtown',.3),seed:.3});else T.put({id,kind:i%5===4?'well':'house',x,y,z:l.over(x,y),turn:i*.4,l:i%5===4?1.4:2.2,d:i%5===4?1.4:2,h:1+i%3,look:lookFor('downtown',(i*.37)%1),seed:(i*.31)%1});g.commit();n++}return n`,
      ...o2,
    )
    await wait(page, 1500)
    const full = JSON.stringify(await ev(page, 'return T.state()'))
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('z')
    }
    await wait(page, 300)
    const [a, b] = await count(page)
    say(a + b === n - 60, `60 undos of ${n}: ${a + b} left`)
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Shift+Meta+z')
    }
    await wait(page, 300)
    const sort = (s) => {
      const q = JSON.parse(s)
      return JSON.stringify([q.items.sort((x, y) => x.id - y.id), q.ways.sort((x, y) => x.id - y.id)])
    }
    say(sort(JSON.stringify(await ev(page, 'return T.state()'))) === sort(full), '60 redos: exactly as it was')
    await shot(page, 'keep-1')
    // Out with Escape, and in again.
    await ev(page, 'g.tool="";g.hands.chosen=null')
    await page.keyboard.press('Escape')
    await wait(page, 300)
    await page.getByText('Back to Look').click()
    await wait(page, 900)
    say(await page.evaluate(() => !document.querySelector('.build')), 'the pause panel leaves')
    await shot(page, 'keep-2')
    // The city with its streets is another one: it is planned anew.
    const again = page.getByRole('button', { name: 'Build', exact: true })
    await again.waitFor({ timeout: 240_000 })
    await wait(page, 1200)
    await again.click()
    await page.waitForFunction(() => window.__game?.town, null, { timeout: 240_000 })
    await wait(page, 1500)
    say((await count(page)).reduce((x, y) => x + y) === n, 'and back in: all there')
    await page.reload()
    await page.waitForFunction(() => window.__game && window.__city, null, { timeout: 240_000 })
    await wait(page, 1500)
    say(
      (await count(page)).reduce((x, y) => x + y) === n && !(await ev(page, 'return g.scored')),
      'read back after a reload, in the same mode',
    )
    await page.getByRole('button', { name: 'Round', exact: true }).click()
    await wait(page, 700)
    say(
      JSON.stringify(await ev(page, 'return [T.items.size,g.round.score,g.round.packs]')) === JSON.stringify(kept),
      `the round as well, half done: ${kept}`,
    )
    return page
  },
  async bot(part) {
    const page = await open(part, { w: 700, h: 460 })
    const rounds = +(process.env.ROUNDS ?? 1)
    for (const [name, tries, packs] of [
      ['random', 1, 60],
      ['careless', 6, 60],
      ['fair', 40, 60],
      ['careful', 260, 60],
    ]) {
      const all = []
      for (let r = 0; r < rounds; r++) {
        all.push(
          await ev(
            page,
            `const R=await import('/src/modes/city/play/build/rules.ts');const [tries,most,seed]=a;let q=seed;const roll=()=>(q=(q*16807)%2147483647)/2147483647;
        const fits=R.fitting(l);for(const id of [...T.items.keys()])T.remove(id);let r=R.fresh(seed);let last=[];let sum=0,n=0;const t0=performance.now();
        while(r.packs<most){if(r.score>=r.goal||!r.packs){const [o,d]=R.offerTwo(r,fits,last);r={...r,offer:o,dice:d};const id=o[Math.floor(roll()*o.length)];last=[id];r=R.deal(r,id);continue}
          const deck=r.deck.filter(d=>d[1]>0);if(!deck.length)break;let put=null;const order=[...deck].sort(()=>roll()-.5);
          for(const [k] of order){const s=R.seek(T,k,tries===1?30:tries,roll,tries>1,.8);if(s){put=s;break}}
          if(!put)break;const it={...put.i,id:T.next++};T.items.size;T.put(it,true);n++;r={...r,score:Math.max(0,r.score+put.v),deck:r.deck.map(d=>d[0]===it.kind?[d[0],d[1]-1]:d).filter(d=>d[1]>0)};if(n%25===0)await new Promise(r=>setTimeout(r,0))}
        const out={packs:r.packs,score:r.score,n,s:Math.round((performance.now()-t0)/1000)};for(const id of [...T.items.keys()])T.remove(id);return out`,
            tries,
            packs,
            1234 + r * 77,
          ),
        )
      }
      console.log(`  ${name.padEnd(9)} ${all.map((x) => `${x.packs} packs ${x.score} pts ${x.n} pcs`).join(' | ')}`)
    }
    return page
  },
  async all(part) {
    const page = await open(part, { w: 1000, h: 640 })
    const r = await ev(
      page,
      `const R=await import('/src/modes/city/play/build/rules.ts');const fits=R.fitting(l).length;const out=[];let bad=0,n=0;const t0=performance.now();for(let p=0;p<2;p++){if(!g.round.offer)break;g.choose(g.round.offer[p%2]);let guard=0;while(g.round.deck.length&&guard++<40&&!g.ended){const k=g.round.deck[0][0];const s=R.seek(T,k,160,Math.random,true,.8)??R.seek(T,k,2500,Math.random,false,.8);if(!s){bad++;out.push(k);g.round={...g.round,deck:g.round.deck.slice(1)};continue}const it={...s.i,id:T.next++};T.put(it);n++;g.placed(it);await new Promise(r=>setTimeout(r,16))}if(!g.round.offer){g.round={...g.round,score:g.round.goal};g.next2()}}
      await new Promise(r=>setTimeout(r,1500));return {fits,n,bad,out:out.join(),packs:g.round.packs,why:g.endedWhy,ms:Math.round(performance.now()-t0),lens:[l.min.x,l.max.x].map(Math.round)}`,
    )
    say(
      r.packs >= 2 && !r.bad,
      `${r.fits} packs fit here, ${r.n} put down${r.bad ? `, no place for ${r.out}` : ''}${r.why ? `, ${r.why}` : ''}`,
    )
    if (dir) {
      await ev(page, 'g.home();g.bare=false;g.tell()')
      await wait(page, 1600)
      await shot(page, `all-${short(part)}`)
    }
    return page
  },
  async fps(part) {
    const n = +(process.env.N ?? 300)
    const page = await open(part, { w: 1440, h: 900, dpr: 2 })
    await page.getByRole('button', { name: 'Free', exact: true }).click()
    await wait(page, 300)
    // The part with nothing on it, to know what the machine has to give at the moment.
    const empty = await ev(
      page,
      `const s=g.start();g.eye.set(s.x,s.y,26,.4,.6,true);await new Promise(r=>setTimeout(r,2500));const t=[];let last=0;await new Promise(done=>{const f=n=>{if(last)t.push(n-last);last=n;g.eye.turn(.006,0);t.length<150?requestAnimationFrame(f):done()};requestAnimationFrame(f)});t.sort((x,y)=>x-y);return [t[75],t[142],t[149]]`,
    )
    console.log(
      `  nothing built yet: ${Math.round(1000 / empty[0])} fps in the middle, 95% under ${empty[1].toFixed(0)} ms, worst ${empty[2].toFixed(0)} ms`,
    )
    const made = await ev(
      page,
      `const {lookFor}=await import('/src/modes/city/play/build/style.ts');const {settle}=await import('/src/modes/city/play/build/place.ts');const {KINDS}=await import('/src/modes/city/play/build/pieces.ts');
      // Streets of houses, out from the middle.
      const s=g.start();const kinds=['house','house','house','house','manor','inn','bakery','well','garden','market','chapel','smithy','oak'];let k=0;const t0=performance.now();
      for(let ring=0;ring<60&&k<a[0];ring++)for(let q=0;q<Math.max(1,ring*6)&&k<a[0];q++){const an=q/Math.max(1,ring*6)*6.283,x=s.x+Math.cos(an)*ring*3.7,y=s.y+Math.sin(an)*ring*3.7;if(!(l.at(x,y)>-Infinity))continue;const kind=kinds[(k*7+ring)%kinds.length],K=KINDS[kind];const i={id:T.next++,kind,x,y,z:0,turn:an+1.57,l:kind==='house'?2+(k%4)*.5:K.l[0],d:kind==='house'?2:K.d[0],h:kind==='house'?1+(k%3):K.h[0],look:lookFor(l.biome(x,y),(k*.377)%1),seed:(k*.619)%1};const e=settle(T,i,true);if(!e.ok)continue;i.z=e.z;T.put(i);k++}
      for(let ring=2;ring<14;ring+=2){const pts=[];for(let q=0;q<=40;q++){const an=q/40*6.283;pts.push(s.x+Math.cos(an)*(ring*3.7+1.85),s.y+Math.sin(an)*(ring*3.7+1.85))}T.draw({id:T.next++,kind:'path',pts,w:.8,h:1,look:lookFor('downtown',.3),seed:.3})}
      g.commit();while(T.waiting)await new Promise(r=>setTimeout(r,30));return [k,Math.round(performance.now()-t0)]`,
      n,
    )
    console.log(`  ${made[0]} buildings made in ${(made[1] / 1000).toFixed(1)} s`)
    await wait(page, 9000)
    const time = (label, far, tilt, move) =>
      ev(
        page,
        `g.home();g.eye.set(g.eye.to?.x??g.eye.at.x,g.eye.to?.y??g.eye.at.y,a[0],.4,a[1],true);await new Promise(r=>setTimeout(r,1400));const t=[];let last=0;await new Promise(done=>{const f=(n)=>{if(last)t.push(n-last);last=n;if(a[2])g.eye.turn(.006,0);t.length<200?requestAnimationFrame(f):done()};requestAnimationFrame(f)});t.sort((x,y)=>x-y);const i=w.gl?.info;return [t[100],t[190],t[199]]`,
        far,
        tilt,
        move,
      ).then((r) => {
        say(
          r[0] < 17.5 && r[2] < 60,
          `${label}: ${(1000 / r[0]).toFixed(0)} fps in the middle, 95% under ${r[1].toFixed(0)} ms, worst ${r[2].toFixed(0)} ms`,
        )
      })
    await time('from above', 70, 0.75, true)
    await time('over the roofs', 26, 0.6, true)
    await time('in the street', 8, 0.4, true)
    // What takes long, by name.
    await ev(
      page,
      `window.__slow={};window.__sum={};const wrap=(o,k,n)=>{const f=o[k];if(typeof f!=='function')return;o[k]=function(...q){const t=performance.now();const r=f.apply(this,q);const d=performance.now()-t;if(d>(__slow[n]??3))__slow[n]=Math.round(d);const e=__sum[n]??(__sum[n]=[0,0]);e[0]+=d;e[1]++;if(d>4)(window.__now??=[]).push(n+Math.round(d));return r}};for(const [o,l,n] of [[T,['make','pack','lift','frame'],'town.'],[H,['frame','haunt','sight','move'],'hands.'],[g.life,['look','frame'],'life.'],[g.icons,['take'],'icons.'],[g,['weigh','commit','save','frame'],'game.'],[w,['update'],'world.'],[w.shades,['update','render'],'shades.']])for(const k of l)wrap(o,k,n+k)`,
    )
    // And while one builds in the middle of it.
    await ev(
      page,
      `g.home();window.__t=[];window.__odd=[];let last=0;const f=n=>{if(last)__t.push(n-last);if(last&&n-last>60&&__odd.length<14)__odd.push(\`\${__t.length}:\${Math.round(n-last)} \${(window.__now??[]).join()} \${g.stage.gl.info.programs.length}\`);window.__now=[];last=n;if(!window.__stop)requestAnimationFrame(f)};requestAnimationFrame(f)`,
    )
    await inHand(page, 'house')
    await page.mouse.move(500, 450)
    await wait(page, 500)
    await ev(page, '__t.length=0;for(const k in __sum)delete __sum[k]')
    await page.mouse.move(1000, 420, { steps: 60 })
    await page.mouse.move(620, 640, { steps: 60 })
    const t = await ev(
      page,
      'window.__stop=1;const t=__t.sort((x,y)=>x-y);return [t[t.length>>1],t[Math.floor(t.length*.95)],t[t.length-1],t.length]',
    )
    say(
      t[2] < 70,
      `with a house in hand: middle ${t[0].toFixed(0)} ms, 95% under ${t[1].toFixed(0)}, worst ${t[2].toFixed(0)} ms`,
    )
    console.log(
      '  on average:',
      JSON.stringify(
        await ev(
          page,
          'return Object.fromEntries(Object.entries(__sum).map(([k,[a,b]])=>[k,+(a/b).toFixed(1)]).filter(e=>e[1]>=.3))',
        ),
      ),
    )
    // Ten houses put down in it, one after another.
    await ev(
      page,
      `window.__halt=0;window.__q=[];let last=0;const f=n=>{if(last)__q.push(n-last);if(last&&n-last>60&&__odd.length<14)__odd.push(\`q\${__q.length}:\${Math.round(n-last)} \${(window.__now??[]).join()} \${g.stage.gl.info.programs.length}\`);window.__now=[];last=n;if(!window.__halt)requestAnimationFrame(f)};requestAnimationFrame(f)`,
    )
    const n0 = (await count(page))[0]
    for (let i = 0; i < 24; i++) {
      await page.mouse.move(260 + (i % 6) * 180, 220 + Math.floor(i / 6) * 120, { steps: 5 })
      await page.mouse.down()
      await page.mouse.move(300 + (i % 6) * 180, 224 + Math.floor(i / 6) * 120, { steps: 5 })
      await page.mouse.up()
      await wait(page, 60)
    }
    await wait(page, 2500)
    const q = await ev(
      page,
      'window.__halt=1;const t=__q.sort((x,y)=>x-y);return [t[t.length>>1],t[Math.floor(t.length*.95)],t[t.length-1],T.items.size]',
    )
    say(
      q[2] < 70,
      `${q[3] - n0} houses put down between them: middle ${q[0].toFixed(0)} ms, 95% under ${q[1].toFixed(0)}, worst ${q[2].toFixed(0)} ms`,
    )
    console.log('  slow frames:', (await ev(page, 'return __odd')).join(' | '))
    console.log('  longest:', JSON.stringify(await ev(page, 'return __slow')))
    await shot(page, 'fps')
    return page
  },
}
for (const part of parts) {
  console.log(part || 'lego')
  try {
    const page = await jobs[what](part)
    say(!page.wrong.length, page.wrong.length ? `errors: ${page.wrong.length}, first: ${page.wrong[0]}` : 'no errors')
    await page.close()
  } catch (e) {
    say(false, String(e).slice(0, 400))
    for (const p of browser.contexts().flatMap((c) => c.pages())) {
      if (p.wrong?.length) {
        console.log('   ', p.wrong[0])
      }
      await shot(p, 'failed').catch(() => {})
      await p.close().catch(() => {})
    }
  }
}
await browser.close()
console.log(bad ? `${bad} wrong` : 'all good')
process.exit(bad ? 1 : 0)
