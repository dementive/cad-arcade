// Rides the feel lab with scripted thumbs and prints what came out, in metres, seconds and degrees. No browser.
//   node scripts/skate-check.mjs                      the default tune
//   node scripts/skate-check.mjs Old                  a preset, or a .json file copied out of the tuning panel
//   ... --save scripts/skate-baseline.json            keep the result
//   ... --against scripts/skate-baseline.json         show it beside another result
//   ... --targets <file>                              only compare with the numbers of the original
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { modeCode } from './lib/node.mjs'

const args = process.argv.slice(2)
const option = (name) => {
  const i = args.indexOf(name)
  return i < 0 ? null : args.splice(i, 2)[1]
}
const save = option('--save')
const against = option('--against')
const targets = option('--targets')
const { load, close } = await modeCode('skate')
const { PRESETS, DEFAULT_PRESET, compile, readTune } = await load('tune.ts')
const { buildLab } = await load('lab.ts')
const { measure, measureTargets, sameEveryTime } = await load('check.ts')

const name = args[0] ?? DEFAULT_PRESET
const file = existsSync(name) && JSON.parse(readFileSync(name, 'utf8'))
const tune = file ? readTune(file.tune ?? file) : PRESETS[name]
if (!tune) {
  throw new Error(`No preset or file called ${name}. Presets: ${Object.keys(PRESETS).join(', ')}`)
}
const k = compile(tune)
const park = await buildLab()
if (targets) {
  compare(JSON.parse(readFileSync(targets, 'utf8')).targets)
  await close()
  process.exit()
}
const rows = measure(park, k)

// Any file with numbers under the same ids will do: ours, or a flat or nested list of targets.
const other = {}
const collect = (x, path) => {
  if (Array.isArray(x)) {
    for (const y of x) {
      y?.id ? collect(y.value ?? y.target ?? y, y.id) : collect(y, path)
    }
  } else if (x && typeof x === 'object') {
    for (const [key, y] of Object.entries(x)) {
      collect(y, path ? `${path}.${key}` : key)
    }
  } else {
    other[path] = x
  }
}
if (against) {
  const data = JSON.parse(readFileSync(against, 'utf8'))
  collect(data.rows ?? data, '')
}

/** Every target, and where we are: inside the original's span for weak to strong skaters, or why not. */
function compare(list) {
  const why = {
    'spin.flat_full_ollie.shoulder': 'follows from the ollie',
    'landing.tilt_limit': 'the board always levels itself, so tilt cannot bail you',
    'landing.combo_speed_bonus': 'at most half of it: less runaway speed',
    'landing.speed_kept': 'a sketchy landing (past 32 degrees) costs 15 % more on purpose',
    'grind.balance_time_no_input': '',
  }
  const vert = 'a pop at the lip adds 70 %, and less the higher you already go: shorter airs on purpose'
  const at = (part) => list.find((t) => t.id === `quarter3m.${part}.entry_speed`).low
  const got = measureTargets(park, k, { top: at('top'), three_quarter: at('three_quarter'), half: at('half') })
  let good = 0
  let all = 0
  console.log(
    `\n${name}, beside the original\n\n     ${'what'.padEnd(52)}${'ours'.padStart(8)}   ${'weak, middle, strong skater'.padEnd(32)}`,
  )
  for (const t of list) {
    const wants =
      'all' in t || 'low' in t
        ? [[t.id, [t.low ?? t.all, t.mid, t.high ?? t.all].filter((x) => x !== undefined && x !== null)]]
        : Object.keys(t)
            .filter((key) => /^(at_|normal|with_down|per_|max)/.test(key))
            .map((key) => [`${t.id}.${key}`, [t[key]]])
    for (const [id, span] of wants) {
      const value = got[id]
      const spare = parseFloat(t.tolerance)
      const lo = Math.min(...span)
      const hi = Math.max(...span)
      const give = (x) => (/%/.test(t.tolerance) ? (Math.abs(x) * spare) / 100 : spare)
      const ok = value !== undefined && value >= lo - give(lo) - 1e-6 && value <= hi + give(hi) + 1e-6
      all++
      if (ok) {
        good++
      }
      const reason = ok ? '' : (why[t.id] ?? (/ollie\./.test(t.id) && t.id.startsWith('quarter') ? vert : ''))
      console.log(
        ` ${ok ? '✓' : '✗'}   ${id.padEnd(52)}${(value === undefined ? '-' : value.toFixed(2)).padStart(8)}   ${`${span.join(', ')} ${t.unit} (± ${t.tolerance})`.padEnd(44)} ${reason}`,
      )
    }
  }
  console.log(`\n${good} of ${all}`)
}

const wide = Math.max(...rows.map((r) => r.what.length))
console.log(`\n${name}${against ? `, beside ${against}` : ''}\n`)
for (const r of rows) {
  console.log(
    `${r.what.padEnd(wide)}  ${String(r.value).padStart(12)} ${r.unit.padEnd(4)}${against ? ` ${String(other[r.id] ?? '').padStart(12)}` : ''}   ${r.id}`,
  )
}
console.log('\nThe same every time?')
for (const [what, same] of Object.entries(sameEveryTime(park, k))) {
  console.log(` ${same ? '✓' : '✗'} ${what}`)
}
if (save) {
  writeFileSync(save, `${JSON.stringify({ name, rows }, null, 1)}\n`)
  console.log(`\nSaved ${save}`)
}
await close()
