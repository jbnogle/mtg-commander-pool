// Pure data model: decks, pools and one shared collection. No UI or network here.
export interface DeckCard {
  name: string
  qty: number // copies wanted in the pool
  inDeck: number // copies physically in this deck
  set?: string
  cn?: string
  category: string
}

export interface Deck {
  id: string
  name: string
  commander: string // card name, '' if none
  cards: DeckCard[]
  targets?: Record<string, number> // per category, for finishing the deck
  maxCreatures?: number
  themes?: string[] // suggestion themes switched on
}

export interface State {
  decks: Deck[]
  owned: Record<string, number> // key(name) -> physical copies
  basicsOwned: boolean
  haveTokens?: string[] // tokens owned, shared by all decks
}

export const DECK_SIZE = 100
export const emptyState = (): State => ({ decks: [], owned: {}, basicsOwned: true })

export const key = (name: string) => name.split(' // ')[0].trim().toLowerCase()
export const isBasic = (name: string) =>
  /^(snow-covered )?(plains|island|swamp|mountain|forest|wastes)$/.test(key(name))

// Cards whose own rules text allows more than one copy in a Commander deck.
const COPY_LIMITS: Record<string, number> = {
  'nazgul': 9, 'seven dwarves': 7, 'relentless rats': Infinity, 'rat colony': Infinity,
  'shadowborn apostle': Infinity, 'persistent petitioners': Infinity, "dragon's approach": Infinity,
  'slime against humanity': Infinity, 'hare apparent': Infinity, 'templar knight': Infinity,
  "tempest hawk": Infinity, 'cid, timeless artificer': Infinity,
}

/** Most copies of this card one deck may hold. */
export const copyLimit = (name: string) =>
  isBasic(name) ? Infinity : COPY_LIMITS[key(name).normalize('NFD').replace(/\p{M}/gu, '')] ?? 1

export const findDeck = (s: State, id: string) => s.decks.find(d => d.id === id)!
export const findCard = (d: Deck, name: string) => d.cards.find(c => key(c.name) === key(name))

export const deckCount = (d: Deck) => d.cards.reduce((n, c) => n + c.inDeck, 0)
export const poolCount = (d: Deck) => d.cards.reduce((n, c) => n + c.qty, 0)

const unlimited = (s: State, name: string) => s.basicsOwned && isBasic(name)

/** Decks other than `deckId` that physically hold this card. */
export const holders = (s: State, name: string, deckId: string) =>
  unlimited(s, name) ? [] : s.decks.filter(d => d.id !== deckId && (findCard(d, name)?.inDeck ?? 0) > 0)

/** Owned copies that are not sitting in any deck. */
export function freeCopies(s: State, name: string): number {
  if (unlimited(s, name)) return Infinity
  const used = s.decks.reduce((n, d) => n + (findCard(d, name)?.inDeck ?? 0), 0)
  return Math.max(0, (s.owned[key(name)] ?? 0) - used)
}

export type Status = 'have' | 'elsewhere' | 'need'

export function status(s: State, deck: Deck, c: DeckCard): Status {
  if (c.inDeck >= c.qty || freeCopies(s, c.name) > 0) return 'have'
  return holders(s, c.name, deck.id).length ? 'elsewhere' : 'need'
}

/** Copies this deck still has to get hold of. */
export const shortfall = (s: State, c: DeckCard) =>
  Math.max(0, c.qty - c.inDeck - Math.min(c.qty, freeCopies(s, c.name)))

// --- changes. Each takes a state and returns a new one. ---

function change(s: State, fn: (draft: State) => void): State {
  const draft = structuredClone(s)
  fn(draft)
  return draft
}

const room = (d: Deck) => Math.max(0, DECK_SIZE - deckCount(d))

/** Move free copies of a card into the deck, as far as room allows. */
export const putInDeck = (s: State, deckId: string, name: string) =>
  change(s, n => {
    const d = findDeck(n, deckId)
    const c = findCard(d, name)
    if (!c) return
    c.inDeck += Math.max(0, Math.min(c.qty - c.inDeck, freeCopies(n, name), room(d)))
  })

export const takeOut = (s: State, deckId: string, name: string) =>
  change(s, n => {
    const c = findCard(findDeck(n, deckId), name)
    if (c) c.inDeck = 0
  })

/** One more copy into the deck, raising the pool quantity if the card allows it. */
export const addOne = (s: State, deckId: string, name: string) =>
  change(s, n => {
    const d = findDeck(n, deckId)
    const c = findCard(d, name)
    if (!c || !freeCopies(n, name) || !room(d)) return
    if (c.inDeck >= c.qty) {
      if (c.qty >= copyLimit(name)) return
      c.qty += 1
    }
    c.inDeck += 1
  })

export const takeOne = (s: State, deckId: string, name: string) =>
  change(s, n => {
    const c = findCard(findDeck(n, deckId), name)
    if (c && c.inDeck > 0) c.inDeck -= 1
  })

/** The user acquired a copy for this deck. */
export function gotCopy(s: State, deckId: string, name: string): State {
  const next = change(s, n => {
    n.owned[key(name)] = (n.owned[key(name)] ?? 0) + 1
  })
  return putInDeck(next, deckId, name)
}

/** The user no longer has one copy. Pull it from a deck if every copy was in use. */
export const lostCopy = (s: State, name: string, preferDeck?: string) =>
  change(s, n => {
    const k = key(name)
    if (!n.owned[k]) return
    n.owned[k] -= 1
    const users = n.decks
      .filter(d => (findCard(d, name)?.inDeck ?? 0) > 0)
      .sort(a => (a.id === preferDeck ? -1 : 1))
    const used = users.reduce((t, d) => t + findCard(d, name)!.inDeck, 0)
    if (used > n.owned[k] && users[0]) findCard(users[0], name)!.inDeck -= 1
    if (!n.owned[k]) delete n.owned[k]
  })

/** Physically move a copy from one deck to another. */
export function moveCopy(s: State, fromId: string, toId: string, name: string): State {
  const next = change(s, n => {
    const c = findCard(findDeck(n, fromId), name)
    if (c && c.inDeck > 0) c.inDeck -= 1
  })
  return putInDeck(next, toId, name)
}

/** Owned, unused cards in a deck's pool that could fill the hole left by `name`. */
export function replacements(s: State, deckId: string, name: string): DeckCard[] {
  const d = findDeck(s, deckId)
  const category = findCard(d, name)?.category
  return d.cards.filter(
    c => c.category === category && key(c.name) !== key(name) && c.inDeck < c.qty &&
      !isBasic(c.name) && freeCopies(s, c.name) > 0,
  )
}

export const addToPool = (s: State, deckId: string, card: Omit<DeckCard, 'inDeck' | 'qty'>) =>
  change(s, n => {
    const d = findDeck(n, deckId)
    const existing = findCard(d, card.name)
    if (!existing) d.cards.push({ ...card, qty: 1, inDeck: 0 })
    else if (existing.qty < copyLimit(card.name)) existing.qty += 1
  })

export const updateCard = (s: State, deckId: string, name: string, patch: Partial<DeckCard>) =>
  change(s, n => {
    const c = findCard(findDeck(n, deckId), name)
    if (!c) return
    Object.assign(c, patch)
    c.inDeck = Math.min(c.inDeck, c.qty)
  })

export const removeFromPool = (s: State, deckId: string, name: string) =>
  change(s, n => {
    const d = findDeck(n, deckId)
    d.cards = d.cards.filter(c => key(c.name) !== key(name))
    if (key(d.commander) === key(name)) d.commander = ''
  })

export interface BuyLine { name: string; qty: number; decks: string[]; set?: string; cn?: string }

/** What to buy. By default one owned copy serves every deck. */
export function buyList(s: State, perDeckCopies: boolean): BuyLine[] {
  const lines = new Map<string, BuyLine & { most: number; total: number }>()
  for (const d of s.decks) {
    for (const c of d.cards) {
      if (unlimited(s, c.name)) continue
      const k = key(c.name)
      const line = lines.get(k) ??
        { name: c.name, qty: 0, decks: [], set: c.set, cn: c.cn, most: 0, total: 0 }
      line.decks.push(d.name)
      line.most = Math.max(line.most, c.qty)
      line.total += c.qty
      lines.set(k, line)
    }
  }
  return [...lines.entries()]
    .map(([k, { most, total, ...line }]) => ({
      ...line,
      qty: Math.max(0, (perDeckCopies ? total : most) - (s.owned[k] ?? 0)),
    }))
    .filter(l => l.qty > 0)
}

/** The part of a buy list that one deck is still waiting on. */
export function forDeck(lines: BuyLine[], deck: Deck): BuyLine[] {
  return lines.flatMap(l => {
    const c = findCard(deck, l.name)
    const open = c ? c.qty - c.inDeck : 0
    return open > 0 ? [{ ...l, qty: Math.min(l.qty, open), set: c!.set, cn: c!.cn }] : []
  })
}
