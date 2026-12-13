import { describe, expect, it } from 'vitest'
import { Deck } from './model'
import { Info, toInfo } from './scryfall'
import { collectTokens, looseKey, parentSet } from './tokens'

const info = (name: string, extra: Partial<Info> = {}): Info =>
  ({ name, typeLine: 'Token Creature — Spider', text: 'Reach', stats: '1/2', colors: ['G'], set: 's', cn: '1', image: '', price: null, url: '', at: 0, ...extra })
const deck: Deck = { id: 'd', name: 'D', commander: '', cards: [
  { name: 'A', qty: 1, inDeck: 1, category: 'x' }, { name: 'B', qty: 1, inDeck: 0, category: 'x' }] }
const cards: Record<string, Info> = { A: info('A', { tokens: ['t1'] }), B: info('B', { tokens: ['t2', 't3'] }) }
const tokens = { t1: info('Spider'), t2: info('Spider', { set: 'other' }), t3: info('Spider', { stats: '2/4' }) }

describe('tokens', () => {
  it('merges printings of one token and keeps different sizes apart', () => {
    const list = collectTokens(deck, c => cards[c.name], tokens, false)
    expect(list.map(t => [t.info.stats, t.sources])).toEqual([['1/2', ['A', 'B']], ['2/4', ['B']]])
  })
  it('can limit to cards in the deck', () => {
    expect(collectTokens(deck, c => cards[c.name], tokens, true)).toHaveLength(1)
  })
  it('reads tokens and emblems from card data, not other related cards', () => {
    const got = toInfo({ id: 'me', name: 'X', all_parts: [
      { id: 'me', component: 'combo_piece', type_line: 'Creature' },
      { id: 'tok', component: 'token', type_line: 'Token Artifact' },
      { id: 'emb', component: 'combo_piece', type_line: 'Emblem — X' },
      { id: 'other', component: 'combo_piece', type_line: 'Sorcery' }] })
    expect(got.tokens).toEqual(['tok', 'emb'])
  })
})

describe('token printings', () => {
  it('matches across wording changes but not different sizes', () => {
    const old = info('Food', { text: '{2}, {T}, Sacrifice Food: You gain 3 life.' })
    const now = info('Food', { text: '{2}, {T}, Sacrifice this token: You gain 3 life.' })
    expect(looseKey(old)).toBe(looseKey(now))
    expect(looseKey(info('Spider'))).not.toBe(looseKey(info('Spider', { stats: '2/4' })))
  })
  it('files a token set under its parent set', () => {
    expect(parentSet('tltr', 'Tales of Middle-earth Tokens')).toEqual({ set: 'ltr', setName: 'Tales of Middle-earth' })
    expect(parentSet('ltr', 'Tales of Middle-earth').set).toBe('ltr')
  })
})
