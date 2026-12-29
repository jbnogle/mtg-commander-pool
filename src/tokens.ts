// Which tokens and emblems a deck's cards make.
import { Deck } from './model'
import { Print } from './printings'
import { Info, fetchById, searchTokenPrintings } from './scryfall'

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

/** Like tokenKey, but ignores reminder text and wording that changed between printings. */
export const looseKey = (i: Info) =>
  tokenKey({
    ...i,
    text: (i.text ?? '').replace(/\([^)]*\)/g, '')
      .replace(/\bthis (token|artifact|creature|food|treasure|clue)\b/gi, '~')
      .replace(/\bsacrifice (food|treasure|clue)\b/gi, 'Sacrifice ~')
      .trim(),
  })

/** Token sets are filed under their parent set: "Foo Tokens" (TFOO) belongs with "Foo" (FOO). */
export function parentSet(set: string, setName: string) {
  const isTokenSet = / Tokens$/.test(setName)
  return {
    set: isTokenSet && set.length > 3 && set.startsWith('t') ? set.slice(1) : set,
    setName: setName.replace(/ Tokens$/, ''),
  }
}

const PRINTS = 'mtg-token-prints-v1'
const DAY = 24 * 60 * 60 * 1000
export type TokenPrints = Record<string, { at: number; list: Print[] }>

export function loadTokenPrints(): TokenPrints {
  try {
    return JSON.parse(localStorage.getItem(PRINTS) ?? '{}')
  } catch {
    return {}
  }
}

export async function fetchTokenPrints(tokens: DeckToken[]): Promise<TokenPrints> {
  const cache = loadTokenPrints()
  const stale = tokens.filter(t => !cache[t.key] || Date.now() - cache[t.key].at > DAY)
  const names = [...new Set(stale.map(t => t.info.name.split(' // ')[0]))]
  for (let i = 0; i < names.length; i += 12) {
    const batch = names.slice(i, i + 12)
    const found = await searchTokenPrintings(batch)
    for (const t of stale.filter(t => batch.includes(t.info.name.split(' // ')[0]))) {
      const want = looseKey(t.info)
      cache[t.key] = {
        at: Date.now(),
        list: found.filter(f => looseKey(f.face) === want).map(({ face, released, setType }) => ({
          ...parentSet(face.set, face.setName ?? ''), cn: face.cn, price: face.price, released,
          special: setType === 'promo' || setType === 'memorabilia', image: face.image, url: face.url,
        })),
      }
    }
  }
  try {
    localStorage.setItem(PRINTS, JSON.stringify(cache))
  } catch {
    // Saved printings are optional.
  }
  return cache
}
