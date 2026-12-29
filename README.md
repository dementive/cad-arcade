# CAD Arcade

**Seven games, played on machined parts.** Open a CAD file and it becomes the level: a race track, a skate park, a
battlefield, or a city with people living in its pockets.

<img src="docs/readme/city.webp" width="100%" alt="From the whole part down into a street of Tiny City, as evening falls">

That is one aluminum housing, from the outside down to street level (the housing itself is not in this repo). Nothing in
it was placed by hand. The city was built from the part's own holes, pockets and edges, and a different part gives a
different city.

## Play

**[Play it in your browser](https://dementive.github.io/cad-arcade/)**, with nothing to install. Or run it yourself, which
needs Node 22.12 or newer and pnpm:

    pnpm install
    pnpm dev        # http://127.0.0.1:5330

<img src="docs/readme/arcade.webp" width="100%" alt="The start page: parts on the left, seven games below">

Pick a part, pick a game. Lego and Simple Cube are built in, each with a saved Toolpath API result, so they play with no
setup and no key. You can also drop in a STEP, IGES, BREP, STL or GLB file, or list a folder of your own files (below).
Files are read in the page. Nothing is uploaded unless you press "Analyze with Toolpath".

## Play while Toolpath works on your part

With a small script, every part in [Toolpath Quoting](https://quoting.toolpath.com) gets a Play button in the bottom right
corner. It opens the arcade on that part, right over the page.

1. Install [Violentmonkey](https://violentmonkey.github.io) in Firefox.
2. Open [cad-arcade.user.js](https://dementive.github.io/cad-arcade/cad-arcade.user.js) and confirm.

While the part is still being analyzed you play on its shape. When the analysis or the plan is done, the game says so, and
the next level has the part's real features, tools and operations. The script reads only what Quoting already has: it
uploads nothing, starts no analysis, and the part stays in your browser. It also runs on `localhost`, for a Quoting app of
your own. For any other address, add it to the script's matches in Violentmonkey.

## Your own parts, with real results

A part without a Toolpath API result still plays: the games guess its holes and pockets from the shape. With a result
they know what each surface is. To get results for your own STEP files:

1. Create an API key at https://portal.toolpath.com/keys.
2. `cp .env.example .env.local` and put the key in `TOOLPATH_API_KEY`. Put the folder of your CAD files in `PARTS_DIR`,
   or leave it empty to use `parts/` in this folder (git-ignored; an empty one is fine).
3. `pnpm dev`. A STEP file with no result now has an "Analyze with Toolpath" button by its name, for files from the
   folder and for dropped ones.

The button uploads that one file to the Toolpath API, waits for the analysis and a machining plan (the part still plays
if the plan fails), and saves the result in `.toolpath/<hash of the file>/` (git-ignored). The same file again opens from
there with no new request. Each analysis counts against your allowance. Without a key there is no button, and a static
build (`pnpm build`) has none of this.

The key stays in the dev server (`server/toolpath.ts`): the page never sees it, and the server answers only this page on
this machine. API docs: https://developers.toolpath.com

## Tiny City

Somebody lives on your part. People go to work, buses run, trains cross on viaducts, weather rolls in and the lights
come on at night. Click anyone to follow them through their day.

### Every part is its own place

| Lego brick                                                             | Plain cube                                                       | Toolpath icon                                                               |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------- |
| <img src="docs/readme/city-lego.webp" alt="Tiny City on a Lego brick"> | <img src="docs/readme/city-cube.webp" alt="Tiny City on a cube"> | <img src="docs/readme/city-icon.webp" alt="Tiny City on the Toolpath icon"> |
| The studs hold lakes                                                   | Six flat faces, five climates                                    | The groove is a canal                                                       |

The Lego brick and the cube are built in. The icon is a file you would bring yourself.

### Something is always going on

|                                                                                     |                                                                                                  |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| <img src="docs/readme/city-parade.webp" alt="Balloon parade"><br>The balloon parade | <img src="docs/readme/city-jellies.webp" alt="Sky jellyfish"><br>Jellyfish over the rim at night |
| <img src="docs/readme/city-concert.webp" alt="Concert"><br>A concert on the lawn    | <img src="docs/readme/city-whale.webp" alt="Sky whale"><br>The sky whale and her calf            |

There are 13 events in all. They start by themselves, or you start one from the Events menu.

### Play in it

| Build                                                  | Fly                                                           |
| ------------------------------------------------------ | ------------------------------------------------------------- |
| <img src="docs/readme/build.webp" alt="Build">         | <img src="docs/readme/fly.webp" alt="Fly">                    |
| Put up your own town. What stands next to what scores. | A paper plane that improves with every throw, or air pirates. |

There is also **Drive**: 14 vehicles, from a bicycle to the Rim Express, with parcels, laps, and Inspection behind you.

## The other six

### Part Kart

<img src="docs/readme/kart.webp" width="640" alt="Part Kart">

Race around, over and under the part, up its walls and through the air, with pickups and rivals.

**Your part decides:** where the road goes. Signs name the operation that cut each stretch.

### Skate the Part

<img src="docs/readme/skate.webp" width="640" alt="Skate the Part">

Grinds, wall rides and long combos on a part the size of a skate park.

**Your part decides:** fillets are ramps and edges are rails.

### Interference Fit

<img src="docs/readme/fit.webp" width="640" alt="Interference Fit">

Take over the part one face at a time, in real time, with pause.

**Your part decides:** every face is territory. Bosses, bores and pockets are worth holding.

### Shop Wars

<img src="docs/readme/wars.webp" width="640" alt="Shop Wars">

Two shops, one part, no refunds. Earn, build an army, push the other shop off.

**Your part decides:** the ground the armies fight over.

### Bar Stock

<img src="docs/readme/stock.webp" width="640" alt="Bar Stock">

Dig down into solid metal, sell what you find, and get home before the fuel is out.

**Your part decides:** what is buried. You dig past its real holes and pockets.

### Last Line

<img src="docs/readme/line.webp" width="640" alt="Last Line">

Aliens want your part. Place weapons wherever you like and hold for 30 waves.

**Your part decides:** the roads they come along follow its shape.

## Why the levels fit the part

A STEP file only says where the surfaces are. The Toolpath API says what they are (a hole, a pocket, a fillet), how big
they are, and how a shop would cut them. The games turn that into places, names and stories. Parts without saved API
results still work: the games then find holes, pockets and edges from the geometry.

<details>
<summary><b>What each game takes from the API</b></summary>

A STEP file only says where the surfaces are. The Toolpath API says what they are and how a shop would cut them, and
the games are built on that. The parts that come with the repo carry saved results, so playing needs no key.

| From the API                               | What it says                                                                                       | What the games do with it                                                                                                   |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Features (`GET /v1/parts/{id}`)            | Which faces are a hole, pocket, boss, fillet, chamfer or undercut, and from which side each is cut | Decides what is what. In Interference Fit, bosses, bores and pockets become regions to hold, with names like "the Ø12 bore" |
| Datasheets (`GET /v1/parts/{id}/features`) | Real diameters, depths, radii, angles, tightest gaps, how far a tool must reach, sharp corners     | Signs, names and goals with true numbers, and the tight spots worth squeezing through                                       |
| Plan (`POST /v1/parts/{id}/plans`)         | Setups, operations in order, cutters, speeds and feeds, the billet                                 | A story for the part: what was cut first, with what, and how much became chips                                              |

What that adds, game by game:

- **Tiny City:** holes, pockets and fillets get their real kind and size, and that steers what is built there. The
  tightest gap becomes Pinch Alley. Chamfers grow allotments, fillets grow gardens, and faces only a ball nose can
  finish are the artists' quarter. The plan is the town's history: plaques say which operation founded a district, the
  museum shows the tools, and Founders' Walk has a stone for every operation.
- **Part Kart:** the start lights count down while the billet is milled away to the part. Signs along the road name the
  operation that cut that stretch, and the plan's cutters stand on the bench at the part's scale.
- **Skate the Part:** the plan becomes a list of stops to skate in order, and gaps are named after the feature they
  cross.
- **Bar Stock:** the holes and pockets you dig past carry their real names and sizes.
- **Shop Wars**, like the others, uses it for its jokes: a line about the part is only said if it is true of that part.
- **Last Line** does not use it yet; its roads come from the shape alone.

Lego, for example, has 79 faces. The API lists 64 features on them and plans 19 operations in 2 setups, from a
15.88 mm end mill down to a 0.79 mm one.

Every other part still works: the games then find holes, pockets and edges from the geometry themselves. That is a good
guess, but without exact feature types, a plan or tools. The built-in Lego and Simple Cube have features, datasheets and a
plan.

A mode finds all of it in `part.shop` (`src/core/shop.ts`), which is undefined for a part without a saved result.

</details>

## For developers

Built with React, three.js and the published `@toolpath/viewer`. Not a serious project.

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

They are animated WebP: smaller than GIF, in full color.

    PORT=5330 node scripts/readme-city.mjs city,parade
    PORT=5330 node scripts/readme-media.mjs kart,skate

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
