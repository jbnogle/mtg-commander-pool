// Reads an Archidekt text export, e.g.
// 1x Sol Ring (trc) 499 *F* [Ramp,Artifact{noDeck}] ^Have,#37d67a^
import { DECK_SIZE, Deck, DeckCard, State, findCard, freeCopies, isBasic, key, shelveOwned } from './model'

export interface Line {
  name: string
  qty: number
  set?: string
  cn?: string
  category: string
  commander: boolean
  have: boolean
}

export function parseExport(text: string): { lines: Line[]; skipped: string[] } {
  const lines: Line[] = []
  const skipped: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    let rest = raw.trim()
    if (!rest || rest.startsWith('//')) continue
    const tag = rest.match(/\^([^,^]*)(,[^^]*)?\^/)
    const cats = rest.match(/\[([^\]]*)\]/)
    rest = rest.replace(/\^[^^]*\^/g, '').replace(/\[[^\]]*\]/g, '').replace(/\*[A-Z]\*/g, '').trim()
    const m = rest.match(/^(?:(\d+)x?\s+)?(.+?)(?:\s+\(([A-Za-z0-9]+)\)(?:\s+(\S+))?)?$/)
    // A line with no quantity and no set is a heading or stray text, not a card.
    if (!m || (!m[1] && !m[3])) {
      skipped.push(raw.trim())
      continue
    }
    const category = (cats?.[1].split(',')[0] ?? '').replace(/\{[^}]*\}/g, '').trim()
    lines.push({
      qty: m[1] ? Number(m[1]) : 1,
      name: m[2].trim(),
      set: m[3]?.toLowerCase(),
      cn: m[4],
      category: category || 'Other',
      commander: /^commander/i.test(category),
      have: tag?.[1].trim().toLowerCase() === 'have',
    })
  }
  return { lines, skipped }
}

/**
 * Add an imported list as a new deck.
 * `separate` means Have cards are extra copies, not the ones already recorded.
 */
export function importDeck(s: State, id: string, name: string, lines: Line[], separate: boolean): State {
  const next = structuredClone(s)
  const deck: Deck = { id, name, commander: '', cards: [] }
  for (const l of lines) {
    let c = findCard(deck, l.name)
    if (!c) {
      c = { name: l.name, qty: 0, inDeck: 0, set: l.set, cn: l.cn, category: l.category }
      deck.cards.push(c)
    }
    c.qty += l.qty
    if (l.commander && !deck.commander) deck.commander = l.name
  }

  const have = new Map<string, number>()
  for (const l of lines) if (l.have) have.set(key(l.name), (have.get(key(l.name)) ?? 0) + l.qty)
  for (const [k, q] of have) {
    next.owned[k] = separate ? (next.owned[k] ?? 0) + q : Math.max(next.owned[k] ?? 0, q)
  }
  next.decks.push(deck)

  // Fill the physical deck: commander, then Have cards, then basic lands.
  let left = DECK_SIZE
  const place = (c: DeckCard) => {
    const n = Math.max(0, Math.min(c.qty - c.inDeck, freeCopies(next, c.name), left))
    c.inDeck += n
    left -= n
  }
  deck.cards.filter(c => key(c.name) === key(deck.commander)).forEach(place)
  deck.cards.filter(c => have.has(key(c.name))).forEach(place)
  if (next.basicsOwned) deck.cards.filter(c => isBasic(c.name)).forEach(place)

  for (const c of deck.cards) {
    if (next.owned[key(c.name)]) {
      next.collection = { ...next.collection, [key(c.name)]: { name: c.name, set: c.set, cn: c.cn } }
    }
  }
  // Have cards that didn't fit go to the collection rather than the wishlist.
  shelveOwned(next, deck, new Set(have.keys()))
  return next
}
