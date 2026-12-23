import { useEffect, useState } from 'react'
import { Ctx } from '../App'
import { Print, Prints, fetchPrints, loadPrints } from '../printings'
import { Deck, freeCopies, isBasic, isCommander, key } from '../model'
import { money } from './DeckView'

export interface SetHit { set: string; setName: string; print: Print; others: { name: string; price: number | null }[] }

/** Sets a card was printed in, with the other cards still wanted for this deck that each one also holds. */
export function setsFor(name: string, others: string[], prints: Prints, special: boolean): SetHit[] {
  const cheapest = (list: Print[]) => {
    const sets = new Map<string, Print>()
    for (const p of list) {
      const old = sets.get(p.set)
      if (!old || (p.price ?? Infinity) < (old.price ?? Infinity)) sets.set(p.set, p)
    }
    return sets
  }
  const usable = (n: string) => {
    const all = prints[key(n)]?.list ?? []
    return all.some(p => !p.special) && !special ? all.filter(p => !p.special) : all
  }
  const mine = cheapest(usable(name))
  const theirs = others.map(n => ({ n, sets: cheapest(usable(n)) }))
  return [...mine].map(([set, print]) => ({
    set, setName: print.setName, print,
    others: theirs.filter(t => t.sets.has(set)).map(t => ({ name: t.n, price: t.sets.get(set)!.price })),
  })).sort((a, b) => b.others.length - a.others.length || (a.print.price ?? Infinity) - (b.print.price ?? Infinity))
}

export function FindSets({ ctx, deck, name }: { ctx: Ctx; deck: Deck; name: string }) {
  const [prints, setPrints] = useState<Prints>(loadPrints)
  const [state, setState] = useState<'loading' | 'done' | 'error'>('loading')
  const [special, setSpecial] = useState(false)
  const others = deck.cards
    .filter(c => c.qty > c.inDeck && c.name !== name && !isBasic(c.name) && !isCommander(deck, c.name) && freeCopies(ctx.state, c.name) === 0)
    .map(c => c.name)
  const wanted = [name, ...others].map(key).sort().join()

  useEffect(() => {
    let stop = false
    setState('loading')
    fetchPrints([name, ...others])
      .then(p => { if (!stop) { setPrints(p); setState('done') } })
      .catch(() => { if (!stop) setState('error') })
    return () => { stop = true }
  }, [wanted]) // eslint-disable-line react-hooks/exhaustive-deps

  if (state === 'loading') return <p className="muted" role="status">Looking up every printing…</p>
  if (state === 'error') return <p className="warn">Couldn't load printings. Try again later.</p>
  const hits = setsFor(name, others, prints, special)
  return (
    <section className="finder">
      <h3>Where to find it</h3>
      {!hits.length && <p className="muted">No printings found.</p>}
      <p className="muted">Sets with the most of your other wishlist cards for {deck.name} come first.</p>
      <label className="check">
        <input type="checkbox" checked={special} onChange={e => setSpecial(e.target.checked)} />
        <span>Include promos, Secret Lair and The List</span>
      </label>
      {hits.map(h => (
        <div className="line setrow" key={h.set}>
          <div>
            <strong>{h.setName}</strong> <small>{h.set.toUpperCase()} #{h.print.cn} · {money(h.print.price)}</small>
            <small>{h.others.length ? `Also has ${h.others.length} other wishlist ${h.others.length === 1 ? 'card' : 'cards'}:` : 'None of your other wishlist cards.'}</small>
            {h.others.map(o => <small key={o.name}>• {o.name} · {money(o.price)}</small>)}
          </div>
        </div>
      ))}
    </section>
  )
}
