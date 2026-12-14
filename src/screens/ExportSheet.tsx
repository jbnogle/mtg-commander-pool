import { useEffect, useRef, useState } from 'react'
import { bestPlan } from '../best'
import { Ctx } from '../App'
import { Entry, Style, basicLands, deckEntries, extras, fillCheapest, fillFrom, fillRandom, format } from '../export'
import { DECK_SIZE, Deck, Owned, deckCount, key } from '../model'
import { printKey } from '../scryfall'
import { SearchInput } from './SearchInput'
import { Stepper } from './Stepper'

const STYLES: [Style, string][] = [['headings', 'With headings'], ['plain', 'Plain'], ['archidekt', 'Archidekt']]
const FILLS = [['none', 'Leave as is'], ['manual', 'Manual'], ['random', 'Random'], ['cheapest', 'Cheapest'], ['best', 'Best']] as const

export function ExportSheet({ ctx, deck, close }: { ctx: Ctx; deck: Deck; close: () => void }) {
  const { state, cache } = ctx
  const [style, setStyle] = useState<Style>('headings')
  const [fill, setFill] = useState<(typeof FILLS)[number][0]>('none')
  const [random, setRandom] = useState<Entry[]>([])
  const [picked, setPicked] = useState<Record<string, number>>({})
  const [lands, setLands] = useState<Record<string, number>>({})
  const [query, setQuery] = useState('')
  const [copied, setCopied] = useState('')
  const box = useRef<HTMLTextAreaElement>(null)

  const infoOf = (c: Owned) => cache[printKey(c.name, c.set, c.cn)]
  const ok = (c: Owned) => ctx.fit(deck, c) === 'ok'
  // Spare cards need their data before they can be offered.
  const owned = Object.keys(state.owned).map(k => state.collection?.[k] ?? { name: k })
  const refs = owned.map(c => printKey(c.name, c.set, c.cn)).join()
  useEffect(() => { void ctx.need(owned) }, [refs, ctx.need]) // eslint-disable-line react-hooks/exhaustive-deps
  const size = deckCount(deck)
  const open = Math.max(0, DECK_SIZE - size)
  const options = extras(state, deck, ok)
  // One of each basic the commander allows, for adding by hand.
  const basics = basicLands(state, deck, infoOf, 10)

  const chosen: Entry[] = [
    ...options.flatMap(e => (picked[key(e.name)] ? [{ ...e, qty: picked[key(e.name)] }] : [])),
    ...basics.flatMap(e => (lands[e.name] ? [{ ...e, qty: lands[e.name] }] : [])),
  ]
  const added = !open || fill === 'none' ? []
    : fill === 'cheapest' ? fillCheapest(state, deck, infoOf, ok)
    : fill === 'best' ? fillFrom(state, deck, infoOf, ok, bestPlan(state, deck, infoOf, ok).picks)
    : fill === 'random' ? random
    : chosen
  const count = size + added.reduce((n, e) => n + e.qty, 0)
  const left = DECK_SIZE - count
  const text = format([...deckEntries(deck), ...added], style)

  const pick = (f: (typeof FILLS)[number][0]) => {
    setFill(f)
    setCopied('')
    if (f === 'random') setRandom(fillRandom(state, deck, infoOf, ok))
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied('Copied.')
    } catch {
      box.current?.select()
      setCopied('Couldn’t copy by itself. The list is selected, so copy it from the menu.')
    }
  }

  const download = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
    a.download = `${deck.name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'deck'}.txt`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <div className="backdrop" onClick={close}>
      <div className="sheet" role="dialog" aria-label="Export deck" onClick={e => e.stopPropagation()}>
        <button className="x" onClick={close} aria-label="Close">✕</button>
        <h2>Export deck</h2>

        {open > 0 && (
          <>
            <p>This deck has {open} open {open === 1 ? 'spot' : 'spots'}. Fill them in the exported list:</p>
            <div className="chips wrap">
              {FILLS.map(([f, label]) => (
                <button key={f} className={f === fill ? 'on' : ''} onClick={() => pick(f)}>{label}</button>
              ))}
            </div>
            <p className="muted">This only changes the list below, not your deck.</p>
          </>
        )}
        {open > 0 && fill === 'random' && (
          <button onClick={() => { setRandom(fillRandom(state, deck, infoOf, ok)); setCopied('') }}>Shuffle again</button>
        )}

        {open > 0 && fill === 'manual' && (
          <>
            <p><strong>{left} left to fill</strong></p>
            {basics.map(b => (
              <Stepper key={b.name} label={b.name} value={lands[b.name] ?? 0}
                less={lands[b.name] ? () => setLands({ ...lands, [b.name]: lands[b.name] - 1 }) : undefined}
                more={left > 0 ? () => setLands({ ...lands, [b.name]: (lands[b.name] ?? 0) + 1 }) : undefined} />
            ))}
            <div className="filter">
              <SearchInput type="search" aria-label="Filter cards to include" placeholder="⌕ Filter wishlist and spare cards"
                value={query} onChange={setQuery} />
            </div>
            <div className="picker">
              {options.filter(e => e.name.toLowerCase().includes(query.trim().toLowerCase()))
                .sort((a, b) => a.name.localeCompare(b.name))
                .map(e => {
                  const k = key(e.name)
                  return (
                    <label className="check" key={k}>
                      <input type="checkbox" checked={!!picked[k]} disabled={!picked[k] && left <= 0}
                        onChange={ev => setPicked({ ...picked, [k]: ev.target.checked ? Math.min(e.qty, left) : 0 })} />
                      <span>{e.qty > 1 ? `${e.qty}× ` : ''}{e.name} <small>{e.category}</small></span>
                    </label>
                  )
                })}
            </div>
          </>
        )}

        <h3>{count} cards{count !== DECK_SIZE && ` (a full deck is ${DECK_SIZE})`}</h3>
        <div className="chips wrap">
          {STYLES.map(([s, label]) => (
            <button key={s} className={s === style ? 'on' : ''} onClick={() => { setStyle(s); setCopied('') }}>{label}</button>
          ))}
        </div>
        <textarea ref={box} rows={10} readOnly aria-label="Deck list" value={text} />
        <div className="actions">
          <button className="primary" onClick={() => void copy()}>Copy</button>
          <button onClick={download}>Download .txt</button>
        </div>
        {copied && <p role="status">{copied}</p>}
      </div>
    </div>
  )
}
