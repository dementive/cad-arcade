# CAD Arcade

Seven browser games that use a CAD part as the level.

**[Play in your browser](https://dementive.github.io/cad-arcade/)**. Two parts are built in, and you can open your own CAD files.

<picture>
  <source srcset="docs/readme/city.avif" type="image/avif">
  <img src="docs/readme/city.webp" width="100%" alt="Flying down into Tiny City on a Lego brick as evening falls">
</picture>

Tiny City on the built-in Lego brick.

## Games

The clips use the built-in Lego brick unless noted.

### Part Kart

<picture>
  <source srcset="docs/readme/kart.avif" type="image/avif">
  <img src="docs/readme/kart.webp" width="100%" alt="Karts racing up the wall and around the underside of the brick">
</picture>

Kart racing against seven opponents, with items. The track runs over the top, walls and underside of the part.

### Skate the Part

<picture>
  <source srcset="docs/readme/skate.avif" type="image/avif">
  <img src="docs/readme/skate.webp" width="100%" alt="A skater doing tricks inside the brick">
</picture>

Skateboarding with flips, grabs, grinds and combos. Fillets are ramps and edges are rails.

### Tiny City

A city simulation built on the part, with residents, traffic, trains, weather and a day/night cycle. Click a resident to
follow them. Events start on their own or from the Events menu:

| Jellyfish                                                                                                                                                            | Concert                                                                                                                                                                     | Sky whales                                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| <picture><source srcset="docs/readme/city-jellies.avif" type="image/avif"><img src="docs/readme/city-jellies.webp" alt="Glowing jellyfish over the lakes"></picture> | <picture><source srcset="docs/readme/city-concert.avif" type="image/avif"><img src="docs/readme/city-concert.webp" alt="A concert with a crowd and stage lights"></picture> | <picture><source srcset="docs/readme/city-whale.avif" type="image/avif"><img src="docs/readme/city-whale.webp" alt="A whale swimming past the brick"></picture> |

It also has three modes you can play (Build and Drive are shown on the built-in cube):

| Build                                                                                                                                               | Fly                                                                                                                                                    | Drive                                                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| <picture><source srcset="docs/readme/build.avif" type="image/avif"><img src="docs/readme/build.webp" alt="Houses being placed on a lawn"></picture> | <picture><source srcset="docs/readme/fly.avif" type="image/avif"><img src="docs/readme/fly.webp" alt="A plane chasing targets over the rim"></picture> | <picture><source srcset="docs/readme/drive.avif" type="image/avif"><img src="docs/readme/drive.webp" alt="A car delivering a parcel"></picture> |
| Place buildings. Neighboring buildings affect the score.                                                                                            | Paper plane distance flights with upgrades, or air combat.                                                                                             | 14 vehicles, with deliveries and lap races.                                                                                                     |

Tiny City on the cube:

<img src="docs/readme/city-cube.webp" width="100%" alt="Tiny City on a cube, with snow, forest, meadow and desert on its top face">

### Interference Fit

<picture>
  <source srcset="docs/readme/fit.avif" type="image/avif">
  <img src="docs/readme/fit.webp" width="100%" alt="Colored territories spreading over the faces of the brick">
</picture>

Real-time territory control. Each player expands across the faces of the part, and holding a whole feature gives a bonus.

### Shop Wars

<picture>
  <source srcset="docs/readme/wars.avif" type="image/avif">
  <img src="docs/readme/wars.webp" width="100%" alt="Two crowds of machinists fighting on a bridge over the brick">
</picture>

Two bases on one lane. Earn money, hire units, upgrade through five ages and destroy the other base.

### Bar Stock

<picture>
  <source srcset="docs/readme/stock.avif" type="image/avif">
  <img src="docs/readme/stock.webp" width="100%" alt="A small digging machine drilling down through brass and steel to the buried brick">
</picture>

Digging game. The part is buried in a block of metal. Dig down, sell what you find, buy upgrades and return before you run out
of fuel.

### Last Line

<picture>
  <source srcset="docs/readme/line.avif" type="image/avif">
  <img src="docs/readme/line.webp" width="100%" alt="Aliens walking a road over the brick while weapons fire at them">
</picture>

Tower defense with 30 waves. The enemy path follows the shape of the part.

## Use your own part

<img src="docs/readme/arcade.webp" width="100%" alt="The start page: the parts on the left, the seven games below">

Open or drop a STEP, IGES, BREP, STL or GLB file. It is read in the browser and not uploaded.

The games detect holes, pockets and edges from the geometry. With an analysis from [Toolpath](https://toolpath.com) they
also use:

| Toolpath data                                    | Used for                                          |
| ------------------------------------------------ | ------------------------------------------------- |
| Feature types: holes, bosses, pockets, fillets   | Level layout and territories                      |
| Dimensions: diameters, depths, radii, gaps       | Signs, goals and names                            |
| Machining plan: setups, operations, tools, stock | Operation names, and the stock shown in Part Kart |

The built-in parts include this data. For your own parts, use one of the two options below.

### From Toolpath Quoting

A userscript adds a Play button to parts in [Toolpath Quoting](https://quoting.toolpath.com).

1. Install [Violentmonkey](https://violentmonkey.github.io) in Firefox.
2. Open [cad-arcade.user.js](https://dementive.github.io/cad-arcade/cad-arcade.user.js) and click Install.
3. Open a part in Quoting and press the gamepad button in the bottom right corner.

If the analysis is still running, the game starts with the geometry only and tells you when the results are ready. The script
only reads data that Quoting already has. It does not upload anything or start an analysis.

### With a Toolpath API key

This runs the arcade locally. It needs Node 22.12 or newer and pnpm.

1. Create a key at https://portal.toolpath.com/keys.
2. Set up and start:

       pnpm install
       cp .env.example .env.local    # put the key in TOOLPATH_API_KEY
       pnpm dev                      # http://127.0.0.1:5330

3. Drop in a STEP file and press "Analyze with Toolpath" next to its name.

This uploads the file to the Toolpath API and counts against your allowance. Results are saved in `.toolpath/` and reused.
The key stays in the local server and is not sent to the page. Set `PARTS_DIR` in `.env.local` to list a folder of parts.
API docs: https://developers.toolpath.com

## Development

Built with React, three.js and `@toolpath/viewer`. Run `pnpm install` and `pnpm dev`. No API key is needed.

<details>
<summary><b>Add a game</b></summary>

A mode is `src/modes/<id>/index.tsx` with a default export taking `{ part }`, listed in `src/modes/index.ts`.
It fills the page (`position: absolute; inset: 0`). The app draws a Back button top left and a mute button top right.

| In `src/core`          | Contents                                                                                             |
| ---------------------- | ---------------------------------------------------------------------------------------------------- |
| `part.ts`              | `Part`: geometry, BVH, regions and features (`model`), bounds. Millimeters, Z up                     |
| `surface.ts`           | `closest`, `raycast`, and `SurfaceWalker`: sticks to the part, wraps over edges, climbs walls, jumps |
| `voxels.ts`            | `voxelize(part, cell)`: the solid as a grid. 1 mm takes about 50 ms                                  |
| `PartBody.tsx`         | The part as a lit mesh with CAD edges, for a mode with its own Canvas                                |
| `Particles.tsx`        | `useParticles` and `<Particles>`: sparks, splashes, dust                                             |
| `input.ts`, `sound.ts` | `useKeys`; `blip`, `noise`, `audio()`                                                                |
| `host.ts`              | Receives a part from the page that opened the arcade (`public/cad-arcade.user.js`)                   |
| `Demo.tsx`             | Minimal example mode                                                                                 |

Set `window.__arcade` to JSON each frame and `scripts/shot.mjs` prints it with each screenshot:

    PORT=5330 pnpm shot kart "wait:1500 shot down:KeyW wait:2000 shot"

</details>

<details>
<summary><b>Tiny City simulation</b></summary>

`src/modes/city/sim/` is the simulation: plain TypeScript with a 0.1 s step that also runs in Node. Residents and vehicles
only move on the lanes and walk links in `streets/streetmap.ts`. `world/world.ts` and `world/life.ts` do the drawing.

One in-game minute is one second, so a day takes 24 minutes. The 3x and 10x speeds run more steps, not larger ones.

    PORT=5330 node scripts/map-dump.mjs maps "lego,simple-cube" # export the street maps of the built-in parts
    node scripts/life-check.mjs --days=3 --table maps/*.json      # check the rules over three days
    node scripts/life-check.mjs --break=following                 # break one rule to test the check
    PORT=5330 node scripts/watch.mjs shots lego j:8.3:street  # screenshots in sequence
    PORT=5330 node scripts/follow.mjs shots lego bus 6          # follow a resident who takes the bus

</details>

<details>
<summary><b>Build, Fly and Drive</b></summary>

Each is a folder in `src/modes/city/play/`, listed in `PLAYS`, and accesses the city through `play.ts`. Test scripts:

    PORT=5330 node scripts/build-play.mjs round Lego
    PORT=5330 node scripts/fly-play.mjs paper Lego

</details>

<details>
<summary><b>Part import</b></summary>

`core/import.ts` converts a file to a `Part`: solids are joined, the part is oriented and scaled to a 257 mm diagonal
(`part.scale` is play units per real millimeter), with one region per CAD face. Parts without a Toolpath result have no
`features`. Modes should handle simple, thin, multi-body and invalid geometry.

Open a part directly with `?mode=skate&part=lego` or `part=<path in your parts folder>`. `node scripts/parts.mjs` loads the
whole folder.

</details>

<details>
<summary><b>Record the README clips</b></summary>

Clips are animated AVIF with a WebP still as fallback. Requires `ffmpeg` with SVT-AV1, and `cwebp`.

    PORT=5330 node scripts/readme-media.mjs kart,skate
    PORT=5330 node scripts/readme-city.mjs city,concert

</details>

## License

MIT, see `LICENSE`. Third-party work:

- Interface icons: [Phosphor](https://phosphoricons.com), MIT, `src/core/icons/LICENSE-phosphor`
- Weather icons: [Meteocons](https://github.com/basmilius/meteocons) by Bas Milius, MIT, `public/weather/LICENSE`
- CAD files are read by [occt-import-js](https://github.com/kovacsv/occt-import-js), which contains Open CASCADE
  Technology, LGPL 2.1, `public/occt-import-js-license.txt`
- Clouds: parts follow [Cloud Lab](https://github.com/lovisdotio/cloud-lab) by Lovis Odin, MIT,
  `src/modes/city/sky/cloud-lab-license.txt`
- Sounds: CC0 and public domain, listed in `public/sounds/LICENSES.md`

Builds include library licenses in `licenses.md`.
