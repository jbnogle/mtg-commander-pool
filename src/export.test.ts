import { describe, expect, it } from 'vitest'
import { deckEntries, extras, fillCheapest, fillRandom, format } from './export'
import { parseExport } from './importer'
import { Owned, State } from './model'
import { Info } from './scryfall'

const info = (typeLine: string, price = 1, manaCost = '{G}') => ({ typeLine, price, manaCost, colors: ['G'] } as Info)
const infoOf = (c: Owned) => (c.name === 'Forest' ? info('Basic Land — Forest', 0, '') : info('Instant', c.name === 'Pricey' ? 50 : 1))
const s: State = {
  basicsOwned: true, owned: { boss: 1, spare: 1 }, collection: { spare: { name: 'Spare' } },
  decks: [{ id: 'd', name: 'D', commander: 'Boss', cards: [
    { name: 'Boss', qty: 1, inDeck: 1, category: 'Commander', set: 'abc', cn: '7' },
    { name: 'Forest', qty: 30, inDeck: 30, category: 'Land' },
    { name: 'Cheap', qty: 1, inDeck: 0, category: 'Draw' },
    { name: 'Pricey', qty: 1, inDeck: 0, category: 'Draw' },
    { name: 'Banned', qty: 1, inDeck: 0, category: 'Draw' }] }],
}
const deck = s.decks[0]
const ok = (c: Owned) => c.name !== 'Banned'
const count = (e: { qty: number }[]) => e.reduce((n, x) => n + x.qty, 0)

describe('export', () => {
  it('writes each style with the commander first', () => {
    const e = deckEntries(deck)
    expect(format(e, 'plain')).toBe('1 Boss\n30 Forest')
    expect(format(e, 'headings')).toBe('Commander\n1 Boss\n\nDeck\n30 Forest')
    expect(format(e, 'archidekt')).toBe('1x Boss (abc) 7 [Commander{top}]\n30x Forest [Land]')
  })
  it('can be read back in', () => {
    const back = parseExport(format(deckEntries(deck), 'archidekt')).lines
    expect(back.map(l => [l.name, l.qty, l.commander])).toEqual([['Boss', 1, true], ['Forest', 30, false]])
  })
  it('offers the wishlist and spare cards, but nothing off color', () => {
    expect(extras(s, deck, ok).map(e => e.name)).toEqual(['Cheap', 'Pricey', 'Spare'])
  })
  it('fills to 100 without touching the deck', () => {
    const before = JSON.stringify(s)
    for (const fill of [fillCheapest(s, deck, infoOf, ok), fillRandom(s, deck, infoOf, ok)]) {
      expect(count(deckEntries(deck)) + count(fill)).toBe(100)
      expect(fill.map(e => e.name).sort()).toEqual(['Cheap', 'Forest', 'Pricey', 'Spare'])
    }
    expect(JSON.stringify(s)).toBe(before)
  })
})
