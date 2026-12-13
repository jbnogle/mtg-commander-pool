import { CSSProperties } from 'react'

const HUES: Record<string, string> = {
  W: '#e8d577', U: '#3f8fd9', B: '#6f5a80', R: '#e2603f', G: '#46a35c',
}
const COLORLESS = '#9a9a9a'
const tint = (hue: string) => `color-mix(in srgb, ${hue} 32%, var(--panel))`

/** Row background for a card's color identity, split evenly when it has more than one. */
export function colorStyle(colors?: string[]): CSSProperties | undefined {
  if (!colors) return undefined // card data not loaded yet
  const hues = Object.keys(HUES).filter(c => colors.includes(c)).map(c => HUES[c])
  if (!hues.length) hues.push(COLORLESS)
  if (hues.length === 1) return { background: tint(hues[0]) }
  const step = 100 / hues.length
  const stops = hues.map((h, i) => `${tint(h)} ${i * step}% ${(i + 1) * step}%`)
  return { background: `linear-gradient(90deg, ${stops.join(', ')})` }
}
