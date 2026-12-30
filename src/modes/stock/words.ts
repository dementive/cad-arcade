// What the radio says in Bar Stock, by who and when.
import type { UpKey } from './rules'
import { TOUCH } from '../../core/Touch'

/** Who is on the radio, and what they say. Lines with a slot are only said about parts that have such a thing. */
export type Who = 'Deb' | 'Ron' | 'QA' | 'Gary' | 'Sales' | '???'
export type Line = [Who, string]

/** Said in the middle of a trip, by layer: from the ordinary to the other thing. */
export const RADIO: Array<Array<Line>> = [
  [
    ['Deb', 'You are in the wax. Everybody is good in the wax.'],
    ['Deb', 'Copper pays better than aluminum. Nobody told the customer.'],
    ['Ron', 'That drill came free with a birdhouse kit. Be kind to it.'],
    ['Deb', 'There is a {name} in that billet somewhere. Please do not hit it. You cannot hurt it, but it hurts me.'],
    ['QA', 'The drawing says {x} by {y} by {z}. We are just saying.'],
    ['Deb', 'The fuel is not free. The sarcasm is.'],
    ['Ron', 'If it squeals, let it cool. If you squeal, same.'],
    ['Sales', 'I told the customer Friday. Which Friday is between me and him.'],
    ['Deb', 'We normally do this with a machine from above. This is the budget option.'],
    ['QA', '{holes} holes in that part. We found them all. We think.'],
    ['QA', 'No holes in that part at all. Very suspicious. Carry on.'],
    ['Deb', 'It is {mass} finished. The billet was rather more. You are in the rather more.'],
  ],
  [
    ['Deb', 'Aluminum. Long chips. Check your axles.'],
    ['Ron', 'You want to clear chips. I want a boat. We both have to wait.'],
    ['QA', 'Surface finish on that tunnel is 12.5. We are not angry.'],
    ['Deb', 'The bin people asked where the chips are from. I said “down”.'],
    ['Sales', 'Can we do it in stainless? Asking for a friend. The friend has a PO.'],
    ['QA', 'The thinnest wall down there is {wall} mm. Do not sneeze at it.'],
    ['QA', 'There is a {deep} hole in it. {ratio} diameters. Somebody drew that on purpose.'],
    ['Ron', 'The smallest hole is {tiny} mm. I have lost bigger things in my beard.'],
    ['Deb', 'If you see a toolbox: it is not Gary’s. Gary’s is still up here. It has been a while.'],
    ['QA', 'The plan says {ops} operations and {tools} tools. You are not in the plan.'],
    ['Deb', '{binned} percent of that billet is scrap. Technically you are cleaning.'],
    ['Ron', 'Coolant pockets down there. It has been in the dark a long time and it is not happy.'],
  ],
  [
    ['Deb', 'Brass. Mind the sparkle, it gets in the sandwiches.'],
    ['Ron', 'Brass drills itself. Nobody claps, though.'],
    ['QA', 'We measured the block. It is deeper than it is tall. We are measuring again.'],
    ['Deb', 'Somebody has been taking 10 mm sockets out of stores. For nine years.'],
    ['Sales', 'The customer wants to know why it is warm.'],
    ['Ron', 'If the metal is glowing, that is a hint.'],
    ['Deb', 'Your mother rang. I said you were in brass. She was quiet for a bit.'],
    ['QA', '{corners} inside corners with no radius. We also have dreams.'],
    ['Deb', 'We had a fellow go down that far once. Nice fellow. Good with sockets.'],
    ['Ron', 'I sharpened a drill for this in the spring. It has not been spring here for a while.'],
    ['QA', 'Is anybody else on this channel? There is a click after every message. *click*'],
    ['Deb', 'The vise is squeaking. The vise is not supposed to be able to feel this.'],
  ],
  [
    ['Deb', 'Steel. The compass in the canteen has started pointing at the canteen.'],
    ['QA', 'We have put the block on the scale. The scale says “yes”.'],
    ['Ron', 'It hums at night. B flat. The big lathe hums back.'],
    ['???', 'Warmer.'],
    ['Deb', 'You called at nine and said you were fine. It is half past eight.'],
    ['QA', 'Your depth reads fine on the DRO. The DRO is unplugged for calibration.'],
    ['Sales', 'The customer has cancelled. Then he said: keep digging. Then he was not a customer.'],
    ['Ron', 'Do not lean on the taps. They were here first.'],
    ['Deb', 'The coffee machine made two cups this morning. I only pressed once.'],
    ['QA', 'The datum has moved. It says it needs space.'],
    ['???', 'Mind the {name}. It is listening.'],
    ['Deb', 'That is the block you are in? It is not the block that is on the table.'],
  ],
  [
    ['Deb', 'Can you hear music? We can hear music. It is coming up the hole.'],
    ['QA', 'All our gauges say zero. It is very peaceful.'],
    ['???', 'You are holding it upside down.'],
    ['Ron', 'I looked down the shaft with the good torch. Something had a better torch.'],
    ['Deb', 'You sound close. Are you behind the machine?'],
    ['???', 'Bring milk.'],
    ['QA', 'We found your report. You have not written it yet. Good report.'],
    ['Sales', 'He says the price is right. I never told him a price. He knew the freight.'],
    ['Deb', 'The clock in the shop has stopped to listen.'],
    ['???', 'Nine hundred and twelve. Nine hundred and thirteen. Hold on, somebody is drilling.'],
    ['Ron', 'Titanium does not glow like that. Well. It does now.'],
    ['Deb', 'If there is a light on down there, it is not ours. Ours is out.'],
  ],
]

/** Coming into each metal for the first time. */
export const ARRIVE: Array<Line> = [
  ['Deb', 'Mind the paint.'],
  ['Deb', 'That is aluminum. Worth more, fights more. If the drill sulks, come and see Ron.'],
  ['Deb', 'Brass already? Prices go up from here. So does the temperature.'],
  ['Deb', 'You are in the steel. Nobody has brought anything up from there since… Never mind.'],
  ['Deb', 'Titanium. The drawing ends here. I do not know what you are digging in.'],
]

/** The first time one of these comes into the light, before it can hurt: a notice, a few words. */
export const HAZARDS: Record<'coolant' | 'hot' | 'rubble' | 'tap', string> = {
  coolant: 'Coolant: drilling it hurts',
  hot: 'Red-hot metal damages the hull',
  rubble: 'Cracked metal falls when undercut',
  tap: 'Broken taps: go around',
}
/** Said once, as a notice, the first time it matters. */
export const NOTES = {
  part: 'Drill the stock off the part',
  bare: 'Clear the rest of its stock',
  tough: 'Needs a better drill',
  full: 'Hold full: head home',
  find: 'Odd finds take no room',
}
/** The first minute, one action each: keys and words, shown once and gone when it is done. */
export const TIPS: Record<string, { keys: Array<string>; text: string }> = TOUCH
  ? {
      drive: { keys: [], text: 'Drag the stick sideways to drive off the pad' },
      drill: { keys: [], text: 'Hold the stick down to drill down' },
      fly: { keys: [], text: 'Hold the stick up to fly up' },
      shop: { keys: [], text: 'Tap Shop to sell and refuel' },
      home: { keys: [], text: 'Go home' },
    }
  : {
      drive: { keys: ['←', '→'], text: 'Drive off the pad' },
      drill: { keys: ['↓'], text: 'Hold to drill down' },
      fly: { keys: ['↑'], text: 'Hold to fly up' },
      shop: { keys: ['Enter'], text: 'Sell and refuel' },
      home: { keys: [], text: 'Go home' },
    }
/** Said on the radio when the box comes up. */
export const BOX: Line = ['Deb', 'A toolbox! Finders keepers. Unless it is Ron’s.']

/** One for each part that comes clean, from the top down. */
export const CLEANED: Array<Array<Line>> = [
  [
    ['Deb', 'One {name}, out of the wax. It goes on the shelf by the door.'],
    ['QA', 'The one on the shelf is its twin. This one is holding up the bar.'],
  ],
  [['Deb', 'Two. The customer only ordered one. I am not telling him.']],
  [['QA', 'Brass, and not a scratch. We looked for a scratch for an hour.']],
  [['Ron', 'Steel {name}. That one will outlive the shelf.']],
  [['Deb', 'Titanium. Nobody has a price for it. I made one up.']],
]
export const ALL_CLEAN: Array<Line> = [
  ['QA', 'Five of five. We measured them all. They are all the {name}.'],
  ['Sales', 'The customer rang. He wants six.'],
]
export const SHOP: Array<Line> = [
  ['Deb', 'Mind the paint.'],
  ['Deb', 'Wipe your tracks.'],
  ['Deb', 'You smell of way oil. Suits you.'],
  ['Deb', 'No receipts. Receipts are how they find you.'],
  ['Deb', 'Weighed it twice. Paid you for the smaller one.'],
  ['Ron', 'Give me that drill. No, slowly. Point down.'],
  ['Deb', 'Filled her up. Kicked the tyre. It has no tyres.'],
  ['QA', 'We have inspected your goods. They are goods.'],
  ['Deb', 'The kettle is on. The kettle is a coolant heater.'],
  ['Sales', 'Whatever you have, I sold it this morning.'],
  ['Deb', 'It was quiet without the drilling. I did not like it.'],
]
export const POOR: Array<Line> = [
  ['Deb', 'You brought me air. We have a compressor for that.'],
  ['Deb', 'Nothing? The view must be lovely.'],
  ['Ron', 'Empty hold. Aerodynamic, though.'],
]
export const SOLD: Record<UpKey, Array<string>> = {
  drill: [
    'Point it at the metal.',
    'Try not to resharpen it on the part.',
    'I kept the old one. It is a screwdriver now.',
  ],
  tank: ['More fuel. Same amount of sense.', 'Go further. Come back.', 'It sloshes. That is the fun part.'],
  hold: ['More room. It is heavier full, mind.', 'If it does not fit now, it is a boulder.', 'Fill it.'],
  jets: [
    'Hold on to your hat, and to the hat of the person behind you.',
    'Up is easier now. Down was always free.',
    'Do not test it under the lights.',
  ],
  armour: [
    'Now it only sounds expensive.',
    'You can hit things. That is not advice.',
    'Painted it, so you can see where you hit it.',
  ],
  lights: [
    'Now you can see what you nearly hit.',
    'Do not look into it. Do not look into it again.',
    'QA wants to know who took it.',
  ],
}
export const TOWED = {
  fuel: [
    ['Deb', 'Ran dry. Ron went down with the winch. Ron has charged for Ron.'],
    ['Deb', 'You had enough to get home. Then you had enough for one more. Then you had neither.'],
    ['Ron', 'Found you by the swearing.'],
    ['Deb', 'We left your load down there. The winch does people, not freight.'],
  ] satisfies Array<Line>,
  wreck: [
    ['Deb', 'We got the dents out. We used your dents to get them out.'],
    ['Ron', 'It is only cosmetic. The cosmetics fell off.'],
    ['Deb', 'It went down one piece. I counted eleven coming up.'],
    ['QA', 'We have closed your report. Root cause: you.'],
  ] satisfies Array<Line>,
}

/** The one at the bottom. */
export const GARY = {
  meet: [
    ['Gary', 'Oh, hello. Is it Friday?'],
    ['Deb', 'Who was that? Who is that with you?'],
    ['Gary', 'I came down for a 10 mm socket. Found it, too. Then I saw another one.'],
    ['Deb', '…Gary?'],
  ] satisfies Array<Line>,
  heavy: [
    ['Gary', 'I am not leaving without the sockets. There are a few.'],
    ['Gary', 'Those thrusters will not lift us. Come back with bigger ones. I am not in a hurry.'],
  ] satisfies Array<Line>,
  far: [
    ['Gary', 'I did the sum in my head. It takes {need} litres, loaded. You have {have}.'],
    ['Gary', 'Come down by the straightest hole you can, with a full tank. I will put the kettle on.'],
  ] satisfies Array<Line>,
  aboard: [
    ['Gary', 'Right. Sockets are in. All of them. Mind the step, she will be heavy.'],
    ['Deb', 'One tank, straight up, no sightseeing. The lights are on. All of them.'],
  ] satisfies Array<Line>,
  /** On the way up, by layer. */
  ride: [
    ['Gary', 'Is that daylight? It is brighter than I left it.'],
    ['Gary', 'Aluminum. I remember this. I dropped a glove here.'],
    ['Gary', 'Brass. I had my lunch here. For about two years.'],
    ['Gary', 'This was all wax when I came down.'],
    ['Gary', 'It is quieter with company.'],
  ] satisfies Array<Line>,
  lost: [['Gary', 'No harm done. I walked back down. Same time tomorrow?']] satisfies Array<Line>,
  home: [
    ['Deb', 'Gary.'],
    ['Gary', 'Found it.'],
    ['Deb', 'Which one?'],
    ['Gary', 'All of them.'],
    ['Ron', 'That was for the coolant pump, was it not? We put a new pump in. In 2009.'],
    ['Deb', 'It takes an 8.'],
    ['Gary', '…'],
    ['Gary', 'Has anybody seen the 8?'],
  ] satisfies Array<Line>,
}
/** After everything. */
export const AFTER: Array<Line> = [
  ['Gary', 'Dig as long as you like. I am just here for the coffee.'],
  ['Deb', 'He has sorted them. By size. They are all the same size.'],
  ['Gary', 'If you see an 8 down there, do not follow it.'],
  ['Ron', 'Gary asked what year it is. We told him Thursday.'],
  ['QA', 'We have inspected the sockets. One is a 9. Nobody tell him.'],
]

export const TITLE_LINES = [
  'Somebody has to go and get it.',
  'The part is in there somewhere. So is everything else.',
  'One tank. One more. Every time.',
  'Roughing, from the inside.',
]
