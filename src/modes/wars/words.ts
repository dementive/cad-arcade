import { TOUCH } from '../../core/Touch'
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

/** What the foreman says, one action each. Shown once it is needed, gone when it is done. */
const KEYED: Record<string, string> = {
  hire: 'Hire an Apprentice: press 1.',
  door: 'They are at the door. Hire anybody: press 1.',
  thrower: 'Throwers hate company. Hire quick ones: press 1.',
  crowd: 'A crowd. Hire the big hammer: press 3.',
  heavy: 'Something big is coming. Hire a thrower: press 2.',
  hold: 'A pulls back, S holds the line, D attacks.',
  special: 'Special is ready. Press Space on a crowd.',
  age: 'You can afford the next age. Press 5.',
  slot: 'Spare money? Press 6 for a turret.',
  better: 'New age, new turrets. Click an old one to swap it.',
  quit: 'Going badly? Pause with P, then call it a day.',
  camera: 'Drag to look about. F brings you back.',
}
const TAPPED: typeof KEYED = {
  hire: 'Hire an Apprentice: tap the first card.',
  door: 'They are at the door. Hire anybody: tap a card.',
  thrower: 'Throwers hate company. Hire quick ones: tap the second card.',
  crowd: 'A crowd. Hire the big hammer: tap the third card.',
  heavy: 'Something big is coming. Hire a thrower: tap the second card.',
  hold: 'Fall back, hold or attack: tap the orders on the left.',
  special: 'Special is ready. Tap it on a crowd.',
  age: 'You can afford the next age. Tap the arrow.',
  slot: 'Spare money? Tap a turret slot.',
  better: 'New age, new turrets. Tap an old one to swap it.',
  quit: 'Going badly? Pause, then call it a day.',
  camera: 'Drag to look about. The target button brings you back.',
}
export const HINTS = TOUCH ? TAPPED : KEYED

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
export const say = (lines: ReadonlyArray<string>, words: Words = {}) =>
  Object.keys(words).length !== 0 ? pickFor(lines, words) : pick(lines)
