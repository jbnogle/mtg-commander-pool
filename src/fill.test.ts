import { describe, expect, it } from 'vitest'
import { fillers, gaps } from './fill'
import { Deck, State, addFromCollection } from './model'
import { Info } from './scryfall'

const info = (name: string, typeLine: string, colors = ['G'], text = ''): Info =>
  ({ name, typeLine, colors, text, set: 's', cn: '1', image: '', price: null, url: '', at: 0 })
const infos: Record<string, Info> = {
  Bite: info('Bite', 'Instant', ['G'], 'Destroy target artifact.'), Bear: info('Bear', 'Creature — Bear'),
  Blue: info('Blue', 'Creature', ['U']), Elf: info('Elf', 'Creature — Elf'),
}
const deck: Deck = { id: 'd', name: 'D', commander: 'Boss', cards: [
  { name: 'Boss', qty: 1, inDeck: 1, category: 'Commander' },
  { name: 'Elf', qty: 1, inDeck: 0, category: 'Tokens' },
  { name: 'Kill', qty: 1, inDeck: 0, category: 'Removal' }] }
const state: State = { decks: [deck], basicsOwned: true, owned: { bite: 1, bear: 1, blue: 1 },
  collection: { bite: { name: 'Bite' }, bear: { name: 'Bear' }, blue: { name: 'Blue' } } }

describe('filling from the collection', () => {
  const got = fillers(state, deck, c => infos[c.name], ['B', 'G'], [])
  it('offers only owned cards in the deck colors', () => {
    expect(got.map(f => f.card.name)).toEqual(['Bear', 'Bite'])
  })
  it('matches categories by job, then card type', () => {
    expect(got.map(f => f.card.category)).toEqual(['Creature', 'Removal'])
  })
  it('counts the open spots per category', () => {
    expect(gaps(deck)).toEqual({ Tokens: 1, Removal: 1 })
  })
})

describe('filling with basic lands', () => {
  const lands: Deck = { id: 'l', name: 'L', commander: '', cards: [
    { name: 'Forest', qty: 5, inDeck: 5, category: 'Land' },
    { name: 'Fancy Land', qty: 2, inDeck: 0, category: 'Land' }] }
  it('closes the land gap without raising the target', () => {
    const s = addFromCollection({ decks: [lands], owned: {}, basicsOwned: true }, 'l', { name: 'Forest', category: 'Land' })
    expect(gaps(s.decks[0])).toEqual({ Land: 1 })
  })
})
