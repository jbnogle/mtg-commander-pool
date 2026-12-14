// The one color rule for putting a card into a deck: its color identity must fit the commander's.
import { Deck, Owned, findCard, isCommander, key } from './model'
import { Info } from './scryfall'

export type Fit = 'ok' | 'off' | 'unknown' // unknown: card data hasn't loaded yet

export const OFF_COLOR = 'Outside commander colors'

export function colorFit(deck: Deck, card: Owned, infoOf: (c: Owned) => Info | undefined): Fit {
  const commander = findCard(deck, deck.commander)
  if (!commander || isCommander(deck, key(card.name))) return 'ok'
  const lead = infoOf(commander)
  const info = infoOf(card)
  if (!lead || !info) return 'unknown'
  return info.colors.every(c => lead.colors.includes(c)) ? 'ok' : 'off'
}
