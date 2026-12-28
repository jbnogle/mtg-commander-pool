import { useCallback, useEffect, useRef, useState } from 'react'
import { DECK_SIZE, Deck, Incoming, Owned, State, addFromCollection, addOwned, deckCount, findCard, findDeck, gotCopy, updateCard, moveCopy } from './model'
import { Cache, Ref, fetchCards, loadCache, printKey, saveCache } from './scryfall'
import { Fit, colorFit } from './legal'
import { load, save } from './store'
import { Home } from './screens/Home'
import { DeckView } from './screens/DeckView'
import { BuyList } from './screens/BuyList'
import { Finish } from './screens/Finish'
import { Considering } from './screens/Suggest'
import { Tokens } from './screens/Tokens'
import { Settings } from './screens/Settings'
import { Collection } from './screens/Collection'
import { sortUncategorized } from './categorize'
import { fetchTags, untagged } from './tags'
import { SwapSheet } from './screens/SwapSheet'

export interface Ctx {
  state: State
  update: (next: State) => void
  cache: Cache
  addInfo: (more: Cache) => void
  need: (refs: Ref[], force?: boolean) => Promise<void>
  go: (hash: string) => void
  offline: string
  acquire: (deckId: string, name: string, print?: { set: string; cn: string }) => void // a new copy, for a card this deck wants
  place: (deckId: string, incoming: Incoming) => void // an owned card into a deck, swapping if full
  fit: (deck: Deck, card: Owned) => Fit // whether the card's colors allow it in the deck
}

export function App() {
  const [state, setState] = useState<State>(load)
  const [cache, setCache] = useState<Cache>(loadCache)
  const [hash, setHash] = useState(location.hash)
  const [offline, setOffline] = useState('')
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    const on = () => {
      setHash(location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', on)
    void navigator.storage?.persist?.()
    return () => window.removeEventListener('hashchange', on)
  }, [])

  const update = useCallback((next: State) => {
    setState(next)
    try {
      save(next)
      setSaveError('')
    } catch {
      setSaveError('Could not save on this device. Export a backup from Settings now.')
    }
  }, [])

  const addInfo = useCallback((more: Cache) => {
    setCache(old => {
      const next = { ...old, ...more }
      saveCache(next)
      return next
    })
  }, [])

  const need = useCallback(async (refs: Ref[], force = false) => {
    try {
      addInfo(await fetchCards(refs, loadCache(), force))
      setOffline('')
    } catch {
      setOffline("Couldn't reach Scryfall. Showing saved card data.")
    }
  }, [addInfo])

  const [swap, setSwap] = useState<{ deckId: string; incoming: Incoming } | null>(null)
  const fit = (deck: Deck, card: Owned) => colorFit(deck, card, c => cache[printKey(c.name, c.set, c.cn)])
  // Commanders are needed on every screen, to check colors.
  const commanders = state.decks.flatMap(d => d.cards.filter(c => c.name === d.commander))
  const commanderRefs = commanders.map(c => printKey(c.name, c.set, c.cn)).join()
  useEffect(() => { void need(commanders) }, [commanderRefs, need]) // eslint-disable-line react-hooks/exhaustive-deps
  // Look up what cards do in the background, then sort any that are still "Other".
  const [tagged, setTagged] = useState(0)
  const tagging = useRef(false)
  const names = [...new Set([...state.decks.flatMap(d => d.cards.map(c => c.name)), ...Object.keys(state.owned)])]
  const wanted = untagged(names).join('|')
  useEffect(() => {
    if (!wanted || tagging.current) return
    tagging.current = true
    fetchTags(wanted.split('|'))
      .then(() => setTagged(n => n + 1))
      .catch(() => {}) // tried again next time the app opens or a card is added
      .finally(() => { tagging.current = false })
  }, [wanted, tagged])
  useEffect(() => {
    const next = sortUncategorized(state, c => cache[printKey(c.name, c.set, c.cn)])
    if (next !== state) update(next)
  }, [state, cache, tagged, update])
  const full = (deckId: string) => deckCount(findDeck(state, deckId)) >= DECK_SIZE
  const acquire = (deckId: string, name: string, print?: { set: string; cn: string }) => {
    const card = findCard(findDeck(state, deckId), name)!
    // Bought a different printing than the wishlist has: the deck's card becomes that printing.
    const before = state
    const state2 = print && (card.set !== print.set || card.cn !== print.cn) ? updateCard(before, deckId, name, { set: print.set, cn: print.cn }) : before
    // A card that can't go in is still recorded as owned.
    if (fit(findDeck(state, deckId), card) !== 'ok') update(addOwned(state2, findCard(findDeck(state2, deckId), name)!))
    else if (full(deckId) && card.inDeck < card.qty) {
      update(state2)
      setSwap({ deckId, incoming: { kind: 'got', card: findCard(findDeck(state2, deckId), name)! } })
    } else update(gotCopy(state2, deckId, name))
  }
  const place = (deckId: string, incoming: Incoming) => {
    if (fit(findDeck(state, deckId), incoming.card) !== 'ok') return
    if (full(deckId)) setSwap({ deckId, incoming })
    else if (incoming.kind === 'move') update(moveCopy(state, incoming.from!, deckId, incoming.card.name))
    else update(addFromCollection(state, deckId, incoming.card))
  }

  const ctx: Ctx = { state, update, cache, addInfo, need, offline, acquire, place, fit, go: h => { location.hash = h } }
  const [, page, id, sub] = hash.split('/')
  const deck = page === 'deck' ? state.decks.find(d => d.id === id) : undefined

  return (
    <div className="app">
      {saveError && <p className="warn">{saveError}</p>}
      {deck && (sub === 'finish' || sub === 'fill') ? <Finish key={deck.id} ctx={ctx} deck={deck} />
        : deck && sub === 'tokens' ? <Tokens key={deck.id} ctx={ctx} deck={deck} />
        : deck && sub === 'suggest' ? <main key={deck.id}><a href={`#/deck/${deck.id}`} className="back">‹ {deck.name}</a><Considering ctx={ctx} deck={deck} /></main>
        : deck ? <DeckView key={deck.id} ctx={ctx} deck={deck} />
        : page === 'collection' ? <Collection ctx={ctx} />
        : page === 'buy' ? <BuyList ctx={ctx} />
        : page === 'settings' ? <Settings ctx={ctx} />
        : <Home ctx={ctx} />}
      {swap && <SwapSheet ctx={ctx} {...swap} close={() => setSwap(null)} />}
      <nav>
        <a href="#/" className={!page || page === 'deck' ? 'on' : ''}>Decks</a>
        <a href="#/collection" className={page === 'collection' ? 'on' : ''}>Collection</a>
        <a href="#/buy" className={page === 'buy' ? 'on' : ''}>Buy list</a>
        <a href="#/settings" className={page === 'settings' ? 'on' : ''}>Settings</a>
      </nav>
    </div>
  )
}
