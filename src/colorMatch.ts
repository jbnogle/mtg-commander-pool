export type ColorMode = 'any' | 'all' | 'exact' | 'within'

export const COLOR_MODES: [ColorMode, string, string][] = [
  ['any', 'Any of these', 'Has at least one of the colors'],
  ['all', 'All of these', 'Has every color picked, and may have more'],
  ['exact', 'Exactly these', 'Has exactly the colors picked, no more and no fewer'],
  ['within', 'At most these', 'Uses only the colors picked, though not all of them; colorless cards fit'],
]

/**
 * Does a card with these colors pass the picked colors? "C" means colorless.
 * With only C picked, every mode means colorless cards.
 */
export function colorMatches(colors: string[], picked: string[], mode: ColorMode) {
  const real = picked.filter(x => x !== 'C')
  const colorless = colors.length === 0
  if (!real.length) return picked.includes('C') ? colorless : true
  switch (mode) {
    case 'any': return colors.some(x => real.includes(x)) || (colorless && picked.includes('C'))
    case 'all': return real.every(x => colors.includes(x))
    case 'exact': return !colorless && colors.length === real.length && real.every(x => colors.includes(x))
    case 'within': return colors.every(x => real.includes(x))
  }
}
