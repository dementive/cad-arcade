# CAD Arcade

**Open a CAD file and play on it.** Seven games turn any machined part into the level: a race track, a skate park, a
battlefield, or a city with people living in its pockets.

### [Play it in your browser](https://dementive.github.io/cad-arcade/)

Free, nothing to install, no account. Two parts are built in, or drop in your own.

<picture>
  <source srcset="docs/readme/city.avif" type="image/avif">
  <img src="docs/readme/city.webp" width="100%" alt="Flying down into Tiny City on a Lego brick as evening falls">
</picture>

That is a Lego brick, as a CAD model. It lies upside down, with lakes on the three tubes inside and a town between them. Nobody placed any
of it by hand: the game read the part and built the city to fit.

## One brick, seven games

Every game below is played on that same brick, and you can play all of them in the browser. A different part gives you different levels.

### Part Kart

<picture>
  <source srcset="docs/readme/kart.avif" type="image/avif">
  <img src="docs/readme/kart.webp" width="100%" alt="Karts racing up the wall and around the underside of the brick">
</picture>

Race seven rivals over the part, up its walls and across the underside, with pickups to throw. The road follows the part's
shape, and the yellow signs name the machining operation that cut the surface you are driving on.

### Skate the Part

<picture>
  <source srcset="docs/readme/skate.avif" type="image/avif">
  <img src="docs/readme/skate.webp" width="100%" alt="A skater doing tricks inside the brick">
</picture>

Flips, grabs, grinds and long combos. Fillets are ramps, edges are rails, and the gaps are real gaps between features.

### Tiny City

The one at the top of the page. People go to work, buses run, trains cross on viaducts, weather rolls in and the lights
come on at night. Click anyone to follow them through their day, or wait for something strange to turn up:

| Jellyfish at night                                                                                                                                                   | A concert on the lawn                                                                                                                                                       | The sky whale and her calf                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| <picture><source srcset="docs/readme/city-jellies.avif" type="image/avif"><img src="docs/readme/city-jellies.webp" alt="Glowing jellyfish over the lakes"></picture> | <picture><source srcset="docs/readme/city-concert.avif" type="image/avif"><img src="docs/readme/city-concert.webp" alt="A concert with a crowd and stage lights"></picture> | <picture><source srcset="docs/readme/city-whale.avif" type="image/avif"><img src="docs/readme/city-whale.webp" alt="A whale swimming past the brick"></picture> |

You can also stop watching and join in:

| Build                                                                                                                                               | Fly                                                                                                                                                    | Drive                                                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| <picture><source srcset="docs/readme/build.avif" type="image/avif"><img src="docs/readme/build.webp" alt="Houses being placed on a lawn"></picture> | <picture><source srcset="docs/readme/fly.avif" type="image/avif"><img src="docs/readme/fly.webp" alt="A plane chasing targets over the rim"></picture> | <picture><source srcset="docs/readme/drive.avif" type="image/avif"><img src="docs/readme/drive.webp" alt="A car delivering a parcel"></picture> |
| Put up your own town. What stands next to what scores.                                                                                              | A paper plane that gets better with every throw, or air pirates.                                                                                       | 14 vehicles, with parcels to deliver and laps to race.                                                                                          |

Here is the other built-in part, a plain cube. Build and Drive above are on it too. Same game, completely
different place:

<img src="docs/readme/city-cube.webp" width="100%" alt="Tiny City on a cube, with snow, forest, meadow and desert on its top face">

### Interference Fit

<picture>
  <source srcset="docs/readme/fit.avif" type="image/avif">
  <img src="docs/readme/fit.webp" width="100%" alt="Colored territories spreading over the faces of the brick">
</picture>

Rival shops fight over the surface of the part in real time. Every face is territory, and whole features (a boss, a bore, a
pocket) are worth holding.

### Shop Wars

<picture>
  <source srcset="docs/readme/wars.avif" type="image/avif">
  <img src="docs/readme/wars.webp" width="100%" alt="Two crowds of machinists fighting on a bridge over the brick">
</picture>

Two shops, one part, no refunds. Earn money, hire a crew, move up from hand tools to a lights-out factory, and push the other shop off the
part.

### Bar Stock

<picture>
  <source srcset="docs/readme/stock.avif" type="image/avif">
  <img src="docs/readme/stock.webp" width="100%" alt="A small digging machine drilling down through brass and steel to the buried brick">
</picture>

The part is still buried in its block of metal. Dig down to it, sell what you find on the way, and get home before the
fuel runs out.

### Last Line

<picture>
  <source srcset="docs/readme/line.avif" type="image/avif">
  <img src="docs/readme/line.webp" width="100%" alt="Aliens walking a road over the brick while weapons fire at them">
</picture>

Aliens want your part. Their road winds around its shape. Place your weapons and hold for 30 waves.

## Play your own part

<img src="docs/readme/arcade.webp" width="100%" alt="The start page: the parts on the left, the seven games below">

Drop a STEP, IGES, BREP, STL or GLB file on the page. It is read in your browser and is not uploaded. The games find the
holes, pockets and edges from the shape.

They get better when they know what those shapes really are. That comes from [Toolpath](https://toolpath.com), which
analyzes a part and plans how to machine it:

| Toolpath says                                                | So the games can                                                                    |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| **What each surface is:** a hole, a boss, a pocket, a fillet | Turn bosses into lakes, fillets into ramps and bores into territory                 |
| **Its real size:** diameter, depth, radius, tightest gap     | Put true numbers on signs, goals and gap names                                      |
| **How to cut it:** setups, operations, tools, starting stock | Name the operation under your wheels, and mill the billet away during the countdown |

For the Lego brick that is 79 faces, 64 features and 19 operations in 2 setups. The built-in parts come with this already.
There are two ways to get it for yours.

### From Toolpath Quoting

A small script adds a Play button to every part in [Toolpath Quoting](https://quoting.toolpath.com), so you can play while
your part is being analyzed.

1. Install [Violentmonkey](https://violentmonkey.github.io) in Firefox.
2. Open [cad-arcade.user.js](https://dementive.github.io/cad-arcade/cad-arcade.user.js) and click Install.
3. Open a part in Quoting and press the gamepad button in the bottom right corner.

You start on the part's shape. When the analysis or the plan lands, the game tells you and you can restart with it. The
script only reads what Quoting already has: it uploads nothing, starts no analysis, and the part stays in your browser.

### With a Toolpath API key

Run the arcade yourself. You need Node 22.12 or newer and pnpm.

1. Create a key at https://portal.toolpath.com/keys.
2. Set up and start:

       pnpm install
       cp .env.example .env.local    # put the key in TOOLPATH_API_KEY
       pnpm dev                      # http://127.0.0.1:5330

3. Drop in a STEP file and press "Analyze with Toolpath" next to its name.

That button uploads the file to the Toolpath API and counts against your allowance. The result is saved in `.toolpath/`, so
the same file never needs a second analysis. The key stays in the local server and never reaches the page. To list a whole
folder of your parts, set `PARTS_DIR` in `.env.local`. API docs: https://developers.toolpath.com

## For developers

Built with React, three.js and the published `@toolpath/viewer`. It is a just-for-fun project. `pnpm install`, then
`pnpm dev`; no key needed.

<details>
<summary><b>Add a game</b></summary>

A mode is `src/modes/<id>/index.tsx` with a default export taking `{ part }`, listed in `src/modes/index.ts`.
It fills the page (`position: absolute; inset: 0`). The app draws a Back button top left and a mute button top right.

| In `src/core`          | What it gives you                                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------------------- |
| `part.ts`              | `Part`: geometry, BVH, regions and features (`model`), bounds. Millimetres, Z up                     |
| `surface.ts`           | `closest`, `raycast`, and `SurfaceWalker`: sticks to the part, wraps over edges, climbs walls, jumps |
| `voxels.ts`            | `voxelize(part, cell)`: the solid as a grid. 1 mm takes about 50 ms                                  |
| `PartBody.tsx`         | The part as a lit mesh with CAD edges, for a mode with its own Canvas                                |
| `Particles.tsx`        | `useParticles` and `<Particles>`: sparks, splashes, dust                                             |
| `input.ts`, `sound.ts` | `useKeys`; `blip`, `noise`, `audio()`                                                                |
| `host.ts`              | The page the arcade was opened over, which hands it a part (`public/cad-arcade.user.js`)             |
| `Demo.tsx`             | The smallest mode: a ball you can drive                                                              |

Set `window.__arcade` to some plain JSON each frame and `scripts/shot.mjs` prints it with each screenshot:

    PORT=5330 pnpm shot kart "wait:1500 shot down:KeyW wait:2000 shot"

</details>

<details>
<summary><b>How the people of Tiny City work</b></summary>

`src/modes/city/sim/` is the town without a picture: plain TypeScript in steps of 0.1 s that runs in node. It moves
everybody on the lanes and walk links of `streets/streetmap.ts` and nowhere else. `world/world.ts` and `world/life.ts` only draw it.

One minute on the clock is one second, so a day takes 24 minutes. People walk at a natural pace, which makes ten
minutes' walk ten real seconds and a trip across town an hour or two on the clock; plans allow for that. 3x and 10x
take more steps, never bigger ones, so nothing moves differently, only sooner (a day in 8 or 2.4 minutes).

    PORT=5330 node scripts/map-dump.mjs maps "lego,simple-cube" # the street maps of the built-in parts
    node scripts/life-check.mjs --days=3 --table maps/*.json      # the rules, for three days; no map: the test town
    node scripts/life-check.mjs --break=following                 # without one rule, to see that the check notices
    PORT=5330 node scripts/watch.mjs shots lego j:8.3:street  # a burst of frames as one sheet
    PORT=5330 node scripts/follow.mjs shots lego bus 6          # somebody's day, with the card open

</details>

<details>
<summary><b>Build, Fly and Drive</b></summary>

They are in `src/modes/city/play/`, one folder each, and get the city as it is through `play.ts`: a game takes the camera
and brings its own display, and the city goes on around it. Add one by listing it in `PLAYS`. Each has a script that plays it:

    PORT=5330 node scripts/build-play.mjs round Lego
    PORT=5330 node scripts/fly-play.mjs paper Lego

</details>

<details>
<summary><b>Any part can turn up</b></summary>

`core/import.ts` turns a file into a `Part`: solids joined, best side up, resized to a 257 mm diagonal (`part.scale` is
play units per real millimetre), with one region per CAD face. Parts without a saved Toolpath API result have no `features`. A mode must cope with
a plain cube, a thin plate, a ring, threads, several loose bodies and unsound geometry: never crash, hang or leave the
player stuck. Open one directly with `?mode=skate&part=lego`, or `part=<path in your parts folder>`. `node scripts/parts.mjs` loads the whole folder.

</details>

<details>
<summary><b>Film the clips on this page</b></summary>

The scripts play each game and film it frame by frame, so the clips are smooth on any computer. They are animated AVIF, with
a WebP still for browsers that cannot show it. Needs `ffmpeg` with SVT-AV1, and `cwebp`.

    PORT=5330 node scripts/readme-media.mjs kart,skate
    PORT=5330 node scripts/readme-city.mjs city,concert

</details>

## License

MIT, see `LICENSE`. Work by others in this repo keeps its own license:

- Interface icons: [Phosphor](https://phosphoricons.com), MIT, `src/core/icons/LICENSE-phosphor`
- Weather icons: [Meteocons](https://github.com/basmilius/meteocons) by Bas Milius, MIT, `public/weather/LICENSE`
- CAD files are read by [occt-import-js](https://github.com/kovacsv/occt-import-js), which contains Open CASCADE
  Technology, LGPL 2.1, `public/occt-import-js-license.txt`
- Clouds: parts follow [Cloud Lab](https://github.com/lovisdotio/cloud-lab) by Lovis Odin, MIT,
  `src/modes/city/sky/cloud-lab-license.txt`
- Sounds: CC0 and public domain, listed in `public/sounds/LICENSES.md`

A build lists the licenses of the libraries inside it in `licenses.md`.
