import { describe, expect, it } from 'vitest'
import { bestPlan } from './best'
import { Deck, Owned, State } from './model'
import { Info } from './scryfall'

const info = (name: string, price: number, text = '', rank?: number) =>
  ({ name, price, text, rank, typeLine: 'Instant', colors: ['G'], manaCost: '{G}' } as Info)
const infos: Record<string, Info> = {
  Boss: { ...info('Boss', 1, 'Whenever you gain life, draw a card.'), typeLine: 'Creature' },
  Cheap: info('Cheap', 0.1), Synergy: info('Synergy', 30, 'You gain 3 life.'), Staple: info('Staple', 8, '', 10),
  Owned: info('Owned', 4, 'Lifelink'),
}
const infoOf = (c: Owned) => infos[c.name]
const deck: Deck = { id: 'd', name: 'D', commander: 'Boss', cards: [
  { name: 'Boss', qty: 1, inDeck: 1, category: 'Commander' },
  { name: 'Filler', qty: 98, inDeck: 98, category: 'Land' },
  ...['Cheap', 'Synergy', 'Staple'].map(name => ({ name, qty: 1, inDeck: 0, category: 'Instant' }))] }
const state: State = { decks: [deck], owned: { boss: 1, owned: 1 }, collection: { owned: { name: 'Owned' } }, basicsOwned: true }
const picks = (d: Deck) => bestPlan(state, d, infoOf, () => true).picks.map(p => p.card.name)

describe('best way to finish', () => {
  it('takes synergy first, from the wishlist and spare cards', () => {
    expect(picks(deck).length).toBe(1)
    expect(['Synergy', 'Owned']).toContain(picks(deck)[0])
  })
  it('respects a price limit, though owned cards are free', () => {
    expect(picks({ ...deck, maxPrice: 1 })).toEqual(['Owned'])
  })
})
