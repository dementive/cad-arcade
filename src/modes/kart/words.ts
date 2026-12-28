// What drivers and commentators say in a race: biographies, remarks, race reports and the notes on the boards.
import { fits, pick, pickFor, steady, type Talk, trueOf, truths, type Words } from '../../core/shoptalk'
import type { ItemId, Kart } from './state'

/** What the programme says about each driver. */
export const BIOS: Record<string, Array<string>> = {
  hex: [
    'M8, class 8, all six sides are the good side.',
    'Went round the world once. Stripped in Lisbon.',
    'Self-locking. Has been stuck in worse relationships.',
    'Fits everywhere. Tightens under pressure.',
  ],
  mill: [
    'Four flutes, centre cutting, no patience.',
    'Only ever goes sideways. Calls it a career.',
    'Was promised 2xD stickout. Got six.',
    'Coated in gold. Refuses to discuss her regrind.',
  ],
  drill: [
    '118 degrees of confidence. Walks a bit at the start.',
    'Knows one direction. Very good at it.',
    'Leaves a hole wherever he goes.',
    'Split point, short temper, peck cycle.',
  ],
  chip: [
    'Used to be part of something bigger. Left at 300 metres a minute.',
    'Blue from the heat, not the sadness.',
    'Has wrapped himself round better drivers than you.',
    'Technically waste. Legally a driver.',
  ],
  bolt: [
    'Knighted for services to clamping. Torqued by strangers.',
    'Grade 12.9. Mentions it before his name.',
    'Stretches a little, always comes back.',
    'His socket is full of chips. He thinks it is thoughts.',
  ],
  sink: [
    'Old money. 82 degrees. Does not speak to the 90s.',
    'Makes everyone sit flush.',
    'Wide at the top, comes to a point, usually yours.',
    'Once chattered through an entire wedding.',
  ],
  edge: [
    'Finds the edge at 1 000 rpm. Loses it by corner three.',
    'Always out by exactly half his own diameter.',
    'Goes off-centre so you know where you are.',
    'Replaced by a probe in ’09. Still comes in.',
  ],
  burr: [
    'The drawing says “remove”. He has read the drawing.',
    'Was missed at op 30. Thriving ever since.',
    'Nobody invited him. He was attached.',
    'Drew first blood in the assembly department.',
  ],
}
/** Who cannot be parked next to whom. Read out when one of them passes the other. */
const FEUDS: Array<[string, string, string]> = [
  ['burr', 'edge', 'Burr lives on the edge. Edgar charges money to find it.'],
  ['drill', 'mill', 'Twist only goes down. Millie goes sideways. He calls that showing off.'],
  ['chip', 'mill', 'Chip past Millie, who made him what he is.'],
  ['bolt', 'sink', 'She was cut for a flat head. He is a cap screw. The families do not speak.'],
  ['hex', 'bolt', 'Hexter and Sir Bolt: engaged once. It was called off at 90 newton metres.'],
  ['burr', 'sink', 'The Countess exists to remove people like Burr. It is awkward at dinners.'],
  ['chip', 'drill', 'Chip once rode up Twist’s flute for three days. They do not discuss it.'],
  ['edge', 'mill', 'Edgar tells Millie where the wall is. She prefers to find out.'],
  ['hex', 'drill', 'Hexter needs a hole. Twist makes holes. Neither will say it first.'],
  ['burr', 'chip', 'Burr and Chip: same metal. One of them let go.'],
]
const feud = (a: string, b: string) => FEUDS.find(([x, y]) => (x === a && y === b) || (x === b && y === a))?.[2]

/** In the order it really happens. */
const STAGES: Array<[RegExp, Array<string>]> = [
  [
    /looking at/i,
    [
      'Looking at the part',
      'Reading the drawing upside down',
      'Finding out what it is. Racing on it anyway',
      'Counting {holes} holes, in case one is a shortcut',
      'Reading {features} features. Racing on most of them',
      'Asking which side has the {undercuts} undercuts. The other side',
    ],
  ],
  [
    /looking for/i,
    [
      'Looking for a way round',
      'Asking the part if it minds',
      'Finding G54. It moved',
      'Walking the table with a torch',
    ],
  ],
  [
    /probing/i,
    [
      'Probing the part',
      'Probing gently. Then less gently',
      'Indicating the vise',
      'Touching off on {faces} faces',
      'Probing the {gap} mm gap with a very small hammer',
    ],
  ],
  [
    /programming/i,
    [
      'Programming the toolpath',
      'Posting. The post has opinions',
      'Linking moves nobody will check',
      'Editing the G-code by hand, like an animal',
      'Adding a retract. There was no retract',
      'Posting {ops} operations',
      'Picking from {tools} tools. Taking the shiny one',
      'Turning it over after op {flipat}, in software, where nothing falls',
    ],
  ],
  [
    /marking/i,
    [
      'Marking out the road',
      'Blueing it up and scribing a line',
      'Painting straight over note 3',
      'Removing the clamps from the racing line',
      'Cutting away {binned}% of a billet',
    ],
  ],
  [
    /light/i,
    [
      'Measuring the light',
      'Turning on the good light',
      'Working out where the shadow of the mug goes',
      'Waiting for the tubes to stop flickering',
    ],
  ],
  [
    /camera/i,
    [
      'Placing the cameras',
      'Wiping coolant off the door window',
      'Closing the door. Leaning on the door',
      'Dry run at 25% rapid',
      'Dry run. Held by {unheld}',
    ],
  ],
]
/** Another way of saying what is being done; the attempt number stays. */
export const stage = (text: string, talk: Words) => {
  const lines = STAGES.find(([test]) => test.test(text))?.[1]
  const n = text.match(/attempt (\d+)/)?.[1]
  return (lines ? pickFor(lines, talk) : text) + (n && n !== '1' ? `. Attempt ${n}` : '')
}

/** Under the 3, the 2, the 1 and the GO. */
const COUNTS = [
  ['Door closed', 'Coolant on', 'Nobody lean on anything', 'It fitted in simulation'],
  ['Rapids at 25%', 'Finger over feed hold', 'Eyes on Z', 'Now 100%, apparently'],
  ['Spindle warm', 'Operator not', 'Somebody said “watch this”', 'Good part, good part, good part'],
  ['Tool in', 'Tool out a bit more', 'That is a lot of stickout', 'Off you go'],
  ['Zero is set', 'Zero was set', 'Who set zero?', 'Find out'],
]
/** The same, for a part we know something about. */
const COUNTS_OF = [
  ['{ops} operations', '{tools} tools', '{setups} setups', 'No pressure'],
  ['Billet {billet}', '{binned}% of it has to go', 'Say goodbye', 'Cut'],
  ['Cutter Ø{little}', '{rpm} rpm', 'Do not breathe', 'Breathe'],
  ['Gap {gap} mm', 'Cutter Ø{gapcutter}', 'Kart: wider', 'Go anyway'],
  ['Held by {unheld}', 'Checked twice', 'Still {unheld}', 'Go gently'],
  ['{blinds} blind holes', '{sharps} sharp corners', '{holes} holes', 'One of you'],
  ['{reach} mm of reach', '{reachd} diameters', 'Nobody cough', 'Plunge'],
  ['One tool', 'Ø{onetool}', '{ops} operations', 'It knows the way'],
  ['{features} features', '{kinds} kinds', 'One coffee', 'Go'],
]
export const countFor = (talk: Words) => {
  const own = truths(COUNTS_OF, talk)
  return pick(own.length && Math.random() < 0.6 ? own : COUNTS)
}

export const TRICKS = [
  'Chamfer flip!',
  'Deburr spin!',
  'Fillet 360!',
  'Tool change!',
  'B-axis unlocked!',
  'Full retract!',
  'Pull stud twist!',
  'Indexed 180!',
  'Air cut!',
  'Six-sided part!',
]
export const FALLS = [
  'Scrapped!',
  'Off the table!',
  'Out of tolerance!',
  'Over-travel!',
  'Drop test!',
  'No soft limits!',
  'Into the conveyor!',
  'Unclamped!',
  'Z minus everything!',
]
export const STALLS = ['Tool stalled!', 'Spindle load 180%!', 'Wrong gear!', 'Rubbing, not cutting!']
export const ROCKETS = ['Spindle start!', 'Rapid override 100%!', 'Straight to G0!']

/** What each thing in the slot has to say for itself. */
const ITEM_NOTES: Record<ItemId, Array<string>> = {
  banana: [
    'For scale. And for spinning people out.',
    'Potassium-based work holding.',
    'One banana long, give or take a banana.',
    'From somebody’s lunch, off the surface plate.',
  ],
  nut: [
    'M5, self-locking, holds a grudge.',
    'It knows who took the 10 mm.',
    'Finds the one ahead like a dropped nut finds a drain.',
  ],
  coolant: [
    'Flood coolant: ON.',
    '8% emulsion. 92% other people’s problem.',
    'The mats are there for a reason. There are no mats.',
  ],
  feed: [
    'G0. Do not look at the feed rate.',
    'The override goes to 150. Nobody asked why.',
    'Straight line. Whatever is in it.',
  ],
  feed3: ['G0 G0 G0', 'Three rapids and no retract.', 'Somebody deleted the comments and the clearance plane.'],
  chips: [
    'Everybody ahead forgot their safety glasses.',
    'Somebody used the air gun near an open door.',
    'Bird’s nest, delivered.',
  ],
  coating: ['Gold, hard, unstoppable.', 'Four microns of not caring.', 'Costs extra. Looks it.'],
  estop: ['Somebody hit the big red button.', 'It will home all axes. And all drivers.', 'Reset, power up, home, cry.'],
}
export const itemNote = (item: ItemId) => pick(ITEM_NOTES[item])

const UP = [
  '{me} past {who}. Climb cut, clean finish.',
  '{who} had the line. {me} had the feed.',
  '{who} asked for clearance. {me} used it.',
  '{me} goes by. {who} would like that in writing.',
  'Past {who}, inside, no contact. Gary has measured the gap: yes, a gap.',
  '{who} looked over the shoulder. That is called a shoulder mill.',
  '{me} takes {who} on the finishing pass.',
  '{who} is now in the “used” drawer.',
  'That was {who}. {who} was running book speeds.',
  'Position gained. {who} is filling in a form about it.',
  '{who} left 0.2 of stock on that corner. {me} cleaned it up.',
  '{me} past {who} in a {gap} mm gap. The plan sends a Ø{gapcutter} cutter in there. {me} sent a kart.',
  '{me} goes by like op 10. {who} is still on op {lastop}.',
  '{who} is running F{slow}. {me} is running F{feed}. It is the same programme.',
  '{me} past {who} without re-indicating. {setups} setups, and it shows.',
  '{who} had {tools} tools to choose from and brought the wrong one.',
  '{me} past {who} by {sidestep} mm. That is one whole stepover, finishing.',
  '{who} was counting the {undercuts} undercuts. It depends which side you ask from. {who} asked from all of them.',
  '{who} stopped to look at a Ø{tiny} hole. It happens to everybody once.',
  '{me} takes {who} at {reachd} diameters of stickout. No chatter.',
  '{who} leaves with the chips. {binned}% of the billet went the same way.',
]
const DOWN = [
  '{who} comes past. Somebody has turned your override down to 50.',
  '{who} goes by without indicating. In this building. Full of indicators.',
  '{who} takes the place. It was not toleranced, so it is allowed.',
  'Lost one to {who}. Blame the operator before you.',
  '{who} went through there like a job that is already late.',
  '{who} is through. You were leaving stock on for the finisher.',
  'And {who} again. Check your runout.',
  '{who} passes. Your cycle time just went in the spreadsheet.',
  'Overtaken by {who}, who is {what}. Think about that.',
  '{who} comes past at {rpm} rpm. You were still roughing.',
  '{who} is through. You were looking for the Ø{little} cutter. It is in your shoe.',
  'Lost one to {who}. The plan has {ops} operations, and this is none of them.',
  '{who} goes by. You are down to F{slow}. Nothing in the plan goes slower.',
  '{who} went round a stud on the inside. Ø{studd}, {studs} of them, no waiting.',
  '{who} takes you on a chamfer. There are {chamfers}, put there so nobody gets hurt.',
  'Overtaken by {who}. The billet was {billet}. There was room for both of you then.',
]
const FIRST = [
  'You lead. Nothing in front but your own runout.',
  'First. Do not touch anything.',
  'In the lead. Somebody will now ask if it can go faster.',
  'First place, first article. Everybody has come to look.',
  'Leading. Now you find out what the tool life is.',
  'You lead. {binned}% of the billet is behind you as well.',
  'First. There are {ops} operations, and the first one always goes well.',
  'Leading, on one Ø{onetool} cutter. The plan did not pack another.',
  'First. Quality has {features} features to check before anybody claps.',
  'In front. Nothing ahead but {holes} holes, and you know where they are. Roughly.',
]
const LAST = [
  'Last. Behind you there is only the broom.',
  'Eighth of eight. In the trade: the finishing pass.',
  'Last place. The scrap bin has opened its lid, out of politeness.',
  'Nobody behind you. Peaceful, in a way. Like Sunday overtime.',
  'You are the last hole. This is where the tap goes.',
  'Last. On paper you are “in process”.',
  'Last. That is op {lastop} of {lastop}.',
  'Last place, beside the Ø{little} cutter. It is small, and it is scared too.',
  'Last. You and {binned}% of the billet are in the same bin.',
  'Behind everybody, like the {reachof}: {reach} mm down, and nobody visits.',
]
const FINAL = [
  'Final lap. That tool should have been changed two laps ago.',
  'Last lap. Nobody ever broke a tap on the first hole.',
  'One to go. This is when somebody walks up and starts a conversation.',
  'Final lap. Everything is going well, which is how it starts.',
  'Last one, then ship it.',
  'Final lap. Like op {lastop}: one slip and it is {ops} operations in the bin.',
  'Last lap. The Ø{little} cutter has not broken yet. Do not say that aloud.',
  'One to go. Of the {features} features, only the last one is ever scrapped.',
  'Final lap. This part has {undercuts} undercuts from the wrong side, and one lap left to find it.',
]
const FELL = [
  'Off the part. That counts as a drop test.',
  'Down among the chips. Somebody will find you at the weekend.',
  'You have left the work envelope.',
  'Fell off a {size} mm part. It is on the drawing. There are edges.',
  'The floor has measured you. It is the only gauge that never needs calibrating.',
  'Off the edge. It was dimensioned from there, too.',
  'Rescued by magnet. Aluminium people would still be down there.',
  'Off the part. Work holding, according to the plan: {unheld}.',
  'Pocket {pocket} mm deep. Drivers go in. Drivers do not come out.',
  'Down you go, after {binned}% of the billet. Same bin, same Tuesday.',
  'Down the wrong side. From there the part has {undercuts} undercuts. You saw most of them.',
  'Off the edge. {sharps} inside corners are dead sharp, and not one of them caught you.',
  'Dropped. The deepest hole is {deep}, and you missed even that.',
]
const WALLED = [
  'Kissed the wall. That will not polish out.',
  'Touched the wall. Of course it is on the cosmetic face.',
  'Contact. The good news: now you know where it is.',
  'Into the wall at {speed}. The book says a third of that.',
  'That wall is {wall} mm thick. Was.',
  'Witness mark. The witness is Gary.',
  'Wall. The plan finishes in passes of {sidestep} mm. You took it in one.',
  'Into the wall at {speed}. The plan has {ops} feeds in it. That is none of them.',
  'Rubbed the wall. {rpm} rpm does that on purpose. You did not.',
  'There are {sharps} sharp inside corners. You found one with your face.',
  'Contact. The gap is {gap} mm. You are not.',
]
const STRUCK = [
  'Hit. Not your fault. Write that down before somebody asks.',
  'You have been made into rework.',
  'Spun. For a moment there you were a lathe part.',
  'That will need a new datum.',
  'Bang. Everybody in the building looked up. Then down again.',
  'Hit. You now count as a feature. The list had {features} already.',
  'Spun. {rpm} rpm, going by your face.',
  'Struck. That is how the last Ø{little} went.',
  'Bang. The part needs {setups} setups. That was not one of them.',
]
const CUT = [
  'Shortcut. The inspector saw. The inspector is writing.',
  'Skipped a bit. In CAM this is called “rest machining”.',
  'Short way round. Engineering will want to know why it was not on the sheet.',
  'Shortcut. {ops} operations in the plan, and you have just quoted fewer.',
  'Short way round. That is how a job with {setups} setups gets quoted with one.',
]
const LEAPT = [
  'Airborne. Air cutting is still cutting, says the invoice.',
  'Lovely retract. Nobody said to what height.',
  'Up there with the cobwebs and the other 10 mm socket.',
  'Airborne. {reach} mm of reach, and none of it touching.',
  'Air. So is {binned}% of what used to be billet.',
  'Flying. Held down exactly as well as the part is: by {unheld}.',
]
const LEDLONG = [
  'Still first. You are now “the way we have always done it”.',
  'Comfortable lead. Management has halved your quoted time.',
  'Running clean. Nobody has said so aloud, because everybody knows better.',
  'Still first. At {rpm} rpm nobody can hear you being smug.',
  'Comfortable lead. Estimating has asked why this needs {ops} operations.',
  'Running clean. {features} features, and not one complaint. They are features.',
]
/** Said when nothing is happening. All of it is about the part, and all of it is true. */
const PART = [
  'Pocket {pocket} mm deep. Chips go in. Chips do not come out.',
  'Narrowest gap on this part: {gap} mm. The cutter for it is Ø{gapcutter}. The operator for it is on holiday.',
  'The narrowest pocket is {gapratio} times deeper than it is wide. So is the silence before cycle start.',
  'The {reachof} takes {reach} mm of reach. That is {reachd} diameters. That is not a tool, that is a suggestion.',
  'The billet was {billet}. {binned}% of it is now floor.',
  'It arrives as {billet} and leaves as {size}. We sell the difference by the kilo.',
  '{ops} operations, {tools} tools, {setups} setups, and one person saying “it is just a quick one”.',
  'All {ops} operations run on one Ø{onetool} cutter. The rest of the carousel has started a book club.',
  '{milled} holes, and no drill in the plan. The end mill does them. Nobody has told the drill.',
  'Work holding, according to the plan: {unheld}. It has never slipped.',
  'The Ø{whip} cutter sticks out {whipd} diameters. Speak softly near it.',
  '{features} features. The customer calls it “a simple bracket”.',
  '{undercuts} undercuts, all of them only from the wrong side. So nobody tell the night shift which side.',
  '{blinds} blind holes. Each one keeps a chip, as a souvenir.',
  '{cbores} counterbores, all so that a screw can feel included.',
  '{sharps} inside corners with no radius. The round tools have been informed.',
  '{balls} places need a ball end mill. Bring a book.',
  '{same} holes at Ø{samed}. The drill counts them to fall asleep.',
  'Fastest feed in the plan: F{feed}. Slowest: F{slow}. The slow one is where the money went.',
  'Finishing stepover: {sidestep} mm. Half a hair. Gary would like to know whose.',
  'From a Ø{big} cutter down to a Ø{little}. Same drawer, very different lives.',
  '{pockets} pockets. No trousers.',
  'The deepest hole is {deep}. {ratio} diameters of hoping.',
  '{kinds} kinds of feature. The drawing has one note: “machine all over”.',
  'Op {lastop} is the last one. Anybody who has worked here knows there is an op {lastop}.5.',
  '{studs} studs, Ø{studd}. People without shoes know this part.',
  '{thrus} through holes. Look down one and you can see the vise. The vise has seen you.',
  '{chamfers} chamfers. Every other edge is deburred by whoever sits nearest.',
  'It is a cube, {cube} mm every way. The software lists {features} features on it, a few from every side. Nobody argue.',
  'Turn it over after op {flipat}. This is where left-handed parts come from.',
  'Thinnest wall {wall} mm, narrowest gap {gap} mm. There is nowhere on this part to put a thumb.',
  'The Ø{little} cutter costs more than your kart, and has fewer wheels.',
  '{rpm} rpm. The spindle has asked what the hurry is.',
  'Smallest hole: Ø{tiny}. The drill for it is kept in a box, in a box, in a drawer Gary has the key to.',
  'The plan says {setups} setups. The quote says one. The machine has not been told.',
  'Biggest hole Ø{bore}, smallest Ø{small}. {sizes} sizes in all. Nobody rounded anything off.',
]
/** Whatever is worth a remark from the box. Null: let it pass. */
export type Remark =
  'up' | 'down' | 'first' | 'last' | 'final' | 'fall' | 'wall' | 'hit' | 'shortcut' | 'leap' | 'lead' | 'part'
const REMARKS: Record<Remark, Array<string>> = {
  up: UP,
  down: DOWN,
  first: FIRST,
  last: LAST,
  final: FINAL,
  fall: FELL,
  wall: WALLED,
  hit: STRUCK,
  shortcut: CUT,
  leap: LEAPT,
  lead: LEDLONG,
  part: PART,
}
export const remark = (what: Remark, talk: Talk, me: Kart, other?: Kart): string => {
  const old = other && Math.random() < 0.5 ? feud(me.racer.id, other.racer.id) : undefined
  if (old) return old
  const a = other?.racer.what.toLowerCase() ?? ''
  return pickFor(REMARKS[what], {
    ...talk,
    me: me.racer.name,
    who: other?.racer.name,
    what: /^(actual|never)/.test(a)
      ? a.startsWith('never')
        ? 'a burr'
        : 'an actual chip'
      : `${/^[aeiou]/.test(a) ? 'an' : 'a'} ${a}`,
    speed: `F${Math.round(Math.max(18, me.speed) * 60).toLocaleString('en-US')}`,
  })
}

const HEADS = {
  won: ['First article approved!', 'To print!', 'Ship it!', 'Accepted, no notes!'],
  good: ['Within tolerance', 'Bottom of the band', 'Passes, if you hold it right', 'Good side out'],
  fair: ['Needs rework', 'Use as is', 'Concession requested', 'Fits with a mallet'],
  bad: ['Scrap', 'Paperweight', 'Training part', 'Doorstop, approved'],
}
/** The tag tied on to it. */
const TAGS = {
  won: [
    'This is to certify that somebody drove it. Certificate valid until read.',
    'Conforms to drawing, revision, and gut feeling.',
    'Fully traceable, apart from lap two.',
    'Perfect. The customer will ask for a discount on the next one.',
    'Conforms. All {features} features, including the ones nobody can measure.',
    '{ops} of {ops} operations, and no extra ones. Unheard of.',
    '{undercuts} undercuts from the wrong side. Good side out.',
  ],
  good: [
    'Accepted. Pack it with the good side up.',
    'In tolerance on a warm day.',
    'Good part. Nobody will ever mention it again.',
    'Passed on the second measurement. We do not discuss the first.',
    'Good part. {binned}% of the metal disagrees.',
    'Passed. The {gap} mm gap was checked with a {gap} mm shrug.',
  ],
  fair: [
    'Rework: remove 0.1 of driver and try again.',
    'Can be saved with a bigger bolt.',
    'Within tolerance of a different part.',
    'Customer has been asked if they really need that surface.',
    'Rework: turn it back over, repeat op 10 to op {flipat}, say nothing.',
    'Usable, if nobody looks into the {pocket} mm pocket.',
    'Missing: one hole. {holes} on the drawing. Somebody count again.',
  ],
  bad: [
    'Cause: operator. Corrective action: different operator. Same operator.',
    'Hold for review, then hold for ever.',
    'Root cause analysis: gravity, walls, everybody else.',
    'Please do not put this one back on the shelf. We know about the shelf.',
    'It is now the setup piece. Every shop needs one.',
    'Scrap. That was a {billet} billet once. It had a future.',
    'Cause: held by {unheld}. Corrective action: a vise.',
    'Scrapped at op {lastop}. It is always op {lastop}.',
    'Reject. {cbores} counterbores, and the screws still stick out.',
  ],
}
type Grade = keyof typeof HEADS
const grade = (place: number): Grade => (place === 1 ? 'won' : place <= 3 ? 'good' : place <= 6 ? 'fair' : 'bad')
export interface Report {
  head: string
  /** What the paper is called. */
  paper: string
  /** Characteristic, what it should be, what it was, and what happens now. */
  rows: Array<[string, string, string, string]>
  verdict: string
  sign: string
}
const upTo = (n: number, list: Array<[number, string]>) => list.find(([m]) => n <= m)?.[1] ?? list[list.length - 1][1]
/** Everything the inspector wrote down about the race. */
export const report = (
  place: number,
  stats: { falls: number; walls: number; hits: number; shortcuts: number; drift3: number; rough: number },
  laps: Array<number>,
  talk: Words,
): Report => {
  const g = grade(place)
  const spread = laps.length > 1 ? Math.max(...laps) - Math.min(...laps) : 0
  const rows: Report['rows'] = [
    [
      'Wall contacts',
      '0',
      String(stats.walls),
      upTo(stats.walls, [
        [0, 'Suspiciously clean'],
        [2, 'Polish it out'],
        [6, 'Call it a texture'],
        [99, 'That is a knurl'],
      ]),
    ],
    [
      'Drops',
      '0',
      String(stats.falls),
      upTo(stats.falls, [
        [0, 'Never left the table'],
        [1, 'Drop test passed'],
        [3, 'Dent, see photo'],
        [99, 'Now a floor part'],
      ]),
    ],
    [
      'Struck by others',
      '0',
      String(stats.hits),
      upTo(stats.hits, [
        [0, 'Nobody noticed you'],
        [2, 'Normal handling'],
        [5, 'Pack better'],
        [99, 'Ask what you did'],
      ]),
    ],
    [
      'Lap repeatability',
      '±0.05',
      `±${(spread / 2).toFixed(2)}`,
      upTo(spread, [
        [0.6, 'Check the gauge'],
        [2, 'Capable process'],
        [5, 'Warm-up effect'],
        [999, 'Three operators?'],
      ]),
    ],
  ]
  if (stats.shortcuts) rows.push(['Unprogrammed moves', '0', String(stats.shortcuts), 'Optimised, you say'])
  else if (stats.drift3) rows.push(['Side load', 'low', `${stats.drift3} big drifts`, 'Tool still in one piece'])
  return {
    head: pick(HEADS[g]),
    paper:
      g === 'won'
        ? 'Certificate of conformance'
        : g === 'good'
          ? 'Inspection report'
          : g === 'fair'
            ? 'Rework ticket'
            : 'Reject tag',
    rows,
    verdict: pickFor(TAGS[g], talk),
    sign: pick([
      'Signed: illegible, as per procedure',
      'Signed: G. Toleranz',
      'Signed: whoever was here',
      'Signed on behalf of somebody at lunch',
      'Signed before the race, to save time',
    ]),
  }
}
export const RECORDS = [
  'new record! It goes in the quote for the next one',
  'new record! Nobody saw it, so do it again',
  'new record! The setup sheet will never say how',
]

/** More names for corners. The first of each row is what the road builder calls it. */
const CORNERS: Record<string, Array<string>> = {
  'Face Mill Flats': ['Parallel Parade', 'Fly Cut Avenue'],
  'High Plains': ['Stock To Leave', 'Top Of Stock'],
  'Datum Drive': ['Primary Datum', 'Measured From Here'],
  'Sunny Side': ['Cosmetic Face', 'Do Not Scratch'],
  'Upper Deck': ['Clearance Plane', 'Safe Z'],
  'Skim Cut': ['Spring Pass', 'Half A Thou'],
  Underworld: ['Second Setup', 'Soft Jaw Side'],
  'Dark Side': ['Not On Drawing', 'Unmachined'],
  'Upside Down Under': ['Flip And Pray', 'Coolant Side'],
  'Op 2': ['Op 2, Again', 'The Other Vise'],
  'Wall Ride': ['Side Load', 'Full Flute'],
  'North Face': ['Deflection', 'Tall Wall Blues'],
  'Side Mill': ['Climb Cut', 'Conventional'],
  'Sheer Cut': ['Chatter Alley', 'Loud Bit'],
  'Edge Case': ['Untoleranced', 'See Note 4'],
  'Vertical Limit': ['Z Overtravel', 'Out Of Reach'],
  'Pocket Dive': ['Helical Entry', 'Ramp Angle 3'],
  'Deep Pocket': ['Long Reach', 'Chip Soup'],
  'Inside Job': ['Corner Radius', 'Rest Machining'],
  'The Cavity': ['No Way Out', 'Where Taps Go'],
  'Over the Edge': ['Break Edge', 'Lead Out'],
  'Broken Edge': ['Sharp, Sorry', 'First Aid Bend'],
  'Chamfer Roll': ['0.5 x 45', 'Size Not Given'],
  'The Drop': ['Unclamp Point', 'Rapid Down'],
  'Deburr Bend': ['Burr’s House', 'File It Later'],
}
const CORNER_NOTES = [
  'REV C',
  'DO NOT RUN, TEST',
  'FEED HOLD READY',
  'SEE NOTE 4',
  'ASK NIGHT SHIFT',
  'TOOL SHOULD FIT',
  'WAS OK IN CAM',
  'GARY IS WATCHING',
  'LAST OFFSET: ?',
  'NOT TO SCALE',
  'BY EYE',
]
/** The same, where the plan is known. Twenty-odd letters is what a board holds. */
const BOARD_NOTES = [
  'BILLET {billet}',
  '{binned}% OF IT IS CHIPS',
  'HELD BY {unheld}',
  '{features} FEATURES, ALL FINE',
  'ONE Ø{onetool} DID ALL THIS',
  '{ops} OPS, NO APOLOGIES',
  'NARROWEST GAP {gap}',
  'STEPOVER {sidestep}. BREATHE',
  'TURN IT OVER AT OP {flipat}',
  'S{rpm}. HOLD YOUR HAT',
  'SLOWEST FEED F{slow}',
  'SMALLEST CUTTER Ø{little}',
  'Ø{whip} STICKS OUT {whipd}xD',
  '{milled} HOLES, NO DRILL',
  'AFTER OP {lastop}: LUNCH',
  '{studs} STUDS Ø{studd}',
  '{pockets} POCKETS, NO CHANGE',
  '{sharps} SHARP CORNERS',
  '{cbores} COUNTERBORES',
  'DEEPEST HOLE {deep}',
  '{reachof}: {reach} REACH',
  '{balls} JOBS FOR A BALL MILL',
  '{same} HOLES OF Ø{samed}',
  'THINNEST WALL {wall}',
]
export const boardNotes = (talk: Words) =>
  trueOf(BOARD_NOTES, talk)
    .map((l) => l.toUpperCase())
    .filter((l) => l.length < 31)
/** Renames the corners without touching the course: the same seed always gets the same names. */
export const rename = (signs: Array<{ at: number; name: string; note: string }>, seed: number) => {
  let n = seed
  const next = (k: number) => (n = (n * 16807 + 11) % 2147483647) % k
  for (const s of signs) {
    const more = CORNERS[s.name]
    if (!more) continue
    const i = next(more.length + 1)
    if (i) s.name = more[i - 1]
    if (next(5) < 3) s.note = CORNER_NOTES[next(CORNER_NOTES.length)]
  }
}

/** After the length, on the card of a course nobody drew. */
const MADE = [
  'Nobody has proved it out.',
  'It simulated fine.',
  'Posted at 4:59 on a Friday.',
  'The CAM system seemed confident.',
  'Gouge check: skipped.',
  'Do not read the code.',
  'Optimised for the wrong thing.',
]
const MADE_OF = [
  'Held by {unheld}.',
  '{ops} operations, and this is none of them.',
  '{features} features, no witnesses.',
  'Mind the {gap} mm gap.',
  '{setups} setups, one start line.',
  'The billet was {billet}. You are late.',
]
export const madeFor = (talk: Words, seed: number) =>
  steady([...MADE, ...(fits('{features}', talk) ? trueOf(MADE_OF, talk) : [])], seed)
