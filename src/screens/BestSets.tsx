import { colorStyle } from './colors'
import { useEffect, useRef, useState } from 'react'
import { Print, Prints, bestSets, fetchPrints, loadPrints } from '../printings'
import { key } from '../model'
import { money } from './DeckView'
import { Preview } from './Preview'

interface Props { items: { name: string; qty: number; colors?: string[] }[]; onGot: (name: string) => void }

export function BestSets({ items, onGot }: Props) {
  const [prints, setPrints] = useState<Prints>(loadPrints)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [special, setSpecial] = useState(false)
  const [repeats, setRepeats] = useState(true)
  const [open, setOpen] = useState<{ name: string; print: Print } | null>(null)

  const names = items.map(i => i.name)
  const planned = useRef(names)
  const wanted = names.map(key).sort().join()
  useEffect(() => {
    let stop = false
    setLoading(true)
    setError(false)
    fetchPrints(names)
      .then(p => { if (!stop) setPrints(p) })
      .catch(() => { if (!stop) setError(true) })
      .finally(() => { if (!stop) setLoading(false) })
    return () => { stop = true }
  }, [wanted, attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  if (loading && names.some(n => !prints[key(n)])) {
    return <p className="muted" role="status">Looking up every printing…</p>
  }
  // Plan from the list as it was, so sets don't reshuffle each time something is ticked off.
  if (names.some(n => !planned.current.includes(n))) planned.current = names
  const route = bestSets(planned.current, prints, special)
  const needed = new Set(names)
  const groups = route.groups
    .map(g => ({ ...g, cards: g.cards.filter(c => needed.has(c.name) && (repeats || !c.home)) }))
    .filter(g => g.cards.some(c => !c.home))
  const missing = route.missing.filter(n => needed.has(n))
  const qty = (name: string) => items.find(i => i.name === name)?.qty ?? 1

  return (
    <>
      {error && <p className="warn">Couldn't reach Scryfall. <button onClick={() => setAttempt(a => a + 1)}>Try again</button></p>}
      <label className="check">
        <input type="checkbox" checked={special} onChange={e => setSpecial(e.target.checked)} />
        <span>Include promos, Secret Lair and The List</span>
      </label>
      <label className="check">
        <input type="checkbox" checked={repeats} onChange={e => setRepeats(e.target.checked)} />
        <span>Also show cards under their other sets (faded)</span>
      </label>
      {groups.map(g => {
        const main = g.cards.filter(c => !c.home).length
        const extra = g.cards.length - main
        return (
        <section key={g.set}>
          <h4>{g.setName} ({g.set.toUpperCase()}) · {main} {main === 1 ? 'card' : 'cards'}{extra > 0 && ` + ${extra} also here`}</h4>
          {g.cards.map(c => (
            <div className={c.home ? 'line repeat' : 'line'} style={colorStyle(items.find(i => i.name === c.name)?.colors)} key={key(c.name)}>
              <button className="peek" onClick={() => setOpen(c)}>
                <span>
                  {qty(c.name) > 1 ? `${qty(c.name)}× ` : ''}{c.name}
                  <i>
                    #{c.print.cn}
                    {c.alsoIn.length > 0 && ` · also ${c.alsoIn.slice(0, 4).join(', ').toUpperCase()}`}
                    {c.alsoIn.length > 4 && ` +${c.alsoIn.length - 4}`}
                  </i>
                </span>
                <small>{money(c.print.price)}</small>
              </button>
              <button onClick={() => onGot(c.name)}>Got it</button>
            </div>
          ))}
        </section>
        )
      })}
      {missing.length > 0 && !error && <p className="muted">No printings found for: {missing.join(', ')}.</p>}
      {open && (
        <Preview name={open.name} close={() => setOpen(null)}
          info={{ ...open.print, name: open.name, typeLine: '', colors: [], at: 0 }} />
      )}
    </>
  )
}
