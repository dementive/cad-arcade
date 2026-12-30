/* What is kept, for each part by itself. */
export const load = <T extends object>(game: string, part: string, fresh: T): T => {
  try {
    const s = localStorage.getItem(`fly.${game}.${part}`)
    const saved: unknown = s ? JSON.parse(s) : null
    return typeof saved === 'object' && saved !== null ? { ...fresh, ...saved } : fresh
  } catch {
    return fresh
  }
}
export const store = (game: string, part: string, what: object) => {
  try {
    localStorage.setItem(`fly.${game}.${part}`, JSON.stringify(what))
  } catch {
    /* full: then not */
  }
}
