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
    sol: { at: 0, list: [p('aaa', 0.5), p('bbb', 0.5, '9'), p('ccc', 0.3), p('ddd', 4)] },
    elf: { at: 0, list: [p('bbb', 0.4, '7')] },
    ring: { at: 0, list: [p('ccc', 0.2), p('eee', 3)] },
  }
  const on = (name: string, price: number, set: string) => ({ ...line(name, price), set })
  const infos: Record<string, Info> = {
    sol: info('Artifact', '{1}', 'aaa'), elf: info('Creature — Elf', '{G}', 'bbb'), ring: info('Artifact', '{1}', 'ccc'), big: info('Creature', '{R}', 'zzz'),
  }
  const of = (l: { name: string }) => infos[l.name]

  it('files cards by the printing on file, whatever other printings cost', () => {
    const out = shopLayout([on('sol', 2, 'ddd')], c => ({ ...infos[c.name], set: 'ddd' }), prints)
    expect(out.map(s => s.title)).toEqual(['$1 to $5'])
    expect(out[0].total).toBe(2)
  })
  it('lists a cheap card again under sets where other cheap cards are filed', () => {
    const out = shopLayout([on('sol', 0.5, 'aaa'), on('elf', 0.4, 'bbb'), on('ring', 0.2, 'ccc')], of, prints)
    const names = (h: string) => out[0].groups.find(g => g.heading.startsWith(h))!.lines.map(l => l.name)
    expect(names('AAA')).toEqual(['sol'])
    expect(names('BBB')).toEqual(['elf', 'sol'])
    expect(names('CCC')).toEqual(['ring', 'sol'])
    const repeat = out[0].groups.find(g => g.heading.startsWith('BBB'))!.lines[1]
    expect(repeat.elsewhere).toBe('AAA')
    expect(repeat.place?.cn).toBe('9')
    expect(out[0].count).toBe(3)
  })
  it('does not repeat a card under a set that only it uses, or where it costs $1 or more', () => {
    const out = shopLayout([on('sol', 0.5, 'aaa'), on('ring', 0.2, 'ccc')], of, prints)
    expect(out[0].groups.map(g => g.heading)).toEqual(['CCC (CCC)', 'AAA (AAA)'])
  })
  it('orders set boxes by how many of your cards they hold', () => {
    const sets: Record<string, string> = { sol: 'aaa', elf: 'bbb', ring: 'bbb' }
    const out = shopLayout([on('sol', 0.5, 'aaa'), on('elf', 0.4, 'bbb'), on('ring', 0.2, 'bbb')], c => ({ ...infos[c.name], set: sets[c.name], setName: sets[c.name].toUpperCase() }), {})
    expect(out[0].groups.map(g => g.heading)).toEqual(['BBB (BBB)', 'AAA (AAA)'])
  })
  it('repeats a pricier card under a cheap set shared with another cheap card', () => {
    const out = shopLayout([on('sol', 2, 'ddd'), on('elf', 0.4, 'bbb')], c => ({ ...infos[c.name], set: c.name === 'sol' ? 'ddd' : 'bbb' }), prints)
    expect(out.map(s => s.title)).toEqual(['Under $1', '$1 to $5'])
    const repeat = out[0].groups.find(g => g.heading.startsWith('BBB'))!.lines.find(l => l.name === 'sol')!
    expect(repeat.place?.price).toBe(0.5)
    expect(repeat.elsewhere).toBe('DDD, $2.00')
    expect(out[0].count).toBe(1)
    expect(out[1].groups[0].lines[0].also).toEqual(['BBB'])
  })
  it('orders set boxes by name, or by starred cards first', () => {
    const sets: Record<string, string> = { sol: 'aaa', elf: 'bbb', ring: 'bbb' }
    const of2 = (c: { name: string }) => ({ ...infos[c.name], set: sets[c.name], setName: sets[c.name].toUpperCase() })
    const lines = [{ ...on('sol', 0.5, 'aaa'), starred: true }, on('elf', 0.4, 'bbb'), on('ring', 0.2, 'bbb')]
    const heads = (order: 'count' | 'name' | 'starred') => shopLayout(lines, of2, {}, false, order)[0].groups.map(g => g.heading)
    expect(heads('count')).toEqual(['BBB (BBB)', 'AAA (AAA)'])
    expect(heads('name')).toEqual(['AAA (AAA)', 'BBB (BBB)'])
    expect(heads('starred')).toEqual(['AAA (AAA)', 'BBB (BBB)'])
  })
})
