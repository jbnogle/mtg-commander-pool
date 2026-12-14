import { describe, expect, it } from 'vitest'
import { categoryFor, doubtful, reviewCategories } from './categorize'
import { Deck } from './model'
import { Info } from './scryfall'

const info = (name: string, typeLine: string, text = '') => ({ name, typeLine, text, colors: ['B'] } as Info)
const vengeance = info('Ancestral Vengeance', 'Enchantment — Aura', 'When this enters, put a +1/+1 counter on target creature you control.')
const card = (name: string, category: string, borrowed?: boolean) => ({ name, category, borrowed, qty: 1, inDeck: 1 })
const deck: Deck = { id: 'd', name: 'D', commander: '', cards: [
  card('Sol Ring', 'Ramp'), card('Arcane Signet', 'Ramp'), card('Scales', 'Counters'), card('Ancestral Vengeance', 'Ramp', true)] }
const none = () => undefined

describe('categories', () => {
  it('does not call a counters enchantment ramp just because other enchantments are', () => {
    expect(categoryFor(deck, vengeance, none)).toBe('Counters')
    expect(doubtful('Ramp', vengeance)).toBe(true)
  })
  it('reads the job from the card', () => {
    expect(categoryFor(deck, info('Rock', 'Artifact', '{T}: Add {G}.'), none)).toBe('Ramp')
    expect(categoryFor(deck, info('Kill', 'Instant', 'Destroy target creature.'), none)).toBe('Removal')
  })
  it('falls back to the card type, never "Other"', () => {
    expect(categoryFor(deck, info('Bear', 'Creature — Bear'), none)).toBe('Creature')
  })
  it('lists guesses worth a second look', () => {
    expect(reviewCategories(deck, c => (c.name === 'Ancestral Vengeance' ? vengeance : undefined)))
      .toEqual([{ name: 'Ancestral Vengeance', from: 'Ramp', to: 'Counters', borrowed: true }])
  })
})
