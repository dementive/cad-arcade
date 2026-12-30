// Canvas text helpers: fitting a line of text into a box, and a list of paints for signs.
type Pen = CanvasRenderingContext2D
/** Writes a line as big as fits, over at most `rows` rows. */
export const fit = (g: Pen, text: string, x: number, y: number, w: number, h: number, font: string, rows = 1) => {
  const words = text.split(' ')
  g.font = font.replace('$', '100px')
  const wide = (t: string) => g.measureText(t).width
  let best = { size: 0, lines: [text] }
  for (let n = 1; n <= Math.min(rows, words.length); n++) {
    // The narrowest column that still takes only `n` rows.
    let lines: Array<string> = []
    for (let limit = Math.max(...words.map(wide)); ; limit *= 1.06) {
      lines = ['']
      for (const word of words) {
        const last = lines[lines.length - 1]
        const more = last ? `${last} ${word}` : word
        if (last && wide(more) > limit) {
          lines.push(word)
        } else {
          lines[lines.length - 1] = more
        }
      }
      if (lines.length <= n) {
        break
      }
    }
    const size = Math.min((h / lines.length) * 0.94, (100 * w) / Math.max(...lines.map(wide)))
    if (size > best.size * 1.08) {
      best = { size, lines }
    }
  }
  const { size, lines } = best
  g.font = font.replace('$', `${size}px`)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const step = Math.min(h / lines.length, size * 1.12)
  lines.forEach((t, i) => g.fillText(t, x + w / 2, y + h / 2 + (i - (lines.length - 1) / 2) * step + size * 0.04, w))
}
/** Background and letters, for anybody with something to sell. */
export const PAINTS = [
  ['#e4483c', '#fff'],
  ['#f4f1e6', '#1b2140'],
  ['#123a7a', '#ffe14d'],
  ['#0f7a5a', '#fff'],
  ['#15171f', '#7ff0ff'],
  ['#ffb11f', '#1b1420'],
  ['#5b2ea6', '#ffd9f2'],
  ['#e9edf2', '#c31f3a'],
  ['#1f6fe0', '#fff'],
  ['#2b3038', '#ffb02e'],
]
