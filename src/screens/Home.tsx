import { colorStyle } from './colors'
import { SearchInput } from './SearchInput'
import { useState } from 'react'
import { Ctx } from '../App'
import { importDeck, parseExport } from '../importer'
import { DECK_SIZE, deckCount, isBasic, key, shortfall, wishlistCount } from '../model'
import { Info, printKey, searchCommanders } from '../scryfall'

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

export function Home({ ctx }: { ctx: Ctx }) {
  const [mode, setMode] = useState<'' | 'import' | 'new'>('')
  const { state } = ctx
  return (
    <main>
      <h1>Commander Pool</h1>
      {state.decks.map(d => {
        const need = d.cards.reduce((n, c) => n + (state.basicsOwned && isBasic(c.name) ? 0 : shortfall(state, c)), 0)
        return (
          <a className="tile" key={d.id} href={`#/deck/${d.id}`}>
            <strong>{d.name}</strong>
            <span>Deck {deckCount(d)}/{DECK_SIZE} · Wishlist {wishlistCount(d)} · To buy {need}</span>
            <progress max={DECK_SIZE} value={deckCount(d)} />
          </a>
        )
      })}
      {!state.decks.length && !mode && <p className="muted">No decks yet. Import one from Archidekt or start a new one.</p>}
      {!mode && (
        <div className="row">
          <button className="primary" onClick={() => setMode('import')}>Import from Archidekt</button>
          <button onClick={() => setMode('new')}>Start a new deck</button>
        </div>
      )}
      {mode === 'import' && <Import ctx={ctx} close={() => setMode('')} />}
      {mode === 'new' && <NewDeck ctx={ctx} close={() => setMode('')} />}
    </main>
  )
}

function Import({ ctx, close }: { ctx: Ctx; close: () => void }) {
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [ownAll, setOwnAll] = useState(false)
  const [chosen, setSeparate] = useState<boolean | null>(null)
  const parsed = parseExport(text)
  const { skipped } = parsed
  const lines = ownAll ? parsed.lines.map(l => ({ ...l, have: true })) : parsed.lines
  // A list you own outright, like a new precon, is usually its own set of physical cards.
  const separate = chosen ?? ownAll
  const total = lines.reduce((n, l) => n + l.qty, 0)
  const have = lines.filter(l => l.have).reduce((n, l) => n + l.qty, 0)
  const overlap = lines.filter(l => l.have && !isBasic(l.name) && ctx.state.owned[key(l.name)])
  const commander = lines.find(l => l.commander)?.name

  const run = () => {
    const id = newId()
    ctx.update(importDeck(ctx.state, id, name.trim() || commander || 'Imported deck', lines, separate))
    ctx.go(`#/deck/${id}`)
  }

  return (
    <section>
      <h2>Import from Archidekt</h2>
      <p className="muted">In Archidekt, export the deck as text with categories and color tags, then paste it here. Cards tagged “Have” are marked as owned.</p>
      <input placeholder="Deck name" value={name} onChange={e => setName(e.target.value)} />
      <textarea rows={8} placeholder="1x Sol Ring (trc) 499 [Ramp] ^Have,#37d67a^" value={text} onChange={e => setText(e.target.value)} />
      {lines.length > 0 && <p>{total} cards · {have} marked owned{commander ? ` · Commander: ${commander}` : ''}</p>}
      {skipped.length > 0 && <p className="warn">Skipped {skipped.length} line(s): {skipped.slice(0, 3).join(' | ')}</p>}
      <label className="check">
        <input type="checkbox" checked={ownAll} onChange={e => { setOwnAll(e.target.checked); setSeparate(null) }} />
        <span>I own all of these cards</span>
      </label>
      {overlap.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={separate} onChange={e => setSeparate(e.target.checked)} />
          <span>{overlap.length} of these card(s) are already in your collection. Check this if these are separate physical copies.</span>
        </label>
      )}
      <div className="row">
        <button className="primary" disabled={!lines.length} onClick={run}>Import</button>
        <button onClick={close}>Cancel</button>
      </div>
    </section>
  )
}

function NewDeck({ ctx, close }: { ctx: Ctx; close: () => void }) {
  const [text, setText] = useState('')
  const [results, setResults] = useState<Info[] | null>(null)
  const [error, setError] = useState('')

  const search = async () => {
    setError('')
    try {
      setResults(await searchCommanders(text))
    } catch {
      setError("Couldn't reach Scryfall. Check your connection.")
    }
  }

  const pick = (info: Info) => {
    const id = newId()
    ctx.addInfo({ [printKey(info.name, info.set, info.cn)]: info })
    const card = { name: info.name, set: info.set, cn: info.cn, qty: 1, inDeck: 0, category: 'Commander' }
    ctx.update({ ...ctx.state, decks: [...ctx.state.decks, { id, name: info.name, commander: info.name, cards: [card] }] })
    ctx.go(`#/deck/${id}`)
  }

  return (
    <section>
      <h2>Choose a commander</h2>
      <form className="row" onSubmit={e => { e.preventDefault(); if (text.trim()) void search() }}>
        <SearchInput aria-label="Commander name" placeholder="Commander name" value={text}
          onChange={value => { setText(value); if (!value) { setResults(null); setError('') } }} />
        <button className="primary">Search</button>
      </form>
      {error && <p className="warn">{error}</p>}
      {results && !results.length && <p className="muted">No commanders match.</p>}
      {results?.map(r => (
        <button className="line" style={colorStyle(r.colors)} key={r.set + r.cn} onClick={() => pick(r)}>
          <span>{r.name}</span><small>{r.typeLine}</small>
        </button>
      ))}
      <button onClick={close}>Cancel</button>
    </section>
  )
}
