import { pick, pickFor, type Words } from '../../core/shoptalk'
import type { KindId } from './roster'

/** Everything anybody says in here. */

export const LOADING = [
  'Marking out the road',
  'Looking for the good shop with the bad roof',
  'Two shops, {faces} faces, no permits',
  'Asking {name} if it minds',
  'Moving the pallets nobody owns',
  'Counting {holes} holes to fall into',
]

/** What they shout when they go out. Heard now and then, so there are a few of each. */
export const HIRED: Record<KindId, Array<string>> = {
  apprentice: ['Where do I start?', 'I found the long weight!', 'Is this the good end?', 'Nobody told me not to!'],
  punch: ['Mind your eyes!', 'Center!', 'I never miss twice!', 'Catch!'],
  oldhand: [
    'Give it here.',
    'I have been doing this since before you.',
    'In my day we did this by hand.',
    'Move, kid.',
  ],
  handwheel: ['Clockwise is plus!', 'I feel it in the handle!', 'Mind the backlash!'],
  oilcan: ['It is not a leak!', 'Way oil, incoming!', 'Every eight hours!'],
  kneemill: ['*gears clunk*', '*way oil drips*', 'QUILL FEED ENGAGED'],
  button: ['Which button?', 'Green means go!', 'It said cycle start!', 'Is it lunch?'],
  coolant: ['Eight per cent!', 'Mind the floor!', 'Seventy bar!'],
  vmc: ['DOOR CLOSED', 'CYCLE START', 'M06 T01'],
  programmer: ['It works on my machine.', 'Two more minutes.', 'Do not touch the offsets.', 'Who edited my post?'],
  probe: ['Within a micron.', 'G31.', 'Hold still.'],
  trunnion: ['A PLUS NINETY', 'ALL SIDES IN ONE GO', 'UNWINDING C'],
  cobot: ['HELLO CO-WORKER', 'PLEASE STAND BACK', 'I AM SAFE'],
  drone: ['DELIVERY', 'SIGN HERE', 'LEFT WITH A NEIGHBOR'],
  cell: ['SHIFT 3 OF 3', 'NO OPERATORS FOUND', 'PRODUCTION NORMAL'],
}
export const DOWN = [
  'My knee!',
  'Tell Gary he can have my locker!',
  'I am on break!',
  'Not my good apron!',
  'Scrap...',
  'I want it in writing!',
  'First aid kit is empty!',
  'That was out of tolerance!',
]
export const DOWN_ROBOT = ['E-STOP', 'AXIS LOST', 'LOW BATTERY', 'PLEASE HOME ALL AXES', '404']
export const DOWN_OLD = ['Three days from retirement...', 'I told them...', 'Mind my hammer.']

/** The foreman, who only speaks when there is something to do. Said once each. */
export const HINTS: Record<string, string> = {
  hire: 'Somebody is coming. Hire an Apprentice: press 1, or the button.',
  more: 'Good. They walk and fight by themselves. Keep them coming.',
  money: 'Money comes in by itself. More of it when they lose somebody.',
  thrower: 'Throwers? Send quick cheap people. They hate company.',
  crowd: 'A crowd of them! 3 is the big hammer. That is what it is for.',
  heavy: 'Something big is coming. Throw things at it from far away: press 2.',
  hold: 'Too many to charge at? S holds the line, A brings them home, D sends them all.',
  special: 'The special is ready. Wait for a crowd, then press Space.',
  age: 'You can afford the next age! Press 5. Everything gets better, and the roof stops leaking.',
  save: 'Enough experience for the next age. Now save up for it, if they let you.',
  camera: 'Drag to look about. F brings you back to the fight.',
  door: 'They are on our doorstep! Anybody! Press 1!',
  slot: 'Spare money? Press 6 for a place on the roof, then pick a turret for it.',
  better: 'New age, new turrets. Click an old one on the roof to swap it. You get half back.',
  quit: 'This one is going badly. P, then Call it a day. You still get paid.',
}

export const LATE = [
  'Overtime. The walls are getting tired.',
  'Second shift. Nobody ordered walls this thin.',
  'It is late. Things break faster now.',
]
export const LOOKOUT = [
  ['Datum A is yours. Throwers reach further.', 'You hold the datum. Everything is measured from you now.'],
  ['They have taken Datum A.', 'Datum A is theirs. Everything is out of position.'],
] as const

export const WON = [
  'Contract signed',
  'Purchase order received',
  'First article approved',
  'Good part',
  'Passed final inspection',
]
export const LOST = ['Scrapped', 'Job cancelled', 'Out of tolerance', 'Rework', 'Non-conforming']
export const QUIT = [
  'Lights off, doors locked, everybody home by five.',
  'You left before the roof did. That is experience.',
  'Sensible. There is always another part.',
]
/** Why it was lost, from what really happened. Checked in this order. */
export const WHY: Array<[string, string]> = [
  ['idle', 'You had {money} in the bank when the roof came down. Money does not hold a door.'],
  ['ages', 'They were {gap} ahead. Save a little sooner, right after you win a scrap.'],
  ['special', 'Your special was ready and never used. It does not keep.'],
  ['mono', 'Nearly all of yours were {most}. They worked that out.'],
  ['slots', 'There was no turret on the roof. One of those holds the door while you save.'],
  ['close', 'Theirs had {left}% of a wall left. That was one more person.'],
  ['plain', 'They sent {them}. You sent {you}. That is most of it.'],
]
export const LINES: Record<'hours' | 'age' | 'walls' | 'win' | 'rung', Array<string>> = {
  hours: ['Hours on site', 'Attendance'],
  age: ['Reached {age}', 'Training: {age}'],
  walls: ['Damage to their premises', 'Demolition, at cost'],
  win: ['Contract bonus', 'Winning, which is extra'],
  rung: ['Difficult customer', 'Danger money'],
}

export const say = (lines: ReadonlyArray<string>, words: Words = {}) =>
  Object.keys(words).length ? pickFor(lines, words) : pick(lines)

/** When a third of the shop is gone the vent goes off and the insurance pays. */
export const CLAIMS = [
  [
    'The insurance paid {money}. They asked about the smoke detector.',
    '{money} from the insurance. Form 1 of 40 is in the post.',
    'That was the load-bearing toolbox. {money} from the insurance.',
  ],
  [
    'Their insurance paid. They look almost pleased.',
    'They got a check and a new wall. Keep going.',
    'They claimed for a wall that was never there.',
  ],
] as const
