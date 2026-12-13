// Which tokens and emblems a deck's cards make.
import { Deck } from './model'
import { Info, fetchById } from './scryfall'

export interface Token { id: string; info: Info }
export interface DeckToken { key: string; info: Info; sources: string[] }

/** Printings of the same token share this, so one owned token counts for all of them. */
export const tokenKey = (i: Info) =>
  [i.name, i.typeLine, i.stats ?? '', [...i.colors].sort().join(''), i.text ?? ''].join('|').toLowerCase()

export function collectTokens(
  deck: Deck,
  cardInfo: (c: Deck['cards'][number]) => Info | undefined,
  tokens: Record<string, Info>,
  onlyInDeck: boolean,
): DeckToken[] {
  const found = new Map<string, DeckToken>()
  for (const card of deck.cards) {
    if (onlyInDeck && !card.inDeck) continue
    for (const id of cardInfo(card)?.tokens ?? []) {
      const info = tokens[id]
      if (!info) continue
      const k = tokenKey(info)
      const entry = found.get(k) ?? { key: k, info, sources: [] }
      if (!entry.sources.includes(card.name)) entry.sources.push(card.name)
      found.set(k, entry)
    }
  }
  return [...found.values()].sort((a, b) => a.info.name.localeCompare(b.info.name) || a.key.localeCompare(b.key))
}

const CACHE = 'mtg-token-cache-v1'

export function loadTokens(): Record<string, Info> {
  try {
    return JSON.parse(localStorage.getItem(CACHE) ?? '{}')
  } catch {
    return {}
  }
}

/** Token details don't change, so only fetch ones not saved yet. */
export async function fetchTokens(ids: string[]) {
  const cache = loadTokens()
  const missing = ids.filter(id => !cache[id])
  if (missing.length) Object.assign(cache, await fetchById(missing))
  try {
    localStorage.setItem(CACHE, JSON.stringify(cache))
  } catch {
    // Saved token data is optional.
  }
  return cache
}
