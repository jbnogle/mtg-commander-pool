import { SearchInput } from './SearchInput'
import { colorStyle } from './colors'
import { useEffect, useState } from 'react'
import { Ctx } from '../App'
import { inCollection, inOtherDecks, isBasic, isCommander, wantedBy, inActiveTrip, toggleTrip, setStar, DECK_SIZE, Deck, DeckCard, addToPool, copyLimit, deckCount, findCard, findDeck, freeCopies, holders, key, wishlistCount } from '../model'
import { printKey } from '../scryfall'
import { OFF_COLOR } from '../legal'
import { CardSearch } from './CardSearch'
import { CardSheet } from './CardSheet'
import { ManaCost } from './ManaCost'
import { LandSheet } from './LandSheet'
import { CategorySheet } from './CategorySheet'
import { ExportSheet } from './ExportSheet'

export const money = (n: number | null | undefined) => (n == null ? '—' : `$${n.toFixed(2)}`)

export function DeckView({ ctx, deck }: { ctx: Ctx; deck: Deck }) {
  const { state, cache, need } = ctx
  const [tab, setTab] = useState<'deck' | 'wish'>('deck')
  const [open, setOpen] = useState('')
  const [query, setQuery] = useState('')
  const [note, setNote] = useState('')
  const [lands, setLands] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [checking, setChecking] = useState(false)

  const refs = deck.cards.map(c => `${c.name}|${c.set}|${c.cn}`).join()
  useEffect(() => { void need(deck.cards) }, [refs, need]) // eslint-disable-line react-hooks/exhaustive-deps

  const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const wanted = plain(query.trim())
  const info = (c: DeckCard) => cache[printKey(c.name, c.set, c.cn)]
  const count = (c: DeckCard) => (tab === 'deck' ? c.inDeck : c.qty - c.inDeck)
  const listed = deck.cards.filter(c => count(c) > 0)
  const match = (c: DeckCard) => !wanted || plain(`${c.name} ${info(c)?.typeLine ?? ''}`).includes(wanted)

  const categories = [...new Set(listed.map(c => c.category))]
    .sort((a, b) => (a === 'Commander' ? -1 : b === 'Commander' ? 1 : a.localeCompare(b)))
  const full = deckCount(deck) >= DECK_SIZE
  const inDeck = deck.cards.filter(c => c.inDeck > 0)
  const value = inDeck.reduce((n, c) => n + (info(c)?.price ?? 0) * c.inDeck, 0)
  const unpriced = inDeck.reduce((n, c) => n + (info(c)?.price == null ? c.inDeck : 0), 0)

  // What a wishlist row offers depends on where the card is.
  const wishAction = (c: DeckCard) => {
    const fit = ctx.fit(deck, c)
    const owned = freeCopies(state, c.name) > 0
    const other = holders(state, c.name, deck.id)[0]
    const got = { button: 'Got it', run: () => ctx.acquire(deck.id, c.name) }
    if (fit === 'off') return { label: OFF_COLOR, tone: 'need', ...(owned || other ? { button: '', run: undefined } : got) }
    if (fit === 'unknown' && (owned || other)) return { label: 'Loading colors…', tone: 'have', button: '', run: undefined }
    if (owned) {
      return { label: 'In collection', tone: 'have', button: full ? 'Swap in' : 'Add', run: () => ctx.place(deck.id, { kind: 'add', card: c }) }
    }
    if (other) {
      return { label: `In: ${other.name}`, tone: 'elsewhere', button: 'Move', run: () => ctx.place(deck.id, { kind: 'move', card: c, from: other.id }) }
    }
    return { label: '', tone: 'need', ...got }
  }

  return (
    <main>
      <a href="#/" className="back">‹ Decks</a>
      <h1>{deck.name}</h1>
      <p className="counts"><strong>Deck {deckCount(deck)}/{DECK_SIZE}</strong> · Wishlist {wishlistCount(deck)}</p>
      <p className="value">
        Estimated deck value <strong>{money(value)}</strong>
        {unpriced > 0 && <small> · {unpriced} {unpriced === 1 ? 'card' : 'cards'} without a price left out</small>}
      </p>
      {ctx.offline && <p className="warn">{ctx.offline}</p>}
      {!full && <p><a href={`#/deck/${deck.id}/finish`}>Finish the deck ›</a></p>}
      <div className="actions">
        <button onClick={() => { setNote(''); setLands(true) }}>Optimize basic lands…</button>
        <button onClick={() => { setNote(''); setChecking(true) }}>Check categories…</button>
        <button onClick={() => setExporting(true)}>Export…</button>
      </div>
      <AddCard ctx={ctx} deck={deck} />
      <p>{full && <><a href={`#/deck/${deck.id}/suggest`}>Worth considering ›</a> · </>}<a href={`#/deck/${deck.id}/tokens`}>Tokens ›</a></p>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'deck'} onClick={() => setTab('deck')}>Deck {deckCount(deck)}</button>
        <button role="tab" aria-selected={tab === 'wish'} onClick={() => setTab('wish')}>Wishlist {wishlistCount(deck)}</button>
      </div>
      {note && <p className="muted" role="status">{note}</p>}
      {tab === 'wish' && <InCollection ctx={ctx} deck={deck} />}
      {tab === 'wish' && <InOtherDecks ctx={ctx} deck={deck} />}
      <div className="filter">
        <SearchInput type="search" aria-label="Filter the cards below" placeholder="⌕ Filter the cards below by name or type"
          value={query} onChange={setQuery} />
      </div>
      {categories.map(cat => {
        const all = listed.filter(c => c.category === cat)
        const shown = all.filter(match).sort((a, b) => Number(!!b.starred) - Number(!!a.starred) || a.name.localeCompare(b.name))
        if (!shown.length) return null
        return (
          <section key={cat}>
            <h3>{cat} <small>{all.reduce((n, c) => n + count(c), 0)}</small></h3>
            {shown.map(c => {
              const act = tab === 'wish' ? wishAction(c) : null
              return (
                <div className="line" style={colorStyle(info(c)?.colors)} key={key(c.name)}>
                  <button className="peek" onClick={() => { setNote(''); setOpen(c.name) }}>
                    <span>
                      {count(c) > 1 ? `${count(c)}× ` : ''}{c.name}
                      <i>{info(c)?.typeLine}</i>
                      {act?.label && <em className={act.tone}>{act.label}</em>}
                      {c.inDeck > 0 && !isBasic(c.name) && !isCommander(deck, c.name) && wantedBy(ctx.state, c.name, deck.id).length > 0 && (
                        <em className="need">Wanted by {wantedBy(ctx.state, c.name, deck.id).map(x => x.name).join(', ')}</em>
                      )}
                      {c.ownCopy && c.qty > c.inDeck && <em className="need">Own copy</em>}
                      {!act && c.borrowed && <em className="have">From collection</em>}
                      {!act && ctx.fit(deck, c) === 'off' && <em className="need">{OFF_COLOR}</em>}
                    </span>
                    <small className="side">
                      <ManaCost cost={info(c)?.manaCost} />
                      {money(info(c)?.price)}
                    </small>
                  </button>
                  {tab === 'wish' && (
                    <button className="star" aria-pressed={!!c.starred} aria-label={`${c.starred ? 'Unstar' : 'Star'} ${c.name}`}
                      onClick={() => ctx.update(setStar(ctx.state, c.name, !c.starred, deck.id))}>{c.starred ? '★' : '☆'}</button>
                  )}
                  {tab === 'wish' && freeCopies(ctx.state, c.name) === 0 && (
                    <button className="trip" aria-pressed={inActiveTrip(ctx.state, c.name)} aria-label={`${inActiveTrip(ctx.state, c.name) ? 'Take off' : 'Add to'} trip list: ${c.name}`}
                      onClick={() => ctx.update(toggleTrip(ctx.state, c.name))}>{inActiveTrip(ctx.state, c.name) ? '✓ Trip' : '+ Trip'}</button>
                  )}
                  {act?.button && <button className="act" aria-label={`${act.button}: ${c.name}`} onClick={act.run}>{act.button}</button>}
                </div>
              )
            })}
          </section>
        )
      })}
      {!listed.some(match) && (
        <p className="muted">
          {wanted ? `Nothing here matches “${query.trim()}”.`
            : tab === 'deck' ? 'No cards in this deck yet.' : 'Nothing on the wishlist. Add cards above.'}
        </p>
      )}
      {checking && <CategorySheet ctx={ctx} deck={deck} close={message => { setChecking(false); setNote(message ?? '') }} />}
      {exporting && <ExportSheet ctx={ctx} deck={deck} close={() => setExporting(false)} />}
      {lands && <LandSheet ctx={ctx} deck={deck} close={message => { setLands(false); setNote(message ?? '') }} />}
      {open && findCard(deck, open) && (
        <CardSheet ctx={ctx} deck={deck} name={open} close={message => { setOpen(''); setNote(message ?? '') }} />
      )}
    </main>
  )
}

function AddCard({ ctx, deck }: { ctx: Ctx; deck: Deck }) {
  const commander = findCard(deck, deck.commander)
  const colors = commander ? ctx.cache[printKey(commander.name, commander.set, commander.cn)]?.colors ?? null : null
  const categories = [...new Set(deck.cards.map(c => c.category))].filter(c => c !== 'Commander').sort()
  return (
    <CardSearch ctx={ctx} heading="Add to wishlist" label="Add a card to the wishlist"
      placeholder="Card name to add to the wishlist" colors={colors} categories={categories}
      button={r => {
        const have = findCard(deck, r.name)?.qty ?? 0
        const full = have >= copyLimit(r.name)
        return { text: full ? 'Added' : have ? 'Add another' : 'Add', full }
      }}
      add={(r, category) => {
        // 'Other' is sorted into a real category once the card has been looked up.
        const fallback = r.typeLine.includes('Land') ? 'Land' : 'Other'
        const next = addToPool(ctx.state, deck.id, { name: r.name, set: r.set, cn: r.cn, category: category || fallback })
        return {
          next,
          note: `Added ${r.name} to the wishlist.`,
          undo: s => ({ ...s, decks: s.decks.map(d => (d.id === deck.id ? deck : d)) }),
        }
      }} />
  )
}

/** How many wishlist cards are sitting in other decks, and where. */
function InOtherDecks({ ctx, deck }: { ctx: Ctx; deck: Deck }) {
  const { cards, decks } = inOtherDecks(ctx.state, deck)
  if (!cards.length) return null
  return (
    <details className="elsewhere">
      <summary>{cards.length} {cards.length === 1 ? 'card' : 'cards'} in other decks</summary>
      {decks.map(r => (
        <div className="line" key={r.deck.id}>
          <span>{r.deck.name}<i>{r.cards.join(', ')}</i></span>
          <small>{r.cards.length}</small>
        </div>
      ))}
      {decks.reduce((n, r) => n + r.cards.length, 0) > cards.length && <p className="muted">A card in two decks is counted under each.</p>}
    </details>
  )
}

/** Wishlist cards already in the collection, not in any deck. */
function InCollection({ ctx, deck }: { ctx: Ctx; deck: Deck }) {
  const rows = inCollection(ctx.state, deck)
  if (!rows.length) return null
  return (
    <details className="elsewhere">
      <summary>{rows.length} {rows.length === 1 ? 'card' : 'cards'} in your collection</summary>
      {rows.map(r => (
        <div className="line" key={r.name}>
          <span>{r.name}<i>{r.free} spare {r.free === 1 ? 'copy' : 'copies'}{r.wanted > 1 ? ` · wanted ${r.wanted}` : ''}</i></span>
        </div>
      ))}
    </details>
  )
}
