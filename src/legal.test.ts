import { describe, expect, it } from 'vitest'
import { colorFit } from './legal'
import { Deck, Owned } from './model'
import { Info } from './scryfall'

const colors: Record<string, string[]> = { Boss: ['B', 'G'], Elf: ['G'], Rock: [], Bolt: ['R'], Gold: ['G', 'U'] }
const info = (c: Owned) => (colors[c.name] ? ({ colors: colors[c.name] } as Info) : undefined)
const deck = (commander: string): Deck =>
  ({ id: 'd', name: 'D', commander, cards: commander ? [{ name: commander, qty: 1, inDeck: 1, category: 'Commander' }] : [] })

describe('color rule', () => {
  const fit = (name: string, commander = 'Boss') => colorFit(deck(commander), { name }, info)
  it('allows cards within the commander colors', () => {
    expect([fit('Elf'), fit('Rock'), fit('Boss')]).toEqual(['ok', 'ok', 'ok'])
  })
  it('rejects any color outside them', () => {
    expect([fit('Bolt'), fit('Gold')]).toEqual(['off', 'off'])
  })
  it('waits when card data is missing', () => {
    expect([fit('Mystery'), fit('Elf', 'Stranger')]).toEqual(['unknown', 'unknown'])
  })
  it('has no limit without a commander', () => {
    expect(fit('Bolt', '')).toBe('ok')
  })
})
