import { describe, expect, it } from 'vitest'
import { Print, Prints } from './printings'
import { setsFor } from './screens/FindSets'

const p = (set: string, price: number, special = false) => ({ set, setName: set.toUpperCase(), cn: '1', price, released: '', special, image: '', url: '' }) as Print
const prints: Prints = {
  target: { at: 0, list: [p('aaa', 5), p('bbb', 2), p('ccc', 1, true)] },
  one: { at: 0, list: [p('bbb', 1)] },
  two: { at: 0, list: [p('bbb', 3), p('aaa', 9)] },
}

describe('where to find a card', () => {
  it('lists sets with the most other wishlist cards first', () => {
    const hits = setsFor('target', ['one', 'two'], prints, false)
    expect(hits.map(h => h.set)).toEqual(['bbb', 'aaa'])
    expect(hits[0].others.map(o => o.name)).toEqual(['one', 'two'])
    expect(hits[1].others.map(o => o.name)).toEqual(['two'])
  })
  it('adds promo sets only when asked', () => {
    expect(setsFor('target', [], prints, true).map(h => h.set)).toContain('ccc')
    expect(setsFor('target', [], prints, false).map(h => h.set)).not.toContain('ccc')
  })
})
