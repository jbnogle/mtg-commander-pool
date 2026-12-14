// Turning a deck into a text list, optionally topped up to 100. Nothing here changes the deck.
import { Pick, plan } from './finish'
import { BASICS, defaultLands, planLands, split } from './lands'
import { DECK_SIZE, Deck, Owned, State, copyLimit, deckCount, findCard, freeCopies, isBasic, isCommander, key } from './model'
import { Info } from './scryfall'

export interface Entry { name: string; set?: string; cn?: string; category: string; qty: number; commander?: boolean }
export type Style = 'plain' | 'headings' | 'archidekt'
type InfoOf = (c: Owned) => Info | undefined

export const deckEntries = (deck: Deck): Entry[] =>
  deck.cards.filter(c => c.inDeck > 0).map(c => ({
    name: c.name, set: c.set, cn: c.cn, category: c.category, qty: c.inDeck, commander: isCommander(deck, c.name),
  }))

/** Combine repeated names into one line. */
export function merge(entries: Entry[]): Entry[] {
  const out = new Map<string, Entry>()
  for (const e of entries) {
    const had = out.get(key(e.name))
    if (had) had.qty += e.qty
    else out.set(key(e.name), { ...e })
  }
  return [...out.values()]
}

export function format(entries: Entry[], style: Style): string {
  const sorted = merge(entries).sort((a, b) => Number(!!b.commander) - Number(!!a.commander) || a.name.localeCompare(b.name))
  const plain = (e: Entry) => `${e.qty} ${e.name}`
  if (style === 'plain') return sorted.map(plain).join('\n')
  if (style === 'archidekt') {
    return sorted.map(e => {
      const print = e.set && e.cn ? ` (${e.set}) ${e.cn}` : ''
      return `${e.qty}x ${e.name}${print} [${e.commander ? 'Commander{top}' : e.category}]`
    }).join('\n')
  }
  const lead = sorted.filter(e => e.commander)
  const rest = sorted.filter(e => !e.commander).map(plain)
  return [...(lead.length ? ['Commander', ...lead.map(plain), ''] : []), 'Deck', ...rest].join('\n')
}

/** Cards that could fill an open spot: the wishlist, then spare cards in the collection. */
export function extras(s: State, deck: Deck, ok: (c: Owned) => boolean): Entry[] {
  const out: Entry[] = []
  for (const c of deck.cards) {
    if (c.qty > c.inDeck && !isBasic(c.name) && ok(c)) {
      out.push({ name: c.name, set: c.set, cn: c.cn, category: c.category, qty: c.qty - c.inDeck })
    }
  }
  for (const k of Object.keys(s.owned)) {
    const card = s.collection?.[k] ?? { name: k }
    const entry = findCard(deck, card.name)
    if (isBasic(card.name) || isCommander(deck, card.name) || (entry && entry.qty > entry.inDeck)) continue
    const qty = Math.min(freeCopies(s, card.name), copyLimit(card.name) - (entry?.inDeck ?? 0))
    if (qty > 0 && ok(card)) {
      out.push({ name: card.name, set: card.set, cn: card.cn, category: card.category ?? 'Other', qty })
    }
  }
  return out
}

/** `count` basic lands, split by the deck's colors. */
export function basicLands(s: State, deck: Deck, infoOf: InfoOf, count: number): Entry[] {
  if (count <= 0) return []
  const { weights } = planLands(s, deck, infoOf, defaultLands(deck, infoOf))
  const category = deck.cards.find(c => isBasic(c.name))?.category ?? 'Land'
  return Object.entries(split(count, weights)).filter(([, n]) => n > 0).map(([color, qty]) => {
    const name = BASICS[color]
    const had = findCard(deck, name)
    return { name, set: had?.set, cn: had?.cn, category, qty }
  })
}

const openSpots = (deck: Deck) => Math.max(0, DECK_SIZE - deckCount(deck))
const total = (entries: Entry[]) => entries.reduce((n, e) => n + e.qty, 0)

/** The planned picks, then anything spare, then basics. */
export function fillFrom(s: State, deck: Deck, infoOf: InfoOf, ok: (c: Owned) => boolean, picks: Pick[]): Entry[] {
  const out: Entry[] = picks.map(p => ({ name: p.card.name, set: p.card.set, cn: p.card.cn, category: p.card.category, qty: p.qty }))
  let left = openSpots(deck) - total(out)
  for (const e of extras(s, deck, ok)) {
    if (left <= 0) break
    if (out.some(o => key(o.name) === key(e.name))) continue
    if (findCard(deck, e.name)?.qty! > findCard(deck, e.name)?.inDeck!) continue // the plan already covered the wishlist
    const qty = Math.min(e.qty, left)
    out.push({ ...e, qty })
    left -= qty
  }
  return [...out, ...basicLands(s, deck, infoOf, left)]
}

export function fillCheapest(s: State, deck: Deck, infoOf: InfoOf, ok: (c: Owned) => boolean): Entry[] {
  const usable = { ...deck, cards: deck.cards.map(c => (c.qty > c.inDeck && !ok(c) ? { ...c, qty: c.inDeck } : c)) }
  const picks = plan(s, usable, c => ({
    price: infoOf(c)?.price ?? null,
    creature: infoOf(c)?.typeLine.split(' // ')[0].includes('Creature') ?? false,
  })).picks
  return fillFrom(s, deck, infoOf, ok, picks)
}

/** A random draw from the wishlist and spare cards, keeping a sensible number of lands. */
export function fillRandom(s: State, deck: Deck, infoOf: InfoOf, ok: (c: Owned) => boolean, random = Math.random): Entry[] {
  const isLand = (c: Owned) => isBasic(c.name) || !!infoOf(c)?.typeLine.split(' // ')[0].includes('Land')
  const landsIn = deck.cards.filter(isLand).reduce((n, c) => n + c.inDeck, 0)
  const open = openSpots(deck)
  let lands = Math.min(open, Math.max(0, defaultLands(deck, infoOf) - landsIn))
  let spells = open - lands
  const bag = extras(s, deck, ok).flatMap(e => Array.from({ length: Math.min(e.qty, DECK_SIZE) }, () => ({ ...e, qty: 1 })))
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[bag[i], bag[j]] = [bag[j], bag[i]]
  }
  const out: Entry[] = []
  for (const e of bag) {
    if (isLand(e)) {
      if (lands <= 0) continue
      lands -= 1
    } else {
      if (spells <= 0) continue
      spells -= 1
    }
    out.push(e)
  }
  return [...out, ...basicLands(s, deck, infoOf, open - out.length)]
}
