import type { Biome } from './biome'
import type { IconName, Tone } from '../../../core/icons'

/* What the town says about the sights of each biome: an icon, and why it is there. By the names in `kits/`. */
export const WONDERS: Record<string, [IconName, string]> = {
  'Statue of the Machinist': [
    'person-arms-spread',
    'a statue of whoever got the first part right the first time. Nobody remembers the name',
  ],
  'Great gear clock': ['clock', 'a clock with one tooth too many. It gains an hour every spring'],
  'Spindle Tower': ['city', 'an office tower that was sold as rigid. It hums at 12,000'],
  'Castle Neuschlitz': [
    'castle-turret',
    'a castle with a keyway where the moat should be. The king ordered it a tenth under',
  ],
  'Cable car': ['cable-car', 'a cable car. Both cabins are the counterweight, so nobody is ever in charge'],
  'The Swiss Pocket Knife': ['knife', 'the national tool library. Everything is in it except the one you need'],
  'The Great Carbide Pyramid': ['triangle', 'a pyramid of inserts. Every corner was used before they buried the king'],
  'The Sphinx in Safety Glasses': ['paw-print', 'a sphinx. Answer the riddle, or at least put your glasses on'],
  'Treasury of Tolerance': [
    'bank',
    'a treasury cut into the wall. The door is undersize, which is why it is still full',
  ],
  'Grandmother Baobab': ['tree', 'a tree older than the drawing. Meetings are held inside'],
  'Tusk gate': ['paw-print', 'a gate that nobody closes. The elephants have the right of way and know it'],
  'Lion rock': ['paw-print', 'a rock with a king on it. He looks down on every setup in the valley'],
  'Lost temple': ['church', 'a temple to the god of sharp inside corners. Nobody has seen one since'],
  'Laughing falls': ['drop', 'a face in the wall with water coming out. It heard about your deadline'],
  'The Golden Collet': ['trophy', 'a collet of solid gold. It slips, but nobody likes to say so'],
  'The sunken paddle steamer': ['boat', 'a steamer that misread the depth gauge. The band is still playing'],
  'Old Gus': ['paw-print', 'an alligator. He has been asleep since Revision C, and nobody wants to check'],
  'Candy lighthouse': ['lighthouse', 'a lighthouse. Two flashes mean rapids, three mean lunch'],
  'Pleasure pier': ['pinwheel', 'a pier. All the rides turn clockwise, as ordered'],
  'Whale at the pass': ['fish', 'a whale. It comes up for air and a second opinion'],
  'Five roof pagoda': ['castle-turret', 'a pagoda with five roofs, no two the same, all of them within tolerance'],
  'Dragon in the clouds': ['flame', 'a dragon who guards the last good drill. Friendly before lunch'],
  'Moon gate garden': ['moon', 'a round gate. It was bored, and so was the monk who did it'],
  'Covered bridge fair': ['bridge', 'a fair on a covered bridge. The pie contest is measured in microns'],
  'Tree house town': ['tent', 'a town up a tree. The elevator is a bucket, and it is out of order'],
  'Mammoth in an ice cube': ['paw-print', 'a mammoth on ice. He went to look for the coolant'],
  'Icebreaker in the ice': ['boat', 'an icebreaker that met its match. The crew says any day now'],
  'Palace of the snow queen': ['crown', 'a palace with a finish you could skate on. Please do not'],
  'The Last Good End Mill': ['sword', 'the last good end mill. Nobody is allowed to use it'],
  'Small volcano with big opinions': [
    'fire',
    'a small volcano. It has never erupted, but it has written several letters',
  ],
  'Geothermal works': [
    'thermometer-hot',
    "a power plant on somebody else's heat. It is the biggest coolant loop in town, run backwards",
  ],
  'The forge hammer': ['hammer', 'a hammer from before machining. It still thinks chips are a waste'],
  'Mushroom king': ['plant', 'a king who rules everything the light does not touch. He has a very good pension'],
  'Upside-down town': ['flip-vertical', 'a town on the ceiling. Property tax is negative there too'],
  'Heart of the part': ['diamond', 'a void in the casting. The inspector looked in and hung a chandelier'],
  Chuckhenge: ['hexagon', 'jaws in a ring. On the longest day the sun comes in with zero runout'],
  'The Great Caliper': ['ruler', 'a caliper as big as a house. It was never put back in its case either'],
  'The Drive-Through Giant': [
    'tree-evergreen',
    'a tree with a road through it. The slot was cut in 1911, and the tree still has not signed off on it',
  ],
  'Tree-house village': [
    'tent',
    'a village up in the trees. Nobody has complained about the neighbors downstairs since',
  ],
  'The Big Kerf sawmill': [
    'wave-sawtooth',
    'a sawmill. A third of every log leaves as chips, and they call that a good day',
  ],
  'Ranger tower': ['binoculars', 'a tower to spot fires from. So far it has spotted lunch'],
  'Stump dance hall': ['disco-ball', 'a dance floor cut in one pass. Two thousand rings and not one of them round'],
  'Logging train on the trestle': ['train', 'a logging train. The trestle is held together by the next trestle'],
  'Big Paul and the ox': ['axe', 'a man nine axes high, and an ox that came out blue. Nobody checked the anodizing'],
  'The Three Great Wheels': ['pinwheel', 'three water wheels on one shaft of wood. Backlash: about a Tuesday'],
  'Temple of the Even Pass': ['church', 'a temple to equal stepdowns. The monks take the same depth every day'],
  'Floating market': ['boat', 'a market on boats. Prices drift'],
  'The Hundred Steps': ['grains', 'a hill cut with a flat end mill and a stepdown you can plant rice in'],
  'Kite that got away': ['paper-plane-tilt', 'a kite somebody let go of. It has been in tolerance ever since'],
  'The Golden Buffalo': ['cow', 'a gold buffalo. Removes more material before breakfast than you will all week'],
  'Castle McChatter': [
    'castle-turret',
    'a castle that rang so badly that the roof came off. The clan still blames the holder',
  ],
  'The Angel Share distillery': [
    'brandy',
    'a distillery. Two percent goes missing every year, and nobody has opened a ticket',
  ],
  'Stones of Datum': ['hexagon', 'a ring of stones that everything else is measured from. Please do not lean on them'],
  'Steam over the Glenfeed Viaduct': ['train', 'a steam train on five arches. Late since 1897, but repeatable'],
  'The Thing in the loch': [
    'paw-print',
    'something in the loch. Every photo of it is out of focus, like the inspection report',
  ],
  'Highland games': ['tent', 'a field where they throw bar stock. By hand. For fun'],
  'The Old Beam Engine': ['gear', 'an engine with one speed and no manual. It will outlive your control'],
}

/** Lakes: name, icon, why, and which button it gets in Places. */
export const LAKES: Record<Biome, Array<[string, IconName, string, string]>> = {
  downtown: [['Loch Nut', 'boat', 'a deep lake. Something in it has a 60 degree thread', 'loch']],
  autumn: [
    ['Loch Nut', 'boat', 'a deep lake. Something in it has a 60 degree thread', 'loch'],
    ['Cider Hole', 'cherries', 'a pond that smells of apples. The ducks walk home in curves', 'cider-hole'],
  ],
  alps: [
    ['Mirror Finish Lake', 'mountains', 'a mountain lake. You can read the part number on the bottom', 'mirror-lake'],
    ['Slurry Tarn', 'boat', 'a lake, topped up at every thaw', 'slurry-tarn'],
  ],
  desert: [['Last Coolant Oasis', 'tree-palm', 'an oasis. The only coolant for a hundred millimeters', 'oasis']],
  savanna: [
    ['The Watering Hole', 'paw-print', 'where everybody drinks and nobody eats anybody, until six', 'watering-hole'],
  ],
  jungle: [['Emerald Sump', 'leaf', 'a pool so green that nobody asks about the concentration', 'emerald-sump']],
  swamp: [['Coolant Water', 'paw-print', 'a lake that should have been changed in March', 'coolant-water']],
  coast: [
    ['Zero Bay', 'umbrella-simple', 'a bay with a beach. The tide comes in at every shift change', 'bay'],
    ['Little Offset', 'island', 'the bay for people who were here before', 'little-offset'],
  ],
  blossom: [
    ['Koi Pond of Patience', 'fish-simple', 'a pond with fish older than the machine. They have seen it crash', 'koi'],
  ],
  tundra: [['Frozen Assets', 'cube', 'a lake with ice on it. Accounting came up with the name', 'frozen-lake']],
  redwood: [['Fog Coolant Pond', 'cloud-fog', 'a still pond between trunks wider than the fixture', 'forest-pond']],
  rice: [['The Stepover', 'grains', 'a paddy cut in even passes', 'paddy']],
  highland: [['Loch Tite', 'flag-pennant', 'deep, dark, and it never comes loose', 'loch']],
  volcano: [['Lake Overheat', 'thermometer-hot', 'a warm lake. Somebody turned the coolant off up there', 'overheat']],
  glow: [['The Dark Sump', 'sparkle', 'a lake that nobody has seen by day', 'dark-sump']],
  swarf: [
    ['Coolant Lagoon', 'circles-three', 'eight percent concentrate, and a skimmer that has given up', 'coolant-lagoon'],
  ],
}

/** What people call the countries: for the list of places. */
export const COUNTRIES: Record<Biome, [IconName, string, Tone]> = {
  downtown: ['city', 'Downtown', 'violet'],
  alps: ['mountains', 'The Alps', 'sky'],
  desert: ['cactus', 'The Desert', 'gold'],
  savanna: ['paw-print', 'The Savanna', 'gold'],
  jungle: ['tree-palm', 'The Jungle', 'green'],
  swamp: ['drop-half-bottom', 'The Swamp', 'green'],
  coast: ['umbrella-simple', 'The Coast', 'rose'],
  blossom: ['flower', 'Blossom Hills', 'rose'],
  autumn: ['leaf', 'Autumn Woods', 'orange'],
  tundra: ['snowflake', 'The Tundra', 'sky'],
  redwood: ['tree-evergreen', 'The Redwoods', 'green'],
  rice: ['grains', 'Rice Terraces', 'green'],
  highland: ['castle-turret', 'The Highlands', 'steel'],
  volcano: ['fire', 'Black Sands', 'orange'],
  glow: ['sparkle', 'The Glow Caves', 'violet'],
  swarf: ['spiral', 'The Swarf', 'steel'],
}
