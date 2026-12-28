// What the rivals say, the level names and the end-of-round summaries.
import { factsOf, type Words, pickFor, fits, fill } from '../../core/shoptalk'
import type { Part } from '../../core/part'
import { count } from './labels'
import type { Side } from './sides'

type Who = Side['style']
type Rival = Exclude<Who, 'you'>

export const LEVEL_NAMES = [
  { name: 'First article', note: 'They take their time' },
  { name: 'Production', note: 'They mean it' },
  { name: 'Rush order', note: 'They have had coffee' },
]
export const CROWD_NAMES = ['Job shop', 'Full shop', 'Trade show']

/**
 * What a rival says when: it comes for you (`hit`), takes a lot of yours (`took`), gets nowhere (`held`), loses to you (`lose`),
 * loses a whole feature to you (`broken`), is far ahead (`lead`), or lives next door and has nothing to do (`idle`).
 * {place} is a real feature of this part. What they say on the way out is in `sides.ts`.
 */
export type When = 'hit' | 'took' | 'held' | 'lose' | 'broken' | 'lead' | 'idle'
const LINES: Record<Rival, Record<When, Array<string>>> = {
  sales: {
    hit: [
      'We already promised {place} to a customer.',
      'Quick question about {place}.',
      'The customer loves {place}. It was in the picture.',
      'Just circling back to {place}.',
    ],
    took: [
      'Sold. Delivery was yesterday.',
      '{place}: closed won.',
      'We told them it was included.',
      'We quoted {faces} faces. Now we need {faces} faces.',
    ],
    held: ['We will take that as a maybe.', 'So there is some interest.', 'We will follow up Friday.'],
    lose: [
      'That was only a verbal order.',
      'Nobody was watching {place}? Nobody told us.',
      'We can still put it in the brochure.',
      'It was more of a soft commitment.',
    ],
    broken: ['We never said all of {place}.', 'The offer for {place} was valid for thirty days.'],
    lead: ['Record quarter. Please do not look at the margins.', 'At this rate somebody has to make it.'],
    idle: [
      'Could it also be blue?',
      'We told them {x} by {y}. Is that right?',
      'They want it in titanium. Same price.',
      'Can it lose {mass}?',
    ],
  },
  quality: {
    hit: ['Please hold {place} still.', 'We have a finding about {place}.', '{place} is due for calibration.'],
    took: ['{place} has been quarantined.', '{place} is now in the cage. You need a form.', 'Measured {place}. Ours.'],
    held: ['Result inconclusive. We will repeat it.', 'You were within tolerance. This time.'],
    lose: [
      'You did not sign for that.',
      'That is a nonconformance.',
      '{place} had not been released.',
      'We will need a corrective action for {place}.',
    ],
    broken: ['{place} is no longer in control.', 'Who moved {place}?'],
    lead: ['You have all been put on hold.', 'Nothing leaves this part without a stamp.'],
    idle: [
      'Letting the part reach 20 degrees.',
      'Still measuring. {faces} faces.',
      'Is this the current revision?',
      'We need the certificate for {place}.',
      'A {wall} wall. We looked at it and it moved.',
    ],
  },
  night: {
    hit: ['You were not using {place} after six.', 'Day shift left {place} unlocked.', 'We found {place} like this.'],
    took: ['It was like that when we got here.', '{place} is finished. Do not check it.', 'We left a note on {place}.'],
    held: ['Somebody left a light on.', 'You are here late.'],
    lose: [
      'We will say nothing in the handover.',
      'Fine. We had already lost the key.',
      '{place} was making a noise anyway.',
    ],
    broken: ['{place} was fine at 6 am.', 'Ask day shift about {place}.'],
    lead: ['Go home. We have got this.', 'You should see the other side.'],
    idle: [
      'We changed an offset. You will find it.',
      'Who has the 10 mm?',
      'It only alarms when somebody is watching.',
      'We ran it at 150 percent. It was fine.',
    ],
  },
  purchasing: {
    hit: ['{place} was the lowest of three.', 'We found {place} at a discount.', '{place}: we had it down as cheaper.'],
    took: ['{place}, twelve percent under budget.', 'We saved a lot on {place}.', '{place} came with free shipping.'],
    held: ['The price went up. We noticed.', 'We will get another quote.'],
    lose: [
      'We had a contract for {place}.',
      'It was on special offer for a reason.',
      'There was a minimum order quantity.',
    ],
    broken: ['{place} was cheaper in pieces.', 'We are changing supplier for {place}.'],
    lead: ['Everything here was cheap.', 'Nobody ever got fired for the lowest bid.'],
    idle: [
      'Would {holes} holes be cheaper as 1?',
      'We found the same part for less. It is a drawing.',
      'Can we do {mass} with less?',
      'We bought inserts. They fit something.',
    ],
  },
  gary: {
    hit: ['Is this the bathroom?', 'I was told to stand on {place}.', 'Sorry. Leaning on the button.'],
    took: ['Oh. Is {place} mine now?', 'I pressed the green one.', 'I have never been to {place} before.'],
    held: ['That went better in my head.', 'Nobody saw that.'],
    lose: ['I was going to clean it.', 'My sandwich was on {place}.', 'You can have it. It hums.'],
    broken: ['I put {place} down somewhere.', '{place} came off in my hand.'],
    lead: ['Am I winning? At what?', 'Is somebody writing this down?'],
    idle: [
      'Which way up does it go?',
      'What does this button do?',
      'I counted {faces} faces. Then I lost count.',
      'It says {long} mm. My tape stops at 10 feet.',
      'I have the 10 mm.',
    ],
  },
}

/** Something that is true of this part and of what just happened. Empty when nothing is. */
export const lineOf = (who: Rival, when: When, part: Part, more: Record<string, string | undefined>): string => {
  const said = pickFor(LINES[who][when], { ...factsOf(part), ...more } as Words)
  return said.charAt(0).toUpperCase() + said.slice(1)
}

export const PAUSED = [
  'Quality has put you on hold.',
  'Waiting for a signature.',
  'Gary leaned on the feed hold.',
  'M00.',
  'Optional stop. It was not optional.',
  'Somebody went to ask the engineer.',
]

/** The verdict, in the words of an inspection report. */
export const VERDICT = {
  won: { stamp: 'Accepted', title: 'Press fit' },
  lost: { stamp: 'Rejected', title: 'Clearance fit' },
}
const WON = [
  'It went in dry and it is not coming out.',
  'All departments agree. They had to.',
  'One owner. No tolerance stack left.',
  'Everybody else has been moved to a meeting.',
  'Released to production. Nobody remembers what it is for.',
  'The part is {size}, and all of it that matters is yours.',
]
const LOST: Record<Rival, Array<string>> = {
  sales: [
    'It has been sold twice. Neither one is you.',
    'Sales owns the part. Delivery is on Monday. Which Monday was not said.',
  ],
  quality: [
    'The part is in quarantine. So are you.',
    'Quality has the part. It will be released after a review of the review.',
  ],
  night: ['In the morning it was simply theirs.', 'Night Shift has the part. The door was locked.'],
  purchasing: [
    'Bought for less than the coffee you were drinking.',
    'Purchasing has the part, and has already asked for a cheaper one.',
  ],
  gary: [
    'Gary has the part. Gary would like to know what happens now.',
    'Nobody planned this. Least of all the winner.',
  ],
}
export const summaryOf = (winner: Who, part: Part) => pickFor(winner === 'you' ? WON : LOST[winner], factsOf(part))

export interface Score {
  best: number
  need: number
  place: number
  sides: number
  beat: number
  lost: number
  taken: number
  fell: number
  time: number
  wins: boolean
}
/** Characteristic, what the drawing says, what was measured, remark. */
export const rowsOf = (s: Score, part: Part): Array<[string, string, string, string]> => {
  const clock = `${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, '0')}`
  const pc = Math.round(s.best * 100)
  const facts = factsOf(part)
  const rows: Array<[string, string, string, string]> = [
    [
      'Surface, at most',
      `${Math.round(s.need * 100)}% min`,
      `${pc}%`,
      s.wins ? 'Pass' : pc > 30 ? 'Use as is?' : pc > 8 ? 'Undersize' : 'Burr',
    ],
    [
      'Finished',
      `1 of ${s.sides}`,
      `${s.place} of ${s.sides}`,
      s.place === 1 ? 'As drawn' : s.place < 4 ? 'Close enough' : s.place < s.sides / 2 ? 'Rework' : 'Scrap',
    ],
    [
      'Companies closed',
      'All',
      String(s.beat),
      s.beat > 8 ? 'See Legal' : s.beat > 2 ? 'Restructured' : s.beat ? 'Regrettable' : 'Good neighbor',
    ],
    [
      'Places won / lost',
      'Many / 0',
      `${s.taken} / ${s.fell}`,
      s.fell > s.taken * 0.7 ? 'Loose fit' : s.fell < 4 ? 'No play at all' : 'Some play',
    ],
    ['People used up', '0', count(s.lost), s.lost > 4000 ? 'See HR' : s.lost > 1200 ? 'Normal wear' : 'Hardly any'],
    ['Cycle time', '6:00', clock, s.time < 270 ? 'Who approved this feed?' : s.time < 420 ? 'As quoted' : 'Over quote'],
  ]
  const extra = ['{holes}', '{pocket}', '{solid}'].find((l) => fits(l, facts))
  if (extra === '{holes}') rows.push(['Holes', fill('{holes}', facts), 'Not counted', 'Assumed fine'])
  if (extra === '{pocket}') rows.push(['Pocket depth', fill('{pocket}', facts), 'Too dark to read', 'Assumed fine'])
  if (extra === '{solid}') rows.push(['Holes', 'None', 'None', 'Best feature of the part'])
  return rows
}
