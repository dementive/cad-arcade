/**
 * The one description of the city's ground that streets, cars, people and houses share.
 * planner builds it, the ground is drawn from it, the simulation runs on it, and nothing moves anywhere else.
 * No three.js in here, so it can be tested in node.
 */
export type Pt = [number, number, number]

export interface Path {
  pts: Array<Pt>
  /** Distance along the path at each point. */
  at: Array<number>
  length: number
}

/** One line of traffic, one way. Turns across a junction are lanes too, so a car is always on exactly one lane. */
export interface DriveLane {
  id: number
  path: Path
  kind: 'road' | 'turn'
  /** For a turn: which way. */
  turn?: 'left' | 'right' | 'straight' | 'back' | undefined
  road: number
  width: number
  /** City units a second, already lowered for bends and gradients. */
  speed: number
  /** Lanes that start exactly where this one ends, heading the same way. */
  next: Array<number>
  prev: Array<number>
  /** The junction a turn crosses, or the one a road lane runs into. -1 for none. */
  junction: number
  /** Where cars wait, before the crossing if there is one. Road lanes only. */
  stopAt: number
  /** Turns only: lanes whose path meets this one, where on each, and who has priority. */
  conflicts: Array<{ lane: number; s: number; otherS: number; yields: boolean }>
  /** Zebra or signal crossings over this lane. */
  crossings: Array<{ walk: number; from: number; to: number }>
}

export interface Junction {
  id: number
  x: number
  y: number
  z: number
  control: 'open' | 'give-way' | 'signals' | 'roundabout'
  turns: Array<number>
  /** Signals only. Each phase lets these turns and these crossings go, and nothing that conflicts with them. */
  phases: Array<{ turns: Array<number>; walks: Array<number>; seconds: number }>
}

export interface WalkNode {
  id: number
  x: number
  y: number
  z: number
  links: Array<number>
}

/** Somewhere to walk. Both ends are real places: no stairs to nowhere. */
export interface WalkLink {
  id: number
  a: number
  b: number
  path: Path
  /** People spread over this width and keep to their side. */
  width: number
  kind: 'pavement' | 'crossing' | 'path' | 'square' | 'stairs' | 'bridge' | 'lift' | 'platform'
  /** Crossings only: the junction whose signals it obeys, or -1 for a zebra where cars give way. */
  junction: number
  lanes: Array<number>
  /** Crossings only: painted. Without paint it is a dropped kerb on a quiet corner. */
  marked?: boolean
  /** The footway through a road tunnel: inside the rock, out of sight. */
  tunnel?: boolean
  /** On brackets, along a cliff. */
  hung?: boolean
  /** Pavements: the street they belong to. */
  street?: string
}

export type Use = 'home' | 'office' | 'shop' | 'cafe' | 'school' | 'factory' | 'civic' | 'fun' | 'farm' | 'station'

export interface Building {
  id: number
  use: Use
  name: string
  /** The footprint's corners, anticlockwise. No two footprints overlap, or touch a road or a pavement. */
  footprint: Array<[number, number]>
  z: number
  height: number
  /** How many live, work, study or fit in here. */
  room: number
  /** The front door, and where on the walk network it opens. */
  door: { x: number; y: number; z: number; link: number; s: number }
}

export interface ParkingPlace {
  id: number
  x: number
  y: number
  z: number
  heading: number
  /** Pull out of and back into this lane here. */
  lane: number
  s: number
  /** Where the driver steps onto the walk network. */
  link: number
  linkS: number
  /** A private drive, or -1 for anybody. */
  building: number
}

export interface TransitStop {
  id: number
  kind: 'bus' | 'train' | 'tram' | 'boat' | 'cable'
  name: string
  link: number
  linkS: number
  /** Buses: where they pull up. */
  lane: number
  s: number
}

export interface StreetMap {
  /** City units per metre of the city's own small world. Cars, doors, lanes and people all use it. */
  metre: number
  lanes: Array<DriveLane>
  junctions: Array<Junction>
  walkNodes: Array<WalkNode>
  walks: Array<WalkLink>
  buildings: Array<Building>
  parking: Array<ParkingPlace>
  stops: Array<TransitStop>
  /** What `DriveLane.road` points at. In a tunnel cars are inside the rock: nothing to draw. */
  roads?: Array<{
    id: number
    name: string
    kind: 'avenue' | 'collector' | 'street' | 'lane'
    tunnel: boolean
    bridge: boolean
    z: number
  }>
  /** Optional: where trains run, and how far along each `train` stop is. Without it the trains only pass by. */
  rails?: Array<{ path: Path; loop: boolean; stops: Array<{ stop: number; s: number }> }>
  /** Optional: things to sit, stand or play at. The simulation finds its own places when there are none. */
  spots?: Array<Spot>
  /** Where people go for a look. */
  sights?: Array<Sight>
}

/** Somewhere out of doors to stay a while, a few steps off a walk link. `heading` is the way a sitter faces. */
/** Something worth going to see that is not a house: a walk, a wall of pictures. */
interface Sight {
  name: string
  x: number
  y: number
  z: number
  r: number
}
export interface Spot {
  id: number
  kind: 'bench' | 'table' | 'talk' | 'play'
  x: number
  y: number
  z: number
  heading: number
  link: number
  linkS: number
  /** The cafe a table belongs to, or -1. */
  building: number
  seats: number
}
