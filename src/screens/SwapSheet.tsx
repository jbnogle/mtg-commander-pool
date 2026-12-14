import { useState } from 'react'
import { Ctx } from '../App'
import { mainType } from '../categorize'
import { DECK_SIZE, DeckCard, Incoming, addOwned, findDeck, isCommander, key, shelve, swapIn } from '../model'
import { printKey } from '../scryfall'
import { colorStyle } from './colors'
import { SearchInput } from './SearchInput'

/** A card for a full deck: choose what comes out. */
export function SwapSheet({ ctx, deckId, incoming, close }: { ctx: Ctx; deckId: string; incoming: Incoming; close: () => void }) {
  const [query, setQuery] = useState('')
  const { state, cache, update } = ctx
  const deck = findDeck(state, deckId)
  const { card, kind } = incoming
  const info = (c: { name: string; set?: string; cn?: string }) => cache[printKey(c.name, c.set, c.cn)]
  const type = mainType(info(card))
  const closeness = (c: DeckCard) => (c.category === card.category ? 2 : type && mainType(info(c)) === type ? 1 : 0)
  const options = deck.cards
    .filter(c => c.inDeck > 0 && !isCommander(deck, c.name) && key(c.name) !== key(card.name))
    .filter(c => c.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => closeness(b) - closeness(a) || Number(!!b.borrowed) - Number(!!a.borrowed) || a.name.localeCompare(b.name))
  const similar = options.filter(c => closeness(c) > 0)
  const rest = options.filter(c => closeness(c) === 0)

  const row = (c: DeckCard) => (
    <div className="line" style={colorStyle(info(c)?.colors)} key={key(c.name)}>
      <span>{c.name}<i>{c.category}{c.borrowed ? ' · From collection' : ''}</i></span>
      <button aria-label={`Take out ${c.name}`} onClick={() => { update(swapIn(state, deckId, incoming, c.name)); close() }}>Take out</button>
    </div>
  )

  return (
    <div className="backdrop" onClick={close}>
      <div className="sheet" role="dialog" aria-label={`Swap in ${card.name}`} onClick={e => e.stopPropagation()}>
        <button className="x" onClick={close} aria-label="Close">✕</button>
        <h2>Swap in {card.name}</h2>
        <p>{deck.name} already has {DECK_SIZE} cards. The one you take out goes to your collection.</p>
        {kind === 'got' && (
          <button onClick={() => { update(shelve(addOwned(state, card), deckId, card.name)); close() }}>
            Just add to collection
          </button>
        )}
        <div className="filter">
          <SearchInput type="search" aria-label="Filter cards to take out" placeholder="⌕ Find a card to take out"
            value={query} onChange={setQuery} />
        </div>
        {similar.length > 0 && <h3>Similar cards</h3>}
        {similar.map(row)}
        {rest.length > 0 && <h3>Other cards</h3>}
        {rest.map(row)}
      </div>
    </div>
  )
}
