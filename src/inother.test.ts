import { describe, expect, it } from 'vitest'
import { State, emptyState, inCollection, inOtherDecks } from './model'

const card = (name: string, qty: number, inDeck: number) => ({ name, qty, inDeck, category: 'Ramp' })
describe('inOtherDecks', () => {
  it('counts wishlist cards that only other decks hold, broken down by deck', () => {
    const s: State = {
      ...emptyState(), owned: { signet: 1, ring: 1, talisman: 1, spare: 3 },
      decks: [
        { id: 'a', name: 'A', commander: 'X', cards: [card('Signet', 1, 0), card('Ring', 1, 0), card('Talisman', 1, 0), card('Spare', 1, 0), card('Mine', 1, 1)] },
        { id: 'b', name: 'B', commander: 'Y', cards: [card('Signet', 1, 1), card('Ring', 1, 1)] },
        { id: 'c', name: 'C', commander: 'Z', cards: [card('Ring', 1, 1), card('Talisman', 1, 1), card('Spare', 1, 1)] },
      ],
    } as State
    const r = inOtherDecks(s, s.decks[0])
    expect(r.cards.sort()).toEqual(['Ring', 'Signet', 'Talisman'])
    expect(r.decks.map(d => [d.deck.name, d.cards.length])).toEqual([['B', 2], ['C', 2]])
  })
  it('lists wishlist cards with a spare owned copy', () => {
    const s: State = {
      ...emptyState(), owned: { signet: 1, ring: 1, spare: 3, forest: 9 },
      decks: [
        { id: 'a', name: 'A', commander: 'X', cards: [card('Signet', 1, 0), card('Ring', 1, 0), card('Spare', 2, 0), card('Forest', 1, 0), card('Mine', 1, 1)] },
        { id: 'b', name: 'B', commander: 'Y', cards: [card('Ring', 1, 1)] },
      ],
    } as State
    expect(inCollection(s, s.decks[0])).toEqual([{ name: 'Signet', wanted: 1, free: 1 }, { name: 'Spare', wanted: 2, free: 3 }])
  })
})
