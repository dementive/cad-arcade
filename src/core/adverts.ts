/** What is painted on the walls of the shop: who, and what they have to say for themselves. Used by every game. */
export interface Advert {
  who: string
  line: string
  /** A film, a place to eat or drink, or work for the city's high street. Nothing: just an advert. */
  is?: 'film' | 'food' | 'shop'
}
export const ADVERTS: Array<Advert> = [
  { who: 'LAST HOLE TAPS', line: 'They always make it to the last hole' },
  { who: 'POST & PROCESSOR', line: 'Couriers. It left here fine' },
  { who: 'EDM DATING', line: 'Sparks, but no contact' },
  { who: 'LEFT HAND PARTS CO.', line: 'We made two rights' },
  { who: 'REV D', line: 'Now replacing the one you just made' },
  { who: 'SHIM, SHIM & SHIM', line: 'Solicitors. We will make it fit' },
  { who: 'NEPHEW CAD', line: 'He is very good with computers' },
  { who: 'OVERHANG & SONS', line: 'Long-reach tool holders. Fingers crossed' },
  { who: 'BLUE CHIP INVESTMENTS', line: 'Too hot to touch' },
  { who: 'G28 TAXIS', line: 'Home, by way of the vise' },
  { who: 'TRAMP OIL No. 5', line: 'For her. For him. For Monday' },
  { who: 'AS-IS HOMES', line: 'Modelled as-is. Sold as-is' },
  { who: 'ONE MORE PART LTD', line: 'Tool life, extended by hope' },
  { who: 'PECK & RETRACT', line: 'Estate agents. In a bit. Out again' },
  { who: 'HOTEL DWELL', line: 'Stay for as long as P says' },
  { who: 'VISE YOGA', line: 'Hold it. Hold it. Hold it' },
  { who: 'CASE HARDENED GYM', line: 'Tough outside. Still soft in the core' },
  { who: 'THE ESTIMATE', line: 'He said four hours', is: 'film' },
  { who: 'ZERO RETURN', line: 'He came home. Z did not retract first', is: 'film' },
  { who: 'THREE JAWS', line: 'Just when it was safe to open the chuck', is: 'film' },
  { who: 'STEPOVER', line: 'This summer. 0.1 at a time', is: 'film' },
  { who: 'THE UNTOLERANCED', line: 'Nobody knew how close they were', is: 'film' },
  { who: 'LIGHTS OUT', line: 'It ran all night. Nobody checked', is: 'film' },
  { who: 'FIRST ARTICLE BAKERY', line: 'One loaf. Approved by Thursday', is: 'food' },
  { who: 'SCALLOP HEIGHT', line: 'Seafood. Smaller portions, more passes', is: 'food' },
  { who: 'M00 COFFEE', line: 'A programmed stop', is: 'food' },
  { who: 'THE M01', line: 'Optional. Nobody has ever skipped it', is: 'food' },
  { who: 'THE FIFTH AXIS', line: 'Rooftop bar. Mostly used as 3+2', is: 'food' },
  { who: 'CHIP LOAD', line: 'Fish bar. 0.05 per tooth', is: 'food' },
  { who: 'TRAVELER’S REST', line: 'Pub. Lost since op 30', is: 'food' },
  { who: 'SOFT JAW DINER', line: 'Bored to fit you', is: 'food' },
  { who: 'BLIND HOLE BISTRO', line: 'You will know when you reach the bottom', is: 'food' },
  { who: 'G41 BARBERS', line: 'A little off the left', is: 'shop' },
  { who: 'WRING & CO.', line: 'Jewellers. They will not come apart', is: 'shop' },
  { who: 'THE CRIB', line: 'Ask. Sign. Wait. It is out', is: 'shop' },
  { who: 'DULL & DAUGHTERS', line: 'Scissors. Good for a few more', is: 'shop' },
  { who: 'BORESCOPE CINEMA', line: 'Small, dark, smells of oil', is: 'shop' },
  { who: 'NOT TO SCALE', line: 'Architects. Do not measure the drawing', is: 'shop' },
  { who: 'THIRD ANGLE', line: 'Photography. All the wrong sides', is: 'shop' },
  { who: 'PRESS FIT TAILORS', line: 'Bring a mallet', is: 'shop' },
  { who: 'LOOSE FIT TAILORS', line: 'We are nothing to do with next door', is: 'shop' },
  { who: 'BURR & SON', line: 'The son is still attached', is: 'shop' },
  { who: 'SURFACE PLATE CO.', line: 'Not a table. Stop asking', is: 'shop' },
  { who: 'OFFSET BOOKSHOP', line: 'Everything is one shelf to the left', is: 'shop' },
  { who: 'TRUE POSITION', line: 'Maps. You are somewhere in this circle', is: 'shop' },
  { who: 'KNURL', line: 'Handshakes and handles', is: 'shop' },
  { who: 'THE COOLANT CLINIC', line: 'It is only a rash', is: 'shop' },
  { who: 'QUOTE & HOPE', line: 'Insurance for people who said yes' },
  { who: 'MMC WEIGHT LOSS', line: 'You are at maximum material condition' },
  { who: 'RUNOUT RUNNING CLUB', line: 'Round and round, slightly off' },
  { who: 'SECOND SHIFT RADIO', line: 'We found it like this' },
  { who: 'ALUMINIUM SIX', line: 'The boring news, at 60.61' },
  { who: 'FLAT PACK CMM', line: 'Some measuring required' },
  { who: 'CHATTER MOBILE', line: 'Unlimited. Unwanted' },
  { who: 'ACME STEEL-ISH', line: 'Certificates available. For something' },
]

/** The notes on the drawing, which nobody has read until now. */
const DRAWING_NOTES = [
  'BREAK ALL SHARP EDGES 0.2 MAX, 0.3 MIN.',
  'DATUM C IS ON THE OTHER PART.',
  'ALL HOLES EQUALLY SPACED EXCEPT THE ONE.',
  'TAPPED HOLES TO BE TAPPED.',
  'FINISH AS AGREED ON THE PHONE.',
  'THREADS PER CUSTOMER’S MEMORY.',
  'MATERIAL: ALUMINIUM OR SIMILAR, E.G. STEEL.',
  'NO BURRS. NOT EVEN THAT ONE.',
  'UNTOLERANCED DIMENSIONS ARE FEELINGS.',
  'IF IT LOOKS WRONG IT IS TO PRINT.',
  'MARK PART NUMBER ON FACE THAT GETS MACHINED OFF.',
]
/** Five notes: two of them send you to each other. */
export const drawingNotes = (seed: number) => {
  const at = (i: number) => DRAWING_NOTES[(seed + i * 4) % DRAWING_NOTES.length]!
  return [at(0), 'SEE NOTE 4.', at(1), 'SEE NOTE 2.', at(2)].map((t, i) => `${i + 1}. ${t}`)
}
/** Labels on the tool chest, top drawer first. */
export const DRAWERS = [
  ['METRIC', 'IMPERIAL', 'NEITHER', 'DO NOT OPEN'],
  ['SHARP', 'LESS SHARP', 'GARY’S', 'ONE MORE PART'],
  ['10 mm (EMPTY)', 'NOT 10 mm', 'MISC.', 'MISC. MISC.'],
  ['GOOD ONES', 'LOAN ONES', 'NIGHT SHIFT', 'EVIDENCE'],
  ['CALIBRATED', 'CLOSE ENOUGH', 'LUNCH', 'BROKEN TAPS'],
]
