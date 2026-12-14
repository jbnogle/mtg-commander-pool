import { useCallback, useEffect, useState } from 'react'
import { DECK_SIZE, Incoming, State, addFromCollection, deckCount, findCard, findDeck, gotCopy, moveCopy } from './model'
import { Cache, Ref, fetchCards, loadCache, saveCache } from './scryfall'
import { load, save } from './store'
import { Home } from './screens/Home'
import { DeckView } from './screens/DeckView'
import { BuyList } from './screens/BuyList'
import { Finish } from './screens/Finish'
import { Suggest } from './screens/Suggest'
import { Tokens } from './screens/Tokens'
import { Settings } from './screens/Settings'
import { Collection } from './screens/Collection'
import { Fill } from './screens/Fill'
import { SwapSheet } from './screens/SwapSheet'

export interface Ctx {
  state: State
  update: (next: State) => void
  cache: Cache
  addInfo: (more: Cache) => void
  need: (refs: Ref[], force?: boolean) => Promise<void>
  go: (hash: string) => void
  offline: string
  acquire: (deckId: string, name: string) => void // a new copy, for a card this deck wants
  place: (deckId: string, incoming: Incoming) => void // an owned card into a deck, swapping if full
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
  const full = (deckId: string) => deckCount(findDeck(state, deckId)) >= DECK_SIZE
  const acquire = (deckId: string, name: string) => {
    const card = findCard(findDeck(state, deckId), name)!
    if (full(deckId) && card.inDeck < card.qty) setSwap({ deckId, incoming: { kind: 'got', card } })
    else update(gotCopy(state, deckId, name))
  }
  const place = (deckId: string, incoming: Incoming) => {
    if (full(deckId)) setSwap({ deckId, incoming })
    else if (incoming.kind === 'move') update(moveCopy(state, incoming.from!, deckId, incoming.card.name))
    else update(addFromCollection(state, deckId, incoming.card))
  }

  const ctx: Ctx = { state, update, cache, addInfo, need, offline, acquire, place, go: h => { location.hash = h } }
  const [, page, id, sub] = hash.split('/')
  const deck = page === 'deck' ? state.decks.find(d => d.id === id) : undefined

  return (
    <div className="app">
      {saveError && <p className="warn">{saveError}</p>}
      {deck && sub === 'finish' ? <Finish key={deck.id} ctx={ctx} deck={deck} />
        : deck && sub === 'tokens' ? <Tokens key={deck.id} ctx={ctx} deck={deck} />
        : deck && sub === 'fill' ? <Fill key={deck.id} ctx={ctx} deck={deck} />
        : deck && sub === 'suggest' ? <Suggest key={deck.id} ctx={ctx} deck={deck} />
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
