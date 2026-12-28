/* What the sign at each kind of bridge says. The first line is for everybody, the second for whoever clicks again. */
export const SIGNS: Record<string, [string, string]> = {
  stone: [
    'Every stone was deburred by hand. The hand has not been the same since.',
    'Built without a drawing. It shows, but only from the drawing side.',
  ],
  viaduct: [
    'Each pier is parallel to the next within 0.02. The trains cannot tell. The mason can.',
    'The third pier is a different shade. Different heat lot.',
  ],
  aqueduct: [
    'Eight percent concentration at the top, six at the bottom. Nobody knows who drinks it.',
    'Through the bridge, not over it. The bridge pays extra for that.',
  ],
  truss: [
    'Rigid setup. Short stickout. Please do not lean on it anyway.',
    'Every triangle here holds up two others and complains about it.',
  ],
  tied: [
    'A true arc, tangent at both ends. The city was so pleased that it lights up at night.',
    'Programmed as 4,000 short lines at first. They could hear it.',
  ],
  deckarch: [
    'It pushes on the walls and the walls push back. This has gone on for years.',
    'Checked with a radius gauge. Light under the gauge, so they called it a feature.',
  ],
  suspension: [
    'Hole basis system. The bridge fits. There is a little room, on purpose.',
    'Push it over by hand if you like. That is what the g6 is for.',
  ],
  stayed: [
    'The tower leans. The tower was asked. The tower says it is a rake angle.',
    'One side does all the work. The other side is chips.',
  ],
  glass: [
    'Lines every 0.5 mm, read from below. Please walk at a steady feed rate.',
    'If you look down you know exactly where you are, which is the problem.',
  ],
  covered: [
    'The roof keeps the chips off. It was cheaper than cleaning.',
    'Bored in place, so it fits this one road and no other.',
  ],
  rope: [
    'It moves a little before it moves. Compensate.',
    'Comfort in one direction only. Always approach from the same side.',
  ],
  moon: [
    'Ball nose finish, small stepover. You can feel the cusps in your shoes.',
    'The view from the top is the same view, plus 1.3.',
  ],
  log: [
    'Bar stock, as delivered. Somebody was going to face it on Monday.',
    'Saw cut, plus 3 mm for cleanup. Nobody cleaned up.',
  ],
  roots: [
    'Grown, not machined. Lead time 60 years. No setups.',
    'The root radius is generous. That is why it is still here.',
  ],
  ice: ['Shrink fit. It only works while it is cold.', 'Do not warm up the spindle here.'],
  bamboo: [
    'Hollow stock saves weight. It also saves questions about what is inside.',
    'Knots every 200. They came with the material.',
  ],
  boards: [
    'Mind the gaps. Small parts have been going down there since opening day.',
    'Slippery when wet. Always wet.',
  ],
  trestle: [
    'A lot of fixture for one small part. They all say that until it moves.',
    'Hold it in many places, lightly. Then send a train over.',
  ],
  blocks: [
    'Wrung together, no mortar. Take one out and the city stops being 25.4.',
    'Fingerprints void the certificate.',
  ],
  clamp: [
    'Two screws, one jaw each way. Tighten the back one last. They tightened it last.',
    'Please return to the drawer when done.',
  ],
  chain: [
    'Takes a drop of oil a week. The bakery downstairs has stopped asking.',
    'The master link is the one everybody stands on for the photo.',
  ],
  dial: ['The needle moves when you cross. Yes, you.', 'Zeroed at dawn, before the buses.'],
  bascule: [
    'Down, up, clear, down again. The boats call it full retract.',
    'Opens for anything taller than a van. Vans have started wearing hats.',
  ],
  swing: ['Turns 90 degrees, clamps, waits. Do not ask it for 89.', 'Unclamp first. They learned that once.'],
  caliper: [
    'It opens, it reads, it closes. The number on the display is the real one.',
    'Zero it before crossing. Do not use as a hammer.',
  ],
  girder: ['To print. Nobody remembers the print.', 'It does what a bridge does.'],
}
