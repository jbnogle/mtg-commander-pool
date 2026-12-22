import { describe, expect, it } from 'vitest'
import { plan } from './finish'
import { Deck, State, setStar } from './model'

const card = (name: string) => ({ name, qty: 1, inDeck: 0, category: 'Spell' })
const deck: Deck = { id: 'd', name: 'D', commander: 'Boss', cards: [
  { name: 'Boss', qty: 1, inDeck: 1, category: 'Commander' },
  { name: 'Filler', qty: 97, inDeck: 97, category: 'Spell' }, card('Cheap'), card('Pricey'), card('Other')] }
const state: State = { decks: [deck, { ...deck, id: 'e', cards: [card('Pricey')] }], owned: {}, basicsOwned: false }
const price = (c: { name: string }) => ({ price: c.name === 'Pricey' ? 20 : 1, creature: false })

describe('stars', () => {
  it('finishes with starred cards first, even when pricey', () => {
    const next = setStar(state, 'Pricey', true, 'd')
    expect(plan(next, next.decks[0], price).picks.map(p => p.card.name)).toContain('Pricey')
    expect(plan(state, state.decks[0], price).picks.map(p => p.card.name)).not.toContain('Pricey')
  })
  it('stars one deck or every deck', () => {
    expect(setStar(state, 'Pricey', true, 'd').decks[1].cards[0].starred).toBeUndefined()
    expect(setStar(state, 'Pricey', true).decks[1].cards[0].starred).toBe(true)
    expect(setStar(setStar(state, 'Pricey', true), 'Pricey', false).decks[0].cards[3].starred).toBeUndefined()
  })
  it('lets a starred card past a full category', () => {
    const tight: Deck = { ...deck, targets: { Spell: 0, Land: 0 } }
    const next = setStar({ ...state, decks: [tight] }, 'Pricey', true, 'd')
    expect(plan(next, next.decks[0], price, { by: 'score' }).picks.map(p => p.card.name)).toContain('Pricey')
  })
})
