import { useEffect, useState } from 'react'
import { Ctx } from '../App'
import { Filler, basicsFor, fillers, gaps } from '../fill'
import { DECK_SIZE, Deck, addFromCollection, deckCount, findCard, key } from '../model'
import { printKey } from '../scryfall'
import { findThemes, infoFor } from '../suggest'
import { colorStyle } from './colors'
import { money } from './DeckView'
import { Preview } from './Preview'

export function Fill({ ctx, deck }: { ctx: Ctx; deck: Deck }) {
  const { state, cache, need, update } = ctx
  const [open, setOpen] = useState<Filler | null>(null)
  const owned = Object.keys(state.owned).map(k => state.collection?.[k] ?? { name: k })
  const refs = [...owned, ...deck.cards].map(c => printKey(c.name, c.set, c.cn)).join()
  useEffect(() => { void need([...deck.cards, ...owned]) }, [refs, need]) // eslint-disable-line react-hooks/exhaustive-deps

  const commander = findCard(deck, deck.commander)
  const colors = commander ? cache[printKey(commander.name, commander.set, commander.cn)]?.colors : ['W', 'U', 'B', 'R', 'G']
  const themes = findThemes(deck, infoFor(deck, cache))
  const chosen = deck.themes ?? themes.slice(0, 4).map(t => t.id)
  const options = colors
    ? fillers(state, deck, c => cache[printKey(c.name, c.set, c.cn)], colors, themes.filter(t => chosen.includes(t.id)))
    : []
  const open_ = Math.max(0, DECK_SIZE - deckCount(deck))
  const short = gaps(deck)

  // Best matches for each gap, without going past the deck size.
  const left = { ...short }
  const best: Filler[] = []
  for (const f of options) {
    if (best.length < open_ && (left[f.card.category] ?? 0) > 0) {
      left[f.card.category] -= 1
      best.push(f)
    }
  }
  // Basic lands stand in for any lands still missing.
  const landCategory = Object.keys(short).find(c => /^lands?$/i.test(c))
  const basicNames = state.basicsOwned && colors && landCategory ? basicsFor(colors) : []
  const basic = (name: string) => {
    const c = findCard(deck, name)
    return { name, set: c?.set, cn: c?.cn, category: c?.category ?? landCategory! }
  }
  const basics = basicNames.length
    ? Array.from({ length: Math.max(0, Math.min(left[landCategory!], open_ - best.length)) }, (_, i) => basic(basicNames[i % basicNames.length]))
    : []
  const total = best.length + basics.length
  const fillAll = () =>
    update([...best.map(f => f.card), ...basics].reduce((s, card) => addFromCollection(s, deck.id, card), state))
  const add = (f: Filler) => update(addFromCollection(state, deck.id, f.card))

  const row = (f: Filler) => (
    <div className="line" style={colorStyle(f.info.colors)} key={key(f.card.name)}>
      <button className="peek" onClick={() => setOpen(f)}>
        <span>
          {f.card.name}
          <i>{f.info.typeLine}</i>
          {f.wanted && <em className="elsewhere">Wanted for this deck</em>}
          {!f.wanted && f.reasons.length > 0 && <em className="have">{f.reasons.join(', ')}</em>}
        </span>
        <small>{money(f.info.price)}</small>
      </button>
      <button aria-label={`Add ${f.card.name}`} disabled={!open_} onClick={() => add(f)}>Add</button>
    </div>
  )

  const has = (cat: string) => options.some(f => f.card.category === cat) || (cat === landCategory && basicNames.length > 0)
  const categories = Object.keys(short).filter(has).sort()
  const empty = Object.keys(short).filter(c => !has(c)).sort()
  const others = options.filter(f => !short[f.card.category])

  return (
    <main>
      <a href={`#/deck/${deck.id}`} className="back">‹ {deck.name}</a>
      <h1>Fill from collection</h1>
      <p className="counts"><strong>Deck {deckCount(deck)}/{DECK_SIZE}</strong> · {open_} open spots</p>
      {ctx.offline && <p className="warn">{ctx.offline}</p>}
      {!colors && <p className="muted">Loading your commander…</p>}
      {!open_ && <p>This deck is full.</p>}
      {total > 0 && <button className="primary" onClick={fillAll}>Add the {total} best {total === 1 ? 'match' : 'matches'}</button>}
      {open_ > 0 && categories.map(cat => {
        const rows = options.filter(f => f.card.category === cat)
        return (
          <section key={cat}>
            <h3>{cat} <small>{short[cat]} short</small></h3>
            {rows.map(row)}
            {cat === landCategory && basicNames.length > 0 && (
              <div className="actions">
                {basicNames.map(n => <button key={n} onClick={() => update(addFromCollection(state, deck.id, basic(n)))}>Add a {n}</button>)}
              </div>
            )}
          </section>
        )
      })}
      {open_ > 0 && empty.length > 0 && <p className="muted">Nothing spare for: {empty.map(c => `${c} (${short[c]})`).join(', ')}.</p>}
      {open_ > 0 && others.length > 0 && <h3>Other cards that fit your colors</h3>}
      {open_ > 0 && others.map(row)}
      {colors && !options.length && <p className="muted">No unused cards in your collection fit this deck. <a href="#/collection">Add cards you own ›</a></p>}
      {open && <Preview name={open.card.name} info={open.info} close={() => setOpen(null)} />}
    </main>
  )
}
