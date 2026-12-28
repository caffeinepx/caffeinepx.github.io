// Extracts a representative vibrant accent color from a song cover image
// and tunes its saturation & lightness for dark or light mode contrast.

export type AccentColor = {
  hex: string
  rgb: string // space-separated "r g b" for CSS rgb(var(--accent-rgb) / alpha)
}

type HSL = { h: number; s: number; l: number }

const hslCache = new Map<string, HSL>()

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))

function rgbToHsl(r: number, g: number, b: number): HSL {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const d = max - min
  const l = (max + min) / 2
  let h = 0
  let s = 0

  if (d > 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6
    else if (max === gn) h = ((bn - rn) / d + 2) / 6
    else h = ((rn - gn) / d + 4) / 6
  }
  return { h: h * 360, s, l }
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = ((h % 360) + 360) % 360 / 360
  if (s === 0) {
    const v = Math.round(l * 255)
    return [v, v, v]
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const hue = (t: number) => {
    let tn = t
    if (tn < 0) tn += 1
    if (tn > 1) tn -= 1
    if (tn < 1 / 6) return p + (q - p) * 6 * tn
    if (tn < 1 / 2) return q
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6
    return p
  }
  return [
    Math.round(hue(hn + 1 / 3) * 255),
    Math.round(hue(hn) * 255),
    Math.round(hue(hn - 1 / 3) * 255),
  ]
}

function toAccent(h: number, s: number, l: number, theme: 'dark' | 'light'): AccentColor {
  const isMono = s < 0.14
  const tunedS = isMono ? 0.18 : theme === 'dark' ? clamp(s, 0.58, 0.92) : clamp(s, 0.58, 0.88)
  const tunedL = isMono
    ? theme === 'dark'
      ? 0.72
      : 0.42
    : theme === 'dark'
      ? clamp(l, 0.62, 0.74)
      : clamp(l, 0.36, 0.48)

  const [r, g, b] = hslToRgb(h, tunedS, tunedL)
  const hex = `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`
  return { hex, rgb: `${r} ${g} ${b}` }
}

const FALLBACK_HSL: HSL = { h: 215, s: 0.08, l: 0.65 }

function sampleImageHsl(img: HTMLImageElement): HSL {
  const size = 32
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return FALLBACK_HSL

  ctx.drawImage(img, 0, 0, size, size)
  let data: Uint8ClampedArray
  try {
    data = ctx.getImageData(0, 0, size, size).data
  } catch {
    return FALLBACK_HSL
  }

  const bins = new Float64Array(36)
  const sumS = new Float64Array(36)
  const sumL = new Float64Array(36)
  const sumSin = new Float64Array(36)
  const sumCos = new Float64Array(36)

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3]
    if (a < 180) continue
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const v = Math.max(r, g, b) / 255
    if (v < 0.14) continue

    const { h, s, l } = rgbToHsl(r, g, b)
    if (l > 0.92 || s < 0.14) continue

    const bin = Math.floor(h / 10) % 36
    const w = Math.pow(s, 1.5) * (0.4 + 0.6 * (1 - Math.abs(l - 0.55) * 1.4))
    const rad = (h * Math.PI) / 180
    bins[bin] += w
    sumS[bin] += s * w
    sumL[bin] += l * w
    sumSin[bin] += Math.sin(rad) * w
    sumCos[bin] += Math.cos(rad) * w
  }

  let bestBin = -1
  let bestScore = 0
  for (let i = 0; i < 36; i++) {
    // Combine with immediate neighbors so hues split across bin edges still win.
    const prev = (i + 35) % 36
    const next = (i + 1) % 36
    const score = bins[i] + (bins[prev] + bins[next]) * 0.45
    if (score > bestScore) {
      bestScore = score
      bestBin = i
    }
  }

  if (bestBin < 0 || bins[bestBin] === 0) return FALLBACK_HSL

  const prev = (bestBin + 35) % 36
  const next = (bestBin + 1) % 36
  const totalW = bins[prev] + bins[bestBin] + bins[next]
  const avgS = (sumS[prev] + sumS[bestBin] + sumS[next]) / totalW
  const avgL = (sumL[prev] + sumL[bestBin] + sumL[next]) / totalW
  const avgH =
    ((Math.atan2(
      sumSin[prev] + sumSin[bestBin] + sumSin[next],
      sumCos[prev] + sumCos[bestBin] + sumCos[next],
    ) *
      180) /
      Math.PI +
      360) %
    360

  return { h: avgH, s: avgS, l: avgL }
}

export function getCachedAccentColor(imageUrl: string, theme: 'dark' | 'light'): AccentColor | null {
  const cached = hslCache.get(imageUrl)
  return cached ? toAccent(cached.h, cached.s, cached.l, theme) : null
}

export function extractAccentColor(imageUrl: string, theme: 'dark' | 'light'): Promise<AccentColor> {
  const cached = hslCache.get(imageUrl)
  if (cached) {
    return Promise.resolve(toAccent(cached.h, cached.s, cached.l, theme))
  }

  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      const hsl = sampleImageHsl(img)
      hslCache.set(imageUrl, hsl)
      resolve(toAccent(hsl.h, hsl.s, hsl.l, theme))
    }
    img.onerror = () => {
      resolve(toAccent(FALLBACK_HSL.h, FALLBACK_HSL.s, FALLBACK_HSL.l, theme))
    }
    img.src = imageUrl
  })
}
