import { describe, expect, it } from 'vitest'
import { Print, Prints, bestSets } from './printings'

const p = (set: string, price = 1, special = false): Print =>
  ({ set, setName: set, cn: '1', price, released: '2020-01-01', special, image: '', url: '' })
const data = (cards: Record<string, Print[]>): Prints =>
  Object.fromEntries(Object.entries(cards).map(([k, list]) => [k, { at: 0, list }]))

const prints = data({
  a: [p('big'), p('x')], b: [p('big', 3), p('big', 2)], c: [p('big'), p('y')],
  d: [p('y'), p('z')], e: [p('sld', 1, true)], f: [p('plst', 1, true), p('z')],
})

describe('best sets', () => {
  const { groups, missing } = bestSets(['a', 'b', 'c', 'd', 'e', 'f', 'g'], prints, false)
  it('takes the set with the most cards first', () => {
    expect([groups[0].set, groups[0].cards.map(c => c.name)]).toEqual(['big', ['a', 'b', 'c']])
    expect([groups[1].set, groups[1].cards.map(c => c.name)]).toEqual(['z', ['d', 'f']])
  })
  it('uses the cheapest printing and lists other sets', () => {
    expect(groups[0].cards[1].print.price).toBe(2)
    expect(groups[0].cards[0].alsoIn).toEqual(['x'])
  })
  it('lists a card under every shown set that has it', () => {
    const r = bestSets(['a', 'b', 'c', 'd'], data({ a: [p('big'), p('y')], b: [p('big')], c: [p('big')], d: [p('y')] }), false)
    expect(r.groups.map(g => g.cards.map(c => [c.name, c.alsoIn.length]))).toEqual(
      [[['a', 1], ['b', 0], ['c', 0]], [['a', 1], ['d', 0]]])
  })
  it('orders sets by every needed card they hold', () => {
    const r = bestSets(['a', 'b', 'c', 'd', 'e', 'f'], data({
      a: [p('big'), p('two')], b: [p('big'), p('two')], c: [p('big')], d: [p('one'), p('big')],
      e: [p('small')], f: [p('two')],
    }), false)
    expect(r.groups.map(g => g.set)).toEqual(['big', 'two', 'small'])
  })
  it('only adds sets when special printings are included', () => {
    const d = data({ a: [p('one'), p('plst', 1, true)], b: [p('two'), p('plst', 1, true)] })
    const sets = (special: boolean) => bestSets(['a', 'b'], d, special).groups.map(g => g.set).sort()
    expect(sets(false)).toEqual(['one', 'two'])
    expect(sets(true)).toEqual(['one', 'plst', 'two'])
  })
  it('keeps special-only cards and reports unknown ones', () => {
    expect(groups.flatMap(g => g.cards.map(c => c.name))).toContain('e')
    expect(missing).toEqual(['g'])
  })
})
