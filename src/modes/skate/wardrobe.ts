// What you can be, wear and ride: characters, outfits, decks and wheels, each unlocked by finishing goals.

import { must } from '../../core/must'
import { CanvasTexture, SRGBColorSpace } from 'three'
import { CORAL, CREAM, INK, LIME, PINK, SUNNY, TEAL } from './look'

/** What you can be, wear and ride. `at` is how many goals it takes. */
export type Who = 'nut' | 'curl' | 'mill' | 'bearing' | 'drill' | 'banana'
export const WHO: Array<{ id: Who; name: string; at: number }> = [
  { id: 'nut', name: 'Burr', at: 0 },
  { id: 'curl', name: 'Swarf', at: 2 },
  { id: 'mill', name: 'Enda Mill', at: 5 },
  { id: 'bearing', name: 'Roland Race', at: 9 },
  { id: 'drill', name: 'Twist', at: 14 },
  { id: 'banana', name: 'Lunch', at: 20 },
]

export interface Outfit {
  id: string
  name: string
  at: number
  top: string
  trim: string
  pants: string
  shoes: string
  sole: string
  metal?: boolean
}
export const OUTFITS: Array<Outfit> = [
  {
    id: 'rag',
    name: 'Shop Rag',
    at: 0,
    top: '#f0501f',
    trim: '#b93410',
    pants: '#2c3a63',
    shoes: '#f6f2ea',
    sole: '#e0343a',
  },
  {
    id: 'apprentice',
    name: 'Apprentice',
    at: 1,
    top: '#f2e6cf',
    trim: TEAL,
    pants: '#3d3a4a',
    shoes: TEAL,
    sole: CREAM,
  },
  {
    id: 'night',
    name: 'Night Shift',
    at: 4,
    top: '#22202c',
    trim: LIME,
    pants: '#3a3d4b',
    shoes: '#15141b',
    sole: LIME,
  },
  {
    id: 'hivis',
    name: 'Hi-Vis',
    at: 8,
    top: '#d8ff1f',
    trim: '#e9edf2',
    pants: '#ff7a1a',
    shoes: '#23222b',
    sole: SUNNY,
  },
  {
    id: 'pink',
    name: 'Tool Crib Pink',
    at: 12,
    top: PINK,
    trim: '#ffffff',
    pants: '#f4efe6',
    shoes: PINK,
    sole: '#ffffff',
  },
  {
    id: 'gold',
    name: 'TiN Coated',
    at: 24,
    top: '#e8b23a',
    trim: '#fff1b8',
    pants: '#c98f1c',
    shoes: '#ffe08a',
    sole: '#8a5a10',
    metal: true,
  },
]
export const DECKS: Array<{ id: string; name: string; at: number }> = [
  { id: 'burr', name: 'Burr', at: 0 },
  { id: 'stripe', name: 'Seventies', at: 1 },
  { id: 'print', name: 'Blueprint', at: 3 },
  { id: 'hazard', name: 'Keep Clear', at: 6 },
  { id: 'scrap', name: 'Scrap Bin', at: 10 },
  { id: 'carbide', name: 'Solid Carbide', at: 18 },
]
export const WHEELS: Array<{ id: string; name: string; at: number; color: string; glow?: boolean }> = [
  { id: 'lime', name: 'Lime', at: 0, color: '#a6f01e' },
  { id: 'cream', name: 'Cream', at: 2, color: '#fff0d2' },
  { id: 'coral', name: 'Coral', at: 5, color: CORAL },
  { id: 'steel', name: 'Hardened', at: 11, color: '#c8d0da' },
  { id: 'glow', name: 'Hot Chips', at: 16, color: '#ff7a1a', glow: true },
]
export interface Kit {
  who: Who
  outfit: string
  deck: string
  wheels: string
}
export const DEFAULT_KIT: Kit = { who: 'nut', outfit: 'rag', deck: 'burr', wheels: 'lime' }

export const deckArt = (id: string) => {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 300
  const g = must(c.getContext('2d'))
  const word = (text: string, fill: string, line: string, size = 200) => {
    g.font = `900 ${size}px Impact, "Arial Black", sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    g.lineWidth = 34
    g.strokeStyle = line
    g.strokeText(text, 512, 158)
    g.fillStyle = fill
    g.fillText(text, 512, 158)
  }
  const fill = (color: string) => {
    g.fillStyle = color
    g.fillRect(0, 0, 1024, 300)
  }
  if (id === 'stripe') {
    fill(CREAM)
    ;[TEAL, SUNNY, CORAL].forEach((color, i) => {
      g.strokeStyle = color
      g.lineWidth = 34
      g.beginPath()
      g.moveTo(-20, 230 - i * 46)
      g.bezierCurveTo(340, 230 - i * 46, 460, 110 + (2 - i) * -10 - i * 20, 640, 120 - i * 46 + 40)
      g.lineTo(1050, 160 - i * 46)
      g.stroke()
    })
  } else if (id === 'print') {
    fill('#1f5c93')
    g.strokeStyle = '#ffffff30'
    for (let i = 0; i < 1024; i += 32) {
      g.strokeRect(i, -4, 32, 400)
    }
    for (let i = 0; i < 300; i += 32) {
      g.strokeRect(-4, i, 1100, 32)
    }
    g.strokeStyle = '#eaf4ff'
    g.lineWidth = 7
    g.beginPath()
    g.roundRect(120, 80, 780, 140, 70)
    g.moveTo(290, 150)
    g.arc(250, 150, 40, 0, 6.3)
    g.moveTo(810, 150)
    g.arc(770, 150, 40, 0, 6.3)
    g.stroke()
    g.fillStyle = '#eaf4ff'
    g.font = '700 44px "Courier New", monospace'
    g.fillText('200.0 ±0.001', 360, 165)
  } else if (id === 'hazard') {
    fill(SUNNY)
    g.fillStyle = INK
    for (let i = -4; i < 16; i++) {
      g.beginPath()
      g.moveTo(i * 90, 300)
      g.lineTo(i * 90 + 45, 300)
      g.lineTo(i * 90 + 195, 0)
      g.lineTo(i * 90 + 150, 0)
      g.fill()
    }
    word('KEEP CLEAR', '#fff', INK, 130)
  } else if (id === 'scrap') {
    fill('#6b3fa0')
    for (let i = 0; i < 90; i++) {
      g.strokeStyle = [PINK, SUNNY, LIME, TEAL, '#fff'][i % 5]!
      g.lineWidth = 9
      g.beginPath()
      const x = (i * 197) % 1024
      const y = (i * 131) % 300
      g.arc(x, y, 16 + (i % 4) * 7, i, i + 4.4)
      g.stroke()
    }
    word('SCRAP', '#fff', INK)
  } else if (id === 'carbide') {
    const t = g.createLinearGradient(0, 0, 1024, 300)
    ;['#3b3f4a', '#8d95a6', '#2b2e38', '#a6afc2', '#30343f'].forEach((color, i) => t.addColorStop(i / 4, color))
    g.fillStyle = t
    g.fillRect(0, 0, 1024, 300)
    word('WC-Co', '#ffd76a', '#17181f', 170)
  } else {
    fill(CORAL)
    g.fillStyle = SUNNY
    for (let i = -2; i < 12; i++) {
      g.beginPath()
      g.moveTo(i * 120, 300)
      g.lineTo(i * 120 + 52, 300)
      g.lineTo(i * 120 + 212, 0)
      g.lineTo(i * 120 + 160, 0)
      g.fill()
    }
    word('BURR', '#fff', INK, 210)
  }
  const texture = new CanvasTexture(c)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export type Mood = 'ok' | 'focus' | 'joy' | 'fear' | 'dizzy' | 'smug' | 'blink'
/** A face, drawn: eyes, brows and a mouth that mean it. */
export const drawFace = (g: CanvasRenderingContext2D, mood: Mood, screen: boolean) => {
  const { width: w, height: h } = g.canvas
  g.clearRect(0, 0, w, h)
  const ink = screen ? '#d6ff3f' : INK
  g.lineCap = g.lineJoin = 'round'
  g.strokeStyle = g.fillStyle = ink
  g.lineWidth = 11
  for (const s of [-1, 1]) {
    const x = w / 2 + s * w * 0.2
    const y = h * 0.42
    if (mood === 'blink' || mood === 'joy') {
      g.beginPath()
      if (mood === 'joy') {
        g.arc(x, y + 12, 24, Math.PI * 1.12, Math.PI * 1.88)
      } else {
        g.moveTo(x - 22, y + 4)
        g.lineTo(x + 22, y + 4)
      }
      g.stroke()
    } else if (mood === 'dizzy') {
      g.beginPath()
      g.moveTo(x - 20, y - 20)
      g.lineTo(x + 20, y + 20)
      g.moveTo(x + 20, y - 20)
      g.lineTo(x - 20, y + 20)
      g.stroke()
    } else {
      const tall = mood === 'fear' ? 38 : mood === 'focus' ? 20 : mood === 'smug' ? 18 : 31
      g.beginPath()
      g.ellipse(x, y, mood === 'fear' ? 27 : 22, tall, 0, 0, 6.3)
      if (screen) {
        g.fill()
      } else {
        g.fillStyle = '#fff'
        g.fill()
        g.lineWidth = 7
        g.stroke()
        g.lineWidth = 11
        g.fillStyle = ink
      }
      // Pupil
      g.fillStyle = screen ? '#0c1206' : ink
      g.beginPath()
      g.ellipse(
        x + (mood === 'smug' ? 7 : 3),
        y + 2,
        mood === 'fear' ? 6 : 10,
        mood === 'fear' ? 7 : Math.min(15, tall * 0.7),
        0,
        0,
        6.3,
      )
      g.fill()
      g.fillStyle = ink
    }
    // Brows
    if (mood === 'focus' || mood === 'fear' || mood === 'smug') {
      const inner = mood === 'focus' ? 12 : mood === 'fear' ? -14 : s < 0 ? 4 : -12
      const outer = mood === 'focus' ? -8 : mood === 'fear' ? 6 : s < 0 ? 2 : -14
      g.beginPath()
      g.moveTo(x - s * 24, y - 36 + inner)
      g.lineTo(x + s * 26, y - 36 + outer)
      g.stroke()
    }
  }
  const y = h * 0.76
  g.beginPath()
  if (mood === 'joy') {
    g.arc(w / 2, y - 14, 34, 0.12, Math.PI - 0.12)
    g.closePath()
    g.fill()
    g.fillStyle = PINK
    g.beginPath()
    g.ellipse(w / 2, y + 8, 15, 8, 0, 0, 6.3)
    g.fill()
  } else if (mood === 'fear') {
    g.ellipse(w / 2, y, 14, 18, 0, 0, 6.3)
    g.fill()
  } else if (mood === 'dizzy') {
    g.moveTo(w / 2 - 34, y)
    for (let i = 0; i <= 6; i++) {
      g.lineTo(w / 2 - 34 + i * 11.3, y + (i % 2 !== 0 ? 9 : -7))
    }
    g.stroke()
  } else if (mood === 'focus') {
    // Tongue out, concentrating.
    g.moveTo(w / 2 - 22, y)
    g.lineTo(w / 2 + 20, y - 4)
    g.stroke()
    g.fillStyle = PINK
    g.beginPath()
    g.ellipse(w / 2 + 14, y + 8, 9, 12, -0.3, 0, 6.3)
    g.fill()
  } else {
    g.moveTo(w / 2 - 24, y - 2)
    g.quadraticCurveTo(w / 2 + (mood === 'smug' ? 14 : 0), y + 18, w / 2 + 26, y - (mood === 'smug' ? 12 : 2))
    g.stroke()
  }
}
