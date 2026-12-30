// ==UserScript==
// @name         CAD Arcade for Toolpath Quoting
// @namespace    https://github.com/dementive/cad-arcade
// @version      1.0.1
// @description  A Play button on every part in Toolpath Quoting. Opens CAD Arcade on that part, right over the page.
// @author       dementive
// @license      MIT
// @homepageURL  https://github.com/dementive/cad-arcade
// @icon         https://dementive.github.io/cad-arcade/icon.svg
// @updateURL    https://dementive.github.io/cad-arcade/cad-arcade.user.js
// @downloadURL  https://dementive.github.io/cad-arcade/cad-arcade.user.js
// @match        https://quoting.toolpath.com/*
// @match        http://localhost/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

// Quoting's page already loads the part's mesh, features and plan. This script notes which part is on screen, and when
// you press Play it reads those same answers from Quoting and hands them to the arcade in a frame over the page. It
// starts no upload and no analysis, reads no key or password, and sends nothing anywhere but to that frame.
;(() => {
  'use strict'
  const ARCADE = 'https://dementive.github.io/cad-arcade/'
  const FROM = new URL(ARCADE).origin
  /** A mesh link lasts fifteen minutes. */
  const FRESH = 10 * 60_000

  const ask = window.fetch.bind(window)
  /** `<part>/<kind>` to what Quoting answered, and when. */
  const answers = new Map()
  const names = new Map()
  const materials = new Map()
  /** The page's address to the part shown there. */
  const shown = new Map()
  let game = null

  /** One address for every tab of an assembly. */
  const here = () => {
    const [, page] = location.pathname.match(/^(\/quotes\/[^/]+\/(?:assemblies|parts)\/[^/]+)/) ?? []
    return page && page + (new URLSearchParams(location.search).get('part') ?? '')
  }

  // Quoting's own requests, seen as they are answered. They go out and come back unchanged.
  window.fetch = (...request) => {
    const answer = ask(...request)
    try {
      const url = new URL(request[0]?.url ?? request[0], location.href)
      const [, id, kind] = url.pathname.match(/^\/api\/parts\/([\w-]+)\/(mesh|report|feature-sheets|estimate)$/) ?? []
      const page = here()
      if (url.origin === location.origin && (id || /^\/api\/quotes\/[\w-]+$/.test(url.pathname)))
        {answer
          .then(async (response) => {
            if (!response.ok) {return}
            const body = await response.clone().json()
            if (!id)
              {return body.parts?.forEach((part) => {
                names.set(part.id, part.name)
                materials.set(part.id, part.material)
              })}
            answers.set(`${id}/${kind}`, { body, at: Date.now() })
            if (page && (kind === 'mesh' || kind === 'report')) {shown.set(page, id)}
            if (game?.id === id) {game.look()}
          })
          .catch(() => {})}
    } catch {
      // Not a page we can read: nothing to remember.
    }
    return answer
  }

  /** Quoting's answer about a part: the one it gave its own page, or a new one. Null while it has none. */
  const read = async (id, kind) => {
    const kept = answers.get(`${id}/${kind}`)
    if (kept && Date.now() - kept.at < FRESH) {return kept.body}
    const response = await ask(`/api/parts/${id}/${kind}`).catch(() => null)
    if (!response?.ok) {return null}
    const body = await response.json()
    answers.set(`${id}/${kind}`, { body, at: Date.now() })
    return body
  }

  /** The part as far as Toolpath has come with it: 1 its shape, 2 with its features, 3 with its plan. */
  const gather = async (id, above) => {
    const report = await read(id, 'report')
    // The plan as Quoting prices it: its setups, operations, cutters and stock. The prices stay here.
    const { setups, tools, stock } = (report && (await read(id, 'estimate'))?.baseline) || {}
    const plan = setups && { setups, tools, stock, material: materials.get(id) }
    const stage = report ? (plan ? 3 : 2) : 1
    if (stage <= above) {return null}
    const link = (report ?? (await read(id, 'mesh')))?.meshGlbUrl
    if (!link) {return null}
    const [mesh, sheets] = await Promise.all([
      ask(link).then((r) => (r.ok ? r.arrayBuffer() : null)),
      report && read(id, 'feature-sheets'),
    ])
    if (!mesh) {return null}
    const part = { id, name: names.get(id) ?? 'Your part', mesh, report, sheets: sheets?.sheets ?? null, plan: plan ?? null }
    return { stage, part }
  }

  const STYLE = `
    :host { all: initial; }
    button { font: 600 14px/1 system-ui, sans-serif; color: #fff; cursor: pointer; border: 0; }
    .play { position: fixed; right: 24px; bottom: 11px; z-index: 30; display: flex; align-items: center; height: 36px; padding: 0 9px;
      border-radius: 18px; background: #1e293b; box-shadow: 0 2px 10px #0004; opacity: 0.55; transition: opacity 0.15s; }
    .play:hover, .play:focus-visible { opacity: 1; }
    .play[hidden] { display: none; }
    .play span { max-width: 0; overflow: hidden; white-space: nowrap; transition: max-width 0.2s, padding 0.2s; }
    .play:hover span, .play:focus-visible span { max-width: 80px; padding: 0 5px 0 7px; }
    dialog { position: fixed; inset: 0; width: 100vw; height: 100vh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0;
      overflow: hidden; background: #0b1020; }
    dialog::backdrop { background: #0b1020; }
    iframe { display: block; width: 100%; height: 100%; border: 0; }
    .close { position: absolute; top: 12px; right: 12px; height: 44px; padding: 0 18px; border-radius: 22px; background: #364272; }
  `
  const PAD = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
    stroke-linejoin="round" aria-hidden="true"><path d="M6 11h4M8 9v4M15 12h.01M18 10h.01"/><path d="M17.3 5H6.7a4 4 0 0 0-4 3.6L2 16a3
    3 0 0 0 5.2 2.1L9 16h6l1.8 2.1A3 3 0 0 0 22 16l-.7-7.4a4 4 0 0 0-4-3.6z"/></svg>`

  const start = () => {
    const host = document.createElement('cad-arcade')
    const root = host.attachShadow({ mode: 'closed' })
    // oxlint-disable-next-line unicorn-js/no-unsafe-dom-html -- fixed markup built from constants, nothing from the page
    root.innerHTML = `<style>${STYLE}</style><button class="play" title="Play on this part" aria-label="Play on this part" hidden>${PAD}<span>Play</span></button>`
    const button = root.querySelector('.play')
    document.body.append(host)

    const open = (id) => {
      const dialog = document.createElement('dialog')
      const frame = document.createElement('iframe')
      frame.src = ARCADE
      frame.title = 'CAD Arcade'
      frame.allow = 'autoplay; fullscreen; gamepad'
      // Until the arcade is there with a way back of its own.
      const close = document.createElement('button')
      close.className = 'close'
      close.textContent = 'Close'
      dialog.append(frame, close)
      root.append(dialog)

      let stage = 0
      let ready = false
      let looking = false
      let missed = false
      let again = 0
      let wait = 15_000
      const look = async () => {
        if (looking) {missed = true}
        if (!ready || looking || stage === 3) {return}
        looking = true
        missed = false
        clearTimeout(again)
        try {
          const found = await gather(id, stage)
          if (found && game === mine) {
            stage = found.stage
            frame.contentWindow.postMessage({ cadArcade: 'part', part: found.part }, FROM, [found.part.mesh])
          }
        } catch {
          // A part that cannot be read now is tried again below.
        }
        looking = false
        // Quoting's own page hears first when Toolpath is done. This is for what it does not read by itself.
        if (game === mine && stage < 3) {again = setTimeout(look, missed ? 0 : (wait = Math.min(60_000, wait * 1.2)))}
      }
      const hear = ({ source, origin, data }) => {
        if (source !== frame.contentWindow || origin !== FROM) {return}
        if (data?.cadArcade === 'close') {end()}
        if (data?.cadArcade === 'ready') {
          ready = true
          stage = 0
          close.remove()
          frame.focus()
          void look()
        }
      }
      const end = () => {
        clearTimeout(again)
        window.removeEventListener('message', hear)
        game = null
        dialog.remove()
        button.focus()
        button.blur()
      }
      const mine = (game = { id, look })
      window.addEventListener('message', hear)
      close.onclick = end
      dialog.oncancel = end
      dialog.showModal()
    }

    button.onclick = () => shown.has(here()) && !game && open(shown.get(here()))
    // Quoting changes pages without loading one, so look where we are now and then.
    setInterval(() => {
      button.hidden = !shown.has(here())
    }, 500)
  }
  if (document.body) {start()}
  else {document.addEventListener('DOMContentLoaded', start)}
})()
