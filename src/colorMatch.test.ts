import { describe, expect, it } from 'vitest'
import { ColorMode, colorMatches } from './colorMatch'

const cards: Record<string, string[]> = { sol: [], gw: ['G', 'W'], g: ['G'], w: ['W'], gwu: ['G', 'W', 'U'], u: ['U'] }
const pass = (picked: string[], mode: ColorMode) => Object.keys(cards).filter(n => colorMatches(cards[n], picked, mode))

describe('colorMatches', () => {
  it('any: at least one of the colors', () => expect(pass(['G', 'W'], 'any')).toEqual(['gw', 'g', 'w', 'gwu']))
  it('all: every color picked, maybe more', () => expect(pass(['G', 'W'], 'all')).toEqual(['gw', 'gwu']))
  it('exact: precisely those colors', () => expect(pass(['G', 'W'], 'exact')).toEqual(['gw']))
  it('within: only those colors, colorless included', () => expect(pass(['G', 'W'], 'within')).toEqual(['sol', 'gw', 'g', 'w']))
  it('colorless alone means colorless cards in every mode', () => {
    for (const m of ['any', 'all', 'exact', 'within'] as ColorMode[]) expect(pass(['C'], m)).toEqual(['sol'])
  })
  it('any with colorless picked too also lets colorless cards in', () => expect(pass(['G', 'C'], 'any')).toEqual(['sol', 'gw', 'g', 'gwu']))
})
