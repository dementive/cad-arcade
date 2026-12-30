/** How somebody plays. The five departments gave their names to it; every small company is like one of them. */
type Style = 'sales' | 'quality' | 'night' | 'purchasing' | 'gary'

export interface Side {
  name: string
  style: Style | 'you'
  /** 2 for the five that can win, 1 for a small company with ambitions, 0 for the rest. */
  grade: 0 | 1 | 2
  /** Two lines about them: what they say of themselves, and what they say when you have taken the last of them. */
  motto: string
  last: string
  color: string
  /** Letters on that colour. */
  ink: string
}

const BIG: Array<[string, Style, string, string, string]> = [
  ['Sales', 'sales', 'Grabs everything, defends nothing.', 'Let us touch base next quarter.', '#ff5b14'],
  [
    'Quality',
    'quality',
    'Fills up, checks twice, moves once.',
    'We will be in the temperature controlled room.',
    '#ffd91a',
  ],
  ['Night Shift', 'night', 'Prefers the side you are not looking at.', 'It is getting light.', '#5b34b4'],
  ['Purchasing', 'purchasing', 'Three quotes, then the cheapest neighbor.', 'Our budget is spent.', '#0fc39a'],
  ['Gary', 'gary', 'No plan has ever been found.', 'I will be in the van.', '#ff8ccf'],
]
const SMALL: Array<[string, Style, string, string]> = [
  ['Chatter & Sons', 'sales', 'A family business. You can hear it.', 'We felt that coming.'],
  ['Close Enough Inc', 'gary', 'Measured twice. Got two numbers.', 'Close enough.'],
  ['Burr Brothers', 'purchasing', 'Sharp people.', 'We were never quite finished.'],
  ['Two Thou Over', 'sales', 'It will wear in.', 'We always went a little too far.'],
  ['Dull Tool Co', 'quality', 'This insert has one more corner.', 'It did not have one more corner.'],
  ['Scrap Bin Ltd', 'gary', 'Full service, from billet to bin.', 'Back where we started.'],
  ['Tolerance Stack', 'quality', 'Each of us is within tolerance.', 'Individually we were all fine.'],
  ['Runout & Co', 'gary', 'We go round and round.', 'We were never really centered.'],
  ['It Was The Post', 'night', 'The program is fine.', 'It was the post.'],
  ['Net 90', 'purchasing', 'The check is in the mail.', 'You will be paid in ninety days.'],
  ['Rework Republic', 'sales', 'Second time is the charm.', 'We will be back. We are always back.'],
  ['The Lost 10 mm', 'night', 'It was here a minute ago.', 'It was in the other drawer.'],
  ['Coolant Smell', 'quality', 'You get used to it.', 'It will stay in the room for weeks.'],
  ['Which Zero', 'gary', 'Top left corner. Or the other one.', 'We were in G55.'],
  ['Titanium Tim', 'quality', 'It is only a small fire.', 'It was only warm.'],
  ['Long Reach Larry', 'sales', 'Ten times the diameter is fine.', 'It pushed off.'],
  ['Crash & Co', 'sales', 'The spindle only sounds like that.', 'It was like that when we got here.'],
  ['Rapid Randy', 'sales', 'One hundred percent. Always.', 'That was a rapid?'],
  ['Soft Jaws', 'quality', 'We hold on to what we have.', 'We gave a little.'],
  ['The Parallels', 'purchasing', 'There were two of us.', 'Somebody took the other one home.'],
  ['Edge Finders', 'purchasing', 'It kicks when we are close.', 'We found it.'],
  ['Birdnest Bros', 'gary', 'Long chips, short tempers.', 'It wrapped round us.'],
  ['Swarf & Swarf', 'gary', 'We get everywhere.', 'Swept up.'],
  ['Loose Vise', 'sales', 'Hand tight is tight.', 'Things moved.'],
  ['Backlash Ltd', 'night', 'Slow to turn, then sudden.', 'We went the other way.'],
  ['Broken Tap Co', 'quality', 'Hard to get rid of.', 'Part of us is still in there.'],
  ['Eyeball It', 'gary', 'Looks flat to us.', 'It looked fine from here.'],
  ['Rev B Supply', 'quality', 'Working to the drawing we were given.', 'Nobody told us about Rev C.'],
  ['Not To Scale', 'sales', 'We look bigger on paper.', 'We did say do not scale.'],
  ['Ask Dave', 'quality', 'Only Dave knows how it works.', 'Dave is on vacation.'],
  ['Air Cut Inc', 'quality', 'Four hours. Nothing touched.', 'We never made contact.'],
  ['Old Bridgeport', 'quality', 'Built 1968. Still runs.', 'It will run again.'],
  ['Micron Mike', 'quality', 'Four decimals. All of them wrong.', 'That is 0.0004 out of our hands.'],
  ['Shim Stock', 'purchasing', 'We fit in anywhere.', 'We were spread thin.'],
  ['Tap & Pray', 'gary', 'We have a process.', 'Amen.'],
  ['Lunch at Ten', 'gary', 'Back in thirty.', 'We were at lunch.'],
  ['Cheap Inserts', 'purchasing', 'Box of fifty. One works.', 'You get what you pay for.'],
  ['Nominal Norm', 'quality', 'On paper we are perfect.', 'In theory we won.'],
  ['Go No-Go', 'quality', 'Yes or no. Mostly no.', 'No go.'],
  ['Wobble Works', 'gary', 'It evens out at speed.', 'We were never balanced.'],
  ['Full Send CNC', 'sales', 'Feed override is a suggestion.', 'Sent.'],
  ['Dry Run Ltd', 'night', 'This one does not count.', 'That was only the dry run.'],
  ['Spare Parts', 'purchasing', 'There are always some left over.', 'We had three bolts left.'],
  ['Quote Only', 'sales', 'We never planned to make it.', 'The quote has expired.'],
  ['Tombstone Co', 'night', 'Four sides. No comment.', 'Fitting.'],
  ['Fixture Friday', 'quality', 'It will be ready Friday.', 'We did not say which Friday.'],
  ['Prototype Pete', 'gary', 'One of one.', 'We only made the one.'],
  ['Bent Arbor', 'gary', 'Straight enough.', 'It was dropped once.'],
  ['Thread Lockers', 'quality', 'Once we are in, we are in.', 'You used heat.'],
  ['Chip Happens', 'sales', 'And it is always hot.', 'It went down our shirt.'],
  ['Feed Hold', 'quality', 'Waiting for somebody.', 'You could have pressed start.'],
  ['Deburr Dept', 'purchasing', 'We only do edges.', 'We were working on it by hand.'],
  ['Free Samples', 'purchasing', 'Take one.', 'You took all of them.'],
  ['Overhang Inc', 'sales', 'It sticks out a bit.', 'We were not well supported.'],
  ['Day Shift', 'night', 'Night Shift did it.', 'Leave us a note.'],
  ['Cold Start', 'night', 'Give us twenty minutes.', 'We had just warmed up.'],
  ['Sharpie Marks', 'gary', 'This side up.', 'We wiped right off.'],
  ['Best Guess', 'gary', 'Speeds and feeds by feel.', 'It was only a guess.'],
  ['Single Block', 'quality', 'One line at a time.', 'We were on line two.'],
  ['Last Op', 'night', 'If it goes wrong, it goes wrong here.', 'So close.'],
  ['Mystery Alloy', 'purchasing', 'It was on the shelf.', 'It was not aluminum.'],
  ['Stick Out', 'sales', 'We could have used the short one.', 'We should have used the short one.'],
]
/** The most sides there can be, you included. */
export const MOST_SIDES = Math.min(64, 1 + BIG.length + SMALL.length)

type RGB = [number, number, number]
/** Lightness, colourfulness and hue as the eye sees them, to red, green and blue between 0 and 1, and to a flat place for comparing. */
const lab = (l: number, c: number, h: number): RGB => [
  l,
  c * Math.cos((h * Math.PI) / 180),
  c * Math.sin((h * Math.PI) / 180),
]
const rgbOf = ([L, a, b]: RGB): RGB => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const gamma = (v: number) => Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))
  return [
    gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ]
}
const labOf = (hex: string): RGB => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459945 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}
const hex = (v: RGB) =>
  `#${v
    .map((x) =>
      Math.round(x * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
const inkOf = (l: number) => (l > 0.66 ? '#10141f' : '#ffffff')

export const YOUR_BLUE = '#2489ff'
/** Everything but blue: that is you, and nobody else. */
const PAINTS: Array<RGB> = []
for (let h = 0; h < 360; h += 20) {
  if (h >= 230 && h <= 285) {
    continue
  }
  for (const [l, c] of [
    [0.72, 0.15],
    [0.55, 0.15],
    [0.86, 0.09],
    [0.42, 0.1],
  ] as const) {
    PAINTS.push(lab(l, c, h + (l < 0.6 ? 10 : 0)))
  }
}
PAINTS.push(lab(0.94, 0.01, 90), lab(0.7, 0.012, 90), lab(0.33, 0.012, 60))

/** Everybody in a round: you, the five departments and some small companies, each in a colour that its neighbours do not have. */
export const castFor = (sides: number, random: () => number): Array<Side> => {
  const small = [...SMALL]
  const cast: Array<Side> = [
    {
      name: 'You',
      style: 'you',
      grade: 2,
      motto: 'The only one with a drawing.',
      last: '',
      color: YOUR_BLUE,
      ink: '#ffffff',
    },
  ]
  for (const [name, style, motto, last, color] of BIG.slice(0, Math.max(0, sides - 1))) {
    cast.push({ name, style, grade: 2, motto, last, color, ink: inkOf(labOf(color)[0]) })
  }
  while (cast.length < sides && small.length !== 0) {
    const [name, style, motto, last] = small.splice(Math.floor(random() * small.length), 1)[0]!
    cast.push({ name, style, grade: random() < 0.3 ? 1 : 0, motto, last, color: '', ink: '' })
  }
  return cast
}
/** Hands out the colours, once it is known who starts where. */
export const paintCast = (cast: Array<Side>, places: Array<[number, number, number]>) => {
  const left = new Set(PAINTS)
  const has: Array<{ c: RGB; p: [number, number, number] }> = []
  cast.forEach((s, i) => {
    if (s.color) {
      has.push({ c: labOf(s.color), p: places[i]! })
    }
  })
  cast.forEach((s, i) => {
    if (s.color) {
      return
    }
    let best = PAINTS[0]!
    let top = -1
    for (const c of left.size !== 0 ? left : PAINTS) {
      let v = Infinity
      for (const o of has) {
        const d = Math.hypot(...o.p.map((x, k) => x - places[i]![k]!))
        v = Math.min(v, Math.hypot((c[0] - o.c[0]) * 0.9, c[1] - o.c[1], c[2] - o.c[2]) * (1 + d / 45))
      }
      if (v > top) {
        top = v
        best = c
      }
    }
    left.delete(best)
    has.push({ c: best, p: places[i]! })
    s.color = hex(rgbOf(best))
    s.ink = inkOf(best[0])
  })
}
