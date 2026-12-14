import { colorStyle } from './colors'
import { useEffect, useState } from 'react'
import { Ctx } from '../App'
import { DECK_SIZE, Deck, DeckCard, addToPool, copyLimit, deckCount, findCard, holders, key, poolCount, status } from '../model'
import { Info, exactMatch, printKey, searchCards } from '../scryfall'
import { CardSheet } from './CardSheet'
import { Preview } from './Preview'
import { ManaCost } from './ManaCost'

const FILTERS = ['All', 'In deck', 'Spare', 'Elsewhere', 'Need'] as const
type Filter = (typeof FILTERS)[number]

export const money = (n: number | null | undefined) => (n == null ? '—' : `$${n.toFixed(2)}`)

export function DeckView({ ctx, deck }: { ctx: Ctx; deck: Deck }) {
  const { state, cache, need } = ctx
  const [filter, setFilter] = useState<Filter>('All')
  const [open, setOpen] = useState('')
  const [query, setQuery] = useState('')

  const refs = deck.cards.map(c => `${c.name}|${c.set}|${c.cn}`).join()
  useEffect(() => { void need(deck.cards) }, [refs, need]) // eslint-disable-line react-hooks/exhaustive-deps

  const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const wanted = plain(query.trim())

  const match = (c: DeckCard) => {
    const type = cache[printKey(c.name, c.set, c.cn)]?.typeLine ?? ''
    if (wanted && !plain(`${c.name} ${type}`).includes(wanted)) return false
    const st = status(state, deck, c)
    if (filter === 'In deck') return c.inDeck > 0
    if (filter === 'Spare') return st === 'have' && c.inDeck < c.qty
    if (filter === 'Elsewhere') return st === 'elsewhere'
    if (filter === 'Need') return st === 'need'
    return true
  }

  const categories = [...new Set(deck.cards.map(c => c.category))]
    .sort((a, b) => (a === 'Commander' ? -1 : b === 'Commander' ? 1 : a.localeCompare(b)))

  return (
    <main>
      <a href="#/" className="back">‹ Decks</a>
      <h1>{deck.name}</h1>
      <p className="counts"><strong>Deck {deckCount(deck)}/{DECK_SIZE}</strong> · Pool {poolCount(deck)}</p>
      {ctx.offline && <p className="warn">{ctx.offline}</p>}
      {deckCount(deck) < DECK_SIZE && <p><a href={`#/deck/${deck.id}/finish`}>Cheapest way to finish ›</a></p>}
      <AddCard ctx={ctx} deck={deck} />
      <p><a href={`#/deck/${deck.id}/suggest`}>Suggested cards ›</a> · <a href={`#/deck/${deck.id}/tokens`}>Tokens ›</a></p>
      <div className="chips">
        {FILTERS.map(f => (
          <button key={f} className={f === filter ? 'on' : ''} onClick={() => setFilter(f)}>{f}</button>
        ))}
      </div>
      <div className="filter">
        <input type="search" aria-label="Filter the cards below" placeholder="⌕ Filter the cards below by name or type"
          value={query} onChange={e => setQuery(e.target.value)} />
        {query && <button onClick={() => setQuery('')}>Clear</button>}
      </div>
      {categories.map(cat => {
        const all = deck.cards.filter(c => c.category === cat)
        const shown = all.filter(match).sort((a, b) => a.name.localeCompare(b.name))
        if (!shown.length) return null
        return (
          <section key={cat}>
            <h3>{cat} <small>{all.reduce((n, c) => n + c.inDeck, 0)} in deck · {all.reduce((n, c) => n + c.qty, 0)} in pool</small></h3>
            {shown.map(c => {
              const st = status(state, deck, c)
              const label = c.inDeck >= c.qty ? 'In deck'
                : c.inDeck > 0 ? `${c.inDeck} of ${c.qty} in deck`
                : st === 'have' ? 'Have'
                : st === 'elsewhere' ? `In: ${holders(state, c.name, deck.id)[0].name}`
                : 'Need'
              return (
                <button className="line" style={colorStyle(cache[printKey(c.name, c.set, c.cn)]?.colors)} key={key(c.name)} onClick={() => setOpen(c.name)}>
                  <span>
                    {c.qty > 1 ? `${c.qty}× ` : ''}{c.name}
                    <i>{cache[printKey(c.name, c.set, c.cn)]?.typeLine}</i>
                  </span>
                  <small className="side">
                    <ManaCost cost={cache[printKey(c.name, c.set, c.cn)]?.manaCost} />
                    {money(cache[printKey(c.name, c.set, c.cn)]?.price)}
                  </small>
                  <em className={c.inDeck >= c.qty ? 'deck' : st}>{label}</em>
                </button>
              )
            })}
          </section>
        )
      })}
      {!deck.cards.some(match) && <p className="muted">{wanted ? `Nothing in this list matches “${query.trim()}”.` : 'No cards here.'}</p>}
      {open && findCard(deck, open) && <CardSheet ctx={ctx} deck={deck} name={open} close={() => setOpen('')} />}
    </main>
  )
}

function AddCard({ ctx, deck }: { ctx: Ctx; deck: Deck }) {
  const [text, setText] = useState('')
  const [category, setCategory] = useState('')
  const [results, setResults] = useState<Info[] | null>(null)
  const [error, setError] = useState('')
  const [peek, setPeek] = useState<Info | null>(null)
  const [added, setAdded] = useState<{ note: string; undo?: Deck } | null>(null)
  const commander = findCard(deck, deck.commander)
  const colors = commander ? ctx.cache[printKey(commander.name, commander.set, commander.cn)]?.colors ?? null : null
  const categories = [...new Set(deck.cards.map(c => c.category))].filter(c => c !== 'Commander').sort()

  // Show matches as you type, after a short pause. Only Search or Enter adds an exact match.
  const typed = text.trim()
  const identity = colors?.join('')
  useEffect(() => {
    if (typed.length < 2) {
      setResults(null)
      return
    }
    let stale = false
    const timer = setTimeout(() => {
      searchCards(typed, colors)
        .then(found => { if (!stale) { setResults(found); setError('') } })
        .catch(() => { if (!stale) setError("Couldn't reach Scryfall. Check your connection.") })
    }, 400)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [typed, identity]) // eslint-disable-line react-hooks/exhaustive-deps

  const search = async () => {
    setError('')
    setAdded(null)
    try {
      const found = await searchCards(text, colors)
      const exact = exactMatch(text, found)
      if (!exact) return setResults(found)
      setResults(null)
      setText('')
      if ((findCard(deck, exact.name)?.qty ?? 0) >= copyLimit(exact.name)) {
        setAdded({ note: `${exact.name} is already in the pool.` })
      } else {
        add(exact)
      }
    } catch {
      setError("Couldn't reach Scryfall. Check your connection.")
    }
  }

  const add = (r: Info) => {
    ctx.addInfo({ [printKey(r.name, r.set, r.cn)]: r })
    const fallback = r.typeLine.includes('Land') ? 'Land' : 'Other'
    const next = addToPool(ctx.state, deck.id, { name: r.name, set: r.set, cn: r.cn, category: category || fallback })
    ctx.update(next)
    setAdded({ note: `Added ${r.name} to ${findCard(next.decks.find(d => d.id === deck.id)!, r.name)!.category}.`, undo: deck })
  }

  return (
    <div className="add">
      <h2>Add a new card</h2>
      <form className="row" onSubmit={e => { e.preventDefault(); if (text.trim()) void search() }}>
        <input aria-label="Add a card to the pool" placeholder="Card name to add to the pool" value={text}
          onChange={e => { setText(e.target.value); setAdded(null) }} />
        <button className="primary">Search</button>
      </form>
      {error && <p className="warn">{error}</p>}
      {added && (
        <p className="row" role="status">
          <span>{added.note}</span>
          {added.undo && (
            <button onClick={() => {
              const before = added.undo!
              ctx.update({ ...ctx.state, decks: ctx.state.decks.map(d => (d.id === before.id ? before : d)) })
              setAdded(null)
            }}>Undo</button>
          )}
        </p>
      )}
      {results && (
        <div className="results">
          <label>Add to category{' '}
            <select value={category} onChange={e => setCategory(e.target.value)}>
              <option value="">Automatic</option>
              {categories.map(c => <option key={c}>{c}</option>)}
            </select>
          </label>
          {!results.length && <p className="muted">No legal cards match{colors ? " your commander's colors" : ''}.</p>}
          {results.map(r => {
            const inPool = findCard(deck, r.name)?.qty ?? 0
            const full = inPool >= copyLimit(r.name)
            return (
              <div className="line" style={colorStyle(r.colors)} key={r.set + r.cn}>
                <button type="button" className="peek" onClick={() => setPeek(r)}>
                  <span>{r.name}</span><small>{money(r.price)}</small>
                </button>
                <button aria-label={`Add ${r.name}`} disabled={full} onClick={() => add(r)}>
                  {full ? 'In pool' : inPool ? 'Add another' : 'Add'}
                </button>
              </div>
            )
          })}
          <button onClick={() => { setResults(null); setText('') }}>Done</button>
        </div>
      )}
      {peek && <Preview name={peek.name} info={peek} close={() => setPeek(null)} />}
    </div>
  )
}
