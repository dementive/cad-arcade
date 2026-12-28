/** Plain facts in plain words. Everything here takes the activity, the place and the reason, so it can be made funnier. */
import type { Item, What } from './days.ts'
const DOING: Record<What, (place: string) => string> = {
  sleep: () => 'Asleep',
  home: () => 'At home',
  work: (p) => `At work at ${p}`,
  remote: () => 'Working from home',
  school: (p) => `In lessons at ${p}`,
  study: (p) => `In a lecture at ${p}`,
  lunch: (p) => `Having lunch at ${p}`,
  shop: (p) => `Shopping at ${p}`,
  cafe: (p) => `Having coffee at ${p}`,
  pub: (p) => `Out for the evening at ${p}`,
  cinema: (p) => `Watching a film at ${p}`,
  visit: (p) => `Visiting friends at ${p}`,
  match: (p) => `At the match at ${p}`,
  concert: (p) => `At the concert at ${p}`,
  church: (p) => `At the service at ${p}`,
  club: (p) => `At the club at ${p}`,
  bench: () => 'Sitting on a bench',
  play: () => 'Playing outside',
  talk: () => 'Talking with friends',
  dog: () => 'Walking the dog',
  jog: () => 'Out for a run',
  take: (p) => `Taking the children to ${p}`,
  fetch: (p) => `Fetching the children from ${p}`,
  watch: () => 'Watching what happened',
  museum: (p) => `Looking round ${p}`,
  look: (p) => `Having a look at ${p}`,
  doctor: (p) => `At an appointment at ${p}`,
}
/** Why somebody is on their way. */
const WHY: Record<What, string> = {
  sleep: 'bed time',
  home: 'going home',
  work: 'work starts',
  remote: 'going home to work',
  school: 'school starts',
  study: 'lecture starts',
  lunch: 'lunch',
  shop: 'shopping',
  cafe: 'coffee',
  pub: 'an evening out',
  cinema: 'the film starts',
  visit: 'visiting friends',
  match: 'the match starts',
  concert: 'the concert starts',
  church: 'the service starts',
  club: 'the club starts',
  bench: 'some fresh air',
  play: 'to play',
  talk: 'meeting friends',
  dog: 'the dog needs a walk',
  jog: 'a run',
  take: 'school starts',
  fetch: 'school is out',
  watch: 'to see what happened',
  museum: 'a look round the museum',
  look: 'something to see',
  doctor: 'an appointment',
}
const SHORT: Record<What, (place: string) => string> = {
  sleep: () => 'Sleep',
  home: () => 'Home',
  work: (p) => `Work, ${p}`,
  remote: () => 'Work from home',
  school: (p) => `School, ${p}`,
  study: (p) => `Lectures, ${p}`,
  lunch: (p) => `Lunch, ${p}`,
  shop: (p) => `Shopping, ${p}`,
  cafe: (p) => `Coffee, ${p}`,
  pub: (p) => `Evening out, ${p}`,
  cinema: (p) => `Film, ${p}`,
  visit: (p) => `Friends, ${p}`,
  match: (p) => `Match, ${p}`,
  concert: (p) => `Concert, ${p}`,
  church: (p) => `Service, ${p}`,
  club: (p) => `Club, ${p}`,
  bench: () => 'Park bench',
  play: () => 'Play outside',
  talk: () => 'Meet friends',
  dog: () => 'Walk the dog',
  jog: () => 'Run',
  take: (p) => `Children to ${p}`,
  fetch: (p) => `Children from ${p}`,
  watch: () => 'Look what happened',
  museum: (p) => p,
  look: (p) => p,
  doctor: (p) => `Appointment, ${p}`,
}
export const clock = (h: number) => {
  const m = Math.floor((((h % 24) + 24) % 24) * 60 + 1e-6)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
export const doing = (what: What, place: string) => DOING[what](place)
const reason = (what: What) => WHY[what]
export const short = (what: What, place: string) => SHORT[what](place)
export type Way =
  | 'walk'
  | 'jog'
  | 'dog'
  | 'drive'
  | 'lift'
  | 'cycle'
  | 'bus'
  | 'train'
  | 'taxi'
  | 'waitbus'
  | 'waittrain'
  | 'waittaxi'
  | 'tocar'
  | 'tostop'
  | 'tostation'
  | 'kerb'
  | 'waitlift'
  | 'inlift'
  | 'door'
const WAY: Record<Way, (to: string, extra: string) => string> = {
  walk: (to) => `Walking ${to}`,
  jog: () => 'Out for a run',
  dog: () => 'Walking the dog',
  drive: (to) => `Driving ${to}`,
  lift: (to) => `Being driven ${to}`,
  cycle: (to) => `Cycling ${to}`,
  bus: (to, e) => `On the bus ${to}${e}`,
  train: (to, e) => `On the train ${to}${e}`,
  taxi: (to) => `In a taxi ${to}`,
  waitbus: (to, e) => `Waiting for the bus ${to}${e}`,
  waittrain: (to, e) => `Waiting for the train ${to}${e}`,
  waittaxi: (to) => `Waiting for a taxi ${to}`,
  tocar: (to) => `Walking to the car, then ${to}`,
  tostop: (to, e) => `Walking to the bus stop, then ${to}${e}`,
  tostation: (to, e) => `Walking to the station, then ${to}${e}`,
  kerb: (to) => `Waiting to cross the road, on the way ${to}`,
  waitlift: (to) => `Waiting for the elevator, on the way ${to}`,
  inlift: (to) => `In the elevator, on the way ${to}`,
  door: (to) => `Leaving, on the way ${to}`,
}
export const travelling = (way: Way, to: string, extra = '') => WAY[way](to, extra)
/** The reason with a time where there is one: "work starts at 09:00". */
export const due = (item: Item) =>
  ['work', 'school', 'study', 'match', 'concert', 'church', 'club', 'cinema', 'take', 'fetch', 'doctor'].includes(
    item.what,
  )
    ? `${reason(item.what)} at ${clock(item.what === 'take' ? item.to : item.from)}`
    : reason(item.what)
