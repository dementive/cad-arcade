/** The newspaper: what the paper knows right now, and the headlines it makes of it. */
import { holidays, pick, pickFor } from '../../../core/shoptalk'

/** What the paper knows right now. */
export interface Now {
  hour: number
  rain: boolean
  chips: boolean
}

const TIMES: Array<[from: number, to: number, lines: Array<string>]> = [
  [
    0,
    4.5,
    [
      'Night shift running lights-out. Night shift would like the light back on',
      'Only one window lit downtown. It is a man looking for line N4710',
      'Spindle left running overnight. Neighbors describe it as “the good kind of hum”',
      'Something fell over in the tool crib. Nobody is going to look until six',
      'Owl spotted. Hoots at F200, retracts',
    ],
  ],
  [
    4.5,
    7,
    [
      'Night shift goes home. Says it was like that',
      'Day shift arrives. Asks who moved zero',
      'Bakery opens. First loaf sent to be measured',
      'Handover meeting: four minutes. Three of them silence',
      'Warm-up cycle begins citywide. Fifteen minutes, then blame',
    ],
  ],
  [
    7,
    9.5,
    [
      'Morning meeting stands. Nobody remembers why they stand',
      'Everybody late for work, blames the backlash on Kerf Lane',
      'School run: thirty children, one datum, no survivors’ sandwiches left',
      'Coffee machine down at Overhang & Partners. Production halted. All of it',
    ],
  ],
  [
    9.5,
    12,
    [
      'First article still in the CMM room. So is Gary',
      'Customer on the phone. Everyone suddenly in the toilet',
      'Estimator says four hours. Estimator seen leaving by the window',
      'Forklift reversing since 9:15. Still reversing',
    ],
  ],
  [
    12,
    14,
    [
      'Lunch. Surface plate “not a table”, reads sign on table',
      'M01 bar reports optional stop taken by everybody',
      'Man eats sandwich over keyboard. Alarm 417 thought to be mustard',
      'Line at First Article Bakery. One loaf, pending approval',
    ],
  ],
  [
    14,
    16.5,
    [
      'Rev D arrives. Four hundred of Rev C look at the floor',
      'Quality asks for “just one minute”. Family informed',
      'Tour of important visitors passes. Everybody deburrs something',
      'Afternoon slump. Two residents found asleep in climb',
    ],
  ],
  [
    16.5,
    19.5,
    [
      'Urgent job arrives at 4:59. It is always 4:59',
      'Everybody leaves exactly on time, a tolerance nobody hits all day',
      'Last cut of the day taken a bit deep. Nobody will say by whom',
      'Machine left “just to finish this one”. It has 900 to finish',
    ],
  ],
  [
    19.5,
    24,
    [
      'Pub trivia: tie-break on the clearance hole for M8. Fighting reported',
      'Tonight at the Borescope: “The Untoleranced”. Rated ±18',
      'Residents asked to keep chatter down after ten',
      'Sunset behind the vise. Romantic, says vise',
      'Late film delayed: projector homing all axes',
    ],
  ],
]
const WET = [
  'Puddles forming in every pocket. Designers asked again about drain holes',
  'Rain expected to stop when somebody changes the filter',
  'Coolant concentration now 4%. Gary is outside with a refractometer and a face',
  'Umbrella stolen, returned, found to be undersize',
  'Tramp oil on the lake. It says it is only passing through',
  'Drains blocked by one very long chip. Rescue ongoing',
  'Smell reported. It is Monday’s',
]
const CHIPPY = [
  'Bird’s nest forms round town hall spire. No bird would',
  'Snowman built. Snowman is sharp. Snowman is recycled',
  'Salt truck stuck in what it was sent to clear',
  'Six-inch chip lands in market. Sold as a lamp',
  'Air guns banned in public. Everyone has one behind their back',
]

/** After the excitement come the forms. Read out in this order, with other news in between. */
const AFTER: Record<string, Array<string>> = {
  mill: [
    'Inquiry opens: who set that work offset?',
    'Inquiry finds G54 was left from the last job',
    'Man who said “it’s only the roughing pass” asked to leave village hall',
    'New hole in town center renamed “feature”. Added to drawing',
  ],
  flood: [
    'Flood goes down. Fish asked to go with it',
    'Insurers define coolant as “weather”, then as “not weather”',
    'Tidemark on town hall framed, dimensioned, toleranced',
  ],
  banana: [
    'Banana removed. Smell remains in tolerance',
    'Commission on Scale publishes report. It is one banana thick',
    'Street renamed Banana Row. Residents of it move to Peel Close',
  ],
  mug: [
    'Coffee ring declared national monument. Runout 0.4',
    'Mug owner writes: “sorry, thought it was a coaster”',
    'Coffee residents still awake',
  ],
  probe: [
    'Probe results in: city is 0.003 taller than expected. Property tax follows',
    'Resident touched by ruby still will not wash that hat',
    'Probe apologizes for double touch',
  ],
  ufo: [
    'Visitors from above left no message, just a quote',
    'Returned cow “very evenly heated”',
    'Experts: craft had no parting line. Turned part suspected',
  ],
  rocket: [
    'Rocket in orbit. Forgot Z clearance on the way',
    'Second stage lands in Peck Close. Deposit not returned',
    'Mission control relieved, asks what mission was',
  ],
  fireworks: [
    'Fireworks over. Dogs submit non-conformance report',
    'One rocket unaccounted for. Residents told to look casual',
    'Safety officer still has all ten fingers, shows them to press',
  ],
}

/** Things that go on whether or not anybody clicks on them. */
const SPORT = [
  'FC Runout 0, Bore United 0. Bore United keep a clean hole',
  'FC Runout lose 4–1. Manager: “we were only 0.03 off, on every shot”',
  'Transfer news: Runout sign a left-winger. He is a mirrored right-winger',
  'Referee checks goal with a height gauge. Goal is under size, play on',
  'Bore United keeper out for six weeks. Bearing wear',
  'Cup final decided on tolerances. Both teams within',
  'FC Runout fans sing for ninety minutes, mostly at 440 hertz, to annoy the spindle',
]
const COUNCIL = [
  'Council meeting: item 1, minutes of the last meeting. Item 2, adjourned',
  'Councillor asks for sharper corners. Reminded that end mills are round',
  'Fillet Party promises softer edges. Chamfer Party promises 45 degrees “and we mean it”',
  'Chamfer / Fillet election too close to call. Recount by CMM',
  'Mayor opens new bridge. Closes it. Checks fit. Opens it',
  'Plan for a sixth axis rejected. “Nobody uses the fifth”',
  'Potholes to be fixed in second op. Second op not scheduled',
  'Tribal knowledge to be written down, council says. Tribe says no',
  'Speed limit now in meters per minute. Everybody speeds up to understand it',
  'Consultation on new road closes. It got one reply: “see note 4”',
  'Temporary shim under town hall celebrates 40 years of service',
  'Budget approved. Nobody has found which revision',
]
const SCHOOL = [
  'Tolerance Primary: sports day won by everybody, within limits',
  'School nativity to feature three wise men and one who read the drawing',
  'Children taught to count: 1, 2, 3, 5, 6. Four is in the note',
  'Pupil divides by zero return. Teacher sent home first',
  'Parents’ evening: all children average, plus or minus',
  'School photo retaken. Somebody was not to print',
]
const CHURCH = [
  'Sermon: “Let he who has never scrapped a part cast the first casting”',
  'Bells ring thirteen. Backlash, says vicar',
  'Harvest festival: forty cans of swarf',
  'Confession line longest since end-of-quarter shipping',
  'Vicar blesses the new spindle. Warranty now unclear',
]
const COURT = [
  'Court: man guilty of measuring from the wrong edge. Sentence starts from the other one',
  'Thief takes every 10 mm in town. Police have a socket set with a hole in it',
  'Police seek man of average size, ±20%',
  'Burglar gets in through clearance hole. Jury asked to consider the fit',
  'Shop fined for selling “hand-made” parts from a five-axis',
]
/** Small ads. */
const ADS = [
  'FOR SALE: ladder, one rung over size. Would suit a tall person once',
  'WANTED: left soft jaw. Right one is lonely',
  'LOST: patience, near the tool crib. Reward',
  'FOR RENT: blind hole, quiet, one way in. No callers after dark',
  'FOUND: M4 screw. Every other screw in town is now under suspicion',
  'FOR SALE: “as new” tap. Two pieces',
  'LESSONS: learn to whistle at spindle frequency. Dogs half price',
  'FREE: one opinion on your fixture. Call Gary. Do not call Gary',
  'SWAP: fifth axis, hardly used, for a decent chair',
  'WANTED: driver for post processor. Must not ask questions of it',
  'DATING: gauge block seeks similar. Flat, quiet, hard to separate',
  'FOR SALE: drawing of house, not to scale. House also not to scale',
  'PIANO TUNER: also spindles. Also marriages',
  'CLEANER: chips evacuated, no job too deep',
]
const WEATHER_WORDS = [
  'Weather: sunny on top, shaded in the pocket, unknown in the bore',
  'Outlook: bright, with a small chance of roughing',
  'Temperature 20.0 °C. Gary has gone out in shorts to celebrate',
  'Temperature 21 °C. Whole city 0.005 longer, feels bloated',
]
const FESTIVE = [
  'Santa stuck in chimney. Drawing said H7. Santa is not h6',
  'Christmas lights on. Somebody has wired them to the E-stop',
  'Carol singers hold one note for an hour. It was the chiller',
  'Mince pies rejected: pastry wall under minimum',
  'Elves unionize, Local M3. Demand taller benches',
  'Tree in main square straight within 0.02. Nobody has mentioned the star',
  'Letter to Santa returned: wrong file format',
  'Reindeer inspected. One nose out of spec, approved by deviation',
  'Snow forecast: brass, turning to stainless on high ground',
  'Presents under tree now 100% inspected. By children, at 5 a.m.',
  'New Year’s resolution announced: 0.001',
]
const FACTS = [
  '{corners} inside corners have no radius. Residents store their brooms there',
  'Thinnest wall in town is {wall} mm. Neighbors know each other’s passwords',
  'Smallest hole measured at Ø{tiny}. Three realtors already inside',
  '{same} holes of Ø{samed} in town. Mailman has given each one a nickname',
  '{sizes} different hole sizes. Plumber found weeping gently',
  '{deep}. Boy shouts into it. Answer expected Thursday',
  'City weighs {mass}. Diet proposed, then lightening pockets',
  '{chips}% of the original billet is gone. Old people keep saying where it was',
  'Main pocket {pocket} mm deep. Echo has started correcting people',
  '{size} on the drawing. “We feel bigger”, says tourist board',
  'All {faces} faces photographed for census. Four blinked',
  'City is a solid {cube} mm. Basement inquiries: 900. Basements: 0',
  'At {thin} mm thick, city holds “no jumping” referendum. Result close. Everyone jumped',
  '{huge} mm end to end. Far end to receive news of the last election shortly',
  '{bore} mm bore now visible from space, says man with ladder',
  'One hole in the entire city, Ø{lone}. Vacation bookings full until March',
]
/** Who dares ask for it gets a story about today, about the shop, or about the part. */
export const gazette = (now: Now | null, talk: Record<string, string | undefined>) => {
  const dice = Math.random()
  if (holidays() && dice < 0.2) {
    return pick(FESTIVE)
  }
  if (now?.rain && dice < 0.5) {
    return pick(WET)
  }
  if (now?.chips && dice < 0.5) {
    return pick(CHIPPY)
  }
  if (now && dice < 0.55) {
    const here = TIMES.find(([a, b]) => now.hour >= a && now.hour < b)
    if (here) {
      return pick(here[2])
    }
  }
  if (dice < 0.7) {
    return pickFor(FACTS, talk)
  }
  return pick([SPORT, COUNCIL, SCHOOL, CHURCH, COURT, ADS, ADS, WEATHER_WORDS][Math.floor(Math.random() * 8)]!)
}
export const aftermath = (what: string) => AFTER[what] ?? []

const FOUND: Record<string, string> = {
  gary: 'Gary found measuring lamp post. Lamp post found wanting',
  socket: '10 mm socket sighted. Every mechanic in town leaves work',
  cat: 'Hill purrs. Geologists quietly change jobs',
  washer: 'Giant eye seen over washer city. Washer city has a mayor for this',
  chip: 'Pilgrims report First Chip has been looked at',
  parking: 'Free parking space found. Line for it now nine blocks long',
  door: 'Tiny door opened. It was the maintenance panel of the world',
  shim: 'Temporary shim discovered holding up everything. Please walk softly',
}
const MEDALS = [
  'Mayor hands you a medal. It is 0.4 across. Try not to breathe in',
  'Finder of the Year is you. There was one entry',
  'Everything hidden is found. City asks you to hide it again, tidily',
]
export const foundNews = (id: string, n: number, of: number) => (n >= of ? pick(MEDALS) : (FOUND[id] ?? null))

/** What each sort of thing sounds like when somebody asks. `{at}` is where, `{why}` is why. */
const DOING: Array<[RegExp, Array<string>]> = [
  [
    /sleep|bed/i,
    [
      'Asleep. Spindle off, coolant off, mouth open',
      'Asleep at {at}. Dreaming of a flat surface',
      'In bed. Feed hold until seven',
    ],
  ],
  [
    /commut|to work/i,
    [
      'On the way to {at}. Early, by one bus',
      'Off to {at}, rehearsing an excuse about backlash',
      'Commuting to {at}. Rapids only, no lunch packed',
    ],
  ],
  [
    /work|job|shift/i,
    [
      'At {at}, looking at a drawing as if it will blink first',
      'Working at {at}, one eye on the clock, the other on Z',
      'At {at}, on hold with the customer',
      'At {at}, moving a pile of parts to where the other pile was',
    ],
  ],
  [
    /school|learn|class|pupil/i,
    [
      'At {at}, learning third-angle projection and biting',
      'At {at}. Double math, single brain cell',
      'In class. Has eaten the good chalk',
    ],
  ],
  [
    /bread|bak/i,
    ['Buying bread at {at}. Wants it square. It is never square', 'At {at}, asking if the rolls are concentric'],
  ],
  [
    /shop|buy|market|grocer/i,
    [
      'At {at} for one thing. Has eleven things. Not the one',
      'Shopping at {at}. Paying in exact change, to three places',
      'At {at}, comparing two identical washers',
    ],
  ],
  [
    /eat|lunch|dinner|breakfast|meal|restaurant/i,
    [
      'Eating at {at}. The soup is 8%, and so is the tip',
      'Lunch at {at}. Optional stop, taken in full',
      'At {at}. Sent the peas back. Runout',
    ],
  ],
  [
    /coffee|cafe|café|drink|pub|bar/i,
    [
      'At {at}. M00. Waiting for somebody to press start',
      'Coffee at {at}. It has a skin. So does the coolant',
      'At {at}, explaining 3+2 to a stranger who wanted a chair',
    ],
  ],
  [
    /friend|visit|meet|date/i,
    [
      'Meeting somebody at {at}. Brought a gauge, in case',
      'On the way to see a friend at {at}. A snug fit, that pair',
      'Visiting {at}. Will leave when the cookies do',
    ],
  ],
  [
    /park|bench|sit|rest/i,
    [
      'Sitting at {at}. The bench is flat. Checked it',
      'At {at}, feeding chips to the pigeons. Aluminum ones',
      'Resting at {at}. Dwell, no programmed end',
    ],
  ],
  [
    /play|swing/i,
    ['Playing at {at}. The game is “rapid”. Everybody loses a hat', 'At {at}, building a smaller city. It has a mayor'],
  ],
  [
    /run|jog|exercise|gym/i,
    [
      'Running round {at}. Slightly eccentric',
      'Jogging to {at}. F400. Heart rate: roughing',
      'Out for a run. Will be back in tolerance by summer',
    ],
  ],
  [/dog/i, ['Walking the dog round {at}. The dog is a burr. Do not pet it', 'Out with the dog. It found an edge']],
  [
    /footbal|match|game|stadium/i,
    ['At {at}, shouting at a referee with a height gauge', 'Watching the match. FC Runout are drifting wide'],
  ],
  [/church|pray|temple/i, ['At {at}. Praying for the last hole', 'At {at}, lighting a candle for a 3 mm tap']],
  [
    /bus|tram|train/i,
    [
      'Waiting at {at}. The schedule is a nominal dimension',
      'On the way to {at}, standing next to somebody with a very long part',
      'Waiting at {at}. Two will come at once, like dowel pins',
    ],
  ],
  [/park(ing|ed)|garage/i, ['Parking at {at}. Transition fit', 'Looking for a space near {at}. Has been since Rev B']],
  [
    /deliver|parcel|post/i,
    [
      'Delivering to {at}. Sorry we missed you, already written',
      'Parcel for {at}. It rattles. It did not rattle this morning',
    ],
  ],
  [
    /repair|fix|maint|clean/i,
    [
      'Repairing {at}. Has three screws left. Started with none',
      'Fixing {at}. Has turned it off and is afraid to turn it on',
    ],
  ],
  [
    /doctor|hospital|clinic/i,
    ['At {at}. Swears it was like that before the vise', 'At {at}. Prescribed rest and a deburring tool'],
  ],
  [
    /drive|car/i,
    ['Driving to {at}. Climb milling only: no left turns', 'In the car, on the way to {at}, behind the same van'],
  ],
  [
    /home/i,
    [
      'At home. Feet up on a 1-2-3 block',
      'At home, not answering. It is Gary',
      'Going home. G28, but not through the vise this time',
    ],
  ],
  [
    /walk|stroll/i,
    [
      'Walking to {at}. Conventional, against the crowd',
      'Strolling to {at}. Feed override 60%',
      'On foot to {at}. The car is in the shop. This is all the shop',
    ],
  ],
]
const REASONS: Array<[RegExp, Array<string>]> = [
  [/hungry|food|eat/i, ['Because it is noon somewhere on the part.', 'Low on material.']],
  [/late/i, ['Late. Will say the probe took long.', 'Late, and it is on the drawing.']],
  [/early/i, ['Early. Nobody has a procedure for that.']],
  [/rain|wet/i, ['Mainly to get out of the coolant.']],
  [/empty|out of|run out|need/i, ['The cupboard was at minimum stock.', 'Kanban card fell off the fridge.']],
  [/bored|fun|free/i, ['Nothing on. The schedule says so in red.', 'It was this or alphabetize the taps.']],
  [/tired/i, ['Tool life exceeded.']],
  [/love|friend|miss/i, ['They wring together nicely.']],
  [/work|shift|job/i, ['It ships Friday. Everything ships Friday.']],
  [/day off|sunday|weekend/i, ['Day off. Approved in writing, twice.']],
]
/**
 * One line for the card of whoever is being asked: what they do, where, and why. Any words will do;
 * the same person at the same thing always says the same. `facts` fills any slots, see shoptalk.
 */
export const describe = (
  activity: string,
  place = '',
  reason = '',
  facts: Record<string, string | undefined> = {},
  seed = 0,
) => {
  const at = place || 'nowhere in particular'
  const mix = (list: Array<string>, salt: number) =>
    list[Math.abs(Math.imul(seed + salt, 0x9e3779b1) >> 8) % list.length]!
  const words = { ...facts, at, why: reason }
  const lines = DOING.find(([test]) => test.test(activity))?.[1].filter((l) => place !== '' || !l.includes('{at}'))
  const text =
    lines && lines.length !== 0
      ? mix(lines, 1)
      : `${activity[0]?.toUpperCase() ?? ''}${activity.slice(1)}${place ? ` at ${place}` : ''}`
  const why = REASONS.find(([test]) => test.test(reason))?.[1]
  const said = text.replace(/\{(\w+)\}/g, (_, k: string) => (words as Record<string, string | undefined>)[k] ?? '')
  return reason ? `${said}. ${why ? mix(why, 2) : `${reason[0]!.toUpperCase()}${reason.slice(1)}.`}` : said
}

/** While it is being built. The planner says what it is doing; this is how the site office writes it down. */
const SITE: Array<[RegExp, Array<string>]> = [
  [
    /^Surveying/,
    [
      'Surveying the part, evicting the burrs…',
      'Surveying the part. It would like a warrant…',
      'Finding zero. Somebody was sitting on it…',
    ],
  ],
  [
    /^Found/,
    [
      'Found {n} features. Zoning them…',
      '{n} features. Four of them were on the drawing…',
      '{n} features found, one missing its receipt…',
    ],
  ],
  [/canal/, ['Digging canals. Mostly they were there already…', 'Filling slots with coolant. Calling them canals…']],
  [
    /streets/,
    [
      'Drawing streets, arguing about parking…',
      'Drawing streets. The turning circle is 6 mm. So is the end mill…',
      'Naming streets. All the good ones were called Kerf…',
    ],
  ],
  [
    /skyline/,
    [
      'Raising the skyline, one shim at a time…',
      'Raising the skyline. Too much stickout, says everybody…',
      'Building offices. Nobody has said what for…',
    ],
  ],
  [/trees/, ['Planting trees, then moving them…', 'Planting trees. Root depth: 2.5 times diameter…']],
  [
    /brackets/,
    ['Hanging things on brackets. Upright…', 'Hanging things on brackets. Two bolts each, one of them real…'],
  ],
  [/lights/, ['Turning on the lights…', 'Turning on the lights. Night shift objects…']],
]
export const siteNote = (text: string) => {
  const n = text.match(/\d+/)?.[0] ?? ''
  return pick(SITE.find(([test]) => test.test(text))?.[1] ?? [text]).replace('{n}', n)
}
