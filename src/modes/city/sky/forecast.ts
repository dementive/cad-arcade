/* What each kind of weather is called, its icon, and what the newspaper says when it arrives. */
import type { Kind } from './weather'
import type { IconName } from '../../../core/icons'

/** What each weather is called, and what the paper says when it gets here. */
export const FORECAST: Record<Kind, { icon: IconName; sky: string; label: string; news: Array<string> }> = {
  clear: {
    icon: 'sun',
    sky: 'clear-day',
    label: 'Clear',
    news: [
      'Not a cloud. Forecaster takes the credit',
      'Sky inspected and passed. No visible defects',
      'Clear skies. Zoom out, it is free',
    ],
  },
  fair: {
    icon: 'cloud-sun',
    sky: 'partly-cloudy-day',
    label: 'Fair',
    news: [
      'Fair weather. The other kind is on order',
      'Clouds within tolerance',
      'Small clouds pass over. They were just looking',
    ],
  },
  overcast: {
    icon: 'cloud',
    sky: 'overcast',
    label: 'Overcast',
    news: [
      'Lid goes on. Everything a bit gray, like the drawings',
      'Clouds close the pocket from above',
      'Overcast. Photographers thrilled, everybody else reads',
    ],
  },
  drizzle: {
    icon: 'cloud-rain',
    sky: 'drizzle',
    label: 'Drizzle',
    news: [
      'Drizzle. Minimum quantity lubrication, says shop floor',
      'Fine mist on everything. Nobody admits it is rain',
    ],
  },
  rain: {
    icon: 'drop',
    sky: 'rain',
    label: 'Coolant rain',
    news: [
      'Coolant falls from sky. Gary outside checking the concentration',
      'Coolant rain begins. Barbecue moved inside, then outside, then canceled',
      'It is raining 8% emulsion. Farmers thrilled, tomatoes slippery',
    ],
  },
  thunder: {
    icon: 'cloud-lightning',
    sky: 'thunderstorms-rain',
    label: 'Thunderstorm',
    news: [
      'Storm arrives. Somebody up there is dragging a vise',
      'Thunder. Please unplug the machine that cost more than the street',
      'EDM without a tank, warns weather service',
    ],
  },
  hail: {
    icon: 'cube',
    sky: 'hail',
    label: 'Hail',
    news: [
      'Hail, 6 mm, grade 100. Bearings plant asks for it back',
      'Hail peens entire downtown. Surface much improved',
    ],
  },
  fog: {
    icon: 'cloud-fog',
    sky: 'fog',
    label: 'Fog',
    news: [
      'Fog fills the pocket. Residents navigate by probing',
      'Fog. Lighthouse finally feels useful',
      'Visibility 3 mm. Buses proceed by feel',
    ],
  },
  snow: {
    icon: 'snowflake',
    sky: 'snow',
    label: 'Snow',
    news: [
      'Snow. Everything gets 0.2 mm of stock back',
      'First snow. Children out, sledding every chamfer in town',
      'Snow covers all scratches. Inspector goes home happy',
      'Garbage trucks put their plows on. They have waited all year',
    ],
  },
  blizzard: {
    icon: 'cloud-snow',
    sky: 'extreme-snow',
    label: 'Blizzard',
    news: ['Blizzard. Schools closed, pubs warned', 'Whiteout. City now visible only on the drawing'],
  },
  gale: {
    icon: 'wind',
    sky: 'wind',
    label: 'Gale',
    news: [
      'Gale warning: air blast left on',
      'Strong wind. Hats now in Overhang',
      'Gale. Kites grounded, trampolines not',
    ],
  },
  heat: {
    icon: 'thermometer-hot',
    sky: 'sun-hot',
    label: 'Heat wave',
    news: [
      'Heat wave. City grows 0.02 mm, asks not to be measured',
      '20 °C reference temperature “a distant memory”',
      'So hot that the parts fit',
    ],
  },
  sand: {
    icon: 'cactus',
    sky: 'dust',
    label: 'Sandstorm',
    news: ['Sandstorm. Free blasting for all, 120 grit', 'Wall of sand rolls in. Matte finish by evening'],
  },
  rainbow: {
    icon: 'rainbow',
    sky: 'rainbow',
    label: 'Rainbow',
    news: [
      'Rainbow over the city. Same colors as a hot chip, says machinist, crying',
      'Rainbow. Pot at the end contains brass, somebody already has it',
    ],
  },
  aurora: {
    icon: 'moon-stars',
    sky: 'starry-night',
    label: 'Northern lights',
    news: [
      'Northern lights. Somebody is TIG welding very far away',
      'Green light in the sky means cycle running, residents told',
    ],
  },
  meteors: {
    icon: 'shooting-star',
    sky: 'falling-stars',
    label: 'Meteor shower',
    news: [
      'Meteor shower. Make a wish: concentricity',
      'Sparks across the sky. Whoever is grinding, please stop at ten',
    ],
  },
  chips: {
    icon: 'spiral',
    sky: 'raindrops',
    label: 'Chip snow',
    news: [
      'Chips coming down blue. Somebody upstairs is pushing the feed',
      'Aluminum snow! Schools closed, magnets useless',
      'First chip of winter. Children told not to catch it on their tongues. Please',
    ],
  },
  mist: {
    icon: 'test-tube',
    sky: 'mist',
    label: 'Coolant mist',
    news: [
      'Coolant mist. Mist collector “on the list”',
      'Green mist fills the streets. Smells like Monday',
      'Mist at 8%. Do not breathe in the vowels',
    ],
  },
}
