// All the lines the game says: bail and trick call-outs, goal text and the shop's remarks, picked from the part's own facts.

import { must } from '../../core/must'
import { pick, pickFor, type Talk, trueOf, truths } from '../../core/shoptalk'
import type { Part } from '../../core/part'
import type { ShopFeature } from '../../core/shop'
import { cardOf, comma, isHole, isPocket, isUndercut, nameOf, say } from '../../core/shopfacts'
import type { Orders, Stop } from './orders'
import type { Tally } from './sim'

/** The simulator says what happened; the shop says what it was. */
const BAILS: Record<string, Array<string>> = {
  'Lost the balance': [
    'Lost the balance',
    'Past the stability lobe',
    'Too much stickout',
    'Workpiece lifted',
    'Not clamped',
    'Balance grade: G none',
    'Centre of mass: elsewhere',
    'Held by {unheld}',
    '{whipd} diameters of stickout',
  ],
  'Crashed the spindle': [
    'Crashed the spindle',
    'Rapid into the vise',
    'G0, should be G1',
    'Forgot the tool length offset',
    'G54 was from the last job',
    'Straight through the clearance plane',
    'It fitted in simulation',
    'Fixture? What fixture',
    'Into the {pocket} mm pocket, head first',
    '{rpm} rpm, then none',
    'Missed the {gap} mm gap',
    'Op {lastop}, regrettably',
  ],
  'Landed on the edge': [
    'Landed on the edge',
    'Edge finder: found it',
    'Broke a sharp edge. With a shin',
    'Knee to datum B',
    'Found one of the {sharps} sharp corners',
    'Not one of the {chamfers} chamfers',
  ],
  'Under-rotated': [
    'Under-rotated',
    'B axis still clamped',
    'Indexed to 340',
    'Off by one tooth',
    'Rotary said “close enough”',
    'Post does not support that',
    'Needs {setups} setups. Tried it in one',
    'Turned over at op {flipat}. Nearly',
  ],
  'Bad runout': [
    'Bad runout',
    'Exceeded runout',
    'Chip in the taper',
    'Wrong collet',
    'TIR: all of it',
    'Holder was dropped once',
    '{reachd} diameters of wobble',
    '{sidestep} mm, said the plan',
  ],
  'Fell off the coping': [
    'Fell off the coping',
    'Insufficient work holding',
    'Lost vacuum',
    'Double-sided tape gave up',
    'Two jaws, one opinion',
    'Work holding: {unheld}',
  ],
  Chatter: [
    'Chatter',
    'You can hear it from the car park',
    'Wrong frequency',
    'The Ø{little} cutter does this too',
    'Even at F{slow}',
  ],
}
export const bailed = (why: string, talk: Talk) => pickFor(BAILS[why] ?? [why], talk)

const OUTS = [
  'Out of tolerance',
  'Off the table',
  'Axis over-travel',
  'Now a floor part',
  'Into the chip conveyor',
  'Off a {billet} billet',
  'With the other {binned}%',
]
export const wentOut = (talk: Talk) => pickFor(OUTS, talk)
export const SECRET = [
  'You found the 10 mm socket. Tell no one',
  'The 10 mm socket! It was here all along. They all are',
]
export const QUALITY_GOOD = ['Perfect', 'To print', 'Ra 0.2', 'On size', 'First pass', 'Zero burrs', 'Dead nuts']
export const QUALITY_POOR = [
  'Sketchy',
  'Use as is',
  'Concession granted',
  'File to fit',
  'Bottom limit',
  'It’ll polish out',
  'Good side out',
]

/** What a very big combo is, once it is safely banked. */
const COMBOS: Array<[number, Array<string>]> = [
  [
    150000,
    [
      'That is not a combo, that is a pallet system',
      'Somebody call the customer. No, a better customer',
      'Unattended. Lights out. Glorious',
      'The plan needed {ops} operations for less',
    ],
  ],
  [
    60000,
    [
      'That is a subprogram, not a combo',
      'Full five axis, simultaneous, on purpose',
      'The estimator quoted twice that and lost',
      'No flip at op {flipat}. No flip at all. Well, eleven',
    ],
  ],
  [
    25000,
    ['Six sides, one clamping', 'Done in one', 'High feed, low doubt', '{setups} setups on paper, one on wheels'],
  ],
  [10000, ['Nice stepover', 'That will buff right out', 'Steadier than the Ø{little} cutter', 'Good chips']],
]
export const praise = (points: number, talk: Talk) => {
  const list = COMBOS.find(([n]) => points >= n)?.[1]
  return list ? pickFor(list, talk) : ''
}

/** The inspector, in S-C-R-A-P. */
const PASSED = ['PASSED INSPECTION', 'ACCEPTED', 'TO PRINT', 'OK, I SUPPOSE', 'WITHIN LIMITS', 'BUY-OFF']
const REJECTED = ['REJECTED', 'NON-CONFORMING', 'UNDERSIZE', 'SEE NOTE 4', 'NOT TO PRINT', 'RED TAG']
const NICE = [
  'She has stamped it. She has not smiled.',
  'Measured twice, out of disbelief.',
  'No comment. That is the highest grade.',
  'Initialled, dated, filed, forgotten.',
  'She checked the gauge first.',
  'She went back to the {features} features on her list. That is praise.',
  'She has moved the {sidestep} mm shim out of your reach. Respect.',
]
const TAUNTS = [
  'She has 40 years on the surface plate. You have a skateboard.',
  'That one goes on the shelf by the toilets.',
  'She wrote “why” in the remarks box.',
  'The gauge is calibrated. So is the look.',
  'She has seen better from the bandsaw.',
  'Next one, please. She is not angry. She is documenting.',
  'It is only 0.05 out, you say. She has heard that before.',
  'She has checked all {features} features. You were not one of them.',
  'There are {blinds} blind holes. She says you skate like all of them.',
  'The gap is {gap} mm. You were within the building.',
  'A Ø{little} cutter does this job without falling over.',
  'The plan takes {ops} operations. She has started counting yours.',
]
const LAST_CALL = [
  'One letter from the bin. The bin is ready.',
  'One more and you are a training aid.',
  'She has already filled in the form.',
]
export const verdict = (passed: boolean) => pick(passed ? PASSED : REJECTED)
export const taunt = (passed: boolean, lost: number, talk: Talk) =>
  pickFor(passed ? NICE : lost >= 4 ? LAST_CALL : TAUNTS, talk)

/** A word on each work order, for whoever reads that far. */
export const ORDER_NOTES: Record<string, string> = {
  s0: 'Warm-up part. Nobody will check it.',
  s1: 'Prove-out. Somebody might check it.',
  s2: 'Production. Everybody will want to know how.',
  c1: 'Stack the features, pay for one setup.',
  c2: 'All in one clamping.',
  flip: 'Op 10, op 20, op 30.',
  chips: 'Chip evacuation. By trouser.',
  grind: 'Technically deburring.',
  word: 'It cost more than the building.',
  stall: 'G4 P1000.',
  revert: 'Lead out, lead straight back in.',
  jet: 'Through-operator coolant.',
  g0: 'Rapid move. No retract.',
  g1: 'Clearance: hopefully.',
  g2: 'Was fine in simulation.',
  special: 'Form tools. Long lead time.',
  body: 'Simultaneous everything.',
  secret: 'Missing since the shop opened.',
  mill: 'Do not touch while rotating. Do this instead.',
  clean: 'Cpk will be calculated and disbelieved.',
}
Object.assign(ORDER_NOTES, {
  f0: 'Real feature. Real shins.',
  f1: 'The drawing does not mention you.',
  f2: 'Dimension it on the way over.',
  op: 'Everything starts at op 10. Some things stop there.',
  gap: 'Bring a small cutter, or be one.',
  setup: 'Miss one and it is rework.',
  edge: 'Finish pass. No dwell marks, please.',
  plan: 'Lights out. Doors shut. No operator.',
})
/** Who they are and what they wear, on the locker buttons. */
export const LOCKER: Record<string, string> = {
  nut: 'Should have been removed at op 30.',
  curl: 'Six metres long when he was born.',
  mill: 'Four flutes. Two good ones.',
  bearing: 'Sealed for life. Says little.',
  drill: 'Walks at the start. Then commits.',
  banana: 'For scale. And for lunch.',
  rag: 'Washed once, by accident.',
  apprentice: 'Still has all the sockets.',
  night: 'It was like that when we got here.',
  hivis: 'So the forklift has no excuse.',
  pink: 'Signed out. Never signed in.',
  gold: 'Four microns thick. So is the ego.',
  burr: 'Sharp on both ends.',
  stripe: 'Older than the DOS control.',
  print: 'Uncontrolled when skated.',
  hazard: 'Nobody ever has.',
  scrap: 'Everything you love ends up here.',
  carbide: 'Do not drop. Ever.',
  lime: 'Shore 78A, smells of coolant.',
  cream: 'Were white on Monday.',
  coral: 'Tool crib had a sale.',
  steel: '62 Rockwell. You will feel it.',
  glow: 'Straight off the drill.',
}

/** One operation of the plan, skated. {left} are still to come. */
const STAMPED = [
  '{op} done. {left} to go',
  '{op}, signed',
  '{op}: good enough to ship',
  '{op} done, {card}',
  '{op}. Deburr later',
  '{op}: no tool change needed',
]
const STAMPED_ROUND = [
  '{op}: measured with a skateboard',
  '{op}: inspected. {left} to go',
  '{op}: OK by feel',
  '{op}: it is still there',
]
const TURNED = [
  'Setup 1 done. Turn it over. Mind the skater',
  'Setup 1 done. Flip the part, keep the faith',
  'Unclamp, flip, find zero again. Setup {setup}',
]
const COMPLETE = ['Last op. Ship it', 'That was the whole plan. Send the invoice', 'Off the traveler, into the box']
export const stamped = (stop: Stop, orders: Orders) => {
  const left = orders.stops.length - orders.next
  if (left === 0) {
    return pick(COMPLETE)
  }
  const talk = {
    op: stop.name,
    left: String(left),
    card: stop.ops.length !== 0 ? cardOf(stop.ops[stop.ops.length - 1]!) : undefined,
    setup: String((orders.stop?.ops[0]?.setup ?? 0) + 1),
  }
  return pickFor(orders.next === orders.first ? TURNED : stop.ops.length !== 0 ? STAMPED : STAMPED_ROUND, talk)
}

/** What the inspector says about the feature under your wheels. */
const SPOTS = {
  pocket: [
    '{name}, {deep} mm deep. Skaters go in. Skaters come out worse.',
    '{name}. {deep} mm deep, and somebody had to get all of that out through the top.',
    'This {name} is {gap} mm wide at its worst. That is where the last apprentice is.',
    '{reach} mm of reach to the bottom of this. You used a ladder made of bad ideas.',
    'Op {op} cut this with a Ø{tool}. It had no audience.',
    'Ø{tool}, {rpm} rpm, all the way round this pocket. You did it in one push.',
  ],
  hole: [
    '{name}. For a screw. Not for you.',
    '{name}, {deep} mm deep. The echo is included.',
    'Op {op}: {name}, milled, not drilled. Somebody had time.',
    '{name}. If you hear a click, that was the last 10 mm socket.',
  ],
  boss: [
    '{name}, {deep} mm high. Everything round it is now chips.',
    'Op {op} walked round this {name} with a Ø{tool}. It is rounder than your landings.',
    '{name}. It holds up something important. Today, you.',
  ],
  undercut: [
    'You are on an undercut. No tool can see you here. Neither can the inspector.',
    'Undercut. The cutter needs to come from the other side. So did you, apparently.',
    'Undercut, from this side at least. Turn the part over and it is just a wall.',
    'This is where the T-slot cutter goes. And stays.',
  ],
  fillet: [
    '{name}. The designer added it. The wheels say thank you.',
    '{name}. A machine made this in small steps. You took it in one.',
    '{name}. Left by a round tool, kept as a feature.',
  ],
  slope: ['{name}. It was a sharp edge. Then somebody bled on it.', '{name}. Officially not a kicker.'],
}
export const spotted = (f: ShopFeature, part: Part) => {
  const op = must(part.shop, 'shop').ops[f.ops[0]!]
  const name = nameOf(f)
  const list = isUndercut(f)
    ? SPOTS.undercut
    : isHole(f)
      ? SPOTS.hole
      : isPocket(f)
        ? SPOTS.pocket
        : (f.diameter ?? 0) !== 0
          ? SPOTS.boss
          : /fillet$/.test(f.type)
            ? SPOTS.fillet
            : SPOTS.slope
  const line = pickFor(list, {
    name,
    deep: f.depth > 0.6 ? say(f.depth) : undefined,
    gap: f.gap !== undefined && f.gap !== 0 && f.pinches.length !== 0 && f.depth > 0.6 ? say(f.gap) : undefined,
    reach: f.reach > f.depth * 1.3 ? say(f.reach) : undefined,
    op: op === undefined ? undefined : String(op.n),
    tool: op?.tool.diameter !== undefined && op.tool.diameter !== 0 ? say(op.tool.diameter) : undefined,
    rpm: op?.speed !== undefined && op.speed !== 0 ? comma(op.speed) : undefined,
  })
  return line[0]!.toUpperCase() + line.slice(1)
}

/** Written under the photographs. */
const CAPTIONS = [
  'Evidence',
  'Attached to the report',
  'Fig. 1: operator error',
  'Customer photo',
  'Do not send to customer',
  'Before the noise',
  'As-built condition',
  'For the safety meeting',
  'Reference view only',
  'Not to scale',
]
export const caption = (trick: string) => `${trick}. ${pick(CAPTIONS)}`
export const REPLAYS = [
  'Best combo, for the record',
  'Exhibit A',
  'Slow-motion root cause analysis',
  'What the camera above the vise saw',
  'Played back for training purposes',
  'Dry run, afterwards',
]

const JUDGES = [
  'Three points for style, minus one for the parallels.',
  'We asked for Ra 0.8. We received Ra yes.',
  '{faces} faces, and you found the cosmetic one.',
  'Part measured {size} before. We will measure it again.',
  'Good work. Please do not do it again on a mating surface.',
  'It said “break all edges”. Nobody can say you did not.',
  'The part has {holes} holes. You fell in most of them.',
  'Pocket is still {pocket} mm deep. You checked personally.',
  'Would skate with again. Would not machine again.',
  '{chips}% of this was chips already. You are doing the rest.',
  'It weighs {mass}. Slightly less now.',
  '{binned}% of the billet became chips. The rest has wheel marks.',
  'Plan: {ops} operations. Actual: {ops}, and one skateboard.',
  'All {blinds} blind holes inspected. All contain a little skateboard.',
  'The {gap} mm gap was not skated. We have removed a wheel from it.',
  'The {reachof} is {reach} mm of reach away. So is the missing bearing.',
  '{undercuts} undercuts from the wrong side. That is the side you landed on.',
  'The {cbores} counterbores are full of wax. That is not an approved lubricant.',
  'Held throughout by {unheld}. You can tell from the landings.',
  'Finished in steps of {sidestep} mm. You finished in steps of one kerb.',
  'It needs {setups} setups and got one more, upside down.',
  'Cut at {rpm} rpm. Skated at rather less, with more noise.',
  'Sharp inside corners: {sharps}. Blunt knees: two.',
  'Deepest hole {deep}. Contents: chips, coolant, one shoelace.',
]
const SPOTLESS = [
  'The part is exactly as we found it. Suspicious.',
  'Not one bail. Quality has asked what you were doing instead.',
]
const WRECK = [
  'Please return the skater to the tool crib for regrinding.',
  'More rework than work. Still cheaper than the last shop.',
  'First aid would like to be on the traveler next time.',
]
export interface Traveler {
  rows: Array<[string, string, string, string]>
  note: string
}
/** What follows the part round the shop: what was done, how much, who says so. */
export const traveler = (
  t: Tally,
  perfects: number,
  talk: Talk,
  mm: (n: number) => string,
  orders?: Orders,
): Traveler => {
  const by = (list: Array<string>) => pick(list)
  const names = [...t.names].sort((a, b) => b[1] - a[1])
  const rows: Traveler['rows'] = [
    [
      '10',
      'Deburr edges',
      t.grind > 1 ? `${mm(t.grind)} mm` : 'none',
      t.grind > 1 ? by(['B. Urr', 'OK by feel', 'ouch']) : by(['skipped', 'next shift']),
    ],
    [
      '20',
      'Air cut',
      t.air > 1 ? `${mm(t.air)} mm up` : 'none',
      t.air > 60 ? by(['still up there', 'too much']) : by(['paid by hour', 'no contact']),
    ],
    [
      '30',
      'Drop test',
      `${t.bails}×`,
      t.bails === 0 ? 'lucky' : t.bails < 4 ? by(['passed', 'no dents']) : by(['part OK', 'floor: scrap']),
    ],
    t.jets !== 0
      ? ['40', 'Wash', `${t.jets}×`, by(['wet', 'very wet'])]
      : ['40', 'Wash', 'none', by(['it shows', 'Friday'])],
  ]
  if ((names[0]?.[1] ?? 0) > 3) {
    rows[3] = ['40', `${names[0]![0]}, again`, `${names[0]![1]}×`, by(['only tool set', 'canned cycle'])]
  }
  if (orders !== undefined && orders.stops.length !== 0) {
    const { stops, next } = orders
    const all = stops.flatMap((s) => s.ops)
    const done = stops.slice(0, next).flatMap((s) => s.ops)
    // The real plan, as far as it got.
    rows.push(
      all.length !== 0
        ? [
            'Plan',
            next !== 0
              ? `Op ${done[0]!.n}${done.length > 1 ? ` to ${done[done.length - 1]!.n}` : ''}, in order`
              : `Op ${all[0]!.n} to ${all[all.length - 1]!.n}`,
            next !== 0 ? `${done.length} of ${all.length} ops` : 'not begun',
            next === stops.length
              ? by(['shipped', 'no notes'])
              : next !== 0
                ? `stuck at op ${stops[next]!.ops[0]!.n}`
                : by(['next week', 'on hold']),
          ]
        : [
            'Insp',
            'Features, in order',
            `${next} of ${stops.length}`,
            next === stops.length ? by(['passed', 'initialled']) : by(['to follow', 'gauge missing']),
          ],
    )
  }
  return {
    rows,
    note:
      t.bails === 0 && t.names.size !== 0
        ? pick(SPOTLESS)
        : t.bails > 7 && Math.random() < 0.6
          ? pick(WRECK)
          : perfects > 5
            ? 'Repeatable. Nobody here has seen repeatable before.'
            : pickFor(JUDGES, talk),
  }
}

export const TITLES = [
  'Break all sharp edges. Carefully. With an axle.',
  'Not a mating surface any more.',
  'Surface finish: it had one.',
  'Runs at any speed. Stops at any wall.',
  '{holes} holes, {faces} faces, one pair of knees.',
  'Fillets by the designer. Bruises by you.',
  'There is no line for this on the quote.',
  'Quality is at lunch until two.',
  '{undercuts} undercuts from the wrong side. Do not fall off on that side.',
  'Narrowest gap {gap} mm. Widest thing in it: you.',
  '{ops} operations to make it. Two minutes to ruin it.',
  '{binned}% was removed so that you have somewhere to skate.',
  'It was a {billet} billet. Somebody paid for that.',
  'One Ø{onetool} cutter made all of this. Show some respect.',
  '{milled} holes, all milled. No drill was invited.',
  'Held by {unheld}, like your ollies.',
  'Pocket {pocket} mm deep. Skaters go in. Skaters do not come out.',
  '{studs} studs, Ø{studd}. Do not do this barefoot.',
  '{features} features, and not one of them is a handrail.',
  '{rpm} rpm to cut it. One push to scratch it.',
]

/** Said once while the camera flies in, after the measurements. */
export const ARRIVALS = [
  'Quality leaves at five. It is 5:01.',
  'The night shift says it was like that.',
  'Please skate away from the datum.',
  'Somebody still has to ship this.',
  'Coolant is off. The floor is not dry.',
  'Smallest hole Ø{tiny}. Your wheel is bigger. Just.',
  'Thinnest wall {wall} mm. Go easy on it.',
  '{corners} corners with no radius. They bite.',
  'Op {lastop} finished a minute ago. It is still warm.',
  'Narrowest gap: {gap} mm. Keep your fingers in.',
  'The {reachof} is {reach} mm of reach away. Do not drop anything in it.',
  '{binned}% of the billet is on the floor. Mind the wheels.',
  '{sharps} inside corners are dead sharp. So is Gary.',
  '{cbores} counterbores. They look like somewhere to sit. They are not.',
  'The Ø{little} cutter survived this part. Try to.',
  'Finished {sidestep} mm at a time. You may now put a truck across it.',
  'Turned over after op {flipat}. Please do not turn it over again.',
  'Work holding: {unheld}. Lean evenly.',
  '{thrus} through holes. What goes in comes out in the vise.',
]

/** The same work, as written on the job card. Alternates with what the builder says. */
const STAGES: Record<string, Array<string>> = {
  'Reading the drawing': [
    'Reading the drawing',
    'Reading the drawing. Nobody else did',
    'Reading the plan. {ops} operations',
    'Counting {features} features. Losing count',
    'Looking for the scale',
  ],
  'Probing the walls': [
    'Probing the walls',
    'Checking which walls hit back',
    'Finding the inside. It was on the inside',
    'Probing the {gap} mm gap. Gently',
  ],
  'Mixing concrete': [
    'Mixing concrete',
    'Mixing concrete in the coolant tank',
    'Adding water. Adding more. Adding cement',
    'Sweeping up {binned}% of a billet first',
    'Mixing concrete in a {pocket} mm pocket',
  ],
  'Pouring transitions': [
    'Pouring transitions',
    'Adding the fillets the designer forgot',
    'Ball end mill, 0.1 stepover, back in an hour',
    'Filling {pockets} pockets, leaving the good ones',
  ],
  'Waxing the edges': [
    'Waxing the edges',
    'Way oil on the coping',
    'Breaking all sharp edges, reluctantly',
    'Waxing {sharps} sharp corners. Ow',
  ],
  Troweling: [
    'Troweling',
    'Hiding the good parallels',
    'Tagging the walls. It was day shift',
    'Hiding the Ø{little} cutter',
  ],
  'Drop in': ['Drop in', 'Cycle start'],
  'Warming up': ['Warming up the spindle', 'Warming up. Fifteen minutes, says the manual'],
}
export const stage = (label: string, talk: Talk) => pickFor(STAGES[label] ?? [label], talk)
export const FAILED = 'This one cannot be skated. Quality is delighted.'

/** On the walls. The first of each are always there. */
export const PIECES = [
  'CHATTER',
  'SCRAP',
  'BURR',
  '5-AXIS',
  'RPM',
  'SEND IT',
  'GOUGE',
  'CHIPS',
  'REV D',
  'RE-WORK',
  'M30',
  'NO RETRACT',
]
export const GRAFFITI_TAGS = [
  'scrap rat',
  '±0.001',
  'coolant kid',
  'no dwell',
  'G00',
  'z-zero',
  'tram it',
  'burr was here',
  'M30',
  'who moved G54',
  '3+2 = 5',
  'gary owes me a 10 mm',
  'climb cut or go home',
  'nobody read note 4',
  'modelled as-is',
  'day shift did this',
  'night shift did that',
  'free the soft jaws',
  'for a good tram call the 4th',
  '¼-20 forever',
]
/** The same, but only true here. */
const TAGS_OF = [
  'Ø{little} club',
  '{gap} mm or bust',
  'op {lastop} was a lie',
  '{setups} setups 2 many',
  '{rpm} rpm',
  'F{slow} for life',
  '{reachd}xD no fear',
  '{binned}% chips',
  '{undercuts} undercuts, wrong side',
  'held by {unheld}',
]
export const tagsOf = (talk: Talk) => trueOf(TAGS_OF, talk)
const STICKERS_OF: Array<[string, string]> = [
  ['{undercuts} UNDERCUTS', 'WRONG SIDE ONLY'],
  ['ASK ME ABOUT', 'MY {gap} MM GAP'],
  ['{ops} OPERATIONS', '0 REGRETS'],
  ['HELD BY', '{unheld}'],
  ['MY OTHER CUTTER', 'IS A Ø{little}'],
  ['Ø{onetool}', 'DOES EVERYTHING'],
]
export const stickersOf = (talk: Talk) => truths(STICKERS_OF, talk)
export const STICKERS: Array<[string, string]> = [
  ['DEBURR', 'OR DIE'],
  ['I BRAKE FOR', 'TOLERANCES'],
  ['THIS SIDE', 'UP (Z+)'],
  ['MY OTHER PART', 'IS ALSO SCRAP'],
  ['HONK IF YOU', 'LOST Z ZERO'],
  ['BABY REAMER', 'ON BOARD'],
  ['HOW’S MY', 'FEED RATE?'],
  ['100% INSPECTED', '(SOME OF THEM)'],
  ['CAUTION', 'SURFACE MAY BE FLAT'],
  ['STUDENT', 'PROGRAMMER'],
  ['NO TOOLS LEFT', 'IN HERE OVERNIGHT'],
  ['PASSED QC', 'WHILE QC WAS OUT'],
]
const NOTES = [
  ['do NOT', 'skate on', 'the parts', '   - QC'],
  ['who skated', 'on the', 'parts???', '   - QC'],
  ['ok who took', 'my 10 mm', 'AGAIN', '   - Gary'],
  ['this note is', 'NOT a shim', '', '   - QC'],
  ['part is fine', 'dont measure', 'it', '   - nights'],
  ['customer', 'visit at 2', 'hide this', '   - boss'],
]
const NOTES_OF = [
  ['{gap} mm gap', 'is NOT a', 'card slot', '   - QC'],
  ['op {lastop}:', 'smile and', 'ship it', '   - boss'],
  ['who broke', 'the Ø{little}', 'AGAIN', '   - Gary'],
  ['{features} things', 'to measure', 'send help', '   - QC'],
  ['{cube} mm cube', 'why do we', 'have a print', '   - Gary'],
]
export const notesOf = (talk: Talk) => [...NOTES, ...truths(NOTES_OF, talk)]
export const FINISHES = ['FINISH: SHREDDED', 'FINISH: IT HAD ONE', 'FINISH: BY FRIDAY', 'FINISH: URETHANE, VARIOUS']
