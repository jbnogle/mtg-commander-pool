// Cheapest way to fill a deck to 100 from its pool, within category targets and a creature cap.
import { DECK_SIZE, Deck, DeckCard, State, freeCopies, holders, key } from './model'

export interface Facts { price: number | null; creature: boolean; score?: number }
export interface Options {
  by?: 'price' | 'score' // cheapest first (default), or highest score first
  extra?: DeckCard[] // spare collection cards that may also be used; they don't shape the targets
  maxPrice?: number // most to pay for any one card
}
export interface Pick { card: DeckCard; qty: number; price: number | null; owned: boolean }

export interface Plan {
  picks: Pick[]
  cost: number
  unpriced: number
  empty: number // slots the pool can't fill
  targets: Record<string, number>
  counts: Record<string, number> // finished deck, by category
  creatures: number
  maxCreatures: number
  overCreatures: boolean
  overTarget: string[] // categories filled past their target to reach 100
}

const isLand = (category: string) => /^lands?$/i.test(category)
export const MAX_LANDS = 37

/** Commander first, lands as the pool has them up to 37, the rest in the pool's proportions. */
export function defaultTargets(deck: Deck): Record<string, number> {
  const sizes: Record<string, number> = {}
  for (const c of deck.cards) sizes[c.category] = (sizes[c.category] ?? 0) + c.qty
  const targets: Record<string, number> = {}
  let left = DECK_SIZE
  for (const cat of Object.keys(sizes)) {
    if (cat === 'Commander') targets[cat] = Math.min(sizes[cat], left)
    else if (isLand(cat)) targets[cat] = Math.min(sizes[cat], MAX_LANDS)
    else continue
    left -= targets[cat]
  }
  const rest = Object.keys(sizes).filter(c => !(c in targets))
  const total = rest.reduce((n, c) => n + sizes[c], 0)
  if (total <= left) {
    for (const c of rest) targets[c] = sizes[c]
    return targets
  }
  const shares = rest.map(c => ({ c, exact: (sizes[c] * left) / total }))
  for (const s of shares) targets[s.c] = Math.floor(s.exact)
  let spare = left - shares.reduce((n, s) => n + Math.floor(s.exact), 0)
  for (const s of shares.sort((a, b) => (b.exact % 1) - (a.exact % 1))) {
    if (spare-- > 0) targets[s.c] += 1
  }
  return targets
}

export function plan(s: State, deck: Deck, facts: (c: DeckCard) => Facts, options: Options = {}): Plan {
  const targets = { ...defaultTargets(deck), ...deck.targets }
  const poolSize = deck.cards.reduce((n, c) => n + c.qty, 0)
  const poolCreatures = deck.cards.reduce((n, c) => n + (facts(c).creature ? c.qty : 0), 0)
  const maxCreatures = deck.maxCreatures ??
    (poolSize ? Math.round((poolCreatures / poolSize) * Math.min(poolSize, DECK_SIZE)) : 0)

  const counts: Record<string, number> = {}
  let size = 0
  let creatures = 0
  const count = (c: DeckCard, n: number) => {
    counts[c.category] = (counts[c.category] ?? 0) + n
    size += n
    if (facts(c).creature) creatures += n
  }
  for (const c of deck.cards) count(c, c.inDeck)

  // One entry per copy that could still go in.
  const units: { card: DeckCard; price: number | null; owned: boolean; used: boolean }[] = []
  for (const c of [...deck.cards, ...(options.extra ?? [])]) {
    const open = c.qty - c.inDeck
    const free = Math.min(open, freeCopies(s, c.name))
    for (let i = 0; i < free; i++) units.push({ card: c, price: 0, owned: true, used: false })
    // Cards sitting in another deck are left where they are.
    if (holders(s, c.name, deck.id).length) continue
    const price = facts(c).price
    if (options.maxPrice != null && (price == null || price > options.maxPrice)) continue
    for (let i = free; i < open; i++) units.push({ card: c, price, owned: false, used: false })
  }
  const rank = (u: (typeof units)[number]) => (u.owned ? -1 : u.price ?? Number.MAX_VALUE)
  const score = (u: (typeof units)[number]) => (options.by === 'score' ? facts(u.card).score ?? 0 : 0)
  const star = (u: (typeof units)[number]) => (u.card.starred ? 1 : 0)
  units.sort((a, b) => star(b) - star(a) || score(b) - score(a) || rank(a) - rank(b) || key(a.card.name).localeCompare(key(b.card.name)))

  const picked = new Map<string, Pick>()
  const fill = (withinTarget: boolean, withinCreatures: boolean, starredOnly = false) => {
    for (const u of units) {
      if (size >= DECK_SIZE) return
      if (u.used || (starredOnly && !u.card.starred)) continue
      if (withinTarget && (counts[u.card.category] ?? 0) >= (targets[u.card.category] ?? 0)) continue
      if (withinCreatures && facts(u.card).creature && creatures >= maxCreatures) continue
      u.used = true
      count(u.card, 1)
      const k = `${key(u.card.name)}|${u.owned}`
      const pick = picked.get(k) ?? { card: u.card, qty: 0, price: u.price, owned: u.owned }
      pick.qty += 1
      picked.set(k, pick)
    }
  }
  fill(false, false, true) // starred cards are most wanted, so they skip the balance limits
  fill(true, true)
  fill(false, true) // targets give way before the creature cap does
  fill(false, false)

  const picks = [...picked.values()]
  return {
    picks,
    cost: picks.reduce((n, p) => n + (p.owned ? 0 : (p.price ?? 0) * p.qty), 0),
    unpriced: picks.filter(p => p.price == null).length,
    empty: DECK_SIZE - size,
    targets,
    counts,
    creatures,
    maxCreatures,
    overCreatures: creatures > maxCreatures,
    overTarget: Object.keys(counts).filter(c => picks.some(p => p.card.category === c) && counts[c] > (targets[c] ?? 0)),
  }
}
