import { describe, expect, it } from 'vitest'
import { Deck } from './model'
import { Info } from './scryfall'
import { bucket, findThemes, rank } from './suggest'

const info = (name: string, typeLine: string, text: string, cmc = 2): Info =>
  ({ name, typeLine, text, cmc, set: 's', cn: '1', image: '', colors: ['G'], price: 1, url: '', at: 0 })

const cards: Info[] = [
  info('Boss', 'Legendary Creature — Spider Demon', 'Spiders you control have deathtouch.\nWhenever a creature dies, create a Food token. It has "You gain 3 life."'),
  ...Array.from({ length: 6 }, (_, i) => info(`Spider ${i}`, 'Creature — Spider', 'Reach (This creature can block creatures with flying.)')),
]
const deck: Deck = { id: 'd', name: 'D', commander: 'Boss',
  cards: cards.map(c => ({ name: c.name, qty: 1, inDeck: 0, category: c.name === 'Boss' ? 'Commander' : 'Tokens' })) }
const themes = findThemes(deck, name => cards.find(c => c.name === name))
const ids = themes.map(t => t.id)

describe('suggestions', () => {
  it('finds themes from the commander and pool', () => {
    expect(ids).toEqual(expect.arrayContaining(['type:spider', 'food', 'deathtouch', 'dies', 'tokens', 'reach']))
  })
  it('ignores reminder text and quoted abilities', () => {
    expect(ids).not.toContain('flying')
    expect(ids).not.toContain('lifegain')
  })
  it('ranks more themes first and skips pool cards and lands', () => {
    const got = rank(deck, [
      info('One hit', 'Sorcery', 'Create a Food token.'),
      info('Two hits', 'Creature — Spider', 'Deathtouch'),
      cards[1],
      info('A land', 'Land', 'Food'),
    ], themes)
    expect(got.map(s => s.info.name)).toEqual(['Two hits', 'One hit'])
  })
  it('groups by mana value', () => {
    expect([0, 1, 2, 3, 4, 9].map(v => bucket(info('x', 'Sorcery', '', v))))
      .toEqual(['1 or less', '1 or less', '2', '3', '4+', '4+'])
  })
})
