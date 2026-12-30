// The inspector's mode: calls a trick, the player lands it before time runs out or loses a letter of SCRAP.

import { factsOf } from '../../core/shoptalk'
import { callable } from './orders'
import type { Park } from './park'
import type { Event } from './sim'
import { taunt, verdict } from './words'
import { FLIPS, GRABS, GRINDS, LIPS } from './tricks'

const TIME = 22
export const WORD_LOST = 'SCRAP'

interface Call {
  text: string
  how: string
  /** Every one of these must be in the same banked combo. */
  need: Array<(name: string) => boolean>
}
const named = (name: string) => (n: string) => n.replace(/^(Late |Double |Triple |Quad |Runaway )/, '') === name

/** The inspector calls a trick. Land it before the clock runs out, or collect a letter. */
export class Scrap {
  lost = 0
  passed = 0
  call!: Call
  /** What the last call said, so the next one is different. */
  private asked: string | undefined
  left = TIME
  /** Between calls. */
  rest = 1.5
  over = false
  verdict = ''
  /** What the inspector mutters after it. */
  remark = ''
  readonly park: Park
  constructor(park: Park) {
    this.park = park
    this.next()
  }
  private next() {
    const any = <T>(list: Array<T>) => list[(Math.random() * list.length) | 0]!
    const level = this.passed
    const flips = [
      ['n', 'J'],
      ['l', 'A + J'],
      ['r', 'D + J'],
      ['u', 'W + J'],
      ['d', 'S + J'],
      ['dl', 'S A + J'],
      ['ul', 'W A + J'],
    ] as const
    const grabs = [
      ['n', 'K'],
      ['l', 'A + K'],
      ['r', 'D + K'],
      ['u', 'W + K'],
      ['d', 'S + K'],
    ] as const
    const flip = (): Call => {
      const [d, how] = any(flips.slice(0, level < 3 ? 5 : 7))
      return { text: FLIPS[d].name, how, need: [named(FLIPS[d].name)] }
    }
    const grab = (): Call => {
      const [d, how] = any([...grabs])
      return { text: GRABS[d].name, how, need: [named(GRABS[d].name)] }
    }
    const grind = (): Call => ({
      text: 'any grind',
      how: 'L near an edge',
      need: [(n) => GRINDS.some((g) => g.name === n)],
    })
    const spin = (): Call => ({
      text: 'a 360 or better',
      how: 'hold A or D in the air',
      need: [(n) => /^(360|540|720|900|1080) /.test(n)],
    })
    const twice = (): Call => {
      const c = flip()
      return {
        text: `Double ${c.text}`,
        how: `${c.how}, J again`,
        need: [(n) => /^(Late )?(Double|Triple|Quad|Runaway) /.test(n) && n.endsWith(c.text)],
      }
    }
    const gap = (): Call => {
      const gaps = callable(this.park)
      if (gaps.length === 0) {
        return grind()
      }
      const g = any(gaps)
      return { text: g.name, how: 'fly over it', need: [named(g.name)] }
    }
    const stall = (): Call => ({
      text: 'a lip stall',
      how: 'slowly up to a lip, L',
      need: [(n) => Object.values(LIPS).some((l) => l.name === n)],
    })
    const big = (): Call => ({
      text: 'a 540 or better',
      how: 'hold D and E off a lip',
      need: [(n) => /^(540|720|900|1080) /.test(n)],
    })
    const both = (x: Call, y: Call): Call => ({
      text: `${x.text} + ${y.text}`,
      how: 'in one combo',
      need: [...x.need, ...y.need],
    })
    const was = this.asked
    do {
      this.call =
        level < 2
          ? any([flip, grab, grind])()
          : level < 5
            ? any([flip, grab, spin, twice, gap])()
            : level < 9
              ? any([spin, twice, stall, () => both(flip(), grind()), gap])()
              : any([
                  big,
                  () => both(twice(), grind()),
                  () => both(flip(), grab()),
                  () => both(spin(), grind()),
                  stall,
                ])()
    } while (this.call.text === was)
    this.asked = this.call.text
    this.left = Math.max(12, TIME - level * 0.6)
  }
  event(e: Event) {
    if (this.rest > 0 || this.over || e.type !== 'bank') {
      return
    }
    if (this.call.need.every((test) => e.tricks.some(test))) {
      this.passed++
      this.verdict = verdict(true)
      this.remark = taunt(true, this.lost, factsOf(this.park.part))
      this.rest = 1.8
      return 'pass'
    }
    return undefined
  }
  /** `busy` while a combo is open: the clock waits for it. */
  step(dt: number, busy: boolean) {
    if (this.over) {
      return
    }
    if (this.rest > 0) {
      this.rest -= dt
      if (this.rest <= 0) {
        this.verdict = ''
        this.next()
      }
      return
    }
    this.left -= dt
    if (this.left > 0 || busy) {
      return
    }
    this.lost++
    this.verdict = verdict(false)
    this.remark = taunt(false, this.lost, factsOf(this.park.part))
    this.rest = 2.6
    if (this.lost >= WORD_LOST.length) {
      this.over = true
    }
    return 'fail'
  }
}
