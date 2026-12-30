/** Names, jobs, thoughts and other words for the people and buildings of the town, picked with seeded dice. */
import { must } from '../../../core/must'
import { cards } from '../plan/lore'
import type { IconName, Tone } from '../../../core/icons'

type R = { next: () => number }
const pick = <T>(r: R, list: ReadonlyArray<T>): T => list[Math.floor(r.next() * list.length)]!

const FIRST = [
  'Mitch',
  'Dolly',
  'Bernard',
  'Collette',
  'Chuck',
  'Reema',
  'Tapan',
  'Millie',
  'Faye',
  'Drew',
  'Burt',
  'Shimon',
  'Gage',
  'Carbida',
  'Ty',
  'Gwen',
  'Otto',
  'Nell',
  'Ingrid',
  'Ramón',
  'Yuki',
  'Priya',
  'Lars',
  'Bronagh',
  'Viktor',
  'Abena',
  'Mateo',
  'Sigrid',
  'Hank',
  'Wanda',
  'Philippa',
  'Axel',
  'Rowena',
  'Dov',
  'Hexa',
  'Imre',
  'Rosalind',
  'Bram',
  'Tilde',
  'Marguerite',
  'Osei',
  'Pim',
]
const LAST = [
  'Burrwell',
  'O’Runout',
  'Chamferlain',
  'Filletti',
  'Swarfson',
  'Endmill',
  'Toleranz',
  'Vise-Jones',
  'Spindler',
  'McChatter',
  'Tapper',
  'Von Bore',
  'Datumsson',
  'Feedrate',
  'Kerf',
  'Gibb',
  'Parallelopoulos',
  'Knurlington',
  'Coolantz',
  'Reamer',
  'Shimizu-Shim',
  'de Burr',
  'Cutter-Comp',
  'Radiusz',
  'Stepover',
  'Backlash',
  'Loosefit',
  'Bankhead',
  'von Quill',
  'Pressfitt',
  'Taperton',
  'Overtravel',
  'Dykem',
  'Shank',
  'Wringer',
  'Tramm',
  'Halfthou',
  'Countersinclair',
]
const JOBS = [
  'Senior Deburrer',
  'Assistant Edge Finder',
  'Swarf Sommelier',
  'Fillet Mignon Chef',
  'Datum Whisperer',
  'Part-time Shim',
  'Chatter Therapist',
  'Coolant Barista',
  'Tolerance Coach',
  'Runout Coach, 5K and up',
  'Burr Barber',
  'Certified Eyeballer',
  'Feeds & Speeds Dating Host',
  'G-code Poet',
  'Professional Overhang',
  'Gauge Block Jeweler',
  'Vice President of Vises',
  'Thread Influencer',
  'Rapid Move Courier',
  'Tool Crib Librarian',
  'Surface Finish Critic',
  'Second-op Specialist',
  'CMM Fortune Teller',
  'Retired Drill Bit',
  'Union Rep, Local M8',
  'Air Cut Instructor',
  'Keeper of the Good Parallels',
  'Drawing Note Archaeologist',
  'Soft Jaw Tailor',
  'Lost 10 mm Investigator',
  'Post Processor Exorcist',
  'Night Shift Historian',
  'Optional Stop Steward',
  'Tribal Elder, Fixtures',
  'Rev D Grief Counsellor',
  'Chip Conveyor Lifeguard',
  'Tap Extraction Midwife',
  'Title Block Novelist',
  'Estimator (wanted)',
  'Tram Conductor. The other tram',
  'Bubble Level Sommelier',
  'Junior Doorstop',
]
const THOUGHTS = [
  'Rent is up 0.02 mm again.',
  'I heard they are coming back for a finishing pass. Nobody tell the kids.',
  'My therapist says I have boundary conditions.',
  'Measured twice. Still late.',
  'They said “break all sharp edges”. So I broke up with Edgar.',
  'If the sky starts spinning at 12,000 rpm, get inside.',
  'My apartment is ±0.1 of what the listing said.',
  'I live in an M6 hole. Cozy, but the neighbors are close-pitch.',
  'There is no road out of the pocket. I have checked. Twice.',
  'We moved here for the fillets.',
  'He is not my type. Too much runout.',
  'Somebody left a chip in the elevator again.',
  'Do you ever think we are just… stock allowance?',
  'I am perpendicular to that idea within 0.05.',
  'The view from Datum A is nice, but everyone references it.',
  'Is it raining coolant or is it just Tuesday?',
  'My ex was a slot drill. Plunged right in.',
  'I am not lost. I am in a floating zero.',
  'Great schools here. Very concentric.',
  'They promised a helical ramp. We got a peck cycle.',
  'I bought at Ra 3.2. Now it is all Ra 0.8 people.',
  'My dog is a burr. Do not pet him.',
  'Commute was fine until someone hit feed hold.',
  'I told the mayor: more work offsets, fewer meetings.',
  'I have been in tolerance my whole life and what did it get me?',
  'The wife says I am all roughing, no finish.',
  'You can see the whole vise from up there.',
  'Tuesday: dodged a rapid. Wednesday: also.',
  'My landlord calls it “reclaimed aluminum”.',
  'I asked for a clearance fit. This is a transition.',
  'We do not talk about the drip tray.',
  'Someday I will be a fixture in this town.',
  'It is not a dent, it is a feature. We have a tag for it and everything.',
  'Forecast: scattered chips, clearing by second op.',
  'The estimator is my brother. He said he would be five minutes. That was in spring.',
  'I asked for the drawing. They sent a photo of a screen with the drawing on it.',
  'The customer’s nephew drew my kitchen. The oven opens into the wall.',
  'I am not late. I am dwelling.',
  'He said “that’s how we’ve always done it” and then the ladder went.',
  'We have one good parallel. It is under the washing machine.',
  'I only came to this street to deburr something.',
  'My husband snores at 8,000 rpm. If I open the window it stops.',
  'They modelled my balcony but not a door to it.',
  'I proposed. She asked for a first article.',
  'Everything in my apartment is to print. Nobody can find the print.',
  'Do not lean on that wall. It is thinner than it looks, and it looks thin.',
  'I broke a tap on Friday. I still hear it.',
  'You never forget your first crash. The door does not either.',
  'My mother calls every tool “the drill”.',
  'I have two jobs. One is explaining the other one to accounts.',
  'Somebody wrote “OK” on the wall in marker. Nobody knows what it is about. We are all calmer.',
  'I went to evening classes in GD&T. Now I cannot enjoy a picnic.',
  'He is a lovely man but he measures with the wrong end.',
  'I bought a house on a parting line.',
  'They say the grass is flatter on the other side.',
  'My son wants to be a five-axis. We said finish three first.',
  'I was told this street would be done in one setup.',
  'Never trust a man with a clean bench.',
  'I named the twins Upper and Lower Limit.',
  'I cannot come out tonight, I am holding something for somebody.',
  'I was going to complain, but the form asks for a datum.',
  'We were happy until he bought a height gauge.',
]
const DRIVER = [
  'The freeway is just a G1 with ambition.',
  'I have been behind this van since the roughing pass.',
  'Lane is 0.9 mm. Van is 0.9 mm. Wish me luck.',
  'I only turn right. Climb milling.',
  'My satnav says “G28” and I am scared.',
  'Zero to sixty millimeters in four seconds.',
  'I brake for burrs.',
  'Late for a meeting that should have been a G-code comment.',
  'This roundabout is concentric with the last one. I am sure of it.',
  'Parked on Datum B once. Never again.',
  'Turned left once. Conventional. Never again, the noise.',
  'The car is on its third set of inserts.',
  'I took the short way. It was a rapid. I have no mirrors now.',
  'Mechanic says it needs a new spindle. It is a hatchback.',
  'I do not do roundabouts. I do circular interpolation.',
  'That was not a speed bump. That was a clamp.',
  'Full tank of way oil and nowhere to be.',
  'Reversing sensor is an edge finder. It works once.',
  'I have right of way. It is on the drawing.',
]
const CARS = [
  'Ford Fillet',
  'Toolyota Corolla',
  'Volkswagen Pocket',
  'Mini Mill',
  'Tesla Model T-slot',
  'Chamfer 911',
  'Fiat Counterbore',
  'Honda Spindle',
  'Boreghini',
  'Mazda M6x1.0',
  'Jeep Collet',
  'Audi A4 (±0.02)',
  'Range Runout',
  'Subaru Outboard',
  'Citroën Datum C',
  'Nissan Tapped Hole',
  'Volvo 40 Taper',
  'Renault Kerf',
  'Škoda Ra 1.6',
  'Peugeot 3+2',
]
const HOUSEHOLD = [
  'Two adults, three burrs',
  'A retired tap and his wife',
  'Students. So many students',
  'One very quiet gauge block',
  'Listed as “deburred”. It is not',
  'Seven flatmates, one datum',
  'Nobody since the last tool change',
  'A family of dowel pins',
  'Two dowels and the hole between them',
  'A tap, half of him still in Tuesday',
  'A widow and eleven soft jaws',
  'The estimator’s other family',
  'Three apprentices, no bucket',
  'A programmer. Curtains drawn since 2016',
  'Somebody who works nights and wants you to know',
  'One cat, two dogs, zero return',
]
const HOME_NOTES = [
  'Rent: 0.42 mm a month, bills not included.',
  'EPC rating: 6061-T6.',
  'Walls 3 mm thick. You hear everything.',
  'South-facing, except during a 180° flip.',
  'Damp. It is the coolant.',
  'Original 2 mm fillets throughout.',
  'Within walking distance of the bore.',
  'Sold as seen. Sold as machined.',
  'The sixth-axis view costs extra.',
  'Planning permission refused: thin wall.',
  'Bathroom is a blind hole. Mind your head, then mind your feet.',
  'Neighbors above, below and slightly overlapping. Gary has written.',
  'Front door is H7. Post is h6. Newspaper needs a mallet.',
  'Previous owner left the clamps on.',
  'No right angles. The agent calls it draft.',
  'Kitchen has never been probed.',
  'Heating is one lamp and a coolant heater. Smells of Monday.',
  'Comes with a drawing. The drawing is of next door.',
  'Bedroom two is a relief groove.',
  'Loft converted, from imperial.',
  'The crack is a parting line. The crack is a parting line. The crack is',
]
const OFFICES = [
  'Overhang & Partners LLP',
  'Bank of Tolerance',
  'Chatter Media Group',
  'Cutter Radius Compensation Ltd',
  'Department of Finish',
  'Feeds & Speeds Consulting',
  'Institute of Runout',
  'Fixture Capital',
  'GD&T&T Telecom',
  'Zero Return Insurance',
  'Undercut Records',
  'Ministry of Datums',
  'Hoffman, Haas & Hole',
  'Helical Interpol',
  'Backlash Recruitment',
  'Last Hole Taps, Head Office',
  'Wringer & Wringer, Divorce',
  'Sticky Note Archive (Central)',
  'Loose Fit Logistics',
  'Rev D Reprographics',
  'The Estimator’s Office',
  'Blind Hole Ventures',
  'Third Shift Media',
  'Deviation & Waiver, Notaries',
  'Scallop & Stepover, Architects',
  'Nobody’s Fault Inc.',
]
const OFFICE_NOTES = [
  '400 people, one working coffee machine, zero chip evacuation.',
  'Nobody knows what floor 7 does.',
  'Elevator inspected with a feeler gauge.',
  'Now hiring: anyone who can read a drawing.',
  'The tower leans 0.03. The brochure says 0.',
  'Synergy measured quarterly on the CMM.',
  'Open plan. Open pocket. Open to offers.',
  'The meeting about shorter meetings is in its third day.',
  'They print everything, sign it, scan it, and lose it in both places.',
  'A board by the door says “DAYS SINCE LAST REVISION: 0”.',
  'The good chair is chained to a radiator.',
  'Their product is confidence. It ships without tolerances.',
  'One spreadsheet runs the whole building. Its author retired.',
  'Everybody here is “just waiting for the drawing”.',
  'The plant in reception is swarf. Nobody has watered it. It is thriving.',
  'Fire exit is a transition fit. They have practiced.',
  'The quote says 4 hours. It has said so since it was built.',
]

export const street = (r: R) =>
  `${pick(r, ['Burr', 'Chamfer', 'Fillet', 'Reamer', 'Spindle', 'Collet', 'Shim', 'Kerf', 'Dowel', 'Swarf', 'Tap', 'Knurl', 'Gauge', 'Arbor', 'Broach', 'Bore', 'Datum', 'Pocket', 'Slotting', 'Quill'])} ${pick(r, ['Street', 'Lane', 'Row', 'Avenue', 'Way', 'Close', 'Terrace', 'Crescent'])}`

export interface Card {
  icon: IconName
  tone?: Tone | undefined
  title: string
  sub: string
  text: string
  /** What the part has to do with it. */
  why?: string | undefined
  /** What is going on right now; asked again and again. */
  live?: (() => string) | undefined
  lives?: string | undefined
  works?: string | undefined
  follow?: boolean | undefined
  /** A joke about what `live` says. */
  aside?: (() => string) | undefined
  /** Their day: when, what, and whether it is over. */
  day?:
    | (() => Array<{
        from: number
        to: number
        at: string
        text: string
        kind: string
        state: 'done' | 'now' | 'going' | 'later'
      }>)
    | undefined
}
const roll = (id: number, salt: number) => {
  let h = Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}
const from = <T>(id: number, salt: number, list: ReadonlyArray<T>): T => list[Math.floor(roll(id, salt) * list.length)]!
const AGAIN = [
  'You again. Hello. You have something in your teeth. It is a tree.',
  'We spoke already. I have told everyone. Nobody believes me.',
  'Third time now. Are we friends? I have never had a big one.',
  'If you are going to keep doing that, bring cookies.',
]
/** Somebody's name. Those who live together share the second half. */
export const named = (id: number, family: number) => `${from(id, 2, FIRST)} ${from(family, 3, LAST)}`
/** The same person looks the same every time; what they say changes. */
export const citizen = (id: number, panic: boolean, local: string | null | undefined, times: number): Card => ({
  icon: from(id, 1, [
    'wrench',
    'screwdriver',
    'person-simple-walk',
    'chef-hat',
    'palette',
    'hard-hat',
    'briefcase',
    'microscope',
    'detective',
    'person-simple-tai-chi',
  ]),
  title: `${from(id, 2, FIRST)} ${from(id, 3, LAST)}`,
  sub: `${from(id, 4, JOBS)}, ${from(id, 5, ['19', '27', '34', '41', '52', '68', '73'])}`,
  text: panic
    ? from(id, 6 + times, [
        'AAAAAAAAH',
        'I KNEW IT WAS A ROUGHING PASS',
        'NOT THE FILLETS',
        'WHERE IS THE E-STOP',
        'I LEFT THE KETTLE ON',
        'IS IT TUESDAY ALREADY',
        'WHO SET THE WORK OFFSET',
        'IT WAS FINE IN SIMULATION',
        'FEED HOLD! FEED HOLD!',
        'SAVE THE GOOD PARALLELS',
        'THIS IS WHY WE HAVE A DOOR',
      ])
    : times !== 0
      ? AGAIN[Math.min(times - 1, AGAIN.length - 1)]!
      : (local ?? from(id, 6, THOUGHTS)),
})
export const BUS_LINES = ['G54', 'G41', 'M30', 'M6', 'T1', 'G28', 'M08', '3+2', 'N4710']
export const BUS_ENDS = [
  'the edge',
  'the other edge',
  'Datum A',
  'the bottom of the pocket',
  'wherever the driver lives',
  'Scrap Bin (express)',
  'Op 2, change here',
  'Safe Z',
  'Not In Service, Like The Fifth Axis',
  'Deburring, all stops',
  'See Note 4',
]
export const driver = (id: number, kind: string): Card => ({
  icon:
    (
      {
        bus: 'bus',
        taxi: 'taxi',
        van: 'van',
        lorry: 'truck',
        ambulance: 'ambulance',
        bike: 'bicycle',
      } satisfies Record<string, IconName>
    )[kind] ?? 'car',
  title: kind === 'bus' ? `Bus ${from(id, 1, BUS_LINES)} to ${from(id, 2, BUS_ENDS)}` : from(id, 1, CARS),
  sub: `Driven by ${from(id, 3, FIRST)} ${from(id, 4, LAST)}`,
  text: from(id, 5, DRIVER),
  follow: true,
})
const POKED = [
  'Somebody knocked. It was a finger the size of the sky.',
  'They have put up a sign: PLEASE DO NOT POKE.',
  'The sign has been poked. The family is considering a moat.',
  'The moat is finished. It did not help, did it?',
  'They have moved out. The house is yours now. Rent is due Friday.',
]
export const home = (id: number, name: string, cliff: boolean, times: number): Card => ({
  icon: cliff ? 'person-simple-hike' : 'house',
  title: name,
  sub: from(id, 1, HOUSEHOLD),
  text:
    times !== 0
      ? POKED[Math.min(times - 1, POKED.length - 1)]!
      : cliff
        ? from(id, 2, [
            'Great light. Terrible for frisbee.',
            'The mailman resigned. By falling.',
            'Do not sleepwalk.',
            'The front step is a long one.',
            'Soup is served quickly here, before it leaves.',
            'All the pictures hang straight. From the ceiling.',
          ])
        : from(id, 2, HOME_NOTES),
})
export const office = (id: number, name: string, times: number): Card => ({
  icon: 'building-office',
  title: from(id, 1, OFFICES),
  sub: name,
  text:
    times !== 0
      ? [
          'Reception asks if you have an appointment.',
          'Your visitor badge is ready. It is one tenth of a millimeter wide.',
          'They have promoted you so you will stop.',
        ][Math.min(times - 1, 2)]!
      : from(id, 2, OFFICE_NOTES),
})
const SHOPS = [
  'The Daily Grind',
  'Chip Shop (aluminum)',
  'Bolt & Nut, Patisserie',
  'Tap House',
  'Burr King',
  'Fillet o’ Fixture',
  'Thread Count, Linens',
  'Lathe Night Kebab',
  'Shim Sum',
  'The Collet Closet',
  'Pret a Milling',
  'Knurl & Sons, Barbers',
  'The Crib. Ask, Sign, Wait',
  'First Article Bakery',
  'G41 Barbers',
  'Offset Bookshop',
  'Loose Fit Tailors',
  'Press Fit Tailors',
  'Dull & Daughters, Scissors',
  'Peck & Retract, Realtors',
  'Soft Jaw Diner',
  'M00 Coffee',
  'Third Angle Photography',
  'Surface Plate & Kitchen',
  'One 10 mm Left',
  'Rework & Remnants',
  'The Good Parallels, Antiques',
]
const SHOP_NOTES = [
  'Everything here is reduced. By 0.2.',
  'Buy two, get one within tolerance.',
  'No returns on roughed goods.',
  'Best before second op.',
  'The coffee is 8% emulsion. You get used to it.',
  'They only take exact change. Exact to three places.',
  '“Back in 5 minutes”, says a sign with an inspection date on it.',
  'Everything on the top shelf is imperial.',
  'The scales are calibrated. The shopkeeper is not.',
  'They sell it by the piece. You buy the setup.',
  'Minimum order: one. Price of one: four hundred.',
  'The door says PULL. It is a pull stud. You need a special key.',
  'Free delivery, to the wrong building, on time.',
  'Sample packs only. The rest is on the boat.',
  'Customer’s own material accepted. Customer’s own opinions extra.',
  'Open until the tool breaks.',
]
export const shop = (id: number, name: string, times: number): Card => ({
  icon: 'storefront',
  title: from(id, 1, SHOPS),
  sub: name,
  text:
    times !== 0
      ? [
          'You are blocking the daylight. All of it.',
          'If you buy something you may stay.',
          'We called security. Security is also 0.1 tall.',
        ][Math.min(times - 1, 2)]!
      : from(id, 2, SHOP_NOTES),
})
/** Nobody lives here. */
export const bare = (at: { x: number; y: number; z: number }, times: number): Card => ({
  icon: 'square',
  title: 'Bare aluminum',
  sub: `X ${at.x.toFixed(2)}  Y ${at.y.toFixed(2)}  Z ${at.z.toFixed(2)} mm`,
  text: [
    'Green belt. Well, gray belt. Protected since the finishing pass.',
    'Still aluminum.',
    'You could build a very small shed here. Gary would find out.',
    'The realtor calls this “open plan”.',
    'Aluminum. In case you were wondering.',
    'Surface finish: you just touched it. Lower.',
    'Nobody has looked at this bit since the CMM. It is blushing.',
    'Unallocated. The drawing says “no features this side”. It sounds sad about it.',
    'Somebody has scratched “J.T. loves 6061” here.',
    'Ideal for a picnic, a plaque or a counterbore.',
    'You are now the only fingerprint for miles.',
  ][times % 11]!,
})
export const landmark = (name: string, times = 0): Card => {
  const more = [
    ...(cards.get(name) ?? [LANDMARKS[name] ?? 'Four stars. Smaller than expected.']),
    ...(PLAQUES[name] ?? []),
    ...REVIEWS,
  ]
  return {
    icon: 'map-pin',
    title: name,
    sub:
      times !== 0 && times < more.length - REVIEWS.length
        ? 'Landmark. There is a second plaque'
        : times !== 0
          ? 'Landmark. From the visitors’ book'
          : 'Landmark',
    text: more[times % more.length]!,
  }
}
const REVIEWS = [
  '★★★★ Went twice. Second time it was 0.02 to the left.',
  '★★ Gift shop only sells the drawing.',
  '★★★★★ Husband measured it. Husband happy. Husband still there.',
  '★ Nobody told us it was imperial.',
  '★★★ Fine, but have you seen the back?',
]
/** For whoever reads on. */
const PLAQUES: Record<string, Array<string>> = {
  'Bearing Bowl': ['Capacity 8,000, if everybody breathes out.', 'The away end is a slip fit. They always get out.'],
  'Bearing Fair': ['Ghost train closed: the ghost failed its runout test.'],
  'Spindle Aerospace': ['One small step. One very large stepover.', 'Three rockets lost. Two of them were fixtures.'],
  'Temple of Datum A': [
    'Please remove shoes, watches and doubts before touching the datum.',
    'Datum B has a smaller temple round the back. They do not visit.',
  ],
  'Cemetery of Broken Taps': [
    '“1/4-20. He went in straight. He did not come out.”',
    '“EASY-OUT. He went in to help.”',
    '“HE WAS THE LAST HOLE OF 400.”',
    '“M8. Somebody tried a 3/8.”',
  ],
  'Our Lady of Perpetual Rework': ['The spire has been redone four times. That is the point.'],
  'Lake Coolant': ['Depth: topped up on Fridays.'],
  'Monument to the First End Mill': [
    'Unveiled in the first setup. Re-unveiled in the second, upside down.',
    'His last words were a rising tone.',
  ],
  'Clearance Bridge (H7/g6)': ['Opened by the mayor, who slid straight through.'],
  'Zero-Zero International (G54)': [
    'Passengers for G55: it is the same airport, moved over.',
    'Lost luggage: check G53.',
  ],
  'Runout Wind Farm': ['Generates enough electricity to run the fan that turns it.'],
  'Big Bore': ['Loses a minute a year. It is found and put back by hand.'],
  'Castle Counterbore': ['Never taken by force. Once by a 10 mm socket.'],
  'Radio Chatter 88.2': ['Next: an hour of one long note, then traffic.'],
  'Phase 2 (delayed since Phase 1)': ['Visitor center opens in Phase 3.', 'The crane has squatters’ rights.'],
  'The Treasury of Scrap Value': ['Contents: 61 cents a kilo. Guarded day and night.'],
  'City Hall': ['Foundation stone laid square. Everything after that is history.'],
  'Tolerance Primary School': [
    'School motto: nobody is perfect. It is on the drawing.',
    'Detention is held at maximum material condition.',
  ],
  'Home of FC Runout': ['The field is flat within 0.02. It is the only thing about them that is.'],
  'Edge Finder Observatory': ['A fifth edge has been announced. It was a hair.'],
}
const LANDMARKS: Record<string, string> = {
  'Bearing Bowl': 'Home of the Bore United. Perfectly round, unlike the defending.',
  'Bearing Fair': 'The wheel turns at 1 rpm. The operator begged for 12,000.',
  'Spindle Aerospace': 'Next launch: whenever Z clears.',
  'Coolant Springs': 'Lie back in warm 8% emulsion. Doctors are baffled.',
  'Temple of Datum A': 'Everything is measured from here. The priests are insufferable about it.',
  'Cemetery of Broken Taps': 'Here lies M3. He was so close to the bottom.',
  'Our Lady of Perpetual Rework': 'Services at first op, second op and scrap.',
  'Lake Coolant': 'No swimming. No fishing. No reading the SDS.',
  'Monument to the First End Mill': '“He plunged, so that we could pocket.”',
  'Clearance Bridge (H7/g6)': 'Always slides, never sticks. Toll: one washer.',
  'Zero-Zero International (G54)': 'All flights depart from the origin.',
  'Runout Wind Farm': 'They wobble a bit. It is in the name.',
  'Big Bore': 'Chimes every hour, on tolerance.',
  'Deburr Island Light': 'Warns ships about sharp edges.',
  'Castle Counterbore': 'Seat of the Duke of M8. Also a gift shop.',
  'Radio Chatter 88.2': 'All vibration, all the time.',
  'Bore Halt (indoors)': 'A station that never gets rained on. Only dripped on.',
  'Bore Halt (the other end)': 'Same as the first one, but you have to look at it backwards.',
  'Control Tower: "climb mill to 60 mm"': 'Two controllers, one window, one sandwich. Do not ask who is winning.',
  'Phase 2 (delayed since Phase 1)': 'There was no Phase 1. That is what is causing the delay.',
  'The Great Bore Falls': 'The water goes down, round, and out of the coolant tray. The gift shop is wet.',
  'The Treasury of Scrap Value': 'Cut from the solid. Behind the door: more solid.',
  'City Hall': 'Open Tuesdays. Closed Tuesdays for calibration.',
  'Tolerance Primary School': 'Class sizes: 30, +0/-1.',
  'River Kerf': 'About one tool wide, all the way down.',
  'The Z-Axis (an elevator)': 'Up, down. It has never asked about X or Y.',
  'Home of FC Runout': 'They always drift wide.',
  'Drip Tray Pond': 'Ducks welcome. Do not drink. Ducks did.',
  'Edge Finder Observatory': 'They have found four edges so far.',
}
export const BANNERS = [
  'WILL YOU MARRY ME, DATUM B?',
  'DEBURR YOUR LIFE',
  'EAT AT THE BORE',
  'SALE: TOLERANCES 50% LOOSER',
  'CLIMB MILLING SAVES LIVES',
  'VOTE CHAMFER / FILLET 2026',
  'IF YOU CAN READ THIS, ZOOM OUT',
  'LOST: 10 mm SOCKET. REWARD.',
  'THERE IS NO SECOND OP',
  'HE SAID FOUR HOURS',
  'TAP GENTLY, LOVE DEEPLY',
  'GARY WAS RIGHT',
  'REV D IS COMING',
  'HAPPY 40th, TEMPORARY SHIM',
  'DO NOT DELETE LINE N4710',
  'WHO MOVED G54?',
  'PLEASE RETURN THE LABEL MAKER',
  'CONGRATULATIONS! IT IS A LEFT-HAND PART',
  'THIS BANNER NOT TO SCALE',
  'HONK IF YOU ARE WITHIN 0.02',
  'COOLANT IS NOT A SOUP',
  'YOUR FLY IS OPEN, DATUM C',
  'ONE MORE PART, THEN HOME',
  'SEE NOTE 4',
  'NOTE 4: SEE BLIMP',
]
export const NEWS = [
  'Mayor denies pocket is “too deep to finish”',
  'Local man finds edge, will not say where',
  'House prices rise to 4 microns a week',
  'Chatter complaint: neighbors told to reduce stickout',
  'Ferry late again, captain blames air cut',
  'Gravity voted best law for ninth year running',
  'Pigeon mistaken for ball nose, both apologize',
  'Council approves third roundabout inside second roundabout',
  'Weather: 40% chance of chips',
  'Scientists: world is flat (within 0.05)',
  'Bus stuck in bore, driver calls it “a light press fit”',
  'New café opens in M4 hole, seats one',
  'Study finds nine in ten fillets feel under-appreciated',
  'Rim express on time; passengers alarmed',
  'Local drill bit walks, then runs, then enters politics',
  'Machine beeps. Whole district pretends not to hear',
  'Man finds setup sheet from 2003. Weeps. It was all there',
  '“Just model it as-is”, says client. As is, it is not',
  'Broken tap removed after nine hours, survivors include everything but the part',
  'Rumour of a second 10 mm socket denied by the first',
  'Operator wins award for not touching anything',
  'Apprentice sent for left-handed coolant returns with some',
  'Nephew who “does CAD” asked to leave, still has admin rights',
  'Drawing revised: the word “approx.” now has a tolerance',
  'Pigeon removed from laser scanner. Pigeon has 4 million points',
  'Part number changed. Everybody who knew the old one honoured with a bench',
  'Chief programmer on vacation. Machines notice',
  'Estimator found. Says he is two minutes away',
  'Archivist opens folder “old”. It is the current one',
  'Rush order canceled as last part comes off. Celebrations muted',
  'Purchasing saves 4 on end mills, spends 900 on Tuesday',
  'Post processor updated. Everyone advised to stand behind something',
  'Two departments agree on a dimension. Bells rung',
  'Label maker still missing. Suspect well labeled',
  'Consultant recommends moving the machine 2 m. Machine recommends otherwise',
  'Survey: 94% do not read notes. The other 6% wrote them',
  'First article passes. Nobody knows what to do now',
  'Calibration sticker found on a sandwich',
  'City to go paperless. Printer hired to announce it',
]
/** Everywhere that is not a home, an office or a shop: the sign over the door, then what is behind it. */
const PLACES: Record<string, { icon: IconName; tone?: Tone | undefined; names: Array<string>; notes: Array<string> }> =
  {
    cafe: {
      icon: 'coffee',
      names: [
        'M00 Coffee',
        'The M01',
        'Blind Hole Bistro',
        'Scallop Height, Seafood',
        'Chip Load, Fish Bar',
        'Traveler’s Rest',
        'The Fifth Axis',
        'Shim Sum',
        'The Drip Tray',
      ],
      notes: [
        'Soup of the day: 8%.',
        'Specials: rack of parallels, slow-tempered, with a peck of pepper.',
        'Pie chart. It is a chart of pies. All of them in tolerance.',
        'Steak done to 58 Rockwell. Ask for it annealed.',
        'Pub trivia Thursday. Round one is always the bore gauge.',
        'Pancakes: flat within 0.05, stack toleranced separately.',
        'Tip: the menu is not to scale.',
        'The chef deburrs the peas by hand.',
      ],
    },
    school: {
      icon: 'graduation-cap',
      names: ['Tolerance Primary School', 'Kerf Grammar', 'St Datum’s', 'Second Op Secondary'],
      notes: [
        'Today: long division, short retraction.',
        'Class photo: 30 nominal.',
        'The bell is a dropped wrench. It works.',
        'Lost property: nineteen hats, one 10 mm. No, now nineteen hats.',
        'Head teacher marks in red, then in concentric circles.',
      ],
    },
    factory: {
      icon: 'factory',
      names: [
        'Washer Works No. 1',
        'Acme Steel-ish',
        'Slightly Smaller Parts Ltd',
        'Overhang & Sons',
        'Burr & Son, Deburring',
      ],
      notes: [
        'Makes the machine that makes the box the machine came in.',
        'Three shifts. The third one denies it.',
        'Certified to a standard. They are finding out which.',
        'Good parts out of the front door. Lessons out of the back.',
      ],
    },
    civic: {
      icon: 'bank',
      names: ['City Hall', 'Department of Datums', 'Tool Crib Library', 'Police, Runout Division'],
      notes: [
        'Take a number. The numbers go to three places.',
        'Form 27B is out of date. So is the form to say so.',
        'The clerk will see you in due course, ±1 day.',
        'Overdue books are reground and returned a little smaller.',
      ],
    },
    fun: {
      icon: 'pinwheel',
      tone: 'violet',
      names: ['Borescope Cinema', 'Vise Yoga', 'Case Hardened Gym', 'Backlash Bowling'],
      notes: [
        'Tonight: He Said Four Hours. Running time: eleven.',
        'Everybody leaves slightly dizzy and concentric.',
        'Members only. Membership is a feeling.',
        'Every ball drifts left. House rule.',
      ],
    },
    farm: {
      icon: 'grains',
      tone: 'gold',
      names: ['Swarf Acre', 'Upper Limit Farm', 'Knurl Meadow'],
      notes: [
        'Rows at 0.8 stepover. Zigzag, the old way.',
        'Eggs graded with a ring gauge. Hen has complained.',
        'Cows face the datum when it is going to rain.',
      ],
    },
    station: {
      icon: 'train-regional',
      names: ['Datum A Junction', 'Bore Halt', 'Z Return'],
      notes: [
        'Trains leave on time. Which time is on the drawing.',
        'The next announcement will be a correction to this one.',
        'Elevator out of order. Elevator says it is a sequencing problem.',
        'Platform 3+2.',
      ],
    },
  }
export const place = (use: string, id: number, name: string, times: number): Card => {
  const p = PLACES[use] ?? must(PLACES.civic, 'civic place')
  return { icon: p.icon, title: from(id, 1, p.names), sub: name, text: from(id, 2 + times, p.notes) }
}
/** For the sign over the door, the same one the card names. */
export const doorName = (use: string, id: number) =>
  from(
    id,
    1,
    use === 'shop' ? SHOPS : use === 'office' ? OFFICES : (PLACES[use] ?? must(PLACES.civic, 'civic place')).names,
  )
