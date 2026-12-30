/**
 * What the town says about its own features, operations and tools. Every slot is filled from the Toolpath API's data (see trade.ts);
 * a line whose slot is empty is not true here and is never said. With a list, the rest are slots that only have to be there.
 */
import { fill, fits } from '../../../core/shoptalk'
type Line = string | [line: string, ...needs: Array<string>]
type Talk = Record<string, string | undefined>
const told = (list: ReadonlyArray<Line>, talk: Talk): Array<string> =>
  list.flatMap((l) => {
    const [line, ...needs] = typeof l === 'string' ? [l] : l
    return fits(line, talk) && needs.every((n) => talk[n] !== undefined) ? [fill(line, talk)] : []
  })

const NEWS: Array<Line> = [
  // ---- undercuts, bevels, rounds, steps
  '{undercuts} undercuts in town, counted from every side. The sun has been told about none of them',
  ['T-slot cutter visits arcade. Goes in sideways, leaves sideways, says it was lovely', 'slots', 'arcade'],
  ['Arcade shops thriving. “It never rains under an undercut”, says landlord, raising the rent', 'arcade'],
  'The Toolpath API reads {slots} T-slots. T found in them: none. Police want to speak to the T',
  '{bevels} chamfers opened as public gardens. All at {chamferdeg} degrees. So are the gardeners',
  'Carrot from {chamferdeep} mm chamfer wins prize. Judges leaning in admiration, or just leaning',
  '{fillets} fillets surveyed. Somebody loved this part once',
  'Slope with R{filletbig} declared “too gentle to be an accident”',
  ['All {fillets} fillets are R{filletall}. The mothers’ association sends thanks', 'filletall'],
  '{cbores} counterbores in town. The bolt heads have still not come home',
  ['Counterbore theater sold out. The screw it was made for could not get a ticket', 'cbores'],
  // ---- sharp, round and awkward
  '{sharps} features have a corner with no radius. End mills hold candlelight vigil',
  'Inspector finds {sharps} features with a sharp corner. Asks who drew them. Everybody looks at the intern',
  ['Building inspector reports no sharp corners at all. Has taken up watercolours', 'nosharp'],
  '{balls} faces can only be finished with a ball nose. The flat end mills say they never wanted to go anyway',
  'Artists’ quarter ({balls} faces) refuses to be finished in straight lines',
  ['The Toolpath API finds no threads anywhere. Bolts’ union calls it “a hostile environment”', 'nothreads'],
  ['Town has no holes. Drill bit seen walking up and down, whistling, trying to look busy', 'noholes'],
  // ---- far, tight and many of a kind
  'Mailman reaches Ø{reachwide} address with {reach} mm of reach. That is {reachd} diameters. He is vibrating',
  'Bus to the {reach} mm address canceled: chatter on the line',
  'Resident at the end of a {reachd}×D hole says friends “keep meaning to visit”',
  'Most remote address in town is {reachshort} mm down. Commuters write to the paper about it anyway',
  ['Longest reach in town is nothing at all. Extension holders stay home', 'noreach'],
  'Man stuck in {alley} mm alley since breakfast. “It said slip fit”',
  '{alley} mm alley is still the tightest in town. Ø{alleytoo} tool walks round, says it needed the exercise',
  'Ø{alleytool} cutter seen strolling down {alley} mm alley with its elbows out',
  '{series} holes, all Ø{seriesd} × {seriesdeep}. Their mother can tell them apart. Their mother is a drill cycle',
  'Hole {series} of {series} complains about always being last',
  // ---- the plan
  'Town made in {ops} operations and {setups} setups. The second setup was “just a quick flip”',
  'Founders’ Day: town recalls Op 10, a {first} and {firstrpm} of noise',
  'Veteran of Op 10 remembers: “It went dark, then {firstrpm}, then there was a view”',
  ['Everything after Op {flipat} happened upside down. Older residents still hold on to the furniture', 'under'],
  'Residents gather at Op {flip} memorial to remember which way was up',
  '{binned}% of the original billet is gone. It is the only thing the town ever threw away',
  'The town is {kept}% of its former self. Doctors are pleased',
  'Museum unveils the {billet} mm billet. Visitors ask which way up it goes. So did everybody',
  '{roughs} roughing and {finishes} finishing operations. The town calls it a balanced upbringing',
  '{hot} of {ops} operations ran at {rpm} rpm. The spindle has been asked how it feels. It hums',
  'Fastest cut in town history: {feed} mm/min. Slowest: {slow}. Historians agree the slow one had it on its mind',
  'Smallest tool in the museum is Ø{little}. The guide asks you not to breathe on it. Or near it. Or about it',
  '{little} mm cutter with {smallout} mm sticking out: that is {smallx} diameters of confidence',
  'Museum’s biggest cutter is {bigsmall} times its smallest. They were in the same crib. They do not talk',
  '{tools} tools built this town. One of them is broken-hearted, none of them is broken',
  'Whole town cut with one Ø{onetool} tool. Tool crib has a very small mortgage',
  ['Tool change scheduled for this week canceled: there is only the one tool', 'onetool'],
  ['Plan says workholding is “{unheld}”. Structural engineers have asked to sit down', 'unheld'],
  ['Vise found to be made of {unheld}. Holds beautifully, say authorities, not touching it', 'unheld'],
  'Main pocket took {pocketops} operations. Residents say the last one was for show',
  'Holes made in {holeops}. No drill was called. The drill has noticed',
  // ---- plain cubes
  ['Block goes in, smaller block comes out, {binned}% on the floor. Estimator: “four hours”', 'readings'],
  ['{features} features found on {faces} faces. The cube is flattered and slightly suspicious', 'readings'],
  'Every face in town can be read {readings} ways. All of them say “flat”',
  'The ground here was cut as a wall, in {sideways}. Residents have been standing on a technicality',
  ['Tourists ask for the interesting side. Guide turns them round slowly {readings} times', 'readings'],
  ['Six sides, six faces, no holes: “the drawing took longer than the part”', 'readings', 'noholes'],
]

const PEOPLE: Array<Line> = [
  'I live in one of the {series}. Same door, same depth, Ø{seriesd}. I once raised another man’s children for a week.',
  'We are number {series} of {series}. They named the others first.',
  [
    'I bought in the undercut. The agent said “sheltered”. He meant no cutter from above would ever come near it.',
    'arcade',
  ],
  'My plot is on the chamfer. {chamferdeg} degrees. The potatoes harvest themselves.',
  ['They rounded my street to R{filletall}. I miss the corner. I had a whole life on that corner.', 'filletall'],
  'There is an R{filletbig} just outside of town. We go there on Sundays and roll.',
  'My wife says it is {reach} mm to her mother’s. Not far enough, for a Ø{reachwide}, but nearly.',
  'Do I commute? {reachd} diameters each way. I lose a little finish every day.',
  'I got as far as the {alley} mm alley with the new sofa. The sofa lives there now.',
  'There are {sharps} features here with a proper sharp corner. I hang my coat on one.',
  ['No sharp corners here. The children run about like idiots. It is lovely.', 'nosharp'],
  ['You cannot paint that wall flat. It wants a ball nose. I have tried. I have cried.', 'balls'],
  ['No threads in this town, you know. If something is loose, it stays loose. Like my cousin.', 'nothreads'],
  'My grandfather was billet. {billet}. A big, quiet man.',
  '{binned}% of the people I went to school with are chips now. You keep in touch, you know, but they curl up.',
  'I was here before Op {flip}. We all slid to one side of the living room. Nobody explained it.',
  'I am a finishing man myself. {finishes} operations and not one of them needed to raise its voice.',
  ['It was all {rpm} rpm in those days. You did not talk at breakfast. You could not.', 'hot'],
  'They cut my garden at {slow} mm/min. You can tell. Look at that lawn.',
  'My uncle was the Ø{little}. Stuck out {smallout} mm. Never broke. We do not say that near a hammer.',
  'We had one tool. One. Ø{onetool}. If you wanted a small corner you went abroad.',
  ['I looked up what holds this place down. The plan says {unheld}. I sleep in my shoes now.', 'unheld'],
  'This floor used to be a wall. {sideways}. Some mornings I can still feel it.',
  ['I paid extra for the feature view. There are {features}. They are all the same cube.', 'readings'],
  ['No holes here. My brother-in-law, a dowel pin, came once. He stood in the square all day.', 'noholes'],
  'Four hours, the estimator said. {ops} operations. He was asked again. “Four hours.”',
]

/** Beside the road: head and small print. */
const BOARDS: Array<[head: string, line: string, ...needs: Array<string>]> = [
  ['{series} IDENTICAL HOLES', 'Yours is number seven. It is always number seven'],
  ['COVERED MARKET', 'Mind your head. It is an undercut', 'arcade'],
  ['{chamferdeg}° GARDENS', 'Please hold on to your vegetables'],
  ['R{filletbig} AHEAD', 'A soft landing, on purpose'],
  ['{fillets} CORNERS AT R{filletall}', 'You may run round those', 'filletall'],
  ['{sharps} SHARP FEATURES', 'Reported. The drawing did not blink'],
  ['NO SHARP CORNERS', 'For 0 days, and every day before that', 'nosharp'],
  ['NO THREADS', 'Everything here is held by manners', 'nothreads'],
  ['DRILLS WELCOME', 'Nothing for you to do, but welcome', 'noholes'],
  ['END OF THE LINE {reach} mm', 'Bring a reduced shank and a sandwich'],
  ['MADE IN {ops} OPERATIONS', 'And one long lunch'],
  ['TURNED OVER AT OP {flip}', 'Claims for crockery: window two'],
  ['CUT FROM {billet}', '{binned}% missed, never replaced'],
  ['HELD BY {unheld}', 'It is in the plan. We checked twice'],
  ['SPEED LIMIT {feed}', 'mm/min. You are on foot. Please hurry'],
  ['{rpm} RPM ZONE', 'Hold on to your hat and your insert', 'hot'],
  ['ONE TOOL, Ø{onetool}', 'No waiting. No choice'],
  ['{features} FEATURES', 'On a cube. We asked. They are sure', 'readings'],
  ['YOU ARE STANDING ON A WALL', '{sideways}. It was a side at the time'],
  ['Ø{little} FAN CLUB', 'Meets in a very small room'],
]

/** While it is being built. */
const SITE: Record<string, Array<Line>> = {
  streets: [
    'Laying streets round {undercuts} undercuts nobody can see from here…',
    'Drawing streets. Holding the town with {unheld}…',
    'Drawing streets between {features} features, some of them the same one…',
  ],
  skyline: [
    'Raising the skyline from {kept}% of a billet…',
    'Raising the skyline on {series} identical holes. Numbering them…',
    ['Raising the skyline. {features} features, one cube, no excuses…', 'readings'],
  ],
  trees: ['Planting trees at {chamferdeg} degrees…', 'Planting trees where Op {lastop} will not find them…'],
}

/** What is said on the card of a named place. The first is what everybody hears; the rest are for those who ask again. */
const CARDS: Record<string, Array<Line>> = {
  museum: [
    'Main hall: the town’s one tool, Ø{onetool}. The other halls are for walking about and thinking about it.',
    'Main hall: {tools} tools, from Ø{big} down to Ø{little}. The smallest has its own guard. He has his own guard.',
    '{binned}% of the billet is in the basement, in drums, sorted by who cried.',
    'Gift shop: chips by the gram. All {material}, all slightly curly.',
    'Audio tour: {ops} operations, read aloud by a man who was there for the roughing.',
  ],
  billet: [
    'Shown as it arrived: {billet} mm of {material}, no opinions. The town is the {kept}% in the middle.',
    'Do not climb on the billet. {binned}% of it is not there.',
    'Every spring they put flowers round it, for the chips.',
  ],
  founders: [
    '{ops} stones for {ops} operations, in the order they happened. Children walk it to learn how to count in tens.',
    'Stone 10: a {first}, {firstrpm}. Somebody still leaves coolant.',
    'At Op {flip} the whole town was turned round. The path was not consulted.',
  ],
  alley: [
    '{alley} mm from wall to wall. A Ø{alleytool} cutter fits, and Op {alleyop} proved it. A Ø{alleytoo} was sent home.',
    '{alley} mm from wall to wall. A {alleyshelf} mm cutter gets through if it breathes in and nobody mentions runout.',
    'Two people cannot pass here. One of them has to be a fillet.',
  ],
  remote: [
    'The most remote address in town. A Ø{reachwide} drill needs {reach} mm of reach to get here: {reachd} diameters. The commute is four hours, mostly retracting.',
    'Post arrives in pecks.',
    'He moved here for the quiet. Then the drill came back to clear its chips.',
  ],
  inspector: [
    '{sharps} features in town have a corner without a radius. He has visited each one with a round tool, to make a point. It could not make a point.',
    'His own office has rounded corners. He filed them.',
    'Appeals are heard on Thursdays, by a corner.',
  ],
  art: [
    '{balls} faces here can only be finished with a ball nose. Everything is a bit scalloped, and so are the residents.',
    'Rent is paid in stepover.',
    'Nothing here is flat. They tried. It was considered derivative.',
  ],
  arcade: [
    'Shops under an undercut. No tool that comes from above will ever see them, which is why the bakery is so relaxed.',
    'It has not rained here since the T-slot cutter left.',
    'The roof is part of the part. So is the overdraft.',
  ],
  undercroft: [
    [
      'One of the places a cutter from above never sees. The sun has never been here and has stopped asking.',
      'undercuts',
    ],
    'The moss is very happy.',
    'Wine keeps well in an undercut. So do secrets, and burrs.',
  ],
  allotments: [
    'Allotments on a chamfer, {chamferdeg} degrees, in steps. The marrow won first prize and then the valley.',
    'It was put here to take the edge off. It worked.',
  ],
  slope: [
    'A garden on a fillet. No edge anywhere to stub a toe on. The gnomes slide, slowly, all year.',
    'Fillets are what kindness looks like in {material}.',
    'Mown with a ball nose.',
  ],
  theatre: [
    'Two levels, all round, good sight lines: a counterbore. It was made for a bolt head. He never came, so they put on plays.',
    'Tonight: “Waiting for M4”.',
    'Everybody sits at the same depth. Critics say the plot is only as deep as the pilot hole.',
  ],
}

/** What the named places of the city on screen have to say. */
export const cards = new Map<string, Array<string>>()
export const loreNews = (talk: Talk) => told(NEWS, talk)
export const lorePeople = (talk: Talk) => told(PEOPLE, talk)
export const loreCard = (key: string, talk: Talk) => told(CARDS[key] ?? [], talk)
export const loreBoards = (talk: Talk): Array<[string, string]> =>
  BOARDS.flatMap(([head, line, ...needs]) =>
    fits(head + line, talk) && needs.every((n) => talk[n] !== undefined)
      ? [[fill(head, talk).toUpperCase().replace(/ MM\b/g, ' mm'), fill(line, talk)] satisfies [string, string]]
      : [],
  )
export const loreSite = (step: string, talk: Talk | undefined) => {
  const list = talk ? told(SITE[step] ?? [], talk) : []
  return list.length !== 0 ? list[Math.floor(Math.random() * list.length)] : null
}
