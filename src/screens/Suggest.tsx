import { colorStyle } from './colors'
import { useEffect, useState } from 'react'
import { Ctx } from '../App'
import { DECK_SIZE, Deck, addToPool, deckCount, findCard, freeCopies } from '../model'
import { Info, printKey, searchTheme } from '../scryfall'
import { BUCKETS, Suggestion, bucket, findThemes, infoFor, rank } from '../suggest'
import { AUTO_THEMES } from '../best'
import { money } from './DeckView'
import { Preview } from './Preview'

const PAGE = 8

/** Cards you haven't listed that fit the deck's themes. */
export function Considering({ ctx, deck }: { ctx: Ctx; deck: Deck }) {
  const { state, cache, need, update } = ctx
  const [results, setResults] = useState<Record<string, Info[]>>({})
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [shown, setShown] = useState<Record<string, number>>({})
  const [open, setOpen] = useState<Suggestion | null>(null)

  const refs = deck.cards.map(c => `${c.name}|${c.set}|${c.cn}`).join()
  useEffect(() => { void need(deck.cards) }, [refs, need]) // eslint-disable-line react-hooks/exhaustive-deps

  const info = infoFor(deck, cache)
  const themes = findThemes(deck, info)
  const chosen = deck.themes ?? themes.slice(0, AUTO_THEMES).map(t => t.id)
  const active = themes.filter(t => chosen.includes(t.id))
  const colors = info(deck.commander)?.colors

  const wanted = colors ? active.filter(t => !results[t.id]).map(t => t.id).join() : ''
  useEffect(() => {
    if (!wanted || !colors) return
    let stop = false
    void (async () => {
      setError('')
      try {
        for (const t of active.filter(t => !results[t.id])) {
          const found = await searchTheme(t.query, colors)
          if (stop) return
          setResults(old => ({ ...old, [t.id]: found }))
        }
      } catch {
        if (!stop) setError("Couldn't reach Scryfall.")
      }
    })()
    return () => { stop = true }
  }, [wanted, attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  // Until the deck is full, spare cards you own are already covered by the picks above.
  const list = rank(deck, active.flatMap(t => results[t.id] ?? []), active)
    .filter(s => deckCount(deck) >= DECK_SIZE || freeCopies(state, s.info.name) === 0)
  const loading = !error && active.some(t => !results[t.id])

  const toggle = (id: string) => {
    const next = chosen.includes(id) ? chosen.filter(x => x !== id) : [...chosen, id]
    update({ ...state, decks: state.decks.map(d => (d.id === deck.id ? { ...d, themes: next } : d)) })
  }

  const add = (s: Suggestion) => {
    const { name, set, cn } = s.info
    ctx.addInfo({ [printKey(name, set, cn)]: s.info })
    update(addToPool(state, deck.id, { name, set, cn, category: 'Other' }))
  }

  return (
    <section>
      <h2>Worth considering</h2>
      {!info(deck.commander) ? (
        <p className="muted">{ctx.offline || (findCard(deck, deck.commander) ? 'Loading your commander…' : 'This deck has no commander, so there are no colors or themes to go on.')}</p>
      ) : (
        <>
          <p className="muted">Cards you haven't listed, from themes in your commander, deck and wishlist. Tap a theme to turn it on or off.</p>
          <div className="chips wrap">
            {themes.map(t => (
              <button key={t.id} aria-pressed={chosen.includes(t.id)} className={chosen.includes(t.id) ? 'on' : ''} onClick={() => toggle(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
          {!themes.length && <p className="muted">No clear themes yet. Add more cards to your deck or wishlist.</p>}
          {themes.length > 0 && !active.length && <p className="muted">Turn on a theme to see cards.</p>}
          {error && <p className="warn">{error} <button onClick={() => setAttempt(a => a + 1)}>Try again</button></p>}
          {loading && <p className="muted" role="status">Searching…</p>}
          {BUCKETS.map(b => {
            const all = list.filter(s => bucket(s.info) === b)
            if (!all.length) return null
            const n = shown[b] ?? PAGE
            return (
              <section key={b}>
                <h3>Mana value {b}</h3>
                {all.slice(0, n).map(s => (
                  <div className="line" style={colorStyle(s.info.colors)} key={s.info.name}>
                    <button className="peek" onClick={() => setOpen(s)}>
                      <span>{s.info.name}<i>{s.reasons.join(' · ')}</i></span>
                      <small>{freeCopies(state, s.info.name) > 0 ? 'Owned' : money(s.info.price)}</small>
                    </button>
                    <button aria-label={`Add ${s.info.name}`} onClick={() => add(s)}>Add to wishlist</button>
                  </div>
                ))}
                {all.length > n && <button onClick={() => setShown(o => ({ ...o, [b]: n + PAGE }))}>Show more</button>}
              </section>
            )
          })}
        </>
      )}
      {open && <Preview ctx={ctx} name={open.info.name} info={open.info} close={() => setOpen(null)} />}
    </section>
  )
}
