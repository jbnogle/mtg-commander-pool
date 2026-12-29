import { describe, expect, it } from 'vitest'
import { Info } from './scryfall'
import { DeckToken } from './tokens'
import { tokenSets } from './tokenSets'

const tok = (key: string, stats: string): DeckToken => ({ key, sources: [], info: { name: 'Spider', stats, typeLine: 'Token Creature — Spider' } as Info })
const pr = (set: string, price: number | null, special = false) => ({ set, setName: set.toUpperCase(), cn: '1', price, released: '', special, image: '', url: '' })

describe('tokenSets', () => {
  const a = tok('a', '1/3'), b = tok('b', '2/1')
  const prints = {
    a: { at: 0, list: [pr('mkm', 0.1), pr('ltr', 0.3), pr('ltr', 0.2), pr('psl', 0.05, true)] },
    b: { at: 0, list: [pr('ltr', 0.1), pr('xyz', 0.1)] },
  }
  it('lists each set once with the cheapest printing, sets sharing other needed tokens first', () => {
    const hits = tokenSets(a, [a, b], prints, false)
    expect(hits.map(h => h.set)).toEqual(['ltr', 'mkm'])
    expect(hits[0].print.price).toBe(0.2)
    expect(hits[0].others.map(o => o.key)).toEqual(['b'])
  })
  it('hides promos unless asked, and keeps them when nothing else exists', () => {
    expect(tokenSets(a, [a], prints, true).map(h => h.set)).toContain('psl')
    expect(tokenSets(b, [b], { b: { at: 0, list: [pr('psl', 1, true)] } }, false).map(h => h.set)).toEqual(['psl'])
  })
})
