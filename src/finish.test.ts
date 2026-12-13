import { describe, expect, it } from 'vitest'
import { defaultTargets, plan } from './finish'
import { Deck, DeckCard, State } from './model'

const card = (name: string, category: string, extra: Partial<DeckCard> = {}): DeckCard =>
  ({ name, category, qty: 1, inDeck: 0, ...extra })
const many = (prefix: string, category: string, n: number) =>
  Array.from({ length: n }, (_, i) => card(`${prefix}${i}`, category))

// 1 commander, 40 lands, 60 critters ($1), 40 spells ($2)
const deck: Deck = {
  id: 'd', name: 'D', commander: 'Boss',
  cards: [card('Boss', 'Commander', { inDeck: 1 }), card('Forest', 'Land', { qty: 40, inDeck: 37 }),
    ...many('critter', 'Tokens', 60), ...many('spell', 'Removal', 40)],
}
const state: State = { decks: [deck], owned: { boss: 1 }, basicsOwned: true }
const facts = (c: DeckCard) => ({ price: c.name.startsWith('critter') ? 1 : 2, creature: c.name.startsWith('critter') })

describe('cheapest completion', () => {
  it('caps lands and splits the rest by pool share', () => {
    expect(defaultTargets(deck)).toEqual({ Commander: 1, Land: 37, Tokens: 37, Removal: 25 })
  })
  it('fills to 100 without taking only the cheap creatures', () => {
    const p = plan(state, deck, facts)
    expect([p.empty, p.counts.Tokens, p.counts.Removal, p.cost]).toEqual([0, 37, 25, 87])
  })
  it('honours a lower creature limit', () => {
    const p = plan(state, { ...deck, maxCreatures: 30 }, facts)
    expect([p.creatures, p.counts.Removal, p.empty]).toEqual([30, 29, 0])
  })
  it('breaks the limit only when nothing else can fill the deck', () => {
    const p = plan(state, { ...deck, maxCreatures: 5 }, facts)
    expect([p.empty, p.overCreatures]).toEqual([0, true])
    expect(p.creatures).toBe(19)
  })
  it('reports a pool that is too small', () => {
    const small = { ...deck, cards: deck.cards.slice(0, 5) }
    expect(plan({ ...state, decks: [small] }, small, facts).empty).toBe(56)
  })
})
