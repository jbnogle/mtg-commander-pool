import { describe, expect, it } from 'vitest'
import { Deck, State, buyList, gotCopy, status, updateCard } from './model'

const card = (name: string, inDeck: number, qty = inDeck, extra = {}) => ({ name, qty, inDeck, category: 'Ramp', ...extra })
const deck = (id: string, cards: ReturnType<typeof card>[]): Deck => ({ id, name: id, commander: '', cards })
const base: State = {
  decks: [deck('A', [card('Signet', 1)]), deck('B', [card('Signet', 1)]), deck('C', [card('Signet', 0, 1)])],
  owned: { signet: 2 }, basicsOwned: false,
}
const flagged = updateCard(base, 'C', 'Signet', { ownCopy: true })

describe('wanting a copy of its own', () => {
  it('counts as covered by default, since copies can move between decks', () => {
    expect(buyList(base, false)).toEqual([])
  })
  it('needs one more copy when the deck wants its own', () => {
    expect(buyList(flagged, false).map(l => [l.name, l.qty])).toEqual([['Signet', 1]])
    expect(status(flagged, flagged.decks[2], flagged.decks[2].cards[0])).toBe('need')
  })
  it('is satisfied by a free copy, and clears once the copy arrives', () => {
    expect(buyList({ ...flagged, owned: { signet: 3 } }, false)).toEqual([])
    const got = gotCopy(flagged, 'C', 'Signet')
    expect(got.owned.signet).toBe(3)
    expect(got.decks[2].cards[0].ownCopy).toBeUndefined()
    expect(buyList(got, false)).toEqual([])
  })
})
