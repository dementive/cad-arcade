/**
 * Every number that shapes how skating feels, in one place, in metres, seconds and degrees.
 * The sim, the camera and the pad read the compiled copy (`Feel`), which is the same list in play units and radians.
 */

import { fromKeys, isRecord, keysOf, must } from '../../core/must'

/** The skater as drawn, soles to crown, standing on the board, in play units. */
const SKATER = 4.5
/** Play units in a metre: the skater is 1.8 m tall. Everything else follows from this. */
export const M = SKATER / 1.8
/** Steps of physics a second. Input is read for every one of them. */
export const HZ = 240

export const GROUPS = [
  'speed',
  'ollie',
  'air',
  'spin',
  'ramps',
  'tricks',
  'landing',
  'grind',
  'balance',
  'camera',
  'input',
] as const
export type Group = (typeof GROUPS)[number]

/** `slope` is an angle from level, compiled to its cosine, to compare with a surface normal's z. `on/off` is 1 or 0. */
export type Unit =
  'm' | 'm/s' | 'm/s²' | '1/m' | 's' | '1/s' | '1/s²' | 'deg' | 'deg/s' | 'slope' | '×' | 'count' | 'on/off'

export interface Knob {
  group: Group
  unit: Unit
  min: number
  max: number
  /** The value in the Old preset; null where Old has no such thing. */
  old: number | null
  /** The values in the Arcade preset (`now`) and the lower, slower Grounded one (`low`); null where only Old uses the knob. */
  now: number | null
  low: number | null
  /** What it does, for the panel. */
  note: string
}

const knob =
  (group: Group) =>
  (
    [old, now, low]: [number | null, number | null, number | null],
    unit: Unit,
    min: number,
    max: number,
    note: string,
  ): Knob => ({ group, unit, min, max, old, now, low, note })
const speed = knob('speed')
const ollie = knob('ollie')
const air = knob('air')
const spin = knob('spin')
const ramps = knob('ramps')
const tricks = knob('tricks')
const landing = knob('landing')
const grind = knob('grind')
const balance = knob('balance')
const camera = knob('camera')
const input = knob('input')
const D = 180 / Math.PI
/** Degrees from a cosine: some thresholds in Old are given as the z of a surface normal. */
const lean = (cos: number) => Math.acos(cos) * D

export const KNOBS = {
  // ---- Speed: rolling on the ground
  cruise: speed([14.4, 13.5, 9], 'm/s', 2, 25, 'Speed the skater keeps up without being asked'),
  hustle: speed([20, 17.5, 11], 'm/s', 2, 35, 'Speed with forward held'),
  top: speed([36.8, null, null], 'm/s', 5, 50, 'Hard limit: above it speed drains fast'),
  push: speed([12.8, 44, 32], 'm/s²', 0, 40, 'Pull of a push'),
  pushStart: speed([24, null, null], 'm/s²', 0, 60, 'Pull of a push from nearly standing'),
  pushStartBelow: speed([6, null, null], 'm/s', 0, 15, 'What counts as nearly standing'),
  brake: speed([2.6, 2.05, 2.05], '1/s', 0, 12, 'Share of speed lost each second with back held'),
  drag: speed([0.035, 0.045, 0.08], '1/s', 0, 1, 'Share of speed lost each second to rolling'),
  fastFrom: speed([24.8, null, null], 'm/s', 2, 50, 'Above this, extra drag sets in'),
  fastDrag: speed([0.03, null, null], '1/m', 0, 0.5, 'Extra drag for each m/s above it'),
  topDrag: speed([2, null, null], '1/s', 0, 10, 'Drag above the hard limit'),
  turnSlow: speed([4 * D, null, null], 'deg/s', 30, 400, 'Steering at a standstill'),
  turnFast: speed([2.5 * D, null, null], 'deg/s', 20, 400, 'Steering at speed'),
  turnFastAt: speed([28, null, null], 'm/s', 2, 50, 'The speed that counts as speed for steering'),
  turnWall: speed([1.9 * D, null, null], 'deg/s', 0, 300, 'Steering on a transition'),
  turnScrub: speed([0.1, null, null], '1/s', 0, 3, 'Share of speed lost each second to a hard turn'),
  noseFollow: speed([14, 22, 22], '1/s', 1, 60, 'How fast the board lines up with the way it rolls'),
  boardFollow: speed([22, 24, 24], '1/s', 1, 80, 'How fast the board tilts to the ground under it'),
  flat: speed([lean(0.72), lean(0.72), lean(0.72)], 'slope', 5, 80, 'Ground steeper than this is a ramp: no pushing'),
  classic: speed([1, 0, 0], 'on/off', 0, 1, 'Older skating: faster and looser, with its own skater'),
  softCap: speed([null, 21, 13.5], 'm/s', 5, 30, 'Rolling faster than this bleeds off'),
  capBleed: speed([null, 0.4, 0.8], '1/s', 0, 4, 'Share of speed lost each second above it'),
  capFall: speed([null, 0.6, 1], 'm/s²', 0, 10, 'How fast the cap comes back down after a trick raised it'),
  hardCap: speed([null, 27, 22], 'm/s', 8, 40, 'Nothing goes faster, on the ground or in the air'),
  pushCrouch: speed([null, 14, 7], 'm/s²', 0, 40, 'Steady pull while crouched, up ramps too'),
  pushEvery: speed([null, 0.62, 0.75], 's', 0.2, 2, 'Time from one push to the next'),
  pushFrom: speed([null, 0.27, 0.3], 's', 0, 1, 'When in a push the foot meets the ground'),
  pushFor: speed([null, 0.167, 0.167], 's', 0.02, 0.6, 'How long it pulls'),
  brakeStop: speed([null, 3, 3], 'm/s', 0, 8, 'Braking stops you dead below this'),
  brakeAfter: speed([null, 0.05, 0.05], 's', 0, 0.5, 'Back held less than this is not braking yet'),
  turn: speed([null, 125, 115], 'deg/s', 20, 400, 'Steering, the same at any speed'),
  turnTight: speed([null, 255, 215], 'deg/s', 20, 600, 'Steering with back held'),
  turnTime: speed([null, 0.2, 0.22], 's', 0.01, 1, 'Time to full steering'),
  turnStop: speed([null, 8.6, 8.6], '1/s', 1, 60, 'How fast it straightens when let go'),
  turnDrag: speed([null, 9, 10], 'm/s²', 0, 40, 'Slowing in a tight turn'),

  // ---- Ollie
  popLow: ollie([8.4, null, null], 'm/s', 0, 20, 'Pop from a tap'),
  popHigh: ollie([13.2, null, null], 'm/s', 0, 20, 'Pop from a full crouch'),
  chargeTime: ollie([0.35, 0.33, 0.36], 's', 0.02, 1.5, 'How long a full crouch takes'),
  popUpright: ollie(
    [0.8, null, null],
    '×',
    0,
    5,
    'How much an ollie on a slope goes straight up instead of away from the slope',
  ),
  crouchEase: ollie([5, 6, 6], '1/s', 1, 20, 'How fast the crouch comes out again'),
  hopLow: ollie([null, 1.15, 0.75], 'm', 0, 4, 'Height of a tapped ollie'),
  hopHigh: ollie([null, 2.3, 1.35], 'm', 0, 6, 'Height of a fully loaded one'),
  hopFast: ollie([null, 0, 0], '×', -0.5, 1, 'Extra height at full speed'),
  hopFloat: ollie([null, 0.02, 0.02], 's', 0, 0.1, 'The snap of the tail, before gravity has its say'),
  lateOllie: ollie([null, 0.35, 0.25], 's', 0, 0.6, 'An ollie still works this long after rolling off an edge'),

  // ---- Air
  gravity: air([32.8, 24.5, 29.5], 'm/s²', 5, 60, 'Real life is 9.8'),
  airSteer: air([2, null, null], 'm/s²', 0, 20, 'Sideways push while flying'),
  maxRise: air([22.8, null, null], 'm/s', 5, 40, 'Fastest way up on leaving the ground'),
  airLean: air([6, 4, 4], '1/s', 0, 30, 'How fast the board levels in the air'),
  airLeanLate: air([14, 14, 14], '1/s', 0, 40, 'The same just before landing'),
  headBounce: air([1.3, 1.05, 1.05], '×', 1, 2, 'Bounce off a ceiling'),
  hoverGravity: air([0.32, 0.32, 0.32], '×', 0, 1, 'Gravity left on the way down during the hover special'),
  hoverSteer: air([22, 14, 14], 'm/s²', 0, 60, 'Sideways push during the hover special'),
  hoverKick: air([4.8, 4, 4], 'm/s', 0, 20, 'Upward speed the hover special starts with, at least'),
  rocketKick: air([14.4, 8, 6], 'm/s', 0, 30, 'Upward speed from the rocket special'),
  jetSpeed: air([21.6, 14, 12], 'm/s', 0, 40, 'Upward speed from a coolant jet'),
  ballBounce: air([16.8, 11, 9], 'm/s', 0, 40, 'Upward speed from landing on the bearing ball'),
  shove: air([9.6, 5, 5], 'm/s', 0, 30, 'Sideways speed from being hit by something'),
  wallLock: air([null, 0.5, 0.5], 's', 0, 2, 'No new trick for this long after hitting a wall'),

  // ---- Spin
  spinFlat: spin([8.6 * D, 422, 380], 'deg/s', 60, 900, 'Turning speed in an ollie'),
  spinVert: spin([7.4 * D, null, null], 'deg/s', 60, 900, 'Turning speed out of a ramp'),
  spinUp: spin([12, null, null], '1/s', 1, 60, 'How fast a spin gets going'),
  spinStop: spin([7, null, null], '1/s', 0, 60, 'How fast it stops when let go'),
  squareUp: spin([16, null, null], '1/s', 0, 40, 'How hard the game straightens the board for you. 0 is not at all'),
  turnAround: spin([5 * D, 298, 298], 'deg/s', 0, 720, 'Turn the game adds to a ramp air on its own'),
  spinDelay: spin([null, 0.13, 0.13], 's', 0, 0.5, 'A direction starts to spin after this, unless held at take-off'),
  spinTime: spin([null, 0.53, 0.55], 's', 0.01, 1.5, 'Time to full spin with a direction'),
  spinTimeShoulder: spin([null, 0.07, 0.1], 's', 0.01, 1, 'The same with a shoulder button'),
  spinCounts: spin([null, 132, 140], 'deg', 60, 180, 'The last part of a spin counts as a half turn from here'),

  // ---- Ramps
  steep: ramps([lean(0.5), null, null], 'slope', 20, 90, 'Leaving a surface this steep counts as a ramp air'),
  lipSpeed: ramps([3.6, 1.2, 1.2], 'm/s', 0, 15, 'Slowest way up that still clears the lip'),
  climbGravity: ramps([0.6, null, null], '×', 0.2, 1.5, 'Gravity while rolling up. Below 1 is free speed'),
  pumpGravity: ramps([0.52, null, null], '×', 0.2, 1.5, 'The same while crouched or holding forward'),
  wheelGrip: ramps([128, null, null], 'm/s²', 5, 300, 'How sharply ground may bend away before the wheels let go'),
  lookAhead: ramps([0.6, null, null], 'm', 0.1, 2, 'How far ahead that is measured'),
  liftOff: ramps([0.048, null, null], 'm', 0, 0.5, 'Drop in the ground that never counts as leaving it'),
  autoLip: ramps([1, null, null], 'on/off', 0, 1, 'A crouched skater pops by themselves at the lip'),
  lipPop: ramps([0.62, 0.8, 0.6], '×', 0, 2, 'Share of the ollie added at the lip of a ramp'),
  airMost: ramps([null, 9, 4.5], 'm', 1, 20, 'and it adds less the closer you already are to an air this high'),
  lipPopDown: ramps([0.3, null, null], '×', 0, 2, 'The same when rolling down it'),
  lipOut: ramps([0.8, null, null], 'm/s', 0, 5, 'Push away from the wall with a pop'),
  dropOut: ramps([6.4, null, null], 'm/s', 0, 15, 'Push away from the wall when popping on the way down'),
  climbOut: ramps([6, null, null], 'm/s', 0, 20, 'Speed over the lip when asked to climb out'),
  climbOutUp: ramps([2.4, null, null], 'm/s', 0, 15, 'Extra height with it'),
  hugGap: ramps([0.3, 0.12, 0.12], 'm', 0, 2, 'How far from the wall a ramp air is held'),
  hugPull: ramps([5, 12, 12], '1/s', 0, 30, 'How hard it is held there. 0 lets go'),
  hugMax: ramps([5.6, null, null], 'm/s', 0, 20, 'Fastest it may be pulled'),
  hugEase: ramps([10, null, null], '1/s', 0, 40, 'How quickly the pull takes hold'),
  wallLift: ramps([0.6, null, null], '×', 0, 1, 'Share of a hit into a wall that turns into height'),
  ceiling: ramps([lean(-0.35), null, null], 'slope', 90, 170, 'Past this lean the wheels fall off the surface'),
  ceilingKick: ramps([3.2, null, null], 'm/s', 0, 10, 'Push away from it'),
  wallrideTime: ramps([2.5, 2, 1.6], 's', 0, 6, 'Longest wallride'),
  wallrideSpeed: ramps([5.6, 4, 4.5], 'm/s', 0, 20, 'Slowest one'),
  rollGravity: ramps(
    [null, 12.25, 15.5],
    'm/s²',
    2,
    60,
    'Gravity while rolling. Half of the air’s, so ramps cost little',
  ),
  vertFrom: ramps([null, 60, 60], 'slope', 20, 90, 'Going up something steeper than this, you come back to it'),
  stickTime: ramps([null, 0.0333, 0.0333], 's', 0.005, 0.2, 'The wheels look this far ahead for ground'),
  stickDrop: ramps([null, 0.16, 0.16], 'm', 0.01, 1, 'and follow it if it is no further down than this'),
  edgeLook: ramps([null, 0.4, 0.4], 'm', 0.1, 1, 'Slowly over an edge: this far ahead'),
  edgeBend: ramps([null, 43, 43], 'slope', 10, 90, 'Ground turning away more than this is an edge to fly off'),
  edgeDrop: ramps([null, 0.2, 0.2], 'm', 0.02, 1, 'and this far down is a drop'),
  transferHold: ramps([null, 0.08, 0.08], 's', 0, 0.5, 'Forward held this long at a lip goes over it'),
  transferOut: ramps([null, 0.25, 0.25], '×', 0, 1, 'Share of the speed that goes over the lip'),
  transferUp: ramps([null, 0.5, 0.5], '×', 0, 1, 'Share of the climb that is left'),
  slopeHelp: ramps([null, 60, 40], 'deg/s', 0, 400, 'Rolling down a ramp turns you straight down it, unless you steer'),
  kerb: ramps([null, 0.3, 0.25], 'm', 0, 0.8, 'Steps up to this are not there'),
  wallTurn: ramps([null, 18, 18], 'deg', 0, 60, 'Turned away from a wall hit nearly head on'),
  wallGravity: ramps([null, 9, 12], 'm/s²', 0, 60, 'Gravity on a wallride'),
  wallReach: ramps(
    [null, 0.8, null],
    'm',
    0,
    3,
    'Grind held in the air: a wall this near, at a shallow angle, takes you',
  ),
  wallAgain: ramps([null, 0.45, null], 's', 0, 2, 'Rest between one wallride and the next'),
  wallAngle: ramps([null, 60, 55], 'deg', 10, 90, 'No wallride when coming at the wall steeper than this'),
  wallPop: ramps([null, 2.5, 1.5], 'm/s', 0, 10, 'Extra on an ollie off a wallride'),
  plantAngle: ramps([null, 35, null], 'deg', 5, 80, 'Wallplant: how far off straight on a wall may be hit'),
  plantBefore: ramps([null, 0.3, null], 's', 0, 1, 'Space this long before the wall still plants'),
  plantAfter: ramps([null, 0.24, null], 's', 0, 1, 'and this long after'),
  plantPerfect: ramps([null, 0.08, null], 's', 0, 0.5, 'Within this of the wall is a perfect one'),
  plantTime: ramps([null, 0.12, null], 's', 0.03, 0.5, 'The foot on the wall, before the kick'),
  plantSpeed: ramps([null, 3.5, null], 'm/s', 0, 20, 'Slowest that plants'),
  plantKeep: ramps([null, 0.9, null], '×', 0.3, 1.3, 'Share of the speed that comes back off the wall'),
  plantUp: ramps([null, 6, null], 'm/s', 0, 20, 'Up and away from the wall'),

  // ---- Tricks
  flipShort: tricks([0.26, null, null], 's', 0.1, 1.5, 'Shortest a flip may take'),
  flipLong: tricks([0.42, null, null], 's', 0.1, 1.5, 'Longest a flip may take'),
  flipFits: tricks(
    [1, null, null],
    'on/off',
    0,
    1,
    'Flips hurry up or slow down to fit the time left. Off: always the longest time',
  ),
  flipSpare: tricks([0.12, null, null], 's', 0, 0.5, 'Time to spare a fitted flip leaves before landing'),
  flipNeeds: tricks([0.2, 0.1, 0.1], 's', 0, 1, 'No flip with less time than this before landing'),
  flipMost: tricks([5, null, null], 'count', 1, 6, 'Most turns by pressing again'),
  flipAgain: tricks([0.2, null, null], 's', 0, 1, 'Time each extra turn takes'),
  flipAgainSpare: tricks([0.12, null, null], 's', 0, 0.5, 'Time to spare an extra turn needs'),
  fingerNeeds: tricks([0.34, 0.3, 0.3], 's', 0, 1, 'No hand flip with less time than this'),
  lateAfter: tricks([0.4, 0.4, 0.4], 's', 0, 2, 'A flip is late when started this long after leaving the ground'),
  lateBefore: tricks([0.46, 0.75, 0.75], 's', 0, 1, 'and no more than this before landing'),
  grabFrom: tricks([0.08, 0.05, 0.05], 's', 0, 0.5, 'No grab sooner than this after leaving the ground'),
  grabNeeds: tricks([0.22, 0.2, 0.2], 's', 0, 1, 'No grab with less time than this before landing'),
  grabLeast: tricks([0.3, 0.55, 0.55], 's', 0, 1, 'A tapped grab lasts this long'),
  grabDrop: tricks([0.13, null, null], 's', 0, 0.5, 'The game lets go this long before landing. 0: that is up to you'),
  bodyTap: tricks([1, null, null], 'on/off', 0, 1, 'Tapping forward or back in the air is a somersault'),
  bodyWait: tricks([0.11, null, null], 's', 0, 0.5, 'Wait after the tap, in case a trick button follows'),
  bodyNeeds: tricks([0.6, null, null], 's', 0, 2, 'No somersault with less time than this before landing'),
  bodyShort: tricks([0.42, null, null], 's', 0.2, 2, 'Shortest somersault'),
  bodyLong: tricks([0.95, null, null], 's', 0.2, 2, 'Longest somersault'),
  bodySpare: tricks([0.17, null, null], 's', 0, 0.5, 'Time to spare it leaves before landing'),
  trickBuffer: tricks([0.32, 0.33, 0.33], 's', 0, 0.6, 'A flip or grab pressed this much too early still counts'),
  specialNeeds: tricks([0.55, null, null], 's', 0, 2, 'No special with less time than this before landing'),
  flipPace: tricks([null, 1, 1.08], '×', 0.5, 2, 'Length of every flip'),
  flipDouble: tricks([null, 0.25, 0.25], 's', 0, 0.6, 'Pressing again this soon makes it a double'),
  flipDoubleTime: tricks([null, 0.3, 0.33], 's', 0.1, 1, 'which takes this much longer'),
  flipNearly: tricks([null, 0.72, 0.8], '×', 0, 1, 'A flip this far along on landing is a stumble, not a fall'),
  grabOut: tricks([null, 0.1, 0.08], 's', 0, 0.4, 'A grab let go this close to landing is a stumble, not a fall'),
  bodyTime: tricks([null, 0.95, 1], 's', 0.3, 2, 'A somersault, for a full meter only'),

  // ---- Landing
  bailAngle: landing(
    [1.12 * D, 66.4, 60],
    'deg',
    5,
    90,
    'Board turned further than this from the way you travel: down you go',
  ),
  sketchAngle: landing([0.62 * D, 32, 26], 'deg', 0, 90, 'Further than this: sketchy'),
  cleanAngle: landing([0.17 * D, 12, 10], 'deg', 0, 45, 'Within this: perfect'),
  slowForgives: landing([8.8, 9, 8], 'm/s', 0, 20, 'Slower than this the angle does not matter'),
  flipDone: landing([0.8, 0.88, 0.92], '×', 0, 1, 'Share of a flip that has to be done on landing'),
  bodyDone: landing([0.8, 0.85, 0.9], '×', 0, 1, 'Share of a somersault that has to be done'),
  keepSpeed: landing([0.72, null, null], '×', 0, 1, 'Least share of the speed in the air kept on the ground'),
  keepMost: landing([24, null, null], 'm/s', 0, 40, 'Fastest that may leave you'),
  crashSpeed: landing([18.4, null, null], 'm/s', 2, 40, 'Hitting a wall this hard, nearly head on, is a crash'),
  crashShare: landing([0.86, null, null], '×', 0, 1, 'How nearly head on'),
  wallSlope: landing([lean(0.45), null, null], 'slope', 20, 90, 'Steeper than this is landing on a wall'),
  cleanAir: landing([0.45, 0.4, 0.4], 's', 0, 2, 'No perfect landing after less air than this'),
  sketchTime: landing([0.7, 0.6, 0.7], 's', 0, 2, 'How long a sketchy landing is fought'),
  sketchPay: landing([0.6, 0.5, 0.5], '×', 0, 1, 'Share of the points it leaves'),
  comboWait: landing([0.6, 0.3, 0.25], 's', 0, 3, 'Rolling this long ends a combo'),
  comboWaitLanded: landing([0.55, null, null], 's', 0, 3, 'The same just after a landing, at least'),
  revertWindow: landing([0.4, 0.25, 0.22], 's', 0, 1.5, 'Time to revert after a ramp landing'),
  revertLink: landing([0.8, null, null], 's', 0, 2, 'and after that, to start a manual'),
  revertAfter: landing([0.75, 1, 0.85], 's', 0, 2, 'Time to start a manual after a revert'),
  revertCombo: landing([1.2, null, null], 's', 0, 3, 'How long a revert keeps the combo open'),
  revertTime: landing([0.32, 0.3, 0.3], 's', 0.05, 1, 'How long the slide itself takes'),
  bailLeast: landing([0.9, 0.6, 0.7], 's', 0, 4, 'Time on the floor before a button gets you up'),
  bailMost: landing([2, 1.7, 1.8], 's', 0.3, 6, 'Time on the floor otherwise'),
  boostPer: landing([null, 0.11, 0.05], 'm/s', 0, 1, 'Speed won per 100 points of a landed trick'),
  boostMost: landing([null, 3.5, 1.5], 'm/s', 0, 10, 'and no more than this'),
  boostTime: landing([null, 0.5, 0.5], 's', 0.05, 2, 'spread over this long'),
  revertEarly: landing([null, 0.2, 0.15], 's', 0, 0.6, 'A revert may be asked for this long before landing'),
  revertKeep: landing([null, 0.92, 0.88], '×', 0.3, 1, 'Share of speed a revert keeps'),
  stumbleKeep: landing([null, 0.6, 0.5], '×', 0, 1, 'Share of speed a stumble keeps'),
  bailSlide: landing([null, 0.95, 1.2], '1/s', 0, 8, 'How fast a fall slides to a stop'),
  bailGrace: landing([null, 0.4, 0.4], 's', 0, 2, 'Nothing can knock you over this soon after getting up'),

  // ---- Grind
  reachFall: grind([1.76, null, null], 'm', 0, 3, 'Reach for a rail on the way down'),
  reachRise: grind([1.04, null, null], 'm', 0, 3, 'Reach for a rail on the way up'),
  reachRide: grind([1.36, null, null], 'm', 0, 3, 'Reach for a rail while rolling'),
  reachFallFrom: grind([2.4, null, null], 'm/s', -10, 10, 'Rising slower than this counts as on the way down'),
  grindLeast: grind([10.4, null, null], 'm/s', 0, 20, 'Slowest a grind starts'),
  grindCross: grind([17.6, null, null], 'm/s', 0, 30, 'Fastest a grind starts when you came straight at it'),
  grindTurn: grind([0.75, null, null], '×', 0, 1, 'Share of speed kept when a straight hit is turned along the rail'),
  acrossFrom: grind([lean(0.6), 45, 45], 'deg', 10, 80, 'Board turned further than this from the rail: a slide'),
  grindGravity: grind([0.7, null, null], '×', 0, 1.5, 'Gravity along a sloping rail'),
  grindSettle: grind([12, null, null], 'm/s', 0, 30, 'Speed grinds drift toward'),
  grindGain: grind([3.2, null, null], 'm/s²', 0, 20, 'Pull up to it'),
  grindDrag: grind([1, null, null], 'm/s²', 0, 20, 'Drag down to it'),
  grindMin: grind([8, null, null], 'm/s', 0, 20, 'A grind never goes slower'),
  grindMax: grind([32, null, null], 'm/s', 5, 40, 'or faster'),
  railSnap: grind([0.12, 0.12, 0.12], 's', 0, 0.5, 'Time to ease on to the rail'),
  railEase: grind([30, 26, 26], '1/s', 5, 120, 'How fast'),
  grindPop: grind([10.8, null, null], 'm/s', 0, 20, 'Ollie out'),
  grindEnd: grind([4.4, 1.2, 1], 'm/s', 0, 20, 'Hop off the end'),
  grindBlocked: grind([7.2, 3, 3], 'm/s', 0, 20, 'Hop when something is in the way'),
  grindSide: grind([4.8, null, null], 'm/s', 0, 20, 'Sideways when leaving with a direction held'),
  grindFall: grind([2.8, null, null], 'm/s', 0, 20, 'Sideways otherwise, to the side with more air'),
  railAgain: grind([0.45, 0.17, 0.25], 's', 0, 2, 'Before the same rail can be caught again'),
  stallSpeed: grind([10.8, 17, 12], 'm/s', 0, 20, 'Fastest way up a wall that still stalls on the lip'),
  stallReach: grind([1.36, 1, 0.9], 'm', 0, 3, 'Reach for the lip'),
  stallLeast: grind([0.35, 0.35, 0.35], 's', 0, 2, 'Shortest stall'),
  stallMost: grind([4, 4, 3], 's', 0.5, 10, 'Longest stall'),
  stallPop: grind([12, null, null], 'm/s', 0, 20, 'Ollie back in from a stall'),
  stallDrop: grind([2.8, 2.8, 2.8], 'm/s', 0, 10, 'Speed back in without one'),
  reach: grind([null, 1, 0.8], 'm', 0, 3, 'Reach for a rail, from just over the wheels'),
  reachOrigin: grind([null, 0.3, 0.3], 'm', 0, 1, 'How far over the wheels'),
  reachUp: grind([null, 0.5, 0.35], 'm', 0, 2, 'In the air, a rail may be this far above the wheels'),
  grindBoost: grind([null, 3, 1.5], 'm/s', 0, 10, 'Speed won by getting on'),
  grindSlow: grind([null, 4.4, 4], 'm/s', 0, 12, 'A slower grind on a level rail picks up to this'),
  grindPull: grind([null, 20, 15], 'm/s²', 0, 60, 'How quickly'),
  grindCorner: grind([null, 50, 45], 'deg', 5, 120, 'A sharper bend throws you off'),
  grindAside: grind([null, 17.6, 17.6], 'deg', 0, 60, 'How far a held direction turns you when leaving'),
  grindCounts: grind([null, 0.24, 0.24], 's', 0, 1, 'A grind shorter than this is worth nothing'),
  stallShare: grind([null, 0.35, 0.35], '×', 0, 1, 'Less of your speed than this along the lip: a stall, not a grind'),

  // ---- Balance: -1 to 1 on the meter, past either you are down
  tipOver: balance([5.5, null, null], '1/s²', 0, 30, 'How fast a lean grows by itself'),
  wind: balance([0.32, null, null], '1/s²', 0, 5, 'The wobble that starts it'),
  counter: balance([3.6, null, null], '1/s²', 0, 20, 'What a held direction does'),
  damp: balance([1.1, null, null], '1/s', 0, 10, 'How much the lean resists change'),
  startLean: balance([0.05, null, null], '×', 0, 0.5, 'Random lean to start with, either way'),
  grindHard: balance([0.5, null, null], '×', 0, 3, 'How hard grinds are to begin with'),
  grindHarder: balance([0.22, null, null], '1/s', 0, 2, 'and how much harder each second'),
  manualHard: balance([0.55, 0.9, 1.1], '×', 0, 3, 'How hard manuals are to begin with'),
  manualHarder: balance([0.16, null, null], '1/s', 0, 2, 'and how much harder each second'),
  stallHard: balance([0.5, 1, 1.2], '×', 0, 3, 'How hard stalls are to begin with'),
  stallHarder: balance([0.35, null, null], '1/s', 0, 2, 'and how much harder each second'),
  switchCalm: balance([0.6, 0.5, 0.6], '×', 0, 1, 'Share of the lean left after switching style'),
  manualFrom: balance([4.8, 3, 3], 'm/s', 0, 15, 'Slowest a manual starts'),
  manualStop: balance([2.4, 1.5, 1.5], 'm/s', 0, 15, 'Slower than this it ends'),
  manualLand: balance([0.25, 0.25, 0.2], 's', 0, 1, 'Time after landing in which a held manual starts'),
  manualSteer: balance([0.4, 0.5, 0.4], '×', 0, 1, 'Steering left in a manual'),
  manualFlat: balance([lean(0.85), 32, 28], 'slope', 5, 80, 'No manual on ground steeper than this'),
  manualTap: balance([0.3, 0.3, 0.3], 's', 0.05, 1, 'Longest gap between up and down for the quick manual'),
  manualBuffer: balance([0.45, 0.45, 0.4], 's', 0, 1.5, 'The quick manual may be asked for this long before landing'),
  manualGrace: balance([0.25, 0.2, 0.2], 's', 0, 1, 'After it, the held direction does not tip you for this long'),
  leanGrow: balance([null, 0.698, 0.85], '1/s', 0, 6, 'How fast a lean grows by itself'),
  leanKick: balance([null, 0.244, 0.28], '1/s', 0, 2, 'The wobble that starts it, at most'),
  leanStill: balance([null, 0.113, 0.12], '1/s', 0, 1, 'Steadier than this and it wobbles again'),
  leanSteer: balance([null, 3.5, 3.2], '1/s²', 0, 20, 'What a held direction does'),
  leanFade: balance([null, 3, 3], '1/s', 0, 12, 'and how fast that wears off when let go'),
  hardStart: balance([null, 0.75, 0.85], '×', 0, 3, 'How hard all of it is at the start of a combo'),
  hardGrow: balance([null, 0.375, 0.45], '1/s', 0, 3, 'and how much harder with each second of balancing in it'),
  restNew: balance([null, 1, 0.7], 's', 0, 5, 'Seconds taken off again by the next rail or manual'),
  restSame: balance([null, 1.33, 1.5], 's', 0, 5, 'Seconds put on by going back to the same one'),

  // ---- Camera
  camBack: camera([6.8, 5.4, 5.4], 'm', 2, 15, 'Distance on the ground and in ollies'),
  camBackGrind: camera([6.4, 5.4, 5.4], 'm', 2, 15, 'Distance in a grind'),
  camBackVert: camera([7.4, 7, 6.4], 'm', 2, 15, 'Distance in a ramp air'),
  camBackHigh: camera([3.6, 4.6, 3.6], 'm', 0, 12, 'Extra distance in a big air'),
  camHighFrom: camera([2, 2, 2], 'm', 0, 10, 'What starts to count as big'),
  camHighFull: camera([5.6, 7, 5.6], 'm', 0.1, 15, 'and how much more until it is as big as it gets'),
  camHead: camera([0.52, 0.52, 0.52], 'm', 0, 2, 'How far above the skater it looks'),
  camPitch: camera([0.36 * D, 0.36 * D, 0.36 * D], 'deg', -10, 80, 'Looking down on the ground'),
  camPitchAir: camera([0.42 * D, 0.42 * D, 0.42 * D], 'deg', -10, 80, 'Looking down in an ollie'),
  camPitchGrind: camera([0.3 * D, 0.3 * D, 0.3 * D], 'deg', -10, 80, 'Looking down in a grind'),
  camPitchUp: camera([0.42 * D, 0.42 * D, 0.42 * D], 'deg', -30, 60, 'Looking up at a fast climb'),
  camPitchDown: camera([0.62 * D, 62, 62], 'deg', 0, 90, 'Looking down the wall on the way back'),
  camSideDown: camera([1.35 * D, null, null], 'deg', 0, 180, 'How far round the side it goes for that'),
  camSideGrind: camera([0.42 * D, 0.42 * D, 0.42 * D], 'deg', 0, 90, 'How far round the side in a grind'),
  camTurn: camera([3.4, 3.4, 3.4], '1/s', 0.5, 15, 'How fast it falls in behind'),
  camTurnAir: camera([null, 1.4, 1.4], '1/s', 0.2, 15, 'The same in an ollie'),
  camArc: camera([null, 0.35, 0.35], '×', 0, 1, 'How much of a jump the camera goes up with'),
  camTurnUp: camera([3, 3, 3], '1/s', 0.5, 15, 'The same going up a wall'),
  camTurnDown: camera([2.2, 2.2, 2.2], '1/s', 0.5, 15, 'The same coming down'),
  camTurnMost: camera([3.3 * D, 3.3 * D, 3.3 * D], 'deg/s', 30, 720, 'Fastest it swings'),
  camTurnEase: camera([7, 7, 7], '1/s', 1, 30, 'How softly a swing starts and stops'),
  camTilt: camera([3, 3, 3], '1/s', 0.5, 15, 'How fast it looks up and down'),
  camFollow: camera([13, 13, 13], '1/s', 1, 60, 'How tightly it holds on to the skater'),
  camFov: camera([62, 62, 62], 'deg', 30, 100, 'Field of view'),
  camFovFast: camera([14, 22, 14], 'deg', 0, 50, 'Extra at full speed'),
  camFovFrom: camera([12, 9, 12], 'm/s', 0, 30, 'Speed where that starts'),
  camFovFull: camera([20, 14, 20], 'm/s', 1, 40, 'and how much faster until it is all there'),
  camRoll: camera([0.018 * D, 0.018 * D, 0.018 * D], 'deg', 0, 5, 'Lean into turns, for each radian a second'),
  camShake: camera([0.18, 0.18, 0.18], 'm', 0, 1, 'Shake from a hard landing'),
  slowBail: camera([0.45, 0.45, 0.45], '×', 0.1, 1, 'Speed of time at the start of a fall'),
  slowTop: camera([0.32, 0.6, 0.6], '×', 0.1, 1, 'Speed of time at the top of a big trick. 1 is off'),
  slowTopFrom: camera([4.4, 4.5, 1.8], 'm', 0, 15, 'What counts as big'),

  // ---- Input
  deadZone: input([0.24, 0.24, 0.24], '×', 0, 0.6, 'Stick travel that does nothing'),
  fullZone: input([0.95, 0.95, 0.95], '×', 0.6, 1, 'Stick travel that counts as all the way'),
  trickZone: input([0.5, 0.5, 0.5], '×', 0.1, 0.9, 'Stick travel that counts as a direction for a trick'),
  flick: input(
    [0, 0, 0],
    'on/off',
    0,
    1,
    'Pads: pull the right stick down to crouch, flick it up to ollie, aside to flip',
  ),
  rumble: input([1, 1, 1], '×', 0, 1, 'Strength of the pad’s rumble'),
} satisfies Record<string, Knob>

export type KnobName = keyof typeof KNOBS
/** Metres, seconds, degrees: what the panel shows and JSON carries. */
export type Tune = Record<KnobName, number>
/** Play units and radians: what the code reads. */
export type Feel = Record<KnobName, number>

export const NAMES: Array<KnobName> = keysOf(KNOBS)
/** The knobs that do something in this tune. */
export const inUse = (tune: Tune) =>
  NAMES.filter((n) => n !== 'classic' && (tune.classic !== 0 ? KNOBS[n].old : KNOBS[n].now) !== null)

const inPlay = (unit: Unit, x: number) => {
  switch (unit) {
    case 'm':
    case 'm/s':
    case 'm/s²':
      return x * M
    case '1/m':
      return x / M
    case 'deg':
    case 'deg/s':
      return x / D
    case 'slope':
      return Math.cos(x / D)
    case '1/s':
    case '1/s²':
    case 'count':
    case 'on/off':
    case 's':
    case '×':
      return x
  }
}
export const compile = (tune: Tune, into: Feel = fromKeys(NAMES, () => 0)): Feel => {
  for (const name of NAMES) {
    into[name] = inPlay(KNOBS[name].unit, tune[name])
  }
  return into
}

const all = (value: (k: Knob) => number | null) =>
  fromKeys(NAMES, (n) => must(value(KNOBS[n]) ?? KNOBS[n].now ?? KNOBS[n].old, n))

export const PRESETS = {
  Arcade: all((k) => k.now),
  Grounded: all((k) => k.low),
  Old: all((k) => k.old),
} satisfies Record<string, Tune>
type PresetName = keyof typeof PRESETS
export const DEFAULT_PRESET: PresetName = 'Arcade'

/** A tune from anywhere: missing, unknown and silly numbers fall back to `base`. */
export const readTune = (from: unknown, base: Tune = PRESETS[DEFAULT_PRESET]): Tune => {
  const given = isRecord(from) ? from : {}
  return fromKeys(NAMES, (n) => {
    const x = given[n]
    return typeof x === 'number' && Number.isFinite(x) ? x : base[n]
  })
}
