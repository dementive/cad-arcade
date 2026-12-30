import { keysOf } from '../../core/must'

/** Every trick there is. Directions: n none, l r u d for A D W S, and the diagonals. */
export type Dir = 'n' | 'l' | 'r' | 'u' | 'd' | 'ul' | 'ur' | 'dl' | 'dr'
type Moves<T> = Record<Dir, T>

export const dirOf = (x: number, y: number): Dir => {
  const sideways = x < 0 ? 'l' : x > 0 ? 'r' : ''
  if (y > 0) {
    return sideways === '' ? 'u' : sideways === 'l' ? 'ul' : 'ur'
  }
  if (y < 0) {
    return sideways === '' ? 'd' : sideways === 'l' ? 'dl' : 'dr'
  }
  return sideways === '' ? 'n' : sideways
}

export interface FlipKind {
  name: string
  base: number
  /** Whole turns about the board's length, its width and its up axis. */
  roll: number
  pitch: number
  yaw: number
}
export const FLIPS: Moves<FlipKind> = {
  n: { name: 'Chipflip', base: 300, roll: 1, pitch: 0, yaw: 0 },
  l: { name: 'Climb Mill Flip', base: 350, roll: -1, pitch: 0, yaw: 0 },
  r: { name: 'Conventional Flip', base: 350, roll: 1, pitch: 0, yaw: 0.5 },
  u: { name: 'Helical Entry', base: 450, roll: 0, pitch: -1, yaw: 0 },
  d: { name: 'Facemill Shove-It', base: 400, roll: 0, pitch: 0, yaw: 1 },
  ul: { name: 'Hard Turning Flip', base: 500, roll: 1, pitch: 0, yaw: -0.5 },
  ur: { name: 'Inward Helix', base: 500, roll: -1, pitch: 0, yaw: 0.5 },
  dl: { name: 'Trochoidal 360 Flip', base: 650, roll: 1, pitch: 0, yaw: 1 },
  dr: { name: 'Laser Etch Flip', base: 650, roll: -1, pitch: 0, yaw: -1 },
}
/** Letting go of a grab with J: the hand does the flipping. */
export const FINGERFLIPS: Moves<FlipKind> = {
  n: { name: 'Fingerflip', base: 550, roll: 1, pitch: 0, yaw: 0 },
  l: { name: 'Burr Fingerflip', base: 600, roll: -2, pitch: 0, yaw: 0 },
  r: { name: 'Varial Drive', base: 600, roll: 0, pitch: 0, yaw: 1.5 },
  u: { name: 'Nose Wheel Dress', base: 650, roll: 0, pitch: 1, yaw: 0 },
  d: { name: 'Bodega Indexer', base: 650, roll: 1, pitch: 0, yaw: 1 },
  ul: { name: 'Fingerflip', base: 550, roll: 1, pitch: 0, yaw: 0 },
  ur: { name: 'Varial Drive', base: 600, roll: 0, pitch: 0, yaw: 1.5 },
  dl: { name: 'Bodega Indexer', base: 650, roll: 1, pitch: 0, yaw: 1 },
  dr: { name: 'Bodega Indexer', base: 650, roll: 1, pitch: 0, yaw: 1 },
}
export const TIMES = ['', '', 'Double ', 'Triple ', 'Quad ', 'Runaway ']

export type GrabPose =
  | 'indy'
  | 'method'
  | 'stale'
  | 'nose'
  | 'tail'
  | 'japan'
  | 'airwalk'
  | 'judo'
  | 'rocket'
  | 'christ'
  | 'benihana'
  | 'crossbone'
  | 'madonna'
  | 'superman'
  | 'dive'
  | 'hover'
interface GrabKind {
  name: string
  base: number
  pose: GrabPose
}
export const GRABS: Moves<GrabKind> = {
  n: { name: 'Indycator Grab', base: 250, pose: 'indy' },
  l: { name: 'Method Engineer', base: 300, pose: 'method' },
  r: { name: 'Stale Coolant', base: 300, pose: 'stale' },
  u: { name: 'Nose Radius Grab', base: 300, pose: 'nose' },
  d: { name: 'Tailstock Grab', base: 300, pose: 'tail' },
  ul: { name: 'Japan Air Gauge', base: 400, pose: 'japan' },
  ur: { name: 'Airwalk the Line', base: 450, pose: 'airwalk' },
  dl: { name: 'Judo Chop Saw', base: 450, pose: 'judo' },
  dr: { name: 'Rocket Rapids', base: 450, pose: 'rocket' },
}
/** A second grab in the same air reaches for something odder. */
export const ODD_GRABS: Moves<GrabKind> = {
  n: { name: 'T-Slot Air', base: 550, pose: 'christ' },
  l: { name: 'Benihana Tap', base: 500, pose: 'benihana' },
  r: { name: 'Crossbone Vise', base: 500, pose: 'crossbone' },
  u: { name: 'Madonna Mill', base: 550, pose: 'madonna' },
  d: { name: 'Judo Chop Saw', base: 500, pose: 'judo' },
  ul: { name: 'Japan Air Gauge', base: 450, pose: 'japan' },
  ur: { name: 'Airwalk the Line', base: 500, pose: 'airwalk' },
  dl: { name: 'Benihana Tap', base: 500, pose: 'benihana' },
  dr: { name: 'Rocket Rapids', base: 500, pose: 'rocket' },
}

/** Tap W or S in a big air and the whole skater goes over. */
export interface BodyKind {
  name: string
  base: number
  /** Turns forward over the nose, and round the spine. */
  flip: number
  roll: number
}
export const BODY: Record<'front' | 'back' | 'mc' | 'rodeo', BodyKind> = {
  back: { name: 'Back Plunge Flip', base: 900, flip: -1, roll: 0 },
  front: { name: 'Face Plate Flip', base: 1000, flip: 1, roll: 0 },
  mc: { name: 'McTool', base: 1300, flip: -1, roll: 0.35 },
  rodeo: { name: 'Rigid Tap Rodeo', base: 1300, flip: 1, roll: -0.35 },
}

export const GRINDS = [
  { name: '50-50 Tolerance', base: 150 },
  { name: 'Boardslide Rule', base: 200 },
  { name: 'Nose Radius Grind', base: 200 },
  { name: 'Five-Oh Thou', base: 200 },
  { name: 'Crooked Vise', base: 250 },
  { name: 'Smith Machine', base: 300 },
  { name: 'Feeble Feed', base: 300 },
  { name: 'Lipslide Way', base: 250 },
  { name: 'Caliper Noseslide', base: 300 },
  { name: 'Tailstock Slide', base: 300 },
  { name: 'Blunt Tool Slide', base: 400 },
  { name: 'Lights-Out Darkslide', base: 550 },
  { name: 'Casper Chuck Slide', base: 500 },
  { name: 'LIVE TOOLING', base: 3000 },
]
/** Styles with the board across the rail. */
export const ACROSS = new Set([1, 7, 8, 9, 10, 11])

export const MANUALS = [
  { name: 'Manual Machining', base: 100 },
  { name: 'Nose Manual Mill', base: 100 },
  { name: 'One-Wheel Spot Drill', base: 250 },
  { name: 'Casper Dwell', base: 300 },
  { name: 'Handstand Fixture', base: 400 },
  { name: 'HANDSTAND FACE MILL', base: 3000 },
]

export type LipPose = 'plant' | 'axle' | 'nose' | 'blunt' | 'egg'
export const LIPS: Record<'n' | 'l' | 'r' | 'u' | 'd', { name: string; base: number; pose: LipPose }> = {
  n: { name: 'One-Arm Arbor Invert', base: 500, pose: 'plant' },
  l: { name: 'Eggplant Arbor', base: 550, pose: 'egg' },
  r: { name: 'Axle Stall Torque', base: 300, pose: 'axle' },
  u: { name: 'Nose Stall Current', base: 350, pose: 'nose' },
  d: { name: 'Blunt Tool to Fakie', base: 400, pose: 'blunt' },
}

export type SpecialId = 'five' | 'rpm' | 'rocket' | 'home' | 'thread' | 'hover' | 'tooling' | 'facemill'
export const SPECIALS: Record<SpecialId, { name: string; base: number; keys: string }> = {
  five: { name: 'THE FULL FIVE-AXIS', base: 4000, keys: 'air + J' },
  rpm: { name: 'SPINDLE: 20,000 RPM', base: 4500, keys: 'air + W J' },
  rocket: { name: 'COOLANT ROCKET', base: 3500, keys: 'air + A/D J' },
  home: { name: 'G28: RAPID TO HOME', base: 4000, keys: 'air + K' },
  thread: { name: 'THREAD THE BORE', base: 4500, keys: 'air + W K' },
  hover: { name: 'MAGLEV WAYS', base: 3500, keys: 'air + S K' },
  tooling: { name: 'LIVE TOOLING', base: 3000, keys: 'grind + J or K' },
  facemill: { name: 'HANDSTAND FACE MILL', base: 3000, keys: 'manual + J or K' },
}

/** For the trick list: what it is called, and how to do it. */
export const TRICK_BOOK: Array<{ title: string; rows: Array<[string, string]> }> = (() => {
  const arrows: Moves<string> = {
    n: '',
    l: 'A ',
    r: 'D ',
    u: 'W ',
    d: 'S ',
    ul: 'W A ',
    ur: 'W D ',
    dl: 'S A ',
    dr: 'S D ',
  }
  const dirs = keysOf(arrows)
  const unique = (rows: Array<[string, string]>) => rows.filter(([n], i) => rows.findIndex(([m]) => m === n) === i)
  return [
    { title: 'Flips', rows: unique(dirs.map((d) => [FLIPS[d].name, `${arrows[d]}J`])) },
    { title: 'Hand flips', rows: unique(dirs.map((d) => [FINGERFLIPS[d].name, `K, then ${arrows[d]}J`])) },
    {
      title: 'Grabs',
      rows: unique([
        ...dirs.map((d): [string, string] => [GRABS[d].name, `${arrows[d]}K`]),
        ...dirs.map((d): [string, string] => [ODD_GRABS[d].name, `second grab, ${arrows[d]}K`]),
      ]),
    },
    {
      title: 'Big air',
      rows: [
        [BODY.back.name, 'SPECIAL lit, tap S'],
        [BODY.front.name, 'SPECIAL lit, tap W'],
        [BODY.mc.name, 'SPECIAL lit, tap S with A or D'],
        [BODY.rodeo.name, 'SPECIAL lit, tap W with A or D'],
      ],
    },
    {
      title: 'Grinds',
      rows: GRINDS.slice(0, 13).map((g, i): [string, string] => [
        g.name,
        [
          'L',
          'L, crossing it',
          'W L',
          'S L',
          'A or D, L',
          'S A or S D, L',
          'W A or W D, L',
          'L, from outside',
          'W L, crossing',
          'S L, crossing',
          'A or D, L, crossing',
          'J to switch',
          'K to switch',
        ][i]!,
      ]),
    },
    {
      title: 'Lip stalls',
      rows: (['n', 'u', 'd', 'l', 'r'] as const).map((d): [string, string] => [
        LIPS[d].name,
        `slowly up to a lip, ${arrows[d]}L`,
      ]),
    },
    {
      title: 'Manuals',
      rows: MANUALS.slice(0, 5).map((m, i): [string, string] => [
        m.name,
        ['Shift', 'W Shift', 'J to switch', 'J to switch', 'J to switch'][i]!,
      ]),
    },
    { title: 'Specials', rows: Object.values(SPECIALS).map((s): [string, string] => [s.name, s.keys]) },
    {
      title: 'Links',
      rows: [
        ['Revert', 'Shift as you land a wall air. Keep it down to manual'],
        ['Wallride', 'L in the air, along a wall'],
        ['Wallie', 'Space on a wallride'],
        ['Wallplant', 'Space as you hit a wall head on. Clean: Perfect'],
        ['Double', 'J again, right after the first'],
        ['Late flip', 'J on the way down'],
      ],
    },
  ]
})()

/** Seconds from the pop of the toe to the catch. */
export const FLIP_TIME: Moves<number> = {
  n: 0.46,
  l: 0.46,
  r: 0.56,
  u: 0.52,
  d: 0.52,
  ul: 0.6,
  ur: 0.56,
  dl: 0.52,
  dr: 0.56,
}
export const FINGER_TIME = 0.5
export const SPECIAL_TIME: Record<SpecialId, number> = {
  five: 0.95,
  rpm: 1.28,
  rocket: 1,
  home: 0.9,
  thread: 1,
  hover: 1.2,
  tooling: 1.8,
  facemill: 1.6,
}
