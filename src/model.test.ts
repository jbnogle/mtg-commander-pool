import { describe, expect, it } from 'vitest'
import { importDeck, parseExport } from './importer'
import { buyList, deckCount, emptyState, findCard, moveCopy, wishlistCount, status, gotCopy, lostCopy, addOne, shortfall, forDeck,
  State, addFromCollection, migrate, release, restoreWishlist, shelve, swapIn } from './model'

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
    expect([deckCount(a), wishlistCount(a)]).toEqual([24, 2])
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

describe('collection, deck and wishlist', () => {
  const card = (s: State, name: string) => findCard(s.decks[0], name)

  it('keeps a card taken out of a deck on that deck\'s wishlist, owned in the collection', () => {
    const s = release(load(), 'a', 'Cultivate')
    expect(card(s, 'Cultivate')).toMatchObject({ qty: 1, inDeck: 0 })
    expect(s.owned.cultivate).toBe(1)
    expect(s.collection!.cultivate.name).toBe('Cultivate')
  })
  it('puts cards that older versions only noted in wantedFor back on the wishlist', () => {
    const s = load()
    const old = { ...s, wantedFor: { cultivate: ['a'] }, collection: { ...s.collection, cultivate: { name: 'Cultivate', category: 'Ramp' } } }
    old.decks = old.decks.map(d => d.id === 'a' ? { ...d, cards: d.cards.filter(c => c.name !== 'Cultivate') } : d)
    const fixed = restoreWishlist(old)
    expect(findCard(fixed.decks[0], 'Cultivate')).toMatchObject({ qty: 1, inDeck: 0, category: 'Ramp' })
    expect(fixed.wantedFor).toBeUndefined()
    expect(restoreWishlist(fixed)).toBe(fixed)
  })
  it('keeps a lost card on the wishlist', () => {
    const s = lostCopy(load(), 'Cultivate', 'a')
    expect(card(s, 'Cultivate')).toMatchObject({ qty: 1, inDeck: 0 })
  })
  it('marks a filler as borrowed and a returning pick as not', () => {
    let s = release(load(), 'a', 'Cultivate')
    s = addFromCollection(s, 'a', { name: 'Cultivate', category: 'Ramp' })
    expect(card(s, 'Cultivate')!.borrowed).toBeUndefined()
    s = addFromCollection(release(load(), 'a', 'Sol Ring'), 'b', { name: 'Sol Ring', category: 'Ramp' })
    expect(findCard(s.decks[1], 'Sol Ring')).toMatchObject({ inDeck: 1 })
  })
  it('swaps a new card into a full deck', () => {
    let s = importDeck(emptyState(), 'f', 'F', parseExport('100x Forest (mdd) 1 [Land]\n1x Sol Ring (trc) 1 [Ramp]').lines, false)
    s = swapIn(s, 'f', { kind: 'got', card: { name: 'Sol Ring', category: 'Ramp' } }, 'Forest')
    expect([deckCount(s.decks[0]), card(s, 'Sol Ring')!.inDeck, card(s, 'Forest')!.qty]).toEqual([100, 1, 99])
  })
  it('can take an acquired card off the wishlist without placing it', () => {
    const s = shelve(load(), 'a', 'Three Visits')
    expect(card(s, 'Three Visits')).toMatchObject({ qty: 1, inDeck: 0 })
  })
})

describe('converting old data', () => {
  const old: State = {
    basicsOwned: true,
    owned: { boss: 1, 'sol ring': 1, spare: 1 },
    decks: [
      { id: 'a', name: 'A', commander: 'Boss', cards: [
        { name: 'Boss', qty: 1, inDeck: 1, category: 'Commander' },
        { name: 'Sol Ring', qty: 1, inDeck: 1, category: 'Ramp' },
        { name: 'Spare', qty: 1, inDeck: 0, category: 'Draw' },
        { name: 'Wanted', qty: 1, inDeck: 0, category: 'Draw' }] },
      { id: 'b', name: 'B', commander: '', cards: [{ name: 'Sol Ring', qty: 1, inDeck: 0, category: 'Ramp' }] },
    ],
  }
  const s = migrate(old)
  it('keeps owned but unused cards on the wishlist and remembers them in the collection', () => {
    expect(s.decks[0].cards.map(c => c.name)).toEqual(['Boss', 'Sol Ring', 'Spare', 'Wanted'])
    expect(s.collection!.spare.name).toBe('Spare')
  })
  it('keeps cards held by another deck on the wishlist and loses nothing owned', () => {
    expect(s.decks[1].cards).toHaveLength(1)
    expect(s.owned).toEqual(old.owned)
    expect(migrate(s)).toBe(s)
  })
})
