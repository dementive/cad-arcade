/** What the town says about the part it is built on: jokes by kind of part, hidden finds and the stories people tell. */
import { must } from '../../../core/must'
import { pick, type Words } from '../../../core/shoptalk'
import { aftermath, foundNews, gazette, type Now } from './gazette'
import { loreNews, lorePeople } from '../plan/lore'
import type { Card } from './words'
import type { IconName, Tone } from '../../../core/icons'

/** What the city knows about the thing it is built on. All sizes in real millimetres. */
export interface Facts {
  name: string
  x: number
  y: number
  z: number
  holes: number
  faces: number
  /** Real size of one play unit. */
  mm: number
  /** What each feature of the part became. */
  places?: Array<{ what: string; is: string }> | undefined
}

interface Beat {
  who: number
  text: string
  /** What the ticker says once you have heard it. */
  news?: string | undefined
}
interface Saga {
  id: string
  people: Array<{ icon: IconName; tone?: Tone | undefined; name: string; job: string }>
  beats: Array<Beat>
}

/** Stories that go on. Every click on one of these people hears the next bit. */
const SAGAS: Array<Saga> = [
  {
    id: 'gary',
    people: [{ icon: 'ruler', name: 'Gary Toleranz', job: 'City inspector' }],
    beats: [
      {
        who: 0,
        text: 'Do not mind me. I am measuring the sidewalk. It is 0.26 wide. It was 0.26 yesterday. I do not like how calm it is.',
      },
      {
        who: 0,
        text: 'I measured dinner. The peas are out of round. My wife says I can eat them or marry them.',
        news: 'Inspector Gary T. rejects peas',
      },
      {
        who: 0,
        text: 'The town hall is 0.01 taller than the drawing. I have told nobody. I have told everybody.',
        news: 'SCANDAL: town hall 0.01 too tall, says man with caliper',
      },
      {
        who: 0,
        text: 'The mayor asked me to “round it off”. Round. It. Off. I had to lie down on something flat.',
        news: 'Mayor allegedly asked inspector to “round it off”',
      },
      { who: 0, text: 'They have given me a smaller office. It is 0.8 by 0.6. It is a lovely 0.8 by 0.6.' },
      {
        who: 0,
        text: 'I have just noticed my caliper was not zeroed. Since March.',
        news: 'BREAKING: every measurement since March “off by a bit”',
      },
      {
        who: 0,
        text: 'I measured the whole city again. All of it is fine. Worst day of my life.',
        news: 'City found to be perfectly in tolerance. Inspector inconsolable',
      },
      { who: 0, text: 'You are very large. Would you mind standing still for a second?' },
    ],
  },
  {
    id: 'mayor',
    people: [{ icon: 'identification-badge', name: 'Mayor Chamferlain', job: 'Mayor, third setup' }],
    beats: [
      {
        who: 0,
        text: 'There are no potholes in this city. Those are through-holes. Through-holes are infrastructure.',
      },
      {
        who: 0,
        text: 'My opponent says I cut corners. I broke corners. 0.5 by 45, exactly as promised.',
        news: 'Mayor: “I did not cut corners, I broke them”',
      },
      { who: 0, text: 'One hundredth too tall? The town hall stands proud. That is what proud means.' },
      {
        who: 0,
        text: 'I will not resign over one hundredth. Two, we can talk.',
        news: 'Mayor will resign at two hundredths, not before',
      },
      {
        who: 0,
        text: 'We have renamed it the Tall Hall. The drawing now agrees with us. That is called leadership.',
        news: 'Town hall renamed Tall Hall. Problem declared solved',
      },
      {
        who: 0,
        text: 'Re-elected! Turnout was 100 percent. Runout was 3.',
        news: 'Mayor wins again. Only name on the ballot, still a surprise',
      },
      { who: 0, text: 'Between us: I do not know what is under the city. Nobody will tell me. I hear music.' },
    ],
  },
  {
    id: 'romance',
    people: [
      { icon: 'flower', tone: 'rose', name: 'Dolly Pinn', job: '6 m6, single' },
      { icon: 'circle-dashed', name: 'Boris Holloway', job: '6 H7, also single' },
    ],
    beats: [
      {
        who: 0,
        text: 'I met someone at the reamer class. He is a 6 H7. I am a 6 m6. My mother says it will be tight.',
      },
      {
        who: 1,
        text: 'There is a woman who is six millimeters exactly. I have cleared my weekend. I have also cleared my chamfer.',
        news: 'Two locals seen sharing a coolant with two straws',
      },
      { who: 0, text: 'First date. He was nervous and so was I, so we both expanded a little. We blamed the weather.' },
      {
        who: 1,
        text: 'I wrote her a poem in G-code. It is one rapid to her and then feed moves for ever.',
        news: 'Poem in G-code runs first time. Poet as surprised as anyone',
      },
      { who: 0, text: 'My ex turned up. A 6 mm bolt. All thread, no commitment.' },
      {
        who: 1,
        text: 'The bolt challenged me to a duel. He went straight through and out the other side. He is fine. He is on the floor somewhere.',
        news: 'Duel ends when one party falls through the other',
      },
      {
        who: 0,
        text: 'He asked. I said yes. The ceremony needs a mallet.',
        news: 'WEDDING: guests asked to bring a mallet',
      },
      {
        who: 1,
        text: 'Married a week. We have not been apart since. Honestly we cannot get apart. Does anyone have a puller?',
        news: 'Newlyweds “inseparable”, fire brigade confirms',
      },
    ],
  },
  {
    id: 'feud',
    people: [
      { icon: 'person-simple-walk', name: 'Burt Burrwell', job: 'Neighbor, left' },
      { icon: 'person-simple-tai-chi', name: 'Rosa Filletti', job: 'Neighbor, right' },
    ],
    beats: [
      { who: 0, text: 'Her hedge is 0.1 over my line. I have a drawing. It is signed. By me.' },
      {
        who: 1,
        text: 'He put up a fence, so I put up a taller fence, so he put up a taller fence. We both live in the dark now.',
        news: 'Fence dispute casts shadow on four streets',
      },
      { who: 0, text: 'She has trained a pigeon to sit on my half. Only my half. It knows where the line is.' },
      {
        who: 1,
        text: 'He called the inspector. The inspector stayed for lunch. He says my table is the flattest he has ever loved.',
        news: 'Inspector ends feud visit engaged to a table',
      },
      { who: 0, text: 'Her hat blew into my garden. I have machined it flat. Let us see how she likes that.' },
      {
        who: 1,
        text: 'He gave the hat back. It is extremely flat. It is the best hat I have ever had. I sent a pie.',
        news: 'Hat returned. Pie sent. Experts urge caution',
      },
      {
        who: 0,
        text: 'The pie was round within 0.05. I am not crying, it is mist from the coolant. The fences are coming down.',
        news: 'Fences down. Residents see sun, complain about sun',
      },
      {
        who: 1,
        text: 'We share the hedge now. But new people moved in, and their hedge is 0.1 over. We have a drawing.',
        news: 'FEUD: two retirees united against third retiree',
      },
    ],
  },
  {
    id: 'keith',
    people: [{ icon: 'package', name: 'Keith Rapid', job: 'Courier' }],
    beats: [
      { who: 0, text: 'Parcel for 14 Kerf Lane. There are four Kerf Lanes. None of them has a 14.' },
      {
        who: 0,
        text: 'Someone said try below the edge. I took the elevator. My hat took the stairs. There are no stairs.',
      },
      {
        who: 0,
        text: 'At the bottom there is one door and it is a bat’s. The bat signed for it. The bat has no idea either.',
        news: 'Courier missing since Tuesday, tracking says “nearly there”',
      },
      {
        who: 0,
        text: 'I left a card. “Sorry we missed you.” I put it through my own door by mistake. I felt quite seen.',
      },
      { who: 0, text: 'I opened it. I know. It is a map. It has a cross on 14 Kerf Lane.' },
      {
        who: 0,
        text: 'Followed the map. It is a small shop that sells maps. They had been waiting for the map.',
        news: 'Parcel delivered. City holds moment of silence',
      },
      { who: 0, text: 'New parcel today. For me. From me. I am not at home, obviously. I am working.' },
    ],
  },
  {
    id: 'millie',
    people: [{ icon: 'person-simple', name: 'Millie, 7', job: 'God, part-time' }],
    beats: [
      { who: 0, text: 'I made a smaller city. It is on a washer. It has a mayor and everything.' },
      { who: 0, text: 'The washer people asked for rain so I spat a bit. They built a temple about it.' },
      {
        who: 0,
        text: 'I put a banana on it. For scale. They were NOT happy.',
        news: 'Child reports “even smaller banana incident”',
      },
      { who: 0, text: 'Now they have a petition. I cannot read it. It is really, really small.' },
      { who: 0, text: 'I dropped it behind the radiator. Do not tell the washer people I am looking for them.' },
      {
        who: 0,
        text: 'Found it! They have boats now. And a stock market. They are doing much better without me.',
        news: 'Washer people declare independence, send tiny invoice',
      },
      { who: 0, text: 'Do you think somebody is looking at us like that? You have a very big face.' },
    ],
  },
  {
    id: 'otto',
    people: [{ icon: 'person-simple-walk', name: 'Otto Endmill', job: 'Retired, 10 mm, 4 flute' }],
    beats: [
      { who: 0, text: 'I dug this place out, you know. All of it. Uphill, both directions.' },
      { who: 0, text: 'Lost a tooth in ’98. Inconel. We do not say that word at breakfast.' },
      {
        who: 0,
        text: 'The young ones have coatings. Gold ones. In my day we had oil and shame.',
        news: 'Retiree, 10 mm, calls TiN coating “a phase”',
      },
      { who: 0, text: 'They offered to regrind me. I would come back 9.7. I said a man should know his own diameter.' },
      { who: 0, text: 'My grandson is an indexable. Has a new edge every week. No character, but such corners.' },
      {
        who: 0,
        text: 'I had the regrind. I am 9.7. The pants do not fit but I feel sharp.',
        news: 'Otto E. is 9.7 and “never felt keener”',
      },
    ],
  },
  {
    id: 'line',
    people: [
      { icon: 'laptop', name: 'Reema Kerf', job: 'Programmer' },
      { icon: 'wrench', name: 'Hank Dykem', job: 'Machinist' },
    ],
    beats: [
      {
        who: 0,
        text: 'There is a line in the big program. N4710. It moves Z up two millimeters and down again, in the middle of nothing. I am going to delete it.',
      },
      {
        who: 1,
        text: 'She wants to delete N4710. My father ran that program. He never spoke of N4710. He would just take his hat off.',
        news: 'Programmer to delete line N4710. Older residents move away from the machine',
      },
      {
        who: 0,
        text: 'I deleted it. Nothing happened. I told you all. NOTHING happened.',
        news: 'Line N4710 deleted. Nothing happens. City holds breath anyway',
      },
      {
        who: 1,
        text: 'Two millimeters up. There is a clamp there. There has always been a clamp there.',
        news: 'Clamp found. The hard way',
      },
      {
        who: 0,
        text: 'I have put it back. I have added a comment. “DO NOT DELETE.” There was already a comment. It said that.',
      },
      {
        who: 1,
        text: 'She asked who wrote it. I looked up the initials. It was her grandmother.',
        news: 'N4710 given listed status',
      },
      { who: 0, text: 'We go and see her on Sundays now. I asked about line N5220. She just closed the curtains.' },
    ],
  },
  {
    id: 'shifts',
    people: [
      { icon: 'sun', tone: 'gold', name: 'Wanda Overtravel', job: 'Day shift lead' },
      { icon: 'moon', tone: 'violet', name: 'Viktor Tramm', job: 'Night shift lead' },
    ],
    beats: [
      {
        who: 0,
        text: 'I came in and the vise was on the other side of the table. I left a note. “Why?” That was all.',
      },
      {
        who: 1,
        text: 'She left a note that says why. I wrote “because”. We have never met.',
        news: 'Shifts exchange notes. Both read aloud in a voice',
      },
      {
        who: 0,
        text: 'He drew an arrow. Just an arrow. It points at the ceiling. There is something wrong with the ceiling.',
      },
      {
        who: 1,
        text: 'She fixed the ceiling light. It had buzzed for nine years. I had to sit down. I left her a cookie.',
        news: 'Cookie appears on control panel. Bomb squad eats half',
      },
      { who: 0, text: 'I stayed late today. By accident. For four hours.' },
      {
        who: 1,
        text: 'She was still here when I came in. We both said “it was like that when I got here”. At the same time.',
        news: 'Day and night shift meet. Handover lasts until dawn',
      },
      {
        who: 0,
        text: 'We are taking the same shift now. Nobody knows who to blame for the vise.',
        news: 'Shift blame system collapses; talks on a third shift',
      },
    ],
  },
  {
    id: 'quote',
    people: [{ icon: 'calculator', name: 'Bernard Halfthou', job: 'Estimator' }],
    beats: [
      { who: 0, text: 'How long will it take? Four hours. I do not know what it is yet, but four hours.' },
      {
        who: 0,
        text: 'I said four hours about a gearbox once. My own children look at me differently.',
        news: 'Estimator: “about four hours”. City council books four weeks',
      },
      { who: 0, text: 'My wife asked when I would be home. I felt it coming up my throat.' },
      {
        who: 0,
        text: 'I went to a clinic. The doctor said it would take six sessions. I said he had forgotten setup.',
      },
      {
        who: 0,
        text: 'Today somebody showed me a cube. Drilled, one side. I looked at it for a long time. I said: “five.”',
        news: 'Estimator says “five”. Crowd gathers',
      },
      {
        who: 0,
        text: 'It took four. I had it. I had it all along, for one cube, and I let it go.',
        news: 'Job takes four hours. Estimator seen walking into lake, slowly, up to ankles',
      },
    ],
  },
  {
    id: 'pim',
    people: [{ icon: 'student', name: 'Pim Taperton', job: 'Apprentice, week one' }],
    beats: [
      {
        who: 0,
        text: 'They sent me to the crib for a long weight. I have been here since nine. It is going very well.',
      },
      {
        who: 0,
        text: 'Next was a left-handed screwdriver. The man at the crib had one. He was as surprised as I was.',
        news: 'Left-handed screwdriver found. Prank department in crisis',
      },
      {
        who: 0,
        text: 'They asked for a bucket of steam. I brought a kettle and a bucket. They said nobody had ever tried.',
      },
      {
        who: 0,
        text: 'Today it was striped paint, sparks for the grinder, and the other end of a hole. I got two of them.',
        news: 'Apprentice returns with other end of hole',
      },
      { who: 0, text: 'They have run out. They are just asking me for real things now. I miss it a bit.' },
      {
        who: 0,
        text: 'There is a new one starting on Monday. I have told her about the long weight. I have warmed up a chair.',
        news: 'Second apprentice asks crib for long weight, gets a chair and a cushion',
      },
    ],
  },
]

interface Kind {
  test: (f: Facts) => boolean
  hello: string
  people: Array<string>
  news: Array<string>
}
const sorted = (f: Facts) => [f.x, f.y, f.z].sort((a, b) => a - b)
/** Jokes for the sort of part it is, by its name and its shape. The first that fits wins. */
const KINDS: Array<Kind> = [
  {
    test: (f) => /lego|duplo|brick/i.test(f.name),
    hello: 'Welcome to Tiny City. Watch your feet.',
    people: [
      'I stepped on a stud. I live on a stud. I see the irony, thank you.',
      'The neighbors upstairs just clicked in. There was no viewing, no paperwork, just a click.',
      'We are load-bearing for a dinosaur on Saturdays.',
      'My dad was a two by four. Strong, simple, went missing under a sofa.',
      'Rents went up eight studs.',
    ],
    news: [
      'Hospital: 40 more stud-related foot injuries',
      'City to be “built upon” says enormous child',
      'Shoe sales up 900 percent',
      'Second brick expected. Sky to be closed until further notice',
    ],
  },
  {
    test: (f) => /thread|screw|bolt/i.test(f.name),
    hello: 'Welcome to Tiny City. Keep turning.',
    people: [
      'I drove straight all day and came home one pitch higher.',
      'My sister lives next door. It takes four hours, or one jump.',
      'Left-handed people are not allowed to vote here. It undoes things.',
      'Nobody argues in this town. We just go round and round.',
    ],
    news: [
      'Road finished: one lane, 11 turns, no exits',
      'Motorist has been turning right since Monday',
      'Giant nut sighted on the horizon. Residents asked to duck',
      'City planner admits it was one street all along',
    ],
  },
  {
    test: (f) => /multiple|bodies|assembl/i.test(f.name),
    hello: 'Welcome to Tiny City. All of them.',
    people: [
      'I live on one body and work on another. The commute is a leap of faith.',
      'People over there say they are the main body. People over there are wrong.',
      'We are twinned with that one. We do not talk.',
      'Passport control is a man called Lars with a plank.',
    ],
    news: [
      'Bodies in talks about merging. Boolean experts flown in',
      'Ferry between bodies canceled, captain noticed there is no water',
      'Border dispute: neither side has a border',
      'Referendum: remain a separate solid?',
    ],
  },
  {
    test: (f) => /large|big|huge/i.test(f.name),
    hello: 'Welcome to Tiny City. It goes on a bit.',
    people: [
      'Too large? Nobody said that to its face.',
      'I have never seen the other side. My grandfather set off for it. He writes.',
      'It takes a week to get a pizza here. It arrives square, for some reason.',
      'We have three time zones and one toilet.',
    ],
    news: [
      'City officially “too large”. City council hurt',
      'Explorer reaches far edge, finds same bakery',
      'Machine table declines to comment',
      'New suburb has own suburb',
    ],
  },
  {
    test: (f) => /fail|sharp|bad|broken|wrong/i.test(f.name),
    hello: 'Welcome to Tiny City. We have read the file name.',
    people: [
      'We know what the file is called. We can read. It is painted on every bus.',
      'My parents warned me about a part with that name. Then they moved here too.',
      'The brochure says “character”. Gary says “non-conforming”.',
      'I like it here. It is honest.',
    ],
    news: [
      'City files complaint about own file name',
      'Naming committee resigns, names nothing',
      'Residents vote to be called “final_v2” instead',
      'Suggestion box full. Second suggestion: bigger box',
    ],
  },
  {
    test: (f) => /clamp|vise|vice|grip|trunn|fixture|shelf/i.test(f.name),
    hello: 'Welcome to Tiny City. Hold on.',
    people: [
      'You can check out any time you like. But this is a clamp.',
      'Close community. Some days closer than others.',
      'I feel under pressure here. 40 newton meters, they said.',
      'My therapist says to let go. My landlord says absolutely not.',
    ],
    news: [
      'Jaws “definitely not closing”, says man walking sideways',
      'City under pressure, handles it well',
      'Tension rises downtown. It is meant to',
      'Loose nut arrested',
    ],
  },
  {
    test: (f) => /gun|coolant|neck|nozzle|pipe|filler|tube/i.test(f.name),
    hello: 'Welcome to Tiny City. Mind the draft.',
    people: [
      'There is always a breeze. We do not ask where it goes.',
      'I live inside. The echo finishes my sentences. Sentences.',
      'They say one day something will come through here very fast. My boat is ready.',
      'It is a neck of the woods. It is also just a neck.',
    ],
    news: [
      'Echo elected to council. Council. Council',
      'Something gurgles. Residents asked to look relaxed',
      'Plumber found, lost again',
      'Pipe dream becomes pipe',
    ],
  },
  {
    test: (f) => /fork/i.test(f.name),
    hello: 'Welcome to Tiny City. Please choose a side.',
    people: [
      'When you come to a fork in the road, you live here.',
      'I live on one prong, she lives on the other. We wave.',
      'Third gear is loud. Fourth gear is my mother-in-law.',
      'Every time somebody changes gear I spill my tea.',
    ],
    news: [
      'Fork: residents of left prong claim to be right prong',
      'Spoon delegation received coolly',
      'Gear change at noon. Hold your soup',
      'Bridge between prongs rejected by both prongs',
    ],
  },
  {
    test: (f) => /icon|logo|toolpath/i.test(f.name),
    hello: 'Welcome to Tiny City. You are standing on the brand.',
    people: [
      'We live on a logo. The rent is mostly guidelines.',
      'You may not park here. It is clear space.',
      'Marketing came by. They asked us to be more blue.',
      'My street was two pixels to the left until Thursday.',
    ],
    news: [
      'Rebrand feared. Residents sleep in cars',
      'Man arrested for stretching logo',
      'City declares minimum size 24 px',
      'Brand police issue ticket to tree',
    ],
  },
  {
    test: (f) => /triang/i.test(f.name),
    hello: 'Welcome to Tiny City. All three corners of it.',
    people: [
      'Left at the corner, left at the corner, left at the corner. Home.',
      'My apartment has three walls. The sofa has opinions about that.',
      'It is not a love triangle. It is just a triangle. We are lonely.',
    ],
    news: [
      'Fourth corner “never existed”, records show',
      'Roundabout protest: “we have principles”',
      'Hypotenuse Avenue still the quickest way, says smug man',
    ],
  },
  {
    test: (f) => sorted(f)[0]! > sorted(f)[2]! * 0.72,
    hello: 'Welcome to Tiny City. Five sides are scenery.',
    people: [
      'They tried building on the sides once. Everyone’s soup left.',
      'We play by the south edge on Sunday. The ball never comes back.',
      'My cousin lives in the cliff. Lovely view, short garden.',
      'It is a cube. You are always four corners from home.',
      'We were promised five more sides. Gravity objected at the hearing.',
    ],
    news: [
      'Flat-worlders and cube-worlders meet, agree on corners',
      'Plan to build on the side thrown out. So was the architect',
      'North Face sues North Face',
      'Giant asked not to roll it. “It is not that kind of cube”',
    ],
  },
  {
    test: (f) => sorted(f)[0]! < sorted(f)[2]! * 0.09,
    hello: 'Welcome to Tiny City. Do not dig.',
    people: [
      'I tried to plant a tulip. It came out on the other side. They kept it.',
      'We were going to have a basement. We have an underside.',
      'It bends a little in the middle. We hold meetings there, for the bounce.',
      'Thin ice, thin plate. Same rules.',
    ],
    news: [
      'Basement approved, basement now neighbor’s ceiling',
      'Man stamps foot, whole street hums in B flat',
      'Jumping banned after 10 p.m.',
      'Diggers meet in the middle. It took four seconds',
    ],
  },
]
const PLAIN: Kind = {
  test: () => true,
  hello: 'Welcome to Tiny City. Please mind the chamfer.',
  people: [
    'There is a number engraved on the hill. We think it is our phone number.',
    'Somebody said “it goes inside something”. We do not discuss it with the children.',
    'We were nearly a casting. My grandmother still wakes up sweating.',
    'I asked what this part is for. Everyone went quiet.',
    'It is not a big part, but it is ours.',
    'My grandfather was here when this was all billet.',
  ],
  news: [
    'Part’s purpose narrowed down to “aerospace or a gate”',
    'City wins award for “nicest thing on the bench”',
    'Drawing says quantity 2. City keeps looking over its shoulder',
    'Residents ask what the part is for. Drawing says “bracket”',
    'City of the year: runner-up, again, by 0.02',
    'Old-timers miss the billet',
  ],
}

const n1 = (v: number) =>
  v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1).replace(/\.0$/, '') : v.toFixed(2).replace(/0$/, '')
const nice = (name: string) =>
  name
    .replace(/^.*\//, '')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim()

const factLines = (f: Facts): Array<string> => {
  const tall = 0.35 * f.mm
  const inch = Math.max(f.x, f.y, f.z) / 25.4
  return [
    `City limits: ${n1(f.x)} by ${n1(f.y)} mm. Suburbs under discussion`,
    `Census: ${f.faces} faces. Mayor claims to know them all by name`,
    `Average citizen now ${n1(tall)} mm tall. Basketball league suspended`,
    `Tallest mountain is ${n1(f.z)} mm. Two climbers turned back, citing lunch`,
    f.holes > 1
      ? `${f.holes} holes counted. Council prefers the word “opportunities”`
      : f.holes === 1
        ? 'City has one hole. Nobody will admit to it'
        : 'Inspector finds no holes. Inspector suspicious',
    `Visitors ask: is ${nice(f.name)} a real place? Locals: “it is on the drawing”`,
    `${nice(f.name)} twinned with a larger ${nice(f.name)}. It never writes`,
    `Imperial faction insists city is ${inch.toFixed(3)} inches long, will not calm down`,
  ]
}

/** News from the features themselves, sizes and all. */
const placeLines = (f: Facts, dice: () => number): Array<string> => {
  const lines = (f.places ?? []).map(({ what, is }) => {
    const s = is.split('. ')[0]!.replace(/^an? |^the /, '')
    const w = what.replace(/,.*(set of \d+).*/, ', $1')
    const say = /waterfall/.test(is)
      ? [`Swimmer enters ${w}. Leaves by the bottom`, `${w}: tourists throw coins in, coins still falling`]
      : /spiral|parking/.test(is)
        ? [
            `Parking garage in ${w} full. Drivers advised to keep turning clockwise`,
            `Man lost in ${w} since Monday: “it is a fine pitch”`,
          ]
        : /stadium|seats|theater/.test(is)
          ? [`Full house in the ${w}. Echo gets best review`]
          : /tunnel|Cross Hole/.test(is)
            ? [`${w}: train goes in one end, comes out the other. Crowd applauds`]
            : /river|canal/.test(is)
              ? [`River in the ${w} within tolerance after rain`, `Fish found in ${w}. Fish asks for drawing number`]
              : /lake|reservoir/.test(is)
                ? [`Water level in ${w} holds. It has nowhere to go`]
                : /runway/.test(is)
                  ? [`Pilot praises ${w}: “flat. So flat”`]
                  : /cliff/.test(is)
                    ? [`Climber conquers ${w}, is told about the elevator`]
                    : /old town/.test(is)
                      ? [`Old town (${w}) asks again who took the lid`]
                      : /gravity/.test(is)
                        ? [
                            'Nobody lives on the underside. Bats: “nobody?”',
                            'Hanging Gardens watered from above. Easy, for once',
                          ]
                        : /vineyard/.test(is)
                          ? [`Wine from the ${w}: notes of cherry, oak, way oil`]
                          : [`${w} now officially ${s.toLowerCase()}. Realtors “thrilled”`]
    return say[Math.floor(dice() * say.length)]!
  })
  const seen = new Set<string>()
  return lines
    .map((l) => l[0]!.toUpperCase() + l.slice(1))
    .filter((l) => {
      const key = l.slice(0, 12)
      if (l.length >= 94 || seen.has(key)) {
        return false
      }
      seen.add(key)
      return true
    })
    .sort(() => dice() - 0.5)
    .slice(0, 14)
}

const REPLIES: Record<string, Array<string>> = {
  rain: [
    'Coolant falls from sky. Gary outside checking the concentration',
    'Coolant rain begins. Barbecue moved inside, then outside, then canceled',
    'It is raining 8% emulsion. Farmers thrilled, tomatoes slippery',
  ],
  chips: [
    'Chips coming down blue. Somebody upstairs is pushing the feed',
    'Aluminum snow! Schools closed, magnets useless',
    'First chip of winter. Children told not to catch it on their tongues. Please',
  ],
  under: [
    'Large eye seen below city. Bats draw the curtains',
    'Somebody is looking at the underside. Gantry crew waves, drops wrench',
  ],
  time: [
    'Entire Tuesday skipped. Invoices unaffected',
    'Sun observed doing laps. Astronomers sent home',
    'Rooster resigns: “which morning?”',
  ],
  poke: [
    'Finger returns to same address. Address changes its number',
    'Somebody up there keeps poking the same house. House considers moving',
    'Resident poked for the fourth time today, asks for a lawyer',
  ],
  close: [
    'Giant nostril over bus stop. Schedule suspended',
    'Enormous eye at window of third floor. Office workers pretend to be busy',
    'Sky contains a face again. It seems nice',
  ],
  follow: [
    'Man followed all day by sky. Man stands up straighter',
    'Driver reports being followed by the sky',
    'Local car has a fan. The fan is enormous',
  ],
  fast: [
    'Override at 200%. Retiree gets through retirement by lunch',
    'Residents feel sick. “It is as if somebody is spinning the whole place”',
    'World turned too fast, bakery loses eleven cakes',
  ],
}

/** Everything anybody in the city has to say, and who has said what so far. */
export class Stories {
  private at: Record<string, number> = {}
  private readonly queue: Array<string> = []
  private readonly seen = new Map<string, number>()
  private bag: Array<string> = []
  private cool: Record<string, number> = {}
  readonly kind: Kind
  /** Set by the world: the time and the weather, and the measurements of the part. */
  now: (() => Now) | null = null
  talk: Words = {}
  private page: Array<string> | null = null
  private mine: Array<string> | null = null
  /** Forms, inquiries and plaques: how many headlines until each. */
  private readonly later: Array<{ wait: number; text: string }> = []
  readonly facts: Facts
  private readonly general: Array<string>
  constructor(facts: Facts, general: Array<string>) {
    this.facts = facts
    this.general = general
    this.kind = KINDS.find((k) => k.test(facts)) ?? PLAIN
  }
  get hello() {
    return this.kind.hello
  }
  /** The same person always tells the same story. Null: not one of the regulars. */
  regular(id: number): Card | null {
    // Two in five people you meet are in the middle of something.
    if ((id * 2654435761) % 5 > 1) {
      return null
    }
    const open = SAGAS.filter((s) => (this.at[s.id] ?? 0) < s.beats.length)
    if (open.length === 0) {
      return null
    }
    // Whoever you have already started on comes first, so the stories go somewhere.
    const going = open.filter((s) => (this.at[s.id] ?? 0) !== 0)
    const list = going.length > 2 || (going.length !== 0 && id % 3 !== 0) ? going : open
    return this.tell(list[id % list.length]!.id)
  }
  tell(id: string): Card {
    const saga = must(SAGAS.find((s) => s.id === id))
    const i = Math.min(this.at[id] ?? 0, saga.beats.length - 1)
    this.at[id] = i + 1
    const beat = saga.beats[i]!
    const who = saga.people[beat.who]!
    if (beat.news) {
      this.queue.push(beat.news)
    }
    return { icon: who.icon, title: who.name, sub: `${who.job} · ${i + 1} of ${saga.beats.length}`, text: beat.text }
  }
  /** Something to say about living on this very part, now and then. */
  local(dice: number) {
    const own = lorePeople(this.talk)
    if (own.length !== 0 && dice < 0.24) {
      return pick((this.mine ??= own))
    }
    return dice < 0.4 ? this.kind.people[Math.floor((dice / 0.4) * this.kind.people.length)] : null
  }
  /** How often this one has been clicked before. */
  again(id: string) {
    const n = this.seen.get(id) ?? 0
    this.seen.set(id, n + 1)
    return n
  }
  /** The next headline: news about what you did first, then a shuffled bag of the rest. */
  headline() {
    for (const l of this.later) {
      l.wait--
    }
    const next = this.queue.shift() ?? this.later.splice(this.later.findIndex((l) => l.wait < 1) >>> 0, 1)[0]?.text
    if (next) {
      return next
    }
    // The features and the plan have a page of their own, where there is one.
    const own = (this.page ??= loreNews(this.talk))
    if (own.length !== 0 && Math.random() < 0.34) {
      return pick(own)
    }
    if (Math.random() < 0.55) {
      return gazette(this.now?.() ?? null, this.talk)
    }
    if (this.bag.length === 0) {
      const own = [...this.kind.news, ...factLines(this.facts), ...placeLines(this.facts, Math.random)]
      this.bag = [...own, ...this.general.sort(() => Math.random() - 0.5).slice(0, own.length)].sort(
        () => Math.random() - 0.5,
      )
    }
    return must(this.bag.pop())
  }
  /** Something happened. There will be an inquiry. */
  after(what: string) {
    aftermath(what).forEach((text, i) => this.later.push({ wait: 2 + i * 3, text }))
  }
  /** Somebody found something: it is in the paper by the next page. */
  foundOne(id: string, n: number, of: number) {
    const text = foundNews(id, n, of)
    if (text) {
      this.queue.unshift(text)
    }
  }
  /** The city notices what the player does, but not every time. */
  react(what: string, now: number) {
    const list = REPLIES[what]
    if (!list || now < (this.cool[what] ?? 0)) {
      return null
    }
    this.cool[what] = now + 45
    return list[Math.floor(Math.random() * list.length)]
  }
}

export interface Find {
  id: string
  icon: IconName
  tone?: Tone | undefined
  title: string
  sub: string
  text: string
}
/** Small things hidden in every city. There is not always room for all of them. */
export const FINDS: Array<Find> = [
  {
    id: 'gary',
    icon: 'ruler',
    title: 'You found Gary',
    sub: 'City inspector, on duty',
    text: 'He is measuring a lamp post. It is a lamp post tall.',
  },
  {
    id: 'socket',
    icon: 'nut',
    title: 'The 10 mm socket',
    sub: 'Lost since the beginning of time',
    text: 'It was here all along. Three families live in it. You cannot have it back.',
  },
  {
    id: 'cat',
    icon: 'cat',
    tone: 'orange',
    title: 'The shop cat',
    sub: 'Asleep on a very warm part',
    text: 'Officially a hill. It moved once in 2019 and they had to redraw the map.',
  },
  {
    id: 'washer',
    icon: 'planet',
    tone: 'violet',
    title: 'Millie’s washer',
    sub: 'An even tinier city',
    text: 'Population 40,000. They have also got a mayor. He is also denying something.',
  },
  {
    id: 'chip',
    icon: 'spiral',
    tone: 'violet',
    title: 'The First Chip',
    sub: 'Solid brass, slightly holy',
    text: 'Everything here was cut away from everything else. This is the everything else.',
  },
  {
    id: 'door',
    icon: 'door',
    title: 'A very small door',
    sub: 'In the side of nothing',
    text: 'It says STAFF ONLY. Behind it somebody is changing the coolant for the whole world. He asks you to close it, there is a draft.',
  },
  {
    id: 'shim',
    icon: 'paperclip',
    title: 'The Temporary Shim',
    sub: 'Fitted for one afternoon, 1986',
    text: 'If you take it out, everything within four streets is 0.05 lower and nobody will ever know why. There is a rope round it.',
  },
  {
    id: 'parking',
    icon: 'letter-circle-p',
    title: 'A free parking space',
    sub: 'The only one',
    text: 'Quick. Tell nobody. Somebody in a van is already looking at you.',
  },
]
/** In which order this city hides them: Gary first, the rest starting somewhere else in every part. */
export const findsFor = (name: string) => {
  const [gary = '', ...rest] = FINDS.map((f) => f.id)
  const k = name.length % rest.length
  return [gary, ...rest.slice(k), ...rest.slice(0, k)]
}
