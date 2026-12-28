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
  const p = (set: string, price: number, cn = '1') => ({ set, setName: set.toUpperCase(), cn, price, released: '2020', special: false, image: '', url: '' })
  const prints = {
    sol: { at: 0, list: [p('aaa', 0.5), p('bbb', 0.5), p('ccc', 0.3), p('ddd', 0.9)] },
    elf: { at: 0, list: [p('bbb', 0.4, '7'), p('eee', 3)] },
    ring: { at: 0, list: [p('eee', 1.2), p('fff', 0.9)] },
    bolt: { at: 0, list: [p('zzz', 12)] },
  }
  const withInfo = { ...cards, 'Sol Ring': cards.Ring, Elf: cards.Elf, Ring: cards.Ring, Bolt: cards.Bolt }
  const infoOf2 = (l: { name: string }) => (withInfo as Record<string, Info>)[l.name]

  it('puts a card in the lowest tier its printings reach', () => {
    const out = shopLayout([line('elf', 3)], infoOf2, prints)
    expect(out.map(s => s.title)).toEqual(['Under $1'])
  })
  it('shows alternate sets only where another card shares them', () => {
    const out = shopLayout([line('sol', 0.9), line('elf', 3)], infoOf2, prints)
    const cheap = out[0]
    // Sol Ring is under $1 in four sets, but only BBB is shared with the Elf.
    expect(cheap.groups.map(g => g.heading)).toEqual(['BBB (BBB)'])
    expect(cheap.groups[0].lines.map(l => l.name)).toEqual(['sol', 'elf'])
  })
  it('puts a card with no shared set in its cheapest one', () => {
    const out = shopLayout([line('sol', 0.9), line('ring', 1.2)], infoOf2, prints)
    expect(out[0].groups.map(g => g.heading)).toEqual(['CCC (CCC)', 'FFF (FFF)'])
    expect(out[0].count).toBe(2)
  })
  it('counts each card once in the totals', () => {
    const out = shopLayout([line('sol', 0.9), line('elf', 3), line('bolt', 12)], infoOf2, prints)
    expect(out[0].count).toBe(2)
    expect(out[out.length - 1].title).toBe('Over $5')
  })
})
