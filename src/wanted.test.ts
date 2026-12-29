import { describe, expect, it } from 'vitest'
import { State, wantedBy } from './model'

const card = (name: string, inDeck: number, qty = inDeck) => ({ name, qty, inDeck, category: 'Ramp' })
const s: State = {
  decks: [
    { id: 'A', name: 'A', commander: '', cards: [card('Signet', 1)] },
    { id: 'B', name: 'B', commander: '', cards: [card('Signet', 0, 1)] },
    { id: 'C', name: 'C', commander: '', cards: [card('Signet', 1)] },
  ],
  owned: { signet: 2 }, basicsOwned: false,
}

describe('wanted by other decks', () => {
  it('lists decks with the card still on their wishlist', () => {
    expect(wantedBy(s, 'Signet', 'A').map(d => d.id)).toEqual(['B'])
    expect(wantedBy(s, 'signet', 'B')).toEqual([])
  })
})
