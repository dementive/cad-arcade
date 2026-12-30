import { TOUCH } from './phone'

/*
 * A phone closes a page that asks too much of it, without a word to the page. So it writes down what it is doing, and crosses that out when it is left the ordinary way.
 * What still stands there when the tab loads again is where it was closed.
 */
const KEY = 'arcade-doing'
export const doing = (what: string | null) => {
  if (!TOUCH) {
    return
  }
  try {
    if (what === null) {
      sessionStorage.removeItem(KEY)
    } else {
      sessionStorage.setItem(KEY, what)
    }
  } catch {
    // Private windows may keep nothing.
  }
}
const read = () => {
  try {
    return TOUCH ? sessionStorage.getItem(KEY) : null
  } catch {
    return null
  }
}
const was = read()
doing(null)
addEventListener('pagehide', () => doing(null))
const safari = /Version\/([\d.]+)/.exec(navigator.userAgent)?.[1]
/** What the last visit was doing when the phone closed it. */
export const closed =
  was === null
    ? null
    : `Your phone closed this page. It was at: ${was}${safari === undefined ? '' : ` (Safari ${safari})`}`
