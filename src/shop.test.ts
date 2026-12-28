import { describe, expect, it } from 'vitest'
import { Info } from './scryfall'
import { boxOf, shopLayout, tierOf } from './shop'

const info = (typeLine: string, manaCost = '', set = 'aaa') => ({ typeLine, manaCost, set, setName: set.toUpperCase(), cn: '1', colors: [] } as unknown as Info)
const cards: Record<string, Info> = {
  Elf: info('Creature — Elf', '{G}'), Gold: info('Creature — Elf Druid', '{B}{G}'), Bolt: info('Instant', '{R}'),
  Ring: info('Artifact', '{1}'), Forest: info('Land'), Dragon: info('Creature — Dragon', '{3}{R}{R}'), Cheap: info('Sorcery', '{G}', 'bbb'),
}
const line = (name: string, price: number | null, qty = 1) => ({ name, price, qty, decks: [] as string[] })
const infoOf = (l: { name: string }) => cards[l.name]

describe('shop layout', () => {
  it('splits price tiers at $1 and $5', () => {
    expect([0.99, 1, 5, 5.01, null].map(tierOf)).toEqual(['cheap', 'mid', 'mid', 'high', 'none'])
  })
  it('boxes mid cards by color and type, high cards by color', () => {
    expect(boxOf(cards.Elf, 'mid')).toBe('Green creatures')
    expect(boxOf(cards.Gold, 'mid')).toBe('Multicolor creatures')
    expect(boxOf(cards.Bolt, 'mid')).toBe('Red spells')
    expect(boxOf(cards.Ring, 'mid')).toBe('Artifacts and colorless')
    expect(boxOf(cards.Forest, 'mid')).toBe('Lands')
    expect(boxOf(cards.Dragon, 'high')).toBe('Red')
  })
  it('lays out cheap by set, then mid, then high, with totals', () => {
    const out = shopLayout([line('Cheap', 0.5, 2), line('Elf', 2), line('Ring', 3), line('Dragon', 20), line('Bolt', 0.25)], infoOf)
    expect(out.map(s => s.title)).toEqual(['Under $1', '$1 to $5', 'Over $5'])
    expect(out[0].groups.map(g => g.heading)).toEqual(['AAA (AAA)', 'BBB (BBB)'])
    expect(out[0].count).toBe(3)
    expect(out[0].total).toBeCloseTo(1.25)
    expect(out[1].groups.map(g => g.heading)).toEqual(['Artifacts and colorless', 'Green creatures'])
    expect(out[2].groups.map(g => g.heading)).toEqual(['Red'])
  })
})
