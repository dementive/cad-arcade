import type { Perk } from './sim'
import type { AlienId, ArmId } from './tables'

/** What an attachment makes better. */
type Gain =
  'Damage' | 'Reach' | 'Reach + targets' | 'Speed' | 'Splash' | 'Push' | 'Targets' | 'Slow' | 'Hold' | 'Pull' | 'Chains'
interface Spec {
  /** In full, cut where one thing ends and the next begins, so that what is new can light up. */
  name: string
  /** What is bolted on, and what each piece is good for. */
  kit: Array<[string, Gain]>
}

/** Two or three words, for the cards. */
export const SHORT: Record<ArmId, string> = {
  regret: 'Timeline Cannon',
  tide: 'Shockwave Generator',
  tuesday: 'Time Dilation Carbine',
  shy: 'Singularity Launcher',
  choir: 'Lightning Array',
  needle: 'Hyperlance',
}
export const JOB: Record<ArmId, string> = {
  regret: 'Splash',
  tide: 'Push back',
  tuesday: 'Slow',
  shy: 'Crowd',
  choir: 'Chain',
  needle: 'Long range',
}
export const FINAL: Record<ArmId, [string, string]> = {
  regret: ['Saturation Howitzer', 'Annihilation Railcannon'],
  tide: ['Megaquake Generator', 'Traction Field Generator'],
  tuesday: ['Time Reversal Rifle', 'Stasis Field Projector'],
  shy: ['Binary Launcher', 'Event Horizon Launcher'],
  choir: ['Superstorm Array', 'Lightning Siege Cannon'],
  needle: ['Infinite-Range Hyperlance', 'Gatling Hyperlance'],
}

/**
 * Levels 1 to 4, then both final forms: a spec sheet, dead serious. How many times over, what it is made of, the science, a
 * real weapon, where it came from, and what is bolted on. Each phrase could stand on the box; each piece matches a number in
 * tables.ts and a thing you can see on the model.
 */
export const SPECS: Record<ArmId, [Spec, Spec, Spec, Spec, Spec, Spec]> = {
  regret: [
    { name: 'Polychromatic Timeline Fragmentation Cannon', kit: [] },
    {
      name: 'Octuple-Barreled |Polychromatic Timeline Fragmentation Cannon| with a |belt-fed antimatter shard magazine',
      kit: [
        ['Octuple barrel cluster', 'Damage'],
        ['Belt-fed antimatter shard magazine', 'Splash'],
      ],
    },
    {
      name: 'Octuple-Barreled |Titanium-Nitride-Coated |Polychromatic Timeline Fragmentation Cannon|, reverse-engineered from 4 classified blueprints found sealed inside a meteor older than the sun|. Comes with a |belt-fed antimatter shard magazine| and a |9-lens holographic multi-target acquisition sight',
      kit: [
        ['Octuple barrel cluster', 'Damage'],
        ['Belt-fed antimatter shard magazine', 'Splash'],
        ['Titanium-nitride barrel coating', 'Damage'],
        ['9-lens holographic multi-target acquisition sight', 'Reach'],
      ],
    },
    {
      name: 'Octuple-Barreled |Titanium-Nitride-Coated |Polychromatic Timeline Fragmentation Cannon|, reverse-engineered from 4 classified blueprints found sealed inside a meteor older than the sun|. Comes |triple overclocked| with a |belt-fed antimatter shard magazine|, a |9-lens holographic multi-target acquisition sight|, |gyroscopic anti-recoil stabilizers|, a |liquid-helium barrel jacket| and a |biometric hair trigger',
      kit: [
        ['Octuple barrel cluster', 'Damage'],
        ['Belt-fed antimatter shard magazine', 'Splash'],
        ['Titanium-nitride barrel coating', 'Damage'],
        ['9-lens holographic multi-target acquisition sight', 'Reach'],
        ['Triple-overclocked firing core', 'Damage'],
        ['Gyroscopic anti-recoil stabilizers', 'Splash'],
        ['Liquid-helium barrel jacket', 'Speed'],
        ['Biometric hair trigger', 'Speed'],
      ],
    },
    {
      name: 'Twenty-Four-Barreled |Titanium-Nitride-Coated |Polychromatic Timeline Saturation Howitzer|, reverse-engineered from 4 classified blueprints found sealed inside a meteor older than the sun|. Comes |quintuple overclocked| with |twin belt-fed antimatter shard magazines|, a |27-lens holographic whole-battlefield acquisition sight|, a |thermobaric wide-area blast diffuser| and a |liquid-helium barrel jacket',
      kit: [
        ['Twenty-four-barrel cluster', 'Damage'],
        ['Twin belt-fed antimatter shard magazines', 'Splash'],
        ['Thermobaric wide-area blast diffuser', 'Splash'],
        ['27-lens holographic whole-battlefield acquisition sight', 'Reach'],
        ['Quintuple-overclocked firing core', 'Speed'],
        ['Liquid-helium barrel jacket', 'Speed'],
      ],
    },
    {
      name: 'Hypervelocity |Tungsten-Carbide-Lined |Single-Timeline Annihilation Railcannon|, reverse-engineered from a 5th blueprint that three governments deny exists|. Comes |sextuple overclocked| with an |armor-defeating antimatter penetrator magazine|, a |9-lens holographic single-target execution sight|, a |superconducting accelerator barrel| and a |biometric hair trigger',
      kit: [
        ['Armor-defeating antimatter penetrator magazine', 'Damage'],
        ['Superconducting accelerator barrel', 'Damage'],
        ['Tungsten-carbide bore lining', 'Damage'],
        ['9-lens holographic single-target execution sight', 'Reach'],
        ['Sextuple-overclocked firing core', 'Damage'],
        ['Biometric hair trigger', 'Speed'],
      ],
    },
  ],
  tide: [
    { name: 'Seismic Gravity-Reversal Shockwave Generator', kit: [] },
    {
      name: 'Quad-Piston |Seismic Gravity-Reversal Shockwave Generator| with a |depleted-uranium impact hammer',
      kit: [
        ['Quad hydraulic piston block', 'Push'],
        ['Depleted-uranium impact hammer', 'Damage'],
      ],
    },
    {
      name: 'Quad-Piston |Inconel-Jacketed |Seismic Gravity-Reversal Shockwave Generator|, built to 17 forbidden schematics recovered from the core of a collapsed planet|. Comes with a |depleted-uranium impact hammer| and a |360-degree ground-penetrating targeting radar',
      kit: [
        ['Quad hydraulic piston block', 'Push'],
        ['Depleted-uranium impact hammer', 'Damage'],
        ['Inconel blast jacket', 'Damage'],
        ['360-degree ground-penetrating targeting radar', 'Reach'],
      ],
    },
    {
      name: 'Quad-Piston |Inconel-Jacketed |Seismic Gravity-Reversal Shockwave Generator|, built to 17 forbidden schematics recovered from the core of a collapsed planet|. Comes |double supercharged| with a |depleted-uranium impact hammer|, a |360-degree ground-penetrating targeting radar|, |counter-rotating neutronium flywheels|, a |cryogenic hydraulic intercooler| and a |dead-man detonation trigger',
      kit: [
        ['Quad hydraulic piston block', 'Push'],
        ['Depleted-uranium impact hammer', 'Damage'],
        ['Inconel blast jacket', 'Damage'],
        ['360-degree ground-penetrating targeting radar', 'Reach'],
        ['Double supercharger', 'Damage'],
        ['Counter-rotating neutronium flywheels', 'Push'],
        ['Cryogenic hydraulic intercooler', 'Speed'],
        ['Dead-man detonation trigger', 'Speed'],
      ],
    },
    {
      name: 'Sixteen-Piston |Inconel-Jacketed |Tectonic Gravity-Reversal Megaquake Generator|, built to 17 forbidden schematics recovered from the core of a collapsed planet|. Comes |quadruple supercharged| with a |900-ton depleted-uranium impact hammer|, a |continental-range ground-penetrating targeting radar| and an |8-stage neutronium flywheel capacitor bank',
      kit: [
        ['Sixteen-piston hydraulic block', 'Push'],
        ['8-stage neutronium flywheel capacitor bank', 'Push'],
        ['900-ton depleted-uranium impact hammer', 'Damage'],
        ['Quadruple supercharger', 'Damage'],
        ['Continental-range ground-penetrating targeting radar', 'Reach'],
      ],
    },
    {
      name: 'Continuous-Duty |Inconel-Jacketed |Seismic Gravity-Reversal Traction Field Generator|, built to 17 forbidden schematics recovered from the core of a collapsed planet|. Comes |permanently supercharged| with a |closed-loop graviton turbine|, |liquid-sodium-cooled traction coils|, a |360-degree ground-penetrating targeting radar| and a |locked-on full-auto trigger',
      kit: [
        ['Closed-loop graviton turbine', 'Damage'],
        ['Liquid-sodium-cooled traction coils', 'Slow'],
        ['Permanent supercharger', 'Slow'],
        ['360-degree ground-penetrating targeting radar', 'Reach'],
        ['Locked-on full-auto trigger', 'Speed'],
      ],
    },
  ],
  tuesday: [
    { name: 'Chrono-Cryogenic Time Dilation Carbine', kit: [] },
    {
      name: 'Twin-Chambered |Chrono-Cryogenic Time Dilation Carbine| with an |extended liquid-chronium magazine',
      kit: [
        ['Twin firing chambers', 'Targets'],
        ['Extended liquid-chronium magazine', 'Damage'],
      ],
    },
    {
      name: 'Twin-Chambered |Cobalt-Chrome-Plated |Chrono-Cryogenic Time Dilation Carbine|, assembled from 6 redacted military patents filed 900 years from now|. Comes with an |extended liquid-chronium magazine| and a |12-channel predictive target-tracking scope',
      kit: [
        ['Twin firing chambers', 'Targets'],
        ['Extended liquid-chronium magazine', 'Damage'],
        ['Cobalt-chrome receiver plating', 'Damage'],
        ['12-channel predictive target-tracking scope', 'Reach + targets'],
      ],
    },
    {
      name: 'Twin-Chambered |Cobalt-Chrome-Plated |Chrono-Cryogenic Time Dilation Carbine|, assembled from 6 redacted military patents filed 900 years from now|. Comes |triple cryo-boosted| with an |extended liquid-chronium magazine|, a |12-channel predictive target-tracking scope|, a |superfluid-helium cooling shroud|, a |vibration-canceling carbon-fiber stock| and a |5-round burst trigger',
      kit: [
        ['Twin firing chambers', 'Targets'],
        ['Extended liquid-chronium magazine', 'Damage'],
        ['Cobalt-chrome receiver plating', 'Damage'],
        ['12-channel predictive target-tracking scope', 'Reach + targets'],
        ['Triple cryo-booster', 'Slow'],
        ['Superfluid-helium cooling shroud', 'Speed'],
        ['Vibration-canceling carbon-fiber stock', 'Hold'],
        ['5-round burst trigger', 'Targets'],
      ],
    },
    {
      name: 'Quad-Chambered |Cobalt-Chrome-Plated |Chrono-Cryogenic Time Reversal Battle Rifle|, assembled from 6 redacted military patents filed 900 years from now|. Comes |quintuple cryo-boosted| with a |drum-fed liquid-chronium magazine|, a |40-channel predictive target-tracking scope|, a |negative-time accelerator barrel| and a |superfluid-helium cooling shroud',
      kit: [
        ['Negative-time accelerator barrel', 'Push'],
        ['Quad firing chambers', 'Damage'],
        ['Drum-fed liquid-chronium magazine', 'Damage'],
        ['40-channel predictive target-tracking scope', 'Reach'],
        ['Superfluid-helium cooling shroud', 'Speed'],
        ['Quintuple cryo-booster', 'Speed'],
      ],
    },
    {
      name: 'Omnidirectional |Cobalt-Chrome-Plated |Chrono-Cryogenic Stasis Field Projector|, assembled from 6 redacted military patents filed 900 years from now|. Comes |permanently cryo-boosted| with a |self-refilling liquid-chronium reservoir|, a |360-degree phased emitter ring|, a |superfluid-helium cooling shroud| and a |locked-on full-auto trigger',
      kit: [
        ['360-degree phased emitter ring', 'Reach'],
        ['Self-refilling liquid-chronium reservoir', 'Slow'],
        ['Permanent cryo-booster', 'Slow'],
        ['Superfluid-helium cooling shroud', 'Speed'],
        ['Locked-on full-auto trigger', 'Speed'],
      ],
    },
  ],
  shy: [
    { name: 'Weaponized Micro-Singularity Containment Launcher', kit: [] },
    {
      name: 'Double-Walled |Weaponized Micro-Singularity Containment Launcher| with a |revolving 6-chamber dark-matter magazine',
      kit: [
        ['Double-walled containment vessel', 'Hold'],
        ['Revolving 6-chamber dark-matter magazine', 'Damage'],
      ],
    },
    {
      name: 'Double-Walled |Hafnium-Carbide-Plated |Weaponized Micro-Singularity Containment Launcher|, constructed from 9 sealed documents retrieved from the far side of an event horizon|. Comes with a |revolving 6-chamber dark-matter magazine| and a |gravitational-lens rangefinder scope',
      kit: [
        ['Double-walled containment vessel', 'Hold'],
        ['Revolving 6-chamber dark-matter magazine', 'Damage'],
        ['Hafnium-carbide breech plating', 'Damage'],
        ['Gravitational-lens rangefinder scope', 'Reach'],
      ],
    },
    {
      name: 'Double-Walled |Hafnium-Carbide-Plated |Weaponized Micro-Singularity Containment Launcher|, constructed from 9 sealed documents retrieved from the far side of an event horizon|. Comes |triple pressurized| with a |revolving 6-chamber dark-matter magazine|, a |gravitational-lens rangefinder scope|, |six-coil magnetic containment stabilizers|, a |liquid-nitrogen radiator array| and a |fail-deadly release trigger',
      kit: [
        ['Double-walled containment vessel', 'Hold'],
        ['Revolving 6-chamber dark-matter magazine', 'Damage'],
        ['Hafnium-carbide breech plating', 'Damage'],
        ['Gravitational-lens rangefinder scope', 'Reach'],
        ['Triple-pressurized core', 'Damage'],
        ['Six-coil magnetic containment stabilizers', 'Pull'],
        ['Liquid-nitrogen radiator array', 'Speed'],
        ['Fail-deadly release trigger', 'Speed'],
      ],
    },
    {
      name: 'Twin-Barreled |Hafnium-Carbide-Plated |Weaponized Binary-Singularity Containment Launcher|, constructed from 9 sealed documents retrieved from the far side of an event horizon|. Comes |quintuple pressurized| with |two synchronized 6-chamber dark-matter magazines|, a |dual-lock gravitational-lens rangefinder scope|, |twelve-coil magnetic containment stabilizers| and a |simultaneous dual-fire trigger',
      kit: [
        ['Twin launch barrels', 'Targets'],
        ['Simultaneous dual-fire trigger', 'Speed'],
        ['Two synchronized 6-chamber dark-matter magazines', 'Damage'],
        ['Quintuple-pressurized core', 'Damage'],
        ['Dual-lock gravitational-lens rangefinder scope', 'Reach'],
        ['Twelve-coil magnetic containment stabilizers', 'Hold'],
      ],
    },
    {
      name: 'Triple-Walled |Hafnium-Carbide-Plated |Weaponized Event-Horizon Launcher|, constructed from 9 sealed documents retrieved from the far side of an event horizon|. Comes |decuple pressurized| with a |collapsed-star warhead magazine|, a |wide-aperture total-absorption muzzle|, a |gravitational-lens rangefinder scope| and |twelve-coil magnetic containment stabilizers',
      kit: [
        ['Collapsed-star warhead magazine', 'Damage'],
        ['Decuple-pressurized core', 'Damage'],
        ['Wide-aperture total-absorption muzzle', 'Pull'],
        ['Twelve-coil magnetic containment stabilizers', 'Pull'],
        ['Gravitational-lens rangefinder scope', 'Reach'],
      ],
    },
  ],
  choir: [
    { name: 'Quantum-Entangled Arc Lightning Array', kit: [] },
    {
      name: 'Twelve-Coil |Quantum-Entangled Arc Lightning Array| with a |superconducting thunder capacitor bank',
      kit: [
        ['Twelve-coil arc emitter', 'Chains'],
        ['Superconducting thunder capacitor bank', 'Damage'],
      ],
    },
    {
      name: 'Twelve-Coil |Silver-Palladium-Plated |Quantum-Entangled Arc Lightning Array|, replicated from 5 top-secret schematics decoded out of a supernova|. Comes with a |superconducting thunder capacitor bank| and a |self-targeting plasma antenna mast',
      kit: [
        ['Twelve-coil arc emitter', 'Chains'],
        ['Superconducting thunder capacitor bank', 'Damage'],
        ['Silver-palladium conductor plating', 'Damage'],
        ['Self-targeting plasma antenna mast', 'Reach'],
      ],
    },
    {
      name: 'Twelve-Coil |Silver-Palladium-Plated |Quantum-Entangled Arc Lightning Array|, replicated from 5 top-secret schematics decoded out of a supernova|. Comes |quadruple overvolted| with a |superconducting thunder capacitor bank|, a |self-targeting plasma antenna mast|, a |7-way chain-routing targeting computer|, |ceramic high-voltage insulator stacks| and a |liquid-sodium cooling loop',
      kit: [
        ['Twelve-coil arc emitter', 'Chains'],
        ['Superconducting thunder capacitor bank', 'Damage'],
        ['Silver-palladium conductor plating', 'Damage'],
        ['Self-targeting plasma antenna mast', 'Reach'],
        ['7-way chain-routing targeting computer', 'Chains'],
        ['Quadruple-overvolted transformer', 'Damage'],
        ['Ceramic high-voltage insulator stacks', 'Damage'],
        ['Liquid-sodium cooling loop', 'Damage'],
      ],
    },
    {
      name: 'Forty-Eight-Coil |Silver-Palladium-Plated |Quantum-Entangled Arc Superstorm Array|, replicated from 5 top-secret schematics decoded out of a supernova|. Comes |octuple overvolted| with a |triple superconducting thunder capacitor bank|, a |3-mast self-targeting plasma antenna cluster|, a |16-way chain-routing targeting supercomputer| and |ceramic high-voltage insulator stacks',
      kit: [
        ['Forty-eight-coil arc emitter', 'Chains'],
        ['16-way chain-routing targeting supercomputer', 'Chains'],
        ['Triple superconducting thunder capacitor bank', 'Damage'],
        ['Octuple-overvolted transformer', 'Damage'],
        ['3-mast self-targeting plasma antenna cluster', 'Reach'],
        ['Ceramic high-voltage insulator stacks', 'Damage'],
      ],
    },
    {
      name: 'Single-Discharge |Silver-Palladium-Plated |Quantum-Entangled Arc Lightning Siege Cannon|, replicated from 5 top-secret schematics decoded out of a supernova|. Comes |decuple overvolted| with a |full-bank thunder discharge breech|, an |armor-piercing tungsten ion barrel|, a |hardened single-target lock-on computer| and a |liquid-sodium cooling loop',
      kit: [
        ['Full-bank thunder discharge breech', 'Damage'],
        ['Armor-piercing tungsten ion barrel', 'Damage'],
        ['Decuple-overvolted transformer', 'Damage'],
        ['Hardened single-target lock-on computer', 'Reach'],
        ['Liquid-sodium cooling loop', 'Damage'],
      ],
    },
  ],
  needle: [
    { name: 'Space-Folding Zero-Distance Hyperlance', kit: [] },
    {
      name: 'Triple-Accelerated |Space-Folding Zero-Distance Hyperlance| with a |neutron-star-tipped penetrator magazine',
      kit: [
        ['Triple accelerator stage', 'Damage'],
        ['Neutron-star-tipped penetrator magazine', 'Damage'],
      ],
    },
    {
      name: 'Triple-Accelerated |Rhenium-Alloy |Space-Folding Zero-Distance Hyperlance|, machined to 3 confiscated drawings found at both ends of the universe at once|. Comes with a |neutron-star-tipped penetrator magazine| and a |40,000x anti-air lock-on scope',
      kit: [
        ['Triple accelerator stage', 'Damage'],
        ['Neutron-star-tipped penetrator magazine', 'Damage'],
        ['Rhenium-alloy barrel', 'Damage'],
        ['40,000x anti-air lock-on scope', 'Reach'],
      ],
    },
    {
      name: 'Triple-Accelerated |Rhenium-Alloy |Space-Folding Zero-Distance Hyperlance|, machined to 3 confiscated drawings found at both ends of the universe at once|. Comes |quadruple overcharged| with a |neutron-star-tipped penetrator magazine|, a |40,000x anti-air lock-on scope|, |six-axis inertial barrel stabilizers|, a |liquid-hydrogen barrel jacket| and a |0.1-gram electromagnetic trigger',
      kit: [
        ['Triple accelerator stage', 'Damage'],
        ['Neutron-star-tipped penetrator magazine', 'Damage'],
        ['Rhenium-alloy barrel', 'Damage'],
        ['40,000x anti-air lock-on scope', 'Reach'],
        ['Quadruple-overcharged power cell', 'Damage'],
        ['Six-axis inertial barrel stabilizers', 'Damage'],
        ['Liquid-hydrogen barrel jacket', 'Speed'],
        ['0.1-gram electromagnetic trigger', 'Speed'],
      ],
    },
    {
      name: 'Nine-Stage |Rhenium-Alloy |Space-Folding Infinite-Range Siege Hyperlance|, machined to 3 confiscated drawings found at both ends of the universe at once|. Comes |octuple overcharged| with an |armor-ignoring neutron-star penetrator magazine|, a |1,000,000x orbital lock-on scope|, a |five-segment telescoping accelerator barrel| and |twelve-axis inertial barrel stabilizers',
      kit: [
        ['1,000,000x orbital lock-on scope', 'Reach'],
        ['Five-segment telescoping accelerator barrel', 'Reach'],
        ['Armor-ignoring neutron-star penetrator magazine', 'Damage'],
        ['Nine accelerator stages', 'Damage'],
        ['Octuple-overcharged power cell', 'Damage'],
        ['Twelve-axis inertial barrel stabilizers', 'Damage'],
      ],
    },
    {
      name: 'Six-Barreled |Rhenium-Alloy |Space-Folding Zero-Distance Gatling Hyperlance|, machined to 3 confiscated drawings found at both ends of the universe at once|. Comes |nonuple overcharged| with a |10,000-round neutron-star-tipped ammunition belt|, a |24-target anti-air tracking radar|, a |liquid-hydrogen barrel jacket| and a |full-auto electromagnetic trigger',
      kit: [
        ['Six-barrel rotary cluster', 'Speed'],
        ['10,000-round neutron-star-tipped ammunition belt', 'Speed'],
        ['Full-auto electromagnetic trigger', 'Speed'],
        ['Liquid-hydrogen barrel jacket', 'Speed'],
        ['24-target anti-air tracking radar', 'Reach'],
      ],
    },
  ],
}
/** One plain line: what it does. */
export const PLAIN: Record<ArmId, [string, string, string, string, string, string]> = {
  regret: [
    'Hits one alien and splashes everyone near it. Ground only.',
    'Hits one alien and splashes everyone near it. Ground only.',
    'Hits one alien and splashes everyone near it. Ground only.',
    'Big splash, fired fast. Good against any crowd on the ground.',
    'Huge splash, and everyone it hits is hit again. Ground only.',
    'One target, straight through armor. Hurts more the further it has walked. Hits flyers too.',
  ],
  tide: [
    'Sends a wave down the road that carries aliens back. Ground only.',
    'Sends a wave down the road that carries aliens back. Ground only.',
    'Sends a wave down the road that carries aliens back. Ground only.',
    'A strong wave every few seconds that carries aliens back. Ground only.',
    'One enormous wave now and then: carries them a long way back, and hurts.',
    'Everything on the ground near it is always slowed and always hurt.',
  ],
  tuesday: [
    'Sends one alien out of time for a moment. It comes back slow.',
    'Slows two aliens at a time. Flyers too.',
    'Slows three aliens at a time. Flyers too.',
    'Slows five aliens at a time. Flyers too.',
    'Sends four aliens far back down the road, once each. Bosses less far.',
    'Everything near it is always slow. Flyers too.',
  ],
  shy: [
    'Pulls a group into a knot and holds it there. Shows cloaked ones.',
    'Pulls a group into a knot and holds it there. Shows cloaked ones.',
    'Pulls a group into a knot, holds it and crushes it. Shows cloaked ones.',
    'Pulls a big group into a knot, holds it and crushes it. Shows cloaked ones.',
    'Two knots at once, in different places.',
    'Swallows up to seven small ones whole. Big ones get hurt.',
  ],
  choir: [
    'Lightning jumps through three aliens. A lone one takes it all. Hits flyers too.',
    'Lightning jumps through four aliens. Hits flyers too, and armor stops only half of it.',
    'Lightning jumps through five aliens. Hits flyers too, and armor stops only half of it.',
    'Lightning jumps through seven aliens. Hits flyers too.',
    'Lightning jumps through sixteen aliens. Made for swarms.',
    'One huge bolt at the toughest one, straight through armor.',
  ],
  needle: [
    'Long reach, one target. Hits flyers 50% harder.',
    'Long reach, one hard hit. Best against flyers.',
    'Very long reach, one hard hit. Best against flyers.',
    'Very long reach, very hard hits. Best against flyers.',
    'Reaches the whole part, through metal and armor.',
    'Four hits a second. Tears flyers apart.',
  ],
}

export const BUY: Record<ArmId, Array<string>> = {
  regret: [
    'Every timeline they have, fragmented, in one shot. At this price I am losing money.',
    'Polychromatic. Fires in colors your eyes are not rated for. Great choice.',
    'Best-selling splash weapon in nine galaxies. Point it at the middle.',
  ],
  tide: [
    'Gravity runs in reverse for four full seconds. No other generator on the market does four.',
    'They walk in, it walks them out. The best return policy in the business.',
    'Magnitude 11 at the muzzle, whisper-quiet at the handle. You will love it.',
  ],
  tuesday: [
    'Drops them to half speed and minus 270 degrees. That is two weapons for one price.',
    'Standard issue in wars that have not started yet. You are getting it early.',
    'Slow aliens are easy aliens. Put a cannon right next to it.',
  ],
  shy: [
    'A real black hole, fully contained, with a carry handle. Nobody else sells you that.',
    'Pulls the whole crowd to one spot. All you have to do is aim once.',
    'Weaponized at the factory, not after. You can feel the difference.',
  ],
  choir: [
    'Hits one, arcs to the next, never misses the one behind. Zero wasted volts.',
    'Nine hundred million volts straight out of the box. No assembly.',
    'Entangled at the quantum level. The bolt lands before you fire it.',
  ],
  needle: [
    'Zero distance to any target. Range is a problem for other customers.',
    'Folds space, delivers the hit, unfolds space. All inside a quarter of a second.',
    'Saucers? This is what you buy for saucers. Excellent eye.',
  ],
}
/** For levels 2, 3 and 4, then the final forms. */
export const UP: Record<ArmId, [string, string, string, string, string]> = {
  regret: [
    'Eight barrels! Belt-fed with antimatter! You will never reload again.',
    'Nine lenses, full holographic, locks on to all of them at once. Aim is included.',
    'Triple overclocked, helium-cooled, hair trigger. This is the one the brochure is about.',
    'Twenty-four barrels. One pull of the trigger covers the whole road, gutters included.',
    'One round, one target, six times over the legal limit. Bosses hate this one.',
  ],
  tide: [
    'Quad piston, solid uranium hammer. It hits the planet so you do not have to.',
    'Ground-penetrating radar, all 360 degrees. It feels them coming through the metal.',
    'Double supercharged! Twin neutronium flywheels! They leave faster than they came.',
    'Nine-hundred-ton hammer, sixteen pistons. Hold on to something bolted down.',
    'Never stops, never overheats, never lets go. Full auto for gravity.',
  ],
  tuesday: [
    'Second chamber, extended magazine. Two of them stopped for the price of one.',
    'Twelve-channel scope. It tracks where they are going to be. Then they are late.',
    'Five-round burst, superfluid cooling. Fastest slow gun ever built.',
    'Quad-chambered and it fires them backwards. All that walking, wasted.',
    'Full 360-degree stasis field. Nothing near it is ever in a hurry again.',
  ],
  shy: [
    'Six chambers of dark matter. The competition gives you one.',
    'Gravitational-lens scope. It bends light so you can see round what you are about to crush.',
    'Triple pressurized and it is still holding. That is workmanship.',
    'Two black holes, one trigger. Buy one, get one, for real this time.',
    'This one does not hold them. It keeps them. Maximum absorption, zero cleanup.',
  ],
  choir: [
    'Twelve coils and a capacitor bank the size of a truck. Feel that hum. That is value.',
    'Silver-palladium plated with its own antenna mast. It picks its own targets now.',
    'Seven-way chain-routing computer. One bolt, seven customers, all satisfied.',
    'Forty-eight coils. I had to park further away from it. That is how good it is.',
    'The whole capacitor bank in a single shot. Armor makes it worse for them.',
  ],
  needle: [
    'Tips cut from an actual neutron star. A teaspoon of it outweighs my van.',
    'Forty-thousand-power scope with anti-air lock. You can read the serial number on the saucer.',
    'Quadruple overcharged with a tenth-of-a-gram trigger. Think about firing. Done.',
    'Infinite range. I measured it. I am still measuring it.',
    'Ten-thousand-round belt, six barrels, full auto. The sky is now closed.',
  ],
}
export const SELL: Record<ArmId, Array<string>> = {
  regret: [
    'Trading in? Good time. Cash today, no questions, and I can resell it by lunch.',
    'One owner, barely fired. I will take that off your hands gladly.',
  ],
  tide: [
    'Returned in working order. The next customer is already on the phone.',
    'Cash back, just like that. This is why they call me Honest.',
  ],
  tuesday: [
    'No problem at all. I have three buyers for that one next century.',
    'Trade it in, trade it up. That is how smart people shop.',
  ],
  shy: [
    'Still sealed, still pressurized. Perfect. Set it down slowly and we have a deal.',
    'I always take back a black hole. Lifetime customer promise.',
  ],
  choir: [
    'Give it a minute to discharge and here is your money.',
    'Fully charged, one owner. Pleasure doing business.',
  ],
  needle: [
    'It is back in the van already. Zero distance. See? Quality.',
    'You will want it back when the saucers come. Same great price.',
  ],
}
export const HELLO = [
  'Honest Uncle Clearance. Everything on this van is overbuilt, overclocked and on sale.',
  'Aliens on the way? You called the right van. Pick any card, put it anywhere.',
  'Six weapons, all in stock, all illegal somewhere. Let me set you up.',
  'Welcome! Today only: every weapon ships fully assembled and fully loaded.',
]
export const COMING = [
  'Here come the unhappy customers. Let us show them the product.',
  'New arrivals. Excellent. A live demonstration sells itself.',
  'They have a complaint about who owns this part. You have eight barrels.',
  'Incoming! Relax. This is what the equipment is for.',
  'They walked right into the demonstration area. Beautiful.',
  'More of them. Good news: ammunition is included.',
]
/** The first time a kind turns up. */
export const FIRST: Partial<Record<AlienId, string>> = {
  marine: 'Shields. Small hits bounce off. You want one big hit, and I sell several.',
  saucer: 'Flyers! The Hyperlance is built for them. The Lightning Array reaches them too.',
  blob: 'Pop one, get three. Splash damage handles all four. I stock splash damage.',
  cloak: 'Cloaked ones. They show when they stop, and next to a Singularity Launcher they always show.',
  tripod: 'The Tripod. Armored, and its stamp stuns weapons. Aim everything you own at the toughest.',
  mother:
    'The Mothership. Hyperlances and lightning reach it. Break half of it and it drops to the road. Then everything I sell does.',
}
export const SWARM = 'That is a big order! Splash and lightning, right in the middle of them.'
export const LEAK = [
  'One got through. That is a coverage gap, and I sell coverage.',
  'They reached the base. Easy fix: more barrels, closer to the end.',
  'One slipped past. Nothing another weapon down there would not solve.',
  'Your base took that one. Let us talk about an upgrade.',
]
export const LOW = [
  '% lives left. This is exactly when people upgrade.',
  '% left. Do not panic, spend. I have solutions in every price range.',
  '% left. Put something heavy right next to your base.',
]
export const POOR = [
  'Not enough cash yet. It will still be here, and still be a bargain.',
  'You are a little short. A few more aliens and it is yours.',
  'Save up for that one. It is worth every cent.',
]
export const EARLY = [
  'Calling them early! Bonus cash. I like how you do business.',
  'Ahead of schedule! That pays extra.',
  'Early delivery, early payment. Everybody wins except them.',
]
export const CLEAR = [
  'Wave cleared. That is the equipment performing exactly as advertised.',
  'Not one of them asked for a refund. Buy something.',
  'Clean sweep. Now is the time to upgrade, while it is quiet.',
  'Another satisfied battlefield. What can I add to that?',
]
export const BOSSED = [
  'Down it goes! Put that one in the brochure!',
  'Biggest one yet, and your warranty is still good.',
]
export const WON = [
  'Thirty waves. Thirty! I am using you in the advertising.',
  'Undefeated. That is what premium equipment does. Tell your friends.',
]
export const LOST = [
  'They took this round. Everything is back in stock, so let us get you something bigger.',
  'Tough one. Next time, more barrels. I will hold your spot.',
]
export const DOWN = 'It is down! It is on the road! Everything you own, right there!'
export const GIFT = 'Your resupply just landed! One weapon, fully loaded, no charge.'
export const JAMMED = 'It stamped! Your weapons are rebooting. Two seconds. Three at most.'
export const YESTERDAY = 'Time reversal charge spent! Ten full seconds, the entire road. Nobody else sells that.'

/** What they say. They are always speaking in capitals. */
export const CHATTER: Record<
  'walk' | 'tide' | 'tuesday' | 'shy' | 'regret' | 'choir' | 'needle' | 'base',
  Array<string>
> = {
  walk: [
    'WE HAVE A DRAWING',
    'IS THIS THE PART',
    'IT IS SMALLER THAN THE DRAWING',
    'WHO DEBURRED THIS. NOBODY',
    'I WAS TOLD THERE WOULD BE A FILLET',
    'NOBODY MENTIONED WEAPONS',
    'IS IT UPSIDE DOWN OR ARE WE',
    'WE MEASURED IT IN GARYS',
    'MIND THE EDGE. IT IS SHARP. I AM GARY',
    'STAY ON THE LINE',
    'I DO NOT HAVE A PASS FOR THIS FACE',
    'ARE WE ON OP TWO',
    'WHO SOLD THEM ALL THIS',
  ],
  tide: ['NOT AGAIN', 'I WAS JUST THERE', 'THE FLOOR IS AGAINST US', 'RETREAT, APPARENTLY'],
  tuesday: ['WHAT DAY IS IT', 'WHY IS EVERYONE SO FAST', 'I HAVE DONE THIS BIT', 'I HAVE DONE THIS BIT', 'ARE WE LATE'],
  shy: ['WE ARE ALL VERY CLOSE NOW', 'IS THAT YOUR ELBOW', 'WHO BROUGHT A BLACK HOLE', 'LET GO OF GARY'],
  regret: ['HOW MANY OF ME WAS THAT', 'THAT ONE WAS ME', 'I SAW MYSELF LEAVE', 'EIGHT BARRELS. EIGHT'],
  choir: ['IT JUMPED', 'STAND FURTHER APART', 'MY FILLINGS HURT', 'NOT THE ANTENNA'],
  needle: ['THIS IS NOT WHERE I WAS', 'WHERE DID THE MIDDLE GO', 'IT WAS MILES AWAY'],
  base: ['SIGN HERE', 'WE ARE HERE FOR THE PART', 'OURS', 'THANK YOU FOR LOOKING AFTER IT'],
}
export const ALIEN: Record<AlienId, { name: string; note: string }> = {
  grey: { name: 'Greys', note: 'Many, soft' },
  marine: { name: 'Marines', note: 'Shields: small hits bounce' },
  blob: { name: 'Blobs', note: 'Pop into three' },
  bit: { name: 'Bits', note: 'What blobs become' },
  saucer: { name: 'Saucers', note: 'Fly: Hyperlance, Lightning' },
  cloak: { name: 'Cloakers', note: 'Hidden while they walk' },
  tripod: { name: 'THE TRIPOD', note: 'Boss. Its stamp stuns weapons' },
  mother: { name: 'THE MOTHERSHIP', note: 'Boss. Flies until half broken' },
}
export const BOSS: Partial<Record<AlienId, string>> = {
  tripod: 'Regional Manager, Acquisitions',
  mother: 'Head Office',
}

export interface Card {
  id: Perk
  stars: number
  name: string
  plain: string
  says: string
}
/** What stars buy, for good. Each one is a different way to play. */
export const CARDS: Array<Card> = [
  {
    id: 'layaway',
    stars: 2,
    name: 'Zero-Down First-Strike Procurement Package',
    plain: 'Your first weapon in every game is free.',
    says: 'Zero down, zero monthly, zero survivors. First weapon is on me.',
  },
  {
    id: 'interest',
    stars: 3,
    name: 'Vault-Grade Compounding War Chest',
    plain: 'Earn 6% on the cash you hold after each wave, up to $400.',
    says: 'Six percent per wave! No bank in the galaxy pays per wave.',
  },
  {
    id: 'warranty',
    stars: 4,
    name: 'Full-Refund Battlefield Warranty',
    plain: 'Between waves you sell for the full price: rearrange as you like.',
    says: 'Fire it, scorch it, bring it back. Every cent returned.',
  },
  {
    id: 'timeshare',
    stars: 5,
    name: 'Double-Pay Early Engagement Contract',
    plain: 'Calling a wave early pays double.',
    says: 'Start the war early, get paid twice. Sign anywhere.',
  },
  {
    id: 'blocks',
    stars: 6,
    name: 'Triple-Pack of Hardened Elevation Platforms',
    plain: 'Three platforms per game. Put one under a weapon: 30% more reach.',
    says: 'Hardened to 62 Rockwell. Thirty percent more reach on anything you bolt to it.',
  },
  {
    id: 'tray',
    stars: 7,
    name: 'Three-Drop Orbital Resupply Subscription',
    plain: 'A free weapon after waves 4, 12 and 20.',
    says: 'Three drops per war, straight from orbit. Shipping included.',
  },
  {
    id: 'tuesday',
    stars: 8,
    name: 'Single-Use Planetary Time Reversal Charge',
    plain: 'Once per game, press T: every alien is back where it was ten seconds ago.',
    says: 'Reverses ten seconds on a planetary scale. Handheld. You are welcome.',
  },
  {
    id: 'both',
    stars: 10,
    name: 'Dual-Configuration Override License',
    plain: 'One weapon per game may take both final forms.',
    says: 'Both final forms on one weapon. The factory said it could not be done.',
  },
]
export const pick = <T>(list: ReadonlyArray<T>, not?: T): T => {
  const from = list.length > 1 ? list.filter((x) => x !== not) : list
  return from[Math.floor(Math.random() * from.length)]
}
