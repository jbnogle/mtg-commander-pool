// Pure data model. No UI or network here.
// You own a collection. Each deck is built from it, and has a wishlist: a deck entry's
// `inDeck` copies are in the deck, and the rest of its `qty` is on the wishlist.
export interface DeckCard {
  name: string
  qty: number // copies in the deck plus copies on the wishlist
  inDeck: number // copies physically in this deck
  set?: string
  cn?: string
  category: string
  borrowed?: boolean // filled in from the collection rather than picked for this deck
  starred?: boolean // most wanted for this deck
  ownCopy?: boolean // wants a copy of its own, not one borrowed from another deck
  extra?: number // basic lands added as fillers on top of the ones picked
}

export interface Owned { name: string; set?: string; cn?: string; category?: string }

export interface Deck {
  id: string
  name: string
  commander: string // card name, '' if none
  cards: DeckCard[]
  targets?: Record<string, number> // per category, for finishing the deck
  maxCreatures?: number
  themes?: string[]; maxPrice?: number // suggestion themes switched on
}

/** A hand-picked shopping list for one trip. Cards are looked up by name, so a list never goes stale. */
export interface Trip { id: string; name: string; names: string[]; tokens?: string[] }

export interface State {
  decks: Deck[]
  owned: Record<string, number> // key(name) -> physical copies
  basicsOwned: boolean
  haveTokens?: string[] // tokens owned, shared by all decks
  version?: number
  collection?: Record<string, Owned> // key(name) -> what to show for an owned card
  trips?: Trip[]
  onlineShops?: { domain: string; name: string }[] // Shopify storefronts to check a trip list against
  activeTrip?: string // the list that + Trip buttons add to
  wantedFor?: Record<string, string[]> // key(name) -> decks that wanted it, though it isn't in them
}

export const DECK_SIZE = 100
export const emptyState = (): State => ({ decks: [], owned: {}, basicsOwned: true, version: 2 })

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
export const wishlistCount = (d: Deck) => d.cards.reduce((n, c) => n + c.qty - c.inDeck, 0)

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

/** Other decks that have this card on their wishlist, still waiting for a copy. */
export const wantedBy = (s: State, name: string, deckId: string) =>
  s.decks.filter(d => d.id !== deckId && (findCard(d, name)?.qty ?? 0) > (findCard(d, name)?.inDeck ?? 0))

export type Status = 'have' | 'elsewhere' | 'need'

export function status(s: State, deck: Deck, c: DeckCard): Status {
  if (c.inDeck >= c.qty || freeCopies(s, c.name) > 0) return 'have'
  if (c.ownCopy) return 'need'
  return holders(s, c.name, deck.id).length ? 'elsewhere' : 'need'
}

/** Wishlist cards you already own a spare copy of, ready to put in the deck. Basics are left out. */
export function inCollection(s: State, deck: Deck) {
  return deck.cards
    .filter(c => c.qty > c.inDeck && !isBasic(c.name) && freeCopies(s, c.name) > 0)
    .map(c => ({ name: c.name, wanted: c.qty - c.inDeck, free: Math.min(freeCopies(s, c.name), 99) }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * Wishlist cards that are only available by taking them out of another deck, and which decks hold them.
 * `cards` counts each card once; a card held by two decks shows under both.
 */
export function inOtherDecks(s: State, deck: Deck) {
  const byDeck = new Map<string, { deck: Deck; cards: string[] }>()
  const cards: string[] = []
  for (const c of deck.cards) {
    if (c.qty <= c.inDeck || status(s, deck, c) !== 'elsewhere') continue
    cards.push(c.name)
    for (const d of holders(s, c.name, deck.id)) {
      const row = byDeck.get(d.id) ?? { deck: d, cards: [] }
      row.cards.push(c.name)
      byDeck.set(d.id, row)
    }
  }
  return { cards, decks: [...byDeck.values()].sort((a, b) => b.cards.length - a.cards.length || a.deck.name.localeCompare(b.deck.name)) }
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
export const isCommander = (d: Deck, name: string) => key(d.commander) === key(name)

function remember(n: State, card: Owned) {
  const k = key(card.name)
  const category = n.collection?.[k]?.category ?? (card.category === 'Commander' ? undefined : card.category)
  n.collection = { ...n.collection, [k]: { name: card.name, set: card.set, cn: card.cn, category } }
}

function setWanted(n: State, name: string, deckId: string, wanted: boolean) {
  const k = key(name)
  const ids = (n.wantedFor?.[k] ?? []).filter(id => id !== deckId)
  if (wanted) ids.push(deckId)
  n.wantedFor = { ...n.wantedFor, [k]: ids }
  if (!ids.length) delete n.wantedFor[k]
}

/** Forget an entry with no copies left anywhere. The commander's entry always stays. */
function prune(d: Deck) {
  d.cards = d.cards.filter(c => c.qty > 0 || isCommander(d, c.name))
}

function place(n: State, d: Deck, c: DeckCard, most = Infinity) {
  const add = Math.max(0, Math.min(c.qty - c.inDeck, freeCopies(n, c.name), room(d), most))
  c.inDeck += add
  if (add) setWanted(n, c.name, d.id, false)
}

/** Move free copies of a card from the wishlist into the deck, as far as room allows. */
export const putInDeck = (s: State, deckId: string, name: string) =>
  change(s, n => {
    const d = findDeck(n, deckId)
    const c = findCard(d, name)
    if (c) place(n, d, c)
  })

/** Take one copy out of a deck. You still own it, and a card you picked for this deck stays on its wishlist. */
export const release = (s: State, deckId: string, name: string) =>
  change(s, n => {
    const d = findDeck(n, deckId)
    const c = findCard(d, name)
    if (!c || !c.inDeck) return
    c.inDeck -= 1
    if (isCommander(d, name)) return
    remember(n, c)
    // Fillers and basics came from the collection, so they go back to it.
    if (c.borrowed || isBasic(name)) {
      c.qty -= 1
      if (c.extra) c.extra -= 1
      prune(d)
    }
  })

/** A wishlist card you now own but aren't playing: it stays on the wishlist, and the collection remembers its printing. */
export const shelve = (s: State, deckId: string, name: string) =>
  change(s, n => {
    const c = findCard(findDeck(n, deckId), name)
    if (c && !isCommander(findDeck(n, deckId), name)) remember(n, c)
  })

/** One more copy into the deck, raising the quantity if the card allows it. */
export const addOne = (s: State, deckId: string, name: string) =>
  change(s, n => {
    const d = findDeck(n, deckId)
    const c = findCard(d, name)
    if (!c || !freeCopies(n, name) || !room(d)) return
    if (c.inDeck >= c.qty) {
      if (c.qty >= copyLimit(name)) return
      c.qty += 1
    }
    place(n, d, c, 1)
  })

/** Put an owned card into a deck, whether or not it was on the wishlist. */
export const addFromCollection = (s: State, deckId: string, card: Owned & { category: string }) =>
  change(s, n => {
    const d = findDeck(n, deckId)
    if (!freeCopies(n, card.name) || !room(d)) return
    let c = findCard(d, card.name)
    if (!c) {
      const picked = n.wantedFor?.[key(card.name)]?.includes(deckId)
      c = { name: card.name, set: card.set, cn: card.cn, category: card.category, qty: 1, inDeck: 0 }
      if (!picked) c.borrowed = true
      d.cards.push(c)
    } else if (c.inDeck >= c.qty) {
      if (c.qty >= copyLimit(card.name)) return
      c.qty += 1
      if (isBasic(c.name) && !c.borrowed) c.extra = (c.extra ?? 0) + 1
    }
    place(n, d, c, 1)
  })

/** Record more (or, with a negative number, fewer) owned copies of a card not tied to a deck. */
export const addOwned = (s: State, card: Owned, count = 1) => {
  let next = change(s, n => {
    remember(n, card)
    if (count > 0) n.owned[key(card.name)] = (n.owned[key(card.name)] ?? 0) + count
  })
  for (let i = 0; i > count; i--) next = lostCopy(next, card.name)
  return next
}

/** The user acquired a copy for this deck. */
export function gotCopy(s: State, deckId: string, name: string): State {
  const next = change(s, n => {
    n.owned[key(name)] = (n.owned[key(name)] ?? 0) + 1
    const c = findCard(findDeck(n, deckId), name)
    if (c) remember(n, c)
  })
  const put = putInDeck(next, deckId, name)
  const c = findCard(findDeck(put, deckId), name)
  return c && c.inDeck >= c.qty && c.ownCopy ? updateCard(put, deckId, name, { ownCopy: undefined }) : put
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
    if (used > n.owned[k] && users[0]) {
      const c = findCard(users[0], name)!
      c.inDeck -= 1
      if (c.borrowed) c.qty -= 1
      prune(users[0])
    }
    if (!n.owned[k]) {
      delete n.owned[k]
      delete n.collection?.[k]
    }
  })

/** Physically move a copy from one deck to another. */
export function moveCopy(s: State, fromId: string, toId: string, name: string): State {
  const next = change(s, n => {
    const d = findDeck(n, fromId)
    const c = findCard(d, name)
    if (!c || !c.inDeck) return
    c.inDeck -= 1
    if (c.borrowed) c.qty -= 1
    prune(d)
  })
  return putInDeck(next, toId, name)
}

export interface Incoming {
  kind: 'got' | 'add' | 'move'
  card: Owned & { category: string }
  from?: string // deck a moved card comes out of
}

/** Swap a card into a full deck: the one pulled goes to the collection. */
export function swapIn(s: State, deckId: string, incoming: Incoming, outName: string): State {
  const { kind, card, from } = incoming
  let next = kind === 'got' ? addOwned(s, card) : s
  next = release(next, deckId, outName)
  return kind === 'move' ? moveCopy(next, from!, deckId, card.name) : addFromCollection(next, deckId, card)
}

/** Take wishlist copies you already own off the wishlist. */
export function shelveOwned(n: State, d: Deck, only?: Set<string>) {
  for (const c of d.cards) {
    if (only && !only.has(key(c.name))) continue
    if (isCommander(d, c.name)) {
      place(n, d, c)
      continue
    }
    // Owned copies stay on the wishlist, which shows them as in the collection.
    if (n.owned[key(c.name)]) remember(n, c)
  }
}

/** Older versions took released cards off the wishlist and only noted the deck. Put them back. */
export const restoreWishlist = (s: State): State => {
  if (!Object.keys(s.wantedFor ?? {}).length) return s
  return change(s, n => {
    for (const [k, ids] of Object.entries(n.wantedFor ?? {})) {
      for (const id of ids) {
        const d = n.decks.find(x => x.id === id)
        const saved = n.collection?.[k]
        if (!d || !saved || findCard(d, saved.name)) continue
        d.cards.push({ name: saved.name, set: saved.set, cn: saved.cn, category: saved.category ?? 'Other', qty: 1, inDeck: 0 })
      }
    }
    delete n.wantedFor
  })
}

/** Bring data from the pool design up to the collection-and-wishlist design. */
export const migrate = (s: State): State =>
  s.version === 2 ? s : change(s, n => {
    for (const d of n.decks) for (const c of d.cards) if (n.owned[key(c.name)]) remember(n, c)
    for (const d of n.decks) shelveOwned(n, d)
    n.version = 2
  })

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
    if (patch.category) {
      remember(n, c)
      n.collection![key(name)].category = patch.category
    }
  })

/** Star or unstar a card, in one deck or in every deck that wants it. */
export const setStar = (s: State, name: string, starred: boolean, deckId?: string) =>
  change(s, n => {
    for (const d of n.decks) {
      if (deckId && d.id !== deckId) continue
      const c = findCard(d, name)
      if (c && c.qty > c.inDeck) c.starred = starred || undefined
    }
  })

const hasName = (names: string[], name: string) => names.some(n => key(n) === key(name))
export const activeTrip = (s: State) => (s.trips ?? []).find(t => t.id === s.activeTrip) ?? s.trips?.[0]
export const inActiveTrip = (s: State, name: string) => hasName(activeTrip(s)?.names ?? [], name)

export const addTrip = (s: State, name: string) =>
  change(s, n => {
    const trip = { id: Math.random().toString(36).slice(2, 9), name: name.trim() || 'Trip', names: [] }
    n.trips = [...(n.trips ?? []), trip]
    n.activeTrip = trip.id
  })
export const renameTrip = (s: State, id: string, name: string) =>
  change(s, n => { const t = n.trips?.find(x => x.id === id); if (t) t.name = name.trim() || t.name })
export const deleteTrip = (s: State, id: string) =>
  change(s, n => {
    n.trips = (n.trips ?? []).filter(t => t.id !== id)
    if (n.activeTrip === id) n.activeTrip = n.trips[0]?.id
  })
export const setActiveTrip = (s: State, id: string) => change(s, n => { n.activeTrip = id })
export const addToTrip = (s: State, id: string, names: string[]) =>
  change(s, n => {
    const t = n.trips?.find(x => x.id === id)
    if (t) for (const name of names) if (!hasName(t.names, name)) t.names.push(name)
  })
export const removeFromTrip = (s: State, id: string, name: string) =>
  change(s, n => { const t = n.trips?.find(x => x.id === id); if (t) t.names = t.names.filter(x => key(x) !== key(name)) })
/** Add the card to the active list, or take it off. Makes a list called "Trip" if there isn't one. */
export function toggleTrip(s: State, name: string): State {
  const base = activeTrip(s) ? s : addTrip(s, 'Trip')
  const t = activeTrip(base)!
  return hasName(t.names, name) ? removeFromTrip(base, t.id, name) : addToTrip(base, t.id, [name])
}
export const inActiveTripToken = (s: State, tokenKey: string) => !!activeTrip(s)?.tokens?.includes(tokenKey)
/** Add the token to the active list, or take it off. Makes a list called "Trip" if there isn't one. */
export function toggleTripToken(s: State, tokenKey: string): State {
  const base = activeTrip(s) ? s : addTrip(s, 'Trip')
  const id = activeTrip(base)!.id
  return change(base, n => {
    const t = n.trips!.find(x => x.id === id)!
    const list = t.tokens ?? []
    t.tokens = list.includes(tokenKey) ? list.filter(k => k !== tokenKey) : [...list, tokenKey]
  })
}
/** Drop cards (and tokens) from a list that you no longer need to buy. */
export const finishTrip = (s: State, id: string, stillNeeded: string[], tokensStillNeeded?: string[]) =>
  change(s, n => {
    const t = n.trips?.find(x => x.id === id)
    if (!t) return
    t.names = t.names.filter(x => hasName(stillNeeded, x))
    if (tokensStillNeeded && t.tokens) t.tokens = t.tokens.filter(k => tokensStillNeeded.includes(k))
  })

export const removeFromPool = (s: State, deckId: string, name: string) =>
  change(s, n => {
    const d = findDeck(n, deckId)
    const c = findCard(d, name)
    if (c && n.owned[key(name)]) remember(n, c)
    setWanted(n, name, deckId, false)
    d.cards = d.cards.filter(c => key(c.name) !== key(name))
    if (key(d.commander) === key(name)) d.commander = ''
  })

export interface BuyLine { name: string; qty: number; decks: string[]; categories?: string[]; set?: string; cn?: string }

/** What to buy. By default one owned copy serves every deck. */
export function buyList(s: State, perDeckCopies: boolean): BuyLine[] {
  const lines = new Map<string, BuyLine & { most: number; total: number }>()
  for (const d of s.decks) {
    for (const c of d.cards) {
      if (unlimited(s, c.name)) continue
      const k = key(c.name)
      const line = lines.get(k) ??
        { name: c.name, qty: 0, decks: [], categories: [], set: c.set, cn: c.cn, most: 0, total: 0 }
      line.decks.push(d.name)
      if (!line.categories!.includes(c.category)) line.categories!.push(c.category)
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
    .map(l => {
      // Wishlist cards that want their own copy: buy what the free copies don't cover.
      const own = s.decks.reduce((n, d) => {
        const c = findCard(d, l.name)
        return n + (c?.ownCopy ? Math.max(0, c.qty - c.inDeck) : 0)
      }, 0)
      return own ? { ...l, qty: Math.max(l.qty, own - freeCopies(s, l.name)) } : l
    })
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
