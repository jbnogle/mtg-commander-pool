import { useEffect, useState } from 'react'
import { Ctx } from '../App'
import { State } from '../model'
import { Info, exactMatch, printKey, searchCards } from '../scryfall'
import { colorStyle } from './colors'
import { money } from './DeckView'
import { Preview } from './Preview'
import { SearchInput } from './SearchInput'

export interface Added { next: State; note: string; undo: (s: State) => State }

interface Props {
  ctx: Ctx
  heading: string
  label: string
  placeholder: string
  colors: string[] | null
  categories?: string[]
  add: (r: Info, category: string) => Added
  button: (r: Info) => { text: string; full: boolean }
}

/** Search every card; matches appear as you type, and Search or Enter adds an exact name. */
export function CardSearch({ ctx, heading, label, placeholder, colors, categories, add, button }: Props) {
  const [text, setText] = useState('')
  const [category, setCategory] = useState('')
  const [results, setResults] = useState<Info[] | null>(null)
  const [error, setError] = useState('')
  const [peek, setPeek] = useState<Info | null>(null)
  const [added, setAdded] = useState<{ note: string; undo?: Added['undo'] } | null>(null)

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

  const run = (r: Info) => {
    ctx.addInfo({ [printKey(r.name, r.set, r.cn)]: r })
    const done = add(r, category)
    ctx.update(done.next)
    setAdded(done)
  }

  const search = async () => {
    setError('')
    setAdded(null)
    try {
      const found = await searchCards(text, colors)
      const exact = exactMatch(text, found)
      if (!exact) return setResults(found)
      setResults(null)
      setText('')
      if (button(exact).full) setAdded({ note: `${exact.name} is already there.` })
      else run(exact)
    } catch {
      setError("Couldn't reach Scryfall. Check your connection.")
    }
  }

  return (
    <div className="add">
      <h2>{heading}</h2>
      <form className="row" onSubmit={e => { e.preventDefault(); if (text.trim()) void search() }}>
        <SearchInput aria-label={label} placeholder={placeholder} value={text}
          onChange={value => { setText(value); setAdded(null); if (!value) { setResults(null); setError('') } }} />
        <button className="primary">Search</button>
      </form>
      {error && <p className="warn">{error}</p>}
      {added && (
        <p className="row" role="status">
          <span>{added.note}</span>
          {added.undo && <button onClick={() => { ctx.update(added.undo!(ctx.state)); setAdded(null) }}>Undo</button>}
        </p>
      )}
      {results && (
        <div className="results">
          {categories && (
            <label>Add to category{' '}
              <select value={category} onChange={e => setCategory(e.target.value)}>
                <option value="">Automatic</option>
                {categories.map(c => <option key={c}>{c}</option>)}
              </select>
            </label>
          )}
          {!results.length && <p className="muted">No legal cards match{colors ? " your commander's colors" : ''}.</p>}
          {results.map(r => {
            const b = button(r)
            return (
              <div className="line" style={colorStyle(r.colors)} key={r.set + r.cn}>
                <button type="button" className="peek" onClick={() => setPeek(r)}>
                  <span>{r.name}</span><small>{money(r.price)}</small>
                </button>
                <button aria-label={`Add ${r.name}`} disabled={b.full} onClick={() => run(r)}>{b.text}</button>
              </div>
            )
          })}
          <button onClick={() => { setResults(null); setText('') }}>Done</button>
        </div>
      )}
      {peek && <Preview ctx={ctx} name={peek.name} info={peek} close={() => setPeek(null)} />}
    </div>
  )
}
