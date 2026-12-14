import { describe, expect, it } from 'vitest'
import { applyLands, pips, planLands, split } from './lands'
import { Deck, Owned, State, deckCount } from './model'
import { Info } from './scryfall'

const info = (typeLine: string, manaCost = '', colors: string[] = []) => ({ typeLine, manaCost, colors } as Info)
const infos: Record<string, Info> = {
  Boss: info('Creature', '{2}{B}{G}', ['B', 'G']), Elf: info('Creature', '{G}{G}', ['G']),
  Imp: info('Creature', '{B}', ['B']), Tower: info('Land'),
  Forest: info('Basic Land — Forest'), Swamp: info('Basic Land — Swamp'),
}
const infoOf = (c: Owned) => infos[c.name]
const card = (name: string, inDeck: number, qty = inDeck, category = 'Other') => ({ name, qty, inDeck, category })
const state = (cards: Deck['cards']): State => ({ decks: [{ id: 'd', name: 'D', commander: 'Boss', cards }], owned: {}, basicsOwned: true })

describe('basic lands', () => {
  it('counts colored symbols, halving hybrids', () => {
    expect(pips('{2}{B}{B/G}')).toEqual({ B: 1.5, G: 0.5 })
  })
  it('splits in proportion and never drops a color', () => {
    expect(split(10, { B: 1, G: 3 })).toEqual({ B: 3, G: 7 })
    expect(split(10, { B: 1, G: 99 })).toEqual({ B: 1, G: 9 })
  })

  const s = state([card('Boss', 1), card('Elf', 1), card('Imp', 0, 1), card('Tower', 1), card('Forest', 2), card('Swamp', 8)])
  const plan = planLands(s, s.decks[0], infoOf, 11)

  it('follows the deck, and the wishlist for cards still to come', () => {
    expect(plan.estimated).toBe(87)
    expect(plan.lines).toEqual([{ name: 'Forest', from: 2, to: 1 }, { name: 'Swamp', from: 8, to: 9 }])
    expect(plan.nonbasic).toBe(1)
  })
  it('applies the counts and remembers the land total', () => {
    const d = applyLands(s, 'd', plan).decks[0]
    expect(deckCount(d)).toBe(plan.cards)
    expect(d.targets).toEqual({ Other: 11 })
  })
  it('never pushes a deck past 100', () => {
    const full = state([card('Boss', 1), card('Elf', 90), card('Forest', 9)])
    const p = planLands(full, full.decks[0], infoOf, 37)
    expect([p.cards, p.short]).toEqual([100, 28])
  })
})
