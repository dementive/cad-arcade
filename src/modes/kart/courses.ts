// The hand-made courses and the plan every course is made of (road, forks, hazards, bench props).
import type { Part } from '../../core/part'
import type { P3, Path, Run } from './path'
import type { Prop } from './props'
import type { RackTool, Raster } from './trade'

export interface ForkPlan {
  runs: Array<Run>
  /** How keen the others are on it, 0..1. */
  taken: number
}
/** Something that moves on the road, `at` mm past a sign. */
export interface HazardPlan {
  kind: 'mill' | 'jet' | 'ball'
  sign: string
  at: number
  /** How much road a jet or a ball has. */
  long?: number
  /** Which way a jet pushes; how fast a ball rolls along the road, mm/s. */
  push?: number
  speed?: number
  /** On a fork instead of the main road, `at` mm along it. */
  fork?: number
}
/** How many stops the loop round the part makes, for each try at making up a course. */
export const STOPS = [10, 8, 12, 7, 5, 6]

/** How high the bench top is under a part whose course is made up. */
export const benchOf = (part: Part) => part.min.z - 34

export interface CoursePlan {
  id: string
  name: string
  blurb: string
  laps: number
  night: boolean
  /** The layout fluid the road is painted with, as a GLSL colour. */
  paint: string
  /** Height of the bench top. */
  bench: number
  props: Array<Prop>
  runs: Array<Run>
  /** A finished road, when it was not made from `runs`. */
  main?: Path
  /** The start line, mm from the beginning of the first run. */
  line: number
  forks: Array<ForkPlan>
  hazards: Array<HazardPlan>
  /** Known only when the Toolpath API has had the part. */
  raster?: Raster | undefined
  rack?: Array<RackTool>
}

const UP: P3 = [0, 0, 1]
const DOWN: P3 = [0, 0, -1]
const FRONT: P3 = [0, -1, 0]
const BACK: P3 = [0, 1, 0]
const LEFT: P3 = [-1, 0, 0]
const RIGHT: P3 = [1, 0, 0]

/** Points round a circle, degrees anticlockwise from +X. */
const ring = (x: number, y: number, z: number, r: number, from: number, to: number, steps: number): Array<P3> =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180
    return [x + Math.cos(a) * r, y + Math.sin(a) * r, z]
  })

/*
 * The sample part, measured. X -16..210, Y -50..57, Z -16..44.5.
 *   rim z 44.5: back strips y 32.4..37.5 (x < 90) and 51.5..56.6 (x > 90), right block x 184.5..193.7,
 *               front right y 0..3.2 and x 147.4..150, left x 0..2.6; ears past x 0 and x 194
 *   ledge z 31.8, floor z 8.9 (x 7.6..142, y -30..27)
 *   posts: from the front wall to y -2.5 at x 30.6, 76.6, 122.6; from the back wall to y -0.5 at x 53.7, 99.7; studs to z 41
 *   bosses r 6.7, z 19: (30.6, 76.6, 122.6; y 12.8) and (53.7, 99.7; y -16)
 *   bays: saddle z 16.5 (x 142..179, y 8..26), channel z 19.7 (x 107..170, y 35..41) in z 21.6
 *   shelf z 27.3 (y -47.6..-38, x 3.5..145), trough in its face y -42.9 (x 7.3..128, z 10.8..23.5)
 *   bore 6.4 through x 142..145.4 at y -25, z 13.65; underside z 0; feet x 3.5..35 y 6..37 and x 162..194 y 25..57
 */
const BENCH = -50.8

const day: CoursePlan = {
  id: 'first-op',
  name: 'First Op',
  blurb: 'Round the rim, round the coffee, over the posts, through the pocket and under the lot.',
  laps: 3,
  night: false,
  paint: 'vec3(.012, .06, .34)',
  bench: BENCH,
  props: [
    { kind: 'mug', at: [-108, 14], r: 41, h: 95, turn: 2.6 },
    { kind: 'jack', at: [62, 4], h: 50.8 },
    { kind: 'jack', at: [115, 13.5], h: 50.8 },
    { kind: 'jack', at: [18, -8], h: 50.8 },
    { kind: 'jack', at: [152, 33], h: 50.8 },
    { kind: 'pencil', at: [20, -150], turn: 0.1, long: 178 },
    { kind: 'caliper', at: [-10, 125], turn: 0.12 },
    { kind: 'hexkey', at: [250, -70], turn: 1.9, r: 4 },
    { kind: 'ruler', at: [-140, -170], turn: 0.1, long: 150 },
    { kind: 'block', at: [285, 60], size: [76.2, 25.4, 50.8], turn: 0.5 },
    { kind: 'block', at: [262, 12], size: [50.8, 25.4, 25.4], turn: -0.3 },
    { kind: 'nut', at: [225, -45], r: 9 },
    { kind: 'screw', at: [205, -110], turn: 2.3, r: 4, long: 34 },
    { kind: 'nut', at: [36, -103], r: 6.5, turn: 0.4 },
    { kind: 'nut', at: [66, -123], r: 6.5, turn: 0.1 },
    { kind: 'nut', at: [96, -103], r: 6.5, turn: 0.7 },
    { kind: 'block', at: [70, -78], size: [25.4, 25.4, 24], turn: 0 },
    { kind: 'block', at: [40, -78], size: [25.4, 25.4, 38], turn: 0 },
  ],
  runs: [
    {
      up: UP,
      name: 'Front Shelf',
      note: 'START / FINISH',
      pts: [
        [24, -42.4, 27.3],
        [94, -42.4, 27.3],
      ],
      w: 4.4,
    },
    {
      up: UP,
      name: 'Razor Rim',
      note: '5.1 WIDE, 44.5 UP',
      via: [
        { p: [122, -43.4, 35.5], w: 3.8 },
        { p: [139, -39.5, 44.6], up: [-0.3, 0.25, 1], w: 3.6 },
      ],
      pts: [
        [148.6, -24, 44.5],
        [148.6, 1.8, 44.5, 10],
        [189, 1.8, 44.5, 10],
        [189, 54, 44.5, 15],
        [92.6, 54, 44.5, 9.5],
        [92.6, 35, 44.5, 9.5],
        [2, 35, 44.5],
      ],
      w: 2.7,
      rail: 'none',
    },
    {
      up: UP,
      name: 'Coffee Run',
      note: 'CAUTION: HOT',
      via: [{ p: [-50, 43.5, 45], up: [0, 0, 1], w: 3.6 }],
      pts: ring(-108, 14, 44.3, 38.8, 78, 282, 16),
      curve: true,
      w: 3.4,
      rail: 'right',
    },
    {
      up: UP,
      via: [{ p: [-50, -16, 45.2], up: [0, 0, 1], w: 3.8 }],
      pts: [
        [0, -6.2, 44.6],
        [11, -5, 44.6],
      ],
      w: 3.8,
    },
    {
      up: UP,
      name: 'Washer Hop',
      note: '5 x Ø5.03 STUD\n10.16 HIGH',
      jump: 1.6,
      pts: [
        [25, -3.9, 42.4],
        [36.5, -3, 42.4],
      ],
      w: 4.4,
      rail: 'none',
    },
    {
      up: UP,
      jump: 1.6,
      pts: [
        [48, -0.4, 42.4],
        [59.5, 0, 42.4],
      ],
      w: 4.4,
      rail: 'none',
    },
    {
      up: UP,
      jump: 1.6,
      pts: [
        [71, -2.9, 42.4],
        [82.5, -2.9, 42.4],
      ],
      w: 4.4,
      rail: 'none',
    },
    {
      up: UP,
      jump: 1.6,
      pts: [
        [94, -0.4, 42.4],
        [105.5, 0, 42.4],
      ],
      w: 4.4,
      rail: 'none',
    },
    {
      up: UP,
      jump: 1.6,
      pts: [
        [117, -4, 42.4],
        [127, -4, 42.4],
      ],
      w: 4.2,
      rail: 'none',
    },
    {
      up: UP,
      name: 'Coolant Channel',
      note: 'POCKET 1.91 DEEP\nGAP 4.83',
      via: [
        { p: [133.4, 6, 38.5], up: [-0.3, 0, 1] },
        { p: [133.4, 25, 30] },
        { p: [139.5, 35, 24.5], up: [0.3, -0.3, 1] },
      ],
      pts: [
        [147, 38.2, 19.7],
        [152, 38.2, 19.7],
      ],
      w: 2.9,
    },
    {
      up: UP,
      name: 'Over the Divider',
      note: 'BEARING SADDLE',
      via: [{ p: [163, 37.8, 25.5] }, { p: [173.4, 27.5, 33.6], up: [-0.3, 0, 1] }, { p: [163, 17.2, 26.5] }],
      pts: [
        [151, 16.9, 16.6],
        [146.5, 14.8, 16.6, 12],
        [142.6, 11.4, 16.6],
      ],
      w: 3.6,
    },
    {
      up: UP,
      name: 'Post Slalom',
      note: 'POCKET 22.86 DEEP\nREACH 35.6, GAP 5.7',
      jump: 0.6,
      curve: true,
      pts: [
        [133.5, 4.2, 8.9],
        [122.6, 2, 8.9],
        [115.2, 0.9, 8.9],
        [111, -1.8, 8.9],
        [106, -4.9, 8.9],
        [99.7, -5.2, 8.9],
        [93, -4.6, 8.9],
        [88.2, -1.4, 8.9],
        [84, 1.4, 8.9],
        [76.6, 2, 8.9],
        [69.2, 1.2, 8.9],
        [65, -1.6, 8.9],
        [60, -4.8, 8.9],
        [53.7, -5.2, 8.9],
        [47, -4.6, 8.9],
        [42.2, -1.4, 8.9],
        [38, 1.4, 8.9],
        [30.6, 2.3, 8.9],
        [22, 3.6, 8.9],
      ],
      w: 3,
    },
    {
      up: UP,
      pts: [
        [22, 3.6, 8.9],
        [8.4, 3.6, 8.9],
      ],
      w: 3.4,
    },
    {
      up: RIGHT,
      name: 'Way Out',
      note: 'STRAIGHT UP',
      fold: 8,
      pts: [
        [8.4, 3.6, 8.9],
        [8.4, 3.6, 30],
      ],
      w: 3,
    },
    {
      up: LEFT,
      via: [
        { p: [4.4, 3.6, 41.5], up: [1, 0, 0.45] },
        { p: [1.3, 3.6, 47], up: [0, 0, 1] },
        { p: [-2.6, 3.6, 42.5], up: [-1, 0, 0.4] },
      ],
      pts: [
        [-0.2, 3.6, 36],
        [-0.2, 3.4, 33],
      ],
      w: 3.2,
    },
    {
      up: LEFT,
      name: 'Washboard',
      note: 'WINDOWS 15.9 x 21.5\n1.91 DEEP',
      via: [],
      pts: [
        [3.5, 2.6, 21],
        [3.5, 2.6, 12, 8.5],
        [3.5, -27, 12, 8.5],
        [3.5, -27, 0],
      ],
      w: 3.4,
    },
    {
      up: DOWN,
      name: 'Underworld',
      note: 'LIGHTS ON',
      pts: [
        [3.5, -27, 0],
        [48, -27, 0, 11],
        [48, 37.5, 0],
      ],
      w: 4,
    },
    {
      up: BACK,
      name: 'Half Pipe',
      note: 'BACK WALL, 60.3 HIGH',
      pts: [
        [48, 37.5, 0],
        [48, 37.5, 34, 14],
        [76, 37.5, 34, 14],
        [76, 37.5, 0],
      ],
      w: 4.2,
    },
    {
      up: DOWN,
      pts: [
        [76, 37.5, 0],
        [76, -26, 0, 12.5],
        [101, -26, 0, 12.5],
        [101, 56.6, 0],
      ],
      w: 4.2,
    },
    {
      up: BACK,
      pts: [
        [101, 56.6, 0],
        [101, 56.6, 34, 14],
        [129, 56.6, 34, 14],
        [129, 56.6, 0],
      ],
      w: 4.2,
    },
    {
      up: DOWN,
      pts: [
        [129, 56.6, 0],
        [129, 15, 0, 12],
        [172, 15, 0, 9],
        [172, 4.5, 0],
      ],
      w: 4,
    },
    {
      up: FRONT,
      name: 'Bore Wall',
      note: 'BORE Ø6.35 THRU\nREACH 68.9. ASK NICELY',
      pts: [
        [172, 4.5, 0],
        [172, 4.5, 15, 9],
        [145.4, 4.5, 15],
      ],
      w: 3.6,
    },
    {
      up: RIGHT,
      fold: 6.7,
      pts: [
        [145.4, 4.5, 15],
        [145.4, -8, 15, 14],
        [145.4, -20, 20.4, 14],
        [145.4, -36, 20.4, 14],
        [145.4, -50.2, 17.2],
      ],
      w: 3.2,
    },
    {
      up: FRONT,
      pts: [
        [145.4, -50.2, 17.2],
        [138, -50.2, 17.2],
      ],
      w: 3.6,
    },
    {
      up: FRONT,
      name: 'The Trough',
      note: 'R1.91, BALL MILL ONLY\nNOT YOUR BALL',
      via: [],
      pts: [
        [116, -42.9, 17.2],
        [22, -42.9, 17.2],
      ],
      w: 4.8,
    },
    {
      up: UP,
      name: 'The Slide',
      note: 'TO BENCH, 68 DOWN',
      via: [
        { p: [10.5, -46.5, 11], up: [0, -1, 0] },
        { p: [6, -50.5, -4], up: [0, -1, 0.1] },
        { p: [6, -60, -32], up: [0, -0.86, 0.5] },
      ],
      pts: [
        [6, -84, BENCH],
        [6, -112, BENCH, 14],
        [36, -118, BENCH, 40],
        [66, -108, BENCH, 40],
        [96, -118, BENCH, 40],
        [150, -112, BENCH, 14],
        [150, -78, BENCH, 14],
        [126, -78, BENCH],
      ],
      w: 4.6,
    },
    {
      up: UP,
      name: 'Ruler Climb',
      note: 'STAINLESS, 150 LONG',
      via: [
        { p: [118, -78, -48.6] },
        { p: [100, -78, -40] },
        { p: [-6, -76, 13.5] },
        { p: [-26, -70, 22], w: 4.4 },
        { p: [-37, -59, 26], up: [0.2, 0, 1] },
        { p: [-24, -45.5, 28] },
      ],
      pts: [
        [6, -42.4, 27.7],
        [24, -42.4, 27.3],
      ],
      w: 4.2,
    },
  ],
  line: 38,
  forks: [
    {
      taken: 0.4,
      runs: [
        {
          up: UP,
          name: 'Round the Boss',
          note: 'Ø13.34 x 8.64 HIGH',
          curve: true,
          pts: [
            [92, -4, 8.9],
            [88.6, 0.5, 8.9],
            [87.6, 7, 8.9],
            [87.2, 14, 8.9],
            [84, 19.8, 8.9],
            [76.6, 22.2, 8.9],
            [69.4, 19.8, 8.9],
            [66.2, 14, 8.9],
            [65.8, 7, 8.9],
            [64.8, 0.5, 8.9],
            [61, -4, 8.9],
          ],
          w: 2.3,
        },
      ],
    },
    {
      taken: 0.3,
      runs: [
        {
          up: DOWN,
          name: 'Low Road',
          note: 'SHORT, OCCUPIED',
          pts: [
            [76, 14, 0],
            [76, -9, 0, 9],
            [101, -9, 0, 9],
            [101, 14, 0],
          ],
          w: 2.4,
        },
      ],
    },
  ],
  hazards: [
    { kind: 'mill', sign: 'The Slide', at: 226 },
    { kind: 'ball', sign: 'The Trough', at: 26, long: 84, speed: -26 },
    { kind: 'ball', sign: 'Front Shelf', at: 6, long: 34, speed: 16, fork: 2 },
    { kind: 'jet', sign: 'Bore Wall', at: 20, long: 14, push: 1 },
  ],
}

const CHUTE_L: P3 = [0.926, 0, 0.379]
const CHUTE_R: P3 = [-0.918, 0, 0.397]
const night: CoursePlan = {
  id: 'night-shift',
  name: 'Night Shift',
  blurb: 'A sideways start, one enormous leap, out through the bore and across the bench.',
  laps: 3,
  night: true,
  paint: 'vec3(.42, .02, .05)',
  bench: BENCH,
  props: [
    { kind: 'mug', at: [205, 212], r: 41, h: 95, turn: -0.6 },
    { kind: 'jack', at: [114, 7], h: 50.8 },
    { kind: 'jack', at: [86, 4], h: 50.8 },
    { kind: 'jack', at: [60, 2], h: 50.8 },
    { kind: 'jack', at: [172, 14], h: 50.8 },
    { kind: 'jack', at: [16, -8], h: 50.8 },
    { kind: 'pencil', at: [78, 262], turn: -1.2, long: 140 },
    { kind: 'caliper', at: [-30, -120], turn: 0.1 },
    { kind: 'hexkey', at: [20, 235], turn: 2.6, r: 4 },
    { kind: 'block', at: [280, 60], size: [76.2, 25.4, 50.8], turn: 0.2 },
    { kind: 'nut', at: [255, -20], r: 9 },
    { kind: 'screw', at: [235, -60], turn: 2.3, r: 4, long: 34 },
    { kind: 'nut', at: [-56, 116], r: 9, turn: 0.4 },
  ],
  runs: [
    {
      up: BACK,
      name: 'Sideways Start',
      note: 'WHO NEEDS DOWN',
      pts: [
        [172, 56.6, -8],
        [172, 56.6, 22, 14],
        [90.2, 56.6, 22],
      ],
      w: 4.6,
    },
    {
      up: LEFT,
      name: 'Dog Leg',
      note: '19.05 STEP',
      pts: [
        [90.2, 56.6, 22],
        [90.2, 37.5, 22],
      ],
      w: 4.2,
    },
    {
      up: BACK,
      pts: [
        [90.2, 37.5, 22],
        [65, 37.5, 22, 13],
        [65, 37.5, 36],
      ],
      w: 4.2,
    },
    {
      up: UP,
      name: 'The Leap',
      note: 'POCKET 22.86 DEEP\nDO NOT VISIT',
      via: [{ p: [65, 38.2, 45.5], up: [0, 0.75, 0.66] }],
      pts: [
        [65, 34, 48],
        [65, 28, 48.6],
      ],
      w: 4.4,
    },
    {
      up: [0, -0.25, 0.97],
      jump: 1.5,
      pts: [
        [65, -32, 47],
        [65, -40, 44.9],
      ],
      w: 5.4,
    },
    {
      up: FRONT,
      name: 'The Trough',
      note: 'R1.91, BALL MILL ONLY\nNOT YOUR BALL',
      via: [
        { p: [65, -49, 40], up: [0, -0.7, 0.7], w: 4.4 },
        { p: [65.5, -54, 30], up: [0, -1, 0.1], w: 4.2 },
        { p: [71, -50.5, 20], up: [0, -1, 0] },
      ],
      pts: [
        [84, -42.9, 17.2],
        [114, -42.9, 17.2],
      ],
      w: 4.6,
    },
    {
      up: FRONT,
      via: [],
      pts: [
        [137, -50.2, 17.2],
        [145.4, -50.2, 17.2],
      ],
      w: 3.6,
    },
    {
      up: RIGHT,
      name: 'Round the Outside',
      note: 'NO STEP',
      pts: [
        [145.4, -50.2, 17.2],
        [145.4, -36, 20.6, 14],
        [145.4, -14, 20.6, 14],
        [145.4, 4.5, 15],
      ],
      w: 3.2,
    },
    {
      up: FRONT,
      fold: 6.7,
      pts: [
        [145.4, 4.5, 15],
        [193.7, 4.5, 15],
      ],
      w: 4,
    },
    {
      up: RIGHT,
      pts: [
        [193.7, 4.5, 15],
        [193.7, 17, 15, 9],
        [193.7, 17, 44.5],
      ],
      w: 3.4,
    },
    {
      up: UP,
      name: 'Plunge',
      note: 'LEDGE Z-12.7, MIND IT',
      fold: 3.6,
      pts: [
        [193.7, 17, 44.5],
        [184.9, 17, 44.5],
      ],
      w: 3.8,
    },
    {
      up: CHUTE_R,
      fold: 4,
      pts: [
        [184.9, 17, 44.5],
        [172.8, 17, 16.5],
      ],
      w: 3.8,
    },
    {
      up: UP,
      fold: 8,
      pts: [
        [172.8, 17, 16.5],
        [155, 17, 16.5, 16],
        [143.6, 12, 16.5],
      ],
      w: 3.8,
    },
    {
      up: UP,
      name: 'The Needle',
      note: 'Ø6.35 THRU. DUCK',
      jump: 0.6,
      curve: true,
      pts: [
        [136.4, 5.4, 8.9],
        [134.6, 0.6, 8.9],
        [134.4, -5, 8.9],
        [133, -13, 8.9],
        [132.8, -20, 8.9],
        [136, -24.2, 8.9],
        [139, -25, 9.2],
      ],
      w: 3,
    },
    {
      up: UP,
      via: [],
      pts: [
        [141.6, -25, 10.9],
        [145.4, -25, 10.9],
      ],
      w: 2.1,
    },
    {
      up: RIGHT,
      fold: 3.2,
      pts: [
        [145.4, -25, 10.9],
        [145.4, -25, 0],
      ],
      w: 2.8,
    },
    {
      up: DOWN,
      name: 'Underworld',
      note: 'LIGHTS ON',
      pts: [
        [145.4, -25, 0],
        [128, -25, 0, 13],
        [128, 40, 0, 13],
        [100, 40, 0, 13],
        [100, -22, 0, 13],
        [73, -22, 0, 13],
        [73, 27, 0, 13],
        [47, 27, 0, 13],
        [47, -24, 0, 12],
        [3.5, -24, 0],
      ],
      w: 4,
    },
    {
      up: LEFT,
      name: 'Washboard',
      note: 'WINDOWS 15.9 x 21.5\n1.91 DEEP',
      pts: [
        [3.5, -24, 0],
        [3.5, -24, 6.6, 6.6],
        [3.5, 29, 6.6, 6.6],
        [3.5, 29, 19.8, 6.6],
        [3.5, 3, 19.8, 6.6],
        [3.5, 3, 27],
      ],
      w: 3.4,
    },
    {
      up: LEFT,
      via: [],
      pts: [
        [-0.2, 3, 34],
        [-0.2, 3, 37],
      ],
      w: 3.4,
    },
    {
      up: CHUTE_L,
      name: 'Down the Chute',
      note: 'RIM TO FLOOR',
      via: [
        { p: [-2.4, 3, 43], up: [-1, 0, 0.5] },
        { p: [1.4, 3, 47], up: [0.1, 0, 1] },
      ],
      pts: [
        [4.8, 3, 41],
        [17.9, 3, 8.9],
      ],
      w: 3.4,
    },
    {
      up: UP,
      name: 'Post Slalom',
      note: 'POCKET 22.86 DEEP\nREACH 35.6, GAP 5.7',
      fold: 8,
      pts: [
        [17.9, 3, 8.9],
        [27, 2.4, 8.9],
      ],
      w: 3,
    },
    {
      up: UP,
      curve: true,
      pts: [
        [27, 2.4, 8.9],
        [30.6, 2.2, 8.9],
        [38, 1.4, 8.9],
        [42.2, -1.4, 8.9],
        [47, -4.6, 8.9],
        [53.7, -5.2, 8.9],
        [60, -4.8, 8.9],
        [65, -1.6, 8.9],
        [69.2, 1.2, 8.9],
        [76.6, 2, 8.9],
        [84, 1.4, 8.9],
        [88.2, -1.4, 8.9],
        [93, -4.6, 8.9],
        [99.7, -5.2, 8.9],
        [106.4, -4.6, 8.9],
        [111.2, -1, 8.9],
        [111.6, 6, 8.9],
        [110.4, 13, 8.9],
      ],
      w: 3,
    },
    {
      up: UP,
      name: 'Coolant Channel',
      note: 'POCKET 1.91 DEEP\nGAP 4.83',
      via: [{ p: [110.2, 22, 14] }, { p: [112, 32, 21.6] }, { p: [118.5, 37.6, 21.4] }],
      pts: [
        [127, 38.2, 19.7],
        [151, 38.2, 19.7],
      ],
      w: 2.9,
    },
    {
      up: [0, 0.6, 0.8],
      name: 'Ruler Drop',
      note: 'HANG ON',
      via: [{ p: [165, 39, 28] }, { p: [178, 48, 40], up: [-0.3, 0, 1] }, { p: [182, 60, 47.5], up: [0, 0.1, 1] }],
      pts: [
        [184, 78, 38],
        [190, 116, 9],
      ],
      w: 4.2,
    },
    {
      up: UP,
      name: 'Bench Tour',
      note: 'THROUGH THE HANDLE',
      curve: true,
      via: [{ p: [203, 143, -22] }, { p: [232, 160, -45], up: [-0.2, 0, 1] }],
      pts: [...ring(205, 212, BENCH, 56, -40, 165, 14)],
      w: 5.4,
    },
    {
      up: UP,
      name: 'Pencil Jump',
      note: 'HB',
      curve: true,
      pts: [
        [138, 192, BENCH],
        [112, 180, BENCH],
      ],
      w: 5,
    },
    {
      up: UP,
      jump: 3,
      curve: true,
      pts: [
        [84, 167, BENCH],
        [60, 158, BENCH],
        [34, 153, BENCH],
      ],
      w: 5,
    },
    {
      up: UP,
      name: 'Loop the Hose',
      note: 'LOC-LINE 1/2',
      pts: [
        [34, 153, BENCH],
        [6, 152, BENCH],
      ],
      w: 4.6,
    },
    {
      up: UP,
      via: [
        { p: [-9.6, 150.8, BENCH + 6.4], up: [0.707, 0, 0.707] },
        { p: [-16.0, 149.5, BENCH + 22.0], up: [1.0, 0, 0.0] },
        { p: [-9.6, 148.2, BENCH + 37.6], up: [0.707, 0, -0.707] },
        { p: [6.0, 147.0, BENCH + 44.0], up: [0.0, 0, -1.0] },
        { p: [21.6, 145.8, BENCH + 37.6], up: [-0.707, 0, -0.707] },
        { p: [28.0, 144.5, BENCH + 22.0], up: [-1.0, 0, -0.0] },
        { p: [21.6, 143.2, BENCH + 6.4], up: [-0.707, 0, 0.707] },
      ],
      pts: [
        [6, 142, BENCH],
        [-22, 141, BENCH],
      ],
      w: 4.4,
    },
    {
      up: UP,
      curve: true,
      pts: [
        [-22, 141, BENCH],
        [-60, 140, BENCH],
        [-84, 125, BENCH],
        [-80, 104, BENCH],
        [-60, 93, BENCH],
        [-30, 92, BENCH],
        [0, 97, BENCH],
        [34, 108, BENCH],
        [70, 104, BENCH],
        [104, 90, BENCH],
        [136, 92, BENCH],
        [160, 98, BENCH],
        [172, 90, BENCH],
      ],
      w: 5,
    },
    {
      up: BACK,
      via: [
        { p: [172.5, 74, -46.5], up: [0, 0.3, 1] },
        { p: [172, 60, -28], up: [0, 1, 0.35] },
      ],
      pts: [
        [172, 56.8, -9],
        [172, 56.6, -8],
      ],
      w: 4.6,
    },
  ],
  line: 82,
  forks: [
    {
      taken: 0.35,
      runs: [
        {
          up: UP,
          name: 'Round the Boss',
          note: 'Ø13.34 x 8.64 HIGH',
          curve: true,
          pts: [
            [61, -4, 8.9],
            [64.8, 0.5, 8.9],
            [65.8, 7, 8.9],
            [66.2, 14, 8.9],
            [69.4, 19.8, 8.9],
            [76.6, 22.2, 8.9],
            [84, 19.8, 8.9],
            [87.2, 14, 8.9],
            [87.6, 7, 8.9],
            [88.6, 0.5, 8.9],
            [92, -4, 8.9],
          ],
          w: 2.3,
        },
      ],
    },
    {
      taken: 0.3,
      runs: [
        {
          up: DOWN,
          name: 'Low Road',
          note: 'SHORT, OCCUPIED',
          pts: [
            [128, 9, 0],
            [128, 23, 0, 9],
            [100, 23, 0, 9],
            [100, 9, 0],
          ],
          w: 2.4,
        },
      ],
    },
  ],
  hazards: [
    { kind: 'ball', sign: 'The Trough', at: 50, long: 44, speed: -20 },
    { kind: 'mill', sign: 'Loop the Hose', at: 300 },
    { kind: 'jet', sign: 'Sideways Start', at: 96, long: 12, push: -1 },
  ],
}

/** Which made-up course a part opens with. Picked by driving: good start, and most of the plan, in order. */
const OPENS: Record<string, number> = { 'Lego.step': 6 }
export const firstSeed = (part: Part) =>
  (part.shop?.ops.length ?? 0) !== 0 ? (OPENS[part.name.replace(/^.*\//, '')] ?? 2) : 1
/** Courses drawn by hand for this part, if it is the sample. Recognised by its shape, whatever it is called. */
export const handMade = (part: Part): Array<CoursePlan> => {
  const fits = (
    [
      [part.min.x, -16],
      [part.min.y, -50],
      [part.min.z, -16],
      [part.max.x, 209.5],
      [part.max.y, 56.6],
      [part.max.z, 44.5],
    ] as const
  ).every(([a, b]) => Math.abs(a - b) < 0.8)
  return fits && Math.abs(part.scale - 1) < 1e-6 ? [day, night] : []
}
