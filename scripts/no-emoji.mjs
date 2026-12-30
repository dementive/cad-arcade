// Lists what is left of emojis in the source, by file. There should be none. `node scripts/no-emoji.mjs [folder]`
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{23E9}-\u{23FA}\u{231A}\u{231B}]|\u{FE0F}/u
const OK = /[✓✕✗✦★☆✔]/gu
let n = 0
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f)
    if (statSync(p).isDirectory()) {
      walk(p)
    } else if (/\.(tsx?|css|html)$/.test(f)) {
      const l = readFileSync(p, 'utf8')
        .split('\n')
        .map((s, i) => [i + 1, s.replace(OK, '')])
        .filter(([, s]) => EMOJI.test(s))
      if (l.length) {
        n += l.length
        console.log(
          `${p}: ${l.length} (${l
            .slice(0, 6)
            .map(([i]) => i)
            .join(' ')}${l.length > 6 ? ' …' : ''})`,
        )
      }
    }
  }
}
walk(process.argv[2] ?? 'src')
console.log(n ? `${n} lines` : 'none left')
