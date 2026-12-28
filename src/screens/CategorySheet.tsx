import { useState } from 'react'
import { Ctx } from '../App'
import { reviewCategories } from '../categorize'
import { Deck, updateCard } from '../model'
import { printKey } from '../scryfall'
import { Preview } from './Preview'

/** Categories that look wrong, to fix after checking. */
export function CategorySheet({ ctx, deck, close }: { ctx: Ctx; deck: Deck; close: (note?: string) => void }) {
  const infoOf = (c: { name: string; set?: string; cn?: string }) => ctx.cache[printKey(c.name, c.set, c.cn)]
  const changes = reviewCategories(deck, infoOf)
  const [peek, setPeek] = useState('')
  const shown = deck.cards.find(c => c.name === peek)
  // Guesses the app made itself start ticked; categories you or Archidekt chose don't.
  const [ticked, setTicked] = useState<Record<string, boolean>>({})
  const on = (name: string, borrowed: boolean) => ticked[name] ?? borrowed
  const picked = changes.filter(c => on(c.name, c.borrowed))

  const apply = () => {
    ctx.update(picked.reduce((s, c) => updateCard(s, deck.id, c.name, { category: c.to }), ctx.state))
    close(`Moved ${picked.length} ${picked.length === 1 ? 'card' : 'cards'} to new categories.`)
  }

  return (
    <>
    <div className="backdrop" onClick={() => close()}>
      <div className="sheet" role="dialog" aria-label="Check categories" onClick={e => e.stopPropagation()}>
        <button className="x" onClick={() => close()} aria-label="Close">✕</button>
        <h2>Check categories</h2>
        {!changes.length && <p>Nothing looks out of place.</p>}
        {changes.length > 0 && (
          <>
            <p className="muted">Tick the changes you want.</p>
            <button onClick={() => setTicked(Object.fromEntries(changes.map(c => [c.name, picked.length < changes.length])))}>
              {picked.length < changes.length ? 'Tick all' : 'Untick all'}
            </button>
            {changes.map(c => (
              <div className="change" key={c.name}>
                <input type="checkbox" aria-label={`Move ${c.name}`} checked={on(c.name, c.borrowed)}
                  onChange={e => setTicked({ ...ticked, [c.name]: e.target.checked })} />
                <div>
                  <button className="name" onClick={() => setPeek(c.name)}>{c.name}</button>
                  <small>{c.from} → {c.to}</small>
                </div>
              </div>
            ))}
          </>
        )}
        <div className="actions">
          {changes.length > 0 && <button className="primary" disabled={!picked.length} onClick={apply}>Apply {picked.length || ''}</button>}
          <button onClick={() => close()}>Cancel</button>
        </div>
      </div>
    </div>
    {shown && <Preview ctx={ctx} name={shown.name} info={infoOf(shown)} close={() => setPeek('')} />}
    </>
  )
}
