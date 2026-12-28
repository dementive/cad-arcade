/** Pictures Phosphor does not have, drawn the same way: 256 square, the colored shape first (`class="t"`), then lines 16 wide. */
const line = (d: string) =>
  `<path d="${d}" style="fill:none;stroke:var(--line,#fff);stroke-width:16;stroke-linecap:round;stroke-linejoin:round"/>`
export const OWN = {
  skateboard: `<path d="M24 92c10 0 14 6 20 16s16 16 28 16h112c12 0 22-6 28-16s10-16 20-16v14c-4 24-22 42-48 42H72c-26 0-44-18-48-42Z" class="t"/><circle cx="84" cy="176" r="18" class="t"/><circle cx="172" cy="176" r="18" class="t"/>${line('M20 88c12 0 18 8 24 18s16 18 30 18h108c14 0 24-8 30-18s12-18 24-18M84 124v32M172 124v32M102 176a18 18 0 1 1-36 0a18 18 0 1 1 36 0M190 176a18 18 0 1 1-36 0a18 18 0 1 1 36 0')}`,
  explosion: `<path d="M128 24l22 44 46-20-12 48 48 20-42 30 24 44-50-4-8 46-32-34-34 34-6-48-50 4 26-42-40-30 48-18-12-50 46 22Z" class="t"/>${line('M128 24l22 44 46-20-12 48 48 20-42 30 24 44-50-4-8 46-32-34-34 34-6-48-50 4 26-42-40-30 48-18-12-50 46 22ZM128 108v34M128 168v1')}`,
  'race-car': `<path d="M20 152l16-28 60-8 20-28h44l12 28h44c12 0 20 8 20 20v28H20Z" class="t"/>${line('M52 172H20v-20l16-28 60-8 20-28h44l12 28h44c12 0 20 8 20 20v36h-14M108 172h40M196 116V80h40M124 116h24M104 172a26 26 0 1 1-52 0a26 26 0 1 1 52 0M210 172a26 26 0 1 1-52 0a26 26 0 1 1 52 0')}`,
  'drill-bit': `<path d="M92 24h72v44H92ZM100 68h56v116l-28 48-28-48Z" class="t"/>${line('M92 24h72v44H92ZM100 68v116l28 48 28-48V68M100 124l56-36M100 160l56-36M106 194l50-34')}`,
}
