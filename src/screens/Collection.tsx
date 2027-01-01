import { SearchInput } from './SearchInput'
import { useEffect, useState } from 'react'
import { Ctx } from '../App'
import { guessCategory } from '../fill'
import { parseExport } from '../importer'
import { Owned, State, addOwned, copyLimit, findCard, freeCopies, isBasic, key, release } from '../model'
import { printKey } from '../scryfall'
import { CardSearch } from './CardSearch'
import { COLOR_MODES, ColorMode, colorMatches } from '../colorMatch'
import { colorStyle } from './colors'
import { money } from './DeckView'
import { ManaCost } from './ManaCost'
import { Stepper } from './Stepper'

const COLORS = [['W', 'White'], ['U', 'Blue'], ['B', 'Black'], ['R', 'Red'], ['G', 'Green'], ['C', 'Colorless']]

const ownedCard = (s: State, k: string): Owned =>
  s.collection?.[k] ?? s.decks.flatMap(d => d.cards).find(c => key(c.name) === k) ?? { name: k }

/** Decks that have asked for this card but don't hold it. */
function wantedBy(s: State, name: string) {
  const ids = s.wantedFor?.[key(name)] ?? []
  return s.decks.filter(d => {
    const c = findCard(d, name)
    return ids.includes(d.id) || (!!c && c.qty > c.inDeck)
  })
}

export function Collection({ ctx }: { ctx: Ctx }) {
  const { state, cache, need, update } = ctx
  const [query, setQuery] = useState('')
  const [freeOnly, setFreeOnly] = useState(false)
  const [mode, setMode] = useState<ColorMode>('any')
  const [open, setOpen] = useState('')
  const [picked, setPicked] = useState<string[]>([])

  const all = Object.keys(state.owned)
    .map(k => ownedCard(state, k))
    .filter(c => !(state.basicsOwned && isBasic(c.name)))
    .sort((a, b) => a.name.localeCompare(b.name))
  const info = (c: Owned) => cache[printKey(c.name, c.set, c.cn)]
  const refs = all.map(c => printKey(c.name, c.set, c.cn)).join()
  useEffect(() => { void need(all) }, [refs, need]) // eslint-disable-line react-hooks/exhaustive-deps

  const wanted = query.trim().toLowerCase()
  // Unloaded cards have no known color yet, so they stay out while a color filter is on.
  const hasColor = (colors?: string[]) => !!colors && colorMatches(colors, picked, mode)
  const toggle = (color: string) =>
    setPicked(picked.includes(color) ? picked.filter(x => x !== color) : [...picked, color])
  const shown = all.filter(c =>
    (!freeOnly || freeCopies(state, c.name) > 0) &&
    (!picked.length || hasColor(info(c)?.colors)) &&
    (!wanted || `${c.name} ${info(c)?.typeLine ?? ''}`.toLowerCase().includes(wanted)))
  const total = all.reduce((n, c) => n + state.owned[key(c.name)], 0)

  return (
    <main>
      <h1>Collection</h1>
      <p className="counts"><strong>{total} cards</strong> · {all.filter(c => freeCopies(state, c.name) > 0).length} not in a deck</p>
      {ctx.offline && <p className="warn">{ctx.offline}</p>}
      <CardSearch ctx={ctx} heading="Add a card you own" label="Add a card to the collection" placeholder="Card name" colors={null}
        button={r => ({ text: state.owned[key(r.name)] ? 'Add another' : 'Add', full: false })}
        add={r => ({
          next: addOwned(ctx.state, { name: r.name, set: r.set, cn: r.cn }),
          note: `Added ${r.name} to your collection.`,
          undo: s => addOwned(s, { name: r.name }, -1),
        })} />
      <PasteList ctx={ctx} />
      <div className="chips">
        <button className={freeOnly ? '' : 'on'} onClick={() => setFreeOnly(false)}>All</button>
        <button className={freeOnly ? 'on' : ''} onClick={() => setFreeOnly(true)}>Not in a deck</button>
      </div>
      <div className="colorpick" role="group" aria-label="Filter by color">
        {COLORS.map(([color, name]) => (
          <button key={color} aria-label={name} aria-pressed={picked.includes(color)} onClick={() => toggle(color)}>
            <ManaCost cost={`{${color}}`} />
          </button>
        ))}
        {picked.length > 0 && <button onClick={() => setPicked([])}>Clear</button>}
      </div>
      {picked.length > 0 && (
        <div className="chips" role="group" aria-label="How to match the colors">
          {COLOR_MODES.map(([m, label, hint]) => (
            <button key={m} className={mode === m ? 'on' : ''} title={hint} aria-pressed={mode === m} onClick={() => setMode(m)}>{label}</button>
          ))}
        </div>
      )}
      {picked.length > 0 && <p className="muted">{COLOR_MODES.find(([m]) => m === mode)![2]}.</p>}
      {picked.length > 0 && <p className="muted">Showing {shown.length} of {all.length} different cards.</p>}
      <div className="filter">
        <SearchInput type="search" aria-label="Filter your collection" placeholder="⌕ Filter by name or type"
          value={query} onChange={setQuery} />
      </div>
      {shown.map(c => {
        const inDecks = state.decks.filter(d => (findCard(d, c.name)?.inDeck ?? 0) > 0)
        const free = freeCopies(state, c.name)
        const wants = wantedBy(state, c.name)
        const count = state.owned[key(c.name)]
        return (
          <div className="line" style={colorStyle(info(c)?.colors)} key={key(c.name)}>
            <button className="peek" onClick={() => setOpen(key(c.name))}>
              <span>
                {count > 1 ? `${count}× ` : ''}{c.name}
                <i>{info(c)?.typeLine}</i>
                <em className={free ? 'have' : 'deck'}>
                  {[...inDecks.map(d => `In: ${d.name}`), ...(free ? [`${free} free`] : [])].join(' · ')}
                </em>
                {wants.length > 0 && <em className="elsewhere">Wanted for {wants.map(d => d.name).join(', ')}</em>}
              </span>
              <small className="side"><ManaCost cost={info(c)?.manaCost} />{money(info(c)?.price)}</small>
            </button>
          </div>
        )
      })}
      {!shown.length && <p className="muted">{all.length ? 'Nothing matches.' : 'Nothing here yet. Add cards above.'}</p>}
      {open && state.owned[open] && <OwnedSheet ctx={ctx} card={ownedCard(state, open)} close={() => setOpen('')} />}
    </main>
  )
}

function OwnedSheet({ ctx, card, close }: { ctx: Ctx; card: Owned; close: () => void }) {
  const { state, cache, update } = ctx
  const info = (c: Owned) => cache[printKey(c.name, c.set, c.cn)]
  const i = info(card)
  const free = freeCopies(state, card.name)
  const fits = (deckId: string) => {
    const deck = state.decks.find(d => d.id === deckId)!
    if ((findCard(deck, card.name)?.inDeck ?? 0) >= copyLimit(card.name)) return false
    return ctx.fit(deck, card) === 'ok'
  }
  const categoryIn = (deckId: string) => {
    const deck = state.decks.find(d => d.id === deckId)!
    const entry = findCard(deck, card.name)
    if (entry) return entry.category
    if (!i) return card.category ?? 'Other'
    return guessCategory(deck, i, card.category, name => {
      const c = findCard(deck, name)
      return c && info(c)
    })
  }
  const options = free > 0 ? state.decks.filter(d => fits(d.id)) : []
  const inDecks = state.decks.filter(d => (findCard(d, card.name)?.inDeck ?? 0) > 0)
  return (
    <div className="backdrop" onClick={close}>
      <div className="sheet" role="dialog" aria-label={card.name} onClick={e => e.stopPropagation()}>
        <button className="x" onClick={close} aria-label="Close">✕</button>
        <h2>{card.name}</h2>
        {i?.image && <img src={i.image} alt={card.name} />}
        <p>{money(i?.price)}{i?.url && <> · <a href={i.url} target="_blank" rel="noreferrer">View on Scryfall</a></>}</p>
        <Stepper label="You own" value={state.owned[key(card.name)]}
          less={() => update(addOwned(state, card, -1))} more={() => update(addOwned(state, card))} />
        <div className="actions">
          {options.map(d => (
            <button className="primary" key={d.id}
              onClick={() => ctx.place(d.id, { kind: 'add', card: { ...card, category: categoryIn(d.id) } })}>
              Add to {d.name}
            </button>
          ))}
          {inDecks.map(d => (
            <button key={d.id} onClick={() => update(release(state, d.id, card.name))}>Take out of {d.name}</button>
          ))}
        </div>
      </div>
    </div>
  )
}

function PasteList({ ctx }: { ctx: Ctx }) {
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  const { lines, skipped } = parseExport(text)
  const total = lines.reduce((n, l) => n + l.qty, 0)
  const run = () => {
    ctx.update(lines.reduce((s, l) => addOwned(s, { name: l.name, set: l.set, cn: l.cn }, l.qty), ctx.state))
    setText('')
    setNote(`Added ${total} cards.`)
  }
  return (
    <details>
      <summary>Paste a list</summary>
      <p className="muted">One card per line, such as “1x Sol Ring”. Every line is added as extra copies you own, so leave out cards already listed here.</p>
      <textarea rows={6} aria-label="Cards to add" value={text} onChange={e => { setText(e.target.value); setNote('') }} />
      {skipped.length > 0 && <p className="warn">Skipped {skipped.length} line(s): {skipped.slice(0, 3).join(' | ')}</p>}
      {note && <p role="status">{note}</p>}
      <button className="primary" disabled={!lines.length} onClick={run}>Add {total || ''} to collection</button>
    </details>
  )
}
