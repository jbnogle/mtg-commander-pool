// Choosing how many of each basic land a deck should run, from the colored mana in its cards.
import { DECK_SIZE, Deck, Owned, State, findCard, findDeck, freeCopies, isBasic, key } from './model'
import { Info } from './scryfall'

export const BASICS: Record<string, string> = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest', C: 'Wastes' }
const WUBRG = ['W', 'U', 'B', 'R', 'G']
export const COLOR_NAMES: Record<string, string> = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green', C: 'Colorless' }

const colorOf = (basic: string) => Object.keys(BASICS).find(c => key(basic).endsWith(BASICS[c].toLowerCase()))!
const isLandCard = (info?: Info) => !!info?.typeLine.split(' // ')[0].includes('Land')

/** Colored mana symbols in a cost. A hybrid symbol counts half for each color. */
export function pips(cost: string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const symbol of cost.match(/\{[^}]+\}/g) ?? []) {
    const colors = WUBRG.filter(c => symbol.includes(c))
    for (const c of colors) out[c] = (out[c] ?? 0) + 1 / colors.length
  }
  return out
}

/** Colors a land can make: its basic land types, and what its text says it adds. */
export function landColors(info: Info, identity?: string[]): string[] {
  const out = new Set<string>()
  const front = info.typeLine.split(' // ')[0]
  for (const c of WUBRG) if (front.includes(BASICS[c])) out.add(c)
  for (const [, clause] of (info.text ?? '').matchAll(/\badds? ([^.\n]*)/gi)) {
    for (const c of WUBRG) if (clause.includes(`{${c}}`)) out.add(c)
    if (/any (one )?(color|type)/i.test(clause)) for (const c of identity?.length ? identity : WUBRG) out.add(c)
  }
  return [...out]
}

/** Share out `total` in proportion to `weights`; every weighted color gets at least one if there's room. */
export function split(total: number, weights: Record<string, number>): Record<string, number> {
  const colors = Object.keys(weights).filter(c => weights[c] > 0)
  const sum = colors.reduce((n, c) => n + weights[c], 0)
  const exact = colors.map(c => ({ c, x: (total * weights[c]) / sum }))
  const out: Record<string, number> = {}
  for (const e of exact) out[e.c] = Math.floor(e.x)
  let spare = total - colors.reduce((n, c) => n + out[c], 0)
  for (const e of [...exact].sort((a, b) => (b.x % 1) - (a.x % 1))) {
    if (spare-- > 0) out[e.c] += 1
  }
  for (const c of colors) {
    const most = colors.reduce((a, b) => (out[b] > out[a] ? b : a))
    if (!out[c] && out[most] > 1) {
      out[most] -= 1
      out[c] = 1
    }
  }
  return out
}

const landCategory = (deck: Deck) =>
  deck.cards.find(c => isBasic(c.name))?.category ?? deck.cards.find(c => /^lands?$/i.test(c.category))?.category ?? 'Land'

/** The land total to start from: the user's own target, else what the lists suggest, kept within 34 to 38. */
export function defaultLands(deck: Deck, infoOf: (c: Owned) => Info | undefined): number {
  const saved = deck.targets?.[landCategory(deck)]
  if (saved != null) return saved
  const listed = deck.cards.filter(c => isBasic(c.name) || isLandCard(infoOf(c))).reduce((n, c) => n + c.qty, 0)
  return Math.min(38, Math.max(34, listed))
}

export interface LandPlan {
  total: number
  lines: { name: string; from: number; to: number }[]
  nonbasic: number // other lands already in the deck, left alone
  sources: Record<string, number> // other lands in the deck that make each color
  weights: Record<string, number> // share of colored mana, 0 to 1
  estimated: number // cards still to come that were estimated
  source: 'wishlist' | 'deck'
  cards: number // deck size afterwards
  short: number // basics wanted that don't fit, or aren't owned
  missing: number // cards whose data hasn't loaded
}

export function planLands(s: State, deck: Deck, infoOf: (c: Owned) => Info | undefined, total: number): LandPlan {
  const missing = deck.cards.filter(c => !isBasic(c.name) && !infoOf(c)).length
  const commander = findCard(deck, deck.commander)
  const identity = commander ? infoOf(commander)?.colors : undefined
  const spells = deck.cards.filter(c => !isBasic(c.name) && infoOf(c) && !isLandCard(infoOf(c)))

  const tally = (count: (c: Deck['cards'][number]) => number) => {
    const mana: Record<string, number> = {}
    let cards = 0
    for (const c of spells) {
      const n = count(c)
      cards += n
      for (const [color, k] of Object.entries(pips(infoOf(c)!.manaCost ?? ''))) {
        if (!identity || identity.includes(color)) mana[color] = (mana[color] ?? 0) + k * n
      }
    }
    return { mana, cards }
  }

  const now = tally(c => c.inDeck)
  const coming = tally(c => c.qty - c.inDeck)
  const basis = coming.cards ? coming : now
  const nonbasic = deck.cards.filter(c => !isBasic(c.name) && isLandCard(infoOf(c))).reduce((n, c) => n + c.inDeck, 0)
  const estimated = basis.cards ? Math.max(0, DECK_SIZE - total - now.cards) : 0
  const mana = { ...now.mana }
  for (const [color, k] of Object.entries(basis.mana)) mana[color] = (mana[color] ?? 0) + (k / basis.cards) * estimated

  // With no colored symbols to go on, split evenly across the commander's colors.
  if (!Object.keys(mana).length) for (const c of identity?.length ? identity : ['C']) mana[c] = 1
  const sum = Object.values(mana).reduce((n, k) => n + k, 0)
  const weights = Object.fromEntries(Object.entries(mana).map(([c, k]) => [c, k / sum]))

  const inDeck = deck.cards.reduce((n, c) => n + c.inDeck, 0)
  const basicsNow = deck.cards.filter(c => isBasic(c.name)).reduce((n, c) => n + c.inDeck, 0)
  const wanted = Math.max(0, total - nonbasic)

  // Lands already in the deck cover colors too, so the basics only make up what's left.
  const sources: Record<string, number> = {}
  for (const c of deck.cards) {
    const i = infoOf(c)
    if (isBasic(c.name) || !isLandCard(i)) continue
    for (const color of landColors(i!, identity)) sources[color] = (sources[color] ?? 0) + c.inDeck
  }
  const gaps = Object.fromEntries(Object.entries(weights).map(([c, w]) => [c, Math.max(0, total * w - (sources[c] ?? 0))]))
  const room = Math.min(wanted, DECK_SIZE - (inDeck - basicsNow))
  const goal = split(room, Object.values(gaps).some(g => g > 0) ? gaps : mana)

  // Keep the basics already used for a color (snow-covered ones too).
  const names = new Set(deck.cards.filter(c => isBasic(c.name)).map(c => c.name))
  for (const color of Object.keys(goal)) {
    if (![...names].some(n => colorOf(n) === color)) names.add(BASICS[color])
  }
  const lines: LandPlan['lines'] = []
  const done = new Set<string>()
  for (const name of [...names].sort((a, b) => (findCard(deck, b)?.inDeck ?? 0) - (findCard(deck, a)?.inDeck ?? 0))) {
    const color = colorOf(name)
    const from = findCard(deck, name)?.inDeck ?? 0
    let to = done.has(color) ? 0 : goal[color] ?? 0
    done.add(color)
    if (!s.basicsOwned) to = Math.min(to, from + freeCopies(s, name))
    if (from || to) lines.push({ name, from, to })
  }
  const placed = lines.reduce((n, l) => n + l.to, 0)

  return {
    total, lines: lines.sort((a, b) => a.name.localeCompare(b.name)), nonbasic, sources, weights, estimated,
    source: coming.cards ? 'wishlist' : 'deck', cards: inDeck - basicsNow + placed, short: wanted - placed, missing,
  }
}

export function applyLands(s: State, deckId: string, plan: LandPlan): State {
  const next = structuredClone(s)
  const deck = findDeck(next, deckId)
  const category = landCategory(deck)
  for (const { name, to } of plan.lines) {
    let c = findCard(deck, name)
    if (!c) {
      c = { name, qty: 0, inDeck: 0, category }
      deck.cards.push(c)
    }
    const waiting = next.basicsOwned ? 0 : Math.max(0, c.qty - c.inDeck - Math.max(0, to - c.inDeck))
    c.inDeck = to
    c.qty = to + waiting
    delete c.borrowed
    delete c.extra
  }
  deck.cards = deck.cards.filter(c => c.qty > 0 || key(c.name) === key(deck.commander))
  deck.targets = { ...deck.targets, [category]: plan.total }
  return next
}
