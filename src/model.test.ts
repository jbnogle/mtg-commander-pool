import { describe, expect, it } from 'vitest'
import { importDeck, parseExport } from './importer'
import { buyList, deckCount, emptyState, findCard, moveCopy, poolCount, replacements, status, gotCopy, lostCopy, addOne, shortfall, forDeck } from './model'

const A = `1x Test Queen (abc) 1 [Commander{top}] ^Have,#37d67a^
1x Sol Ring (trc) 499 [Ramp] ^Have,#37d67a^
1x Cultivate (trc) 460 [Ramp] ^Have,#37d67a^
1x Three Visits (msc) 181 [Ramp] ^Don't Have,#f47373^
21x Forest (mdd) 301 [Land]
1x Clock of Omens (plst) M13-202 *F* [Untap,Artifact{noDeck}]`

const B = `1x Other Boss (abc) 2 [Commander{top}] ^Have,#37d67a^
1x Sol Ring (trc) 499 [Ramp]`

const load = (separate = false) => {
  let s = importDeck(emptyState(), 'a', 'A', parseExport(A).lines, separate)
  s = importDeck(s, 'b', 'B', parseExport(B).lines, separate)
  return s
}

describe('importer', () => {
  it('reads quantity, printing, category and tag', () => {
    const { lines, skipped } = parseExport(A)
    expect(skipped).toEqual([])
    expect(lines[5]).toMatchObject({ name: 'Clock of Omens', set: 'plst', cn: 'M13-202', category: 'Untap', have: false })
    expect(lines[3].have).toBe(false)
    expect(lines[0]).toMatchObject({ commander: true, category: 'Commander' })
  })
  it('puts owned cards and basics in the deck', () => {
    const a = load().decks[0]
    expect([deckCount(a), poolCount(a)]).toEqual([24, 26])
  })
  it('never fills past 100', () => {
    const s = importDeck(emptyState(), 'x', 'X', parseExport('150x Forest (mdd) 301 [Land]').lines, false)
    expect(deckCount(s.decks[0])).toBe(100)
  })
})

describe('shared collection', () => {
  it('flags a card held by another deck', () => {
    const s = load()
    const b = s.decks[1]
    expect(status(s, b, findCard(b, 'Sol Ring')!)).toBe('elsewhere')
  })
  it('buys one shared copy unless asked for one per deck', () => {
    const s = load()
    expect(buyList(s, false).map(l => l.name)).toEqual(['Three Visits', 'Clock of Omens'])
    expect(buyList(s, true).map(l => l.name)).toContain('Sol Ring')
  })
  it('moves a copy between decks', () => {
    const s = moveCopy(load(), 'a', 'b', 'Sol Ring')
    expect(findCard(s.decks[0], 'Sol Ring')!.inDeck).toBe(0)
    expect(findCard(s.decks[1], 'Sol Ring')!.inDeck).toBe(1)
    expect(replacements(s, 'a', 'Sol Ring')).toEqual([])
  })
  it('records getting and losing a copy', () => {
    let s = gotCopy(load(), 'a', 'Three Visits')
    expect(findCard(s.decks[0], 'Three Visits')!.inDeck).toBe(1)
    s = lostCopy(s, 'Three Visits', 'a')
    expect(findCard(s.decks[0], 'Three Visits')!.inDeck).toBe(0)
    expect(s.owned['three visits']).toBeUndefined()
  })
})

describe('multiple copies', () => {
  const nine = () => importDeck(emptyState(), 'n', 'N', parseExport('1x Nazgûl (ltr) 100 [Creature] ^Have,#37d67a^').lines, false)
  const card = (s: ReturnType<typeof nine>) => findCard(s.decks[0], 'Nazgûl')!
  it('adds a second Nazgûl to the deck', () => {
    const s = addOne(gotCopy(nine(), 'n', 'Nazgûl'), 'n', 'Nazgûl')
    expect([card(s).qty, card(s).inDeck, s.owned['nazgûl']]).toEqual([2, 2, 2])
  })
  it('stops at nine', () => {
    let s = nine()
    for (let i = 0; i < 12; i++) s = addOne(gotCopy(s, 'n', 'Nazgûl'), 'n', 'Nazgûl')
    expect(card(s).inDeck).toBe(9)
  })
  it('keeps other cards to one per deck', () => {
    const s = addOne(gotCopy(load(), 'a', 'Sol Ring'), 'a', 'Sol Ring')
    expect(findCard(s.decks[0], 'Sol Ring')!.qty).toBe(1)
  })
  it('counts a partly owned card as needed', () => {
    const s = nine()
    card(s).qty = 3
    expect([status(s, s.decks[0], card(s)), shortfall(s, card(s))]).toEqual(['need', 2])
  })
})

describe('buy list by deck', () => {
  it('keeps only what that deck is waiting on', () => {
    const s = load()
    expect(forDeck(buyList(s, false), s.decks[0]).map(l => l.name)).toEqual(['Three Visits', 'Clock of Omens'])
    expect(forDeck(buyList(s, false), s.decks[1])).toEqual([])
    expect(forDeck(buyList(s, true), s.decks[1]).map(l => l.name)).toEqual(['Sol Ring'])
  })
})
