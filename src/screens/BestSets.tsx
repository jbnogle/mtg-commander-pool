import { colorStyle } from './colors'
import { Ctx } from '../App'
import { useEffect, useRef, useState } from 'react'
import { Print, Prints, bestSets, fetchPrints, loadPrints } from '../printings'
import { key } from '../model'
import { money } from './DeckView'
import { Preview } from './Preview'
import { DeckToken, TokenPrints } from '../tokens'
import { TokenRow, setList } from './TokenRow'

interface Props {
  ctx?: Ctx
  items: { name: string; qty: number; starred?: boolean; category?: string; colors?: string[] }[]
  onGot: (name: string, print: Print) => void
  onStar: (name: string, starred: boolean) => void
  tokens?: { needed: DeckToken[]; prints: TokenPrints; gotToken: (key: string) => void }
}

export function BestSets({ ctx, items, onGot, onStar, tokens }: Props) {
  const [prints, setPrints] = useState<Prints>(loadPrints)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [special, setSpecial] = useState(false)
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
    .map(g => ({ ...g, cards: g.cards.filter(c => needed.has(c.name)) }))
    .filter(g => g.cards.length > 0)
  const missing = route.missing.filter(n => needed.has(n))
  // Tokens don't affect which sets are picked. They're listed wherever a picked set has one.
  const tokensIn = (set: string) => (tokens?.needed ?? []).flatMap(t => {
    const print = tokens!.prints[t.key]?.list.filter(p => p.set === set)
      .sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity))[0]
    return print ? [{ token: t, print }] : []
  })
  const elsewhere = (tokens?.needed ?? []).filter(t => !groups.some(g => tokensIn(g.set).some(x => x.token.key === t.key)))
  const qty = (name: string) => items.find(i => i.name === name)?.qty ?? 1

  return (
    <>
      {error && <p className="warn">Couldn't reach Scryfall. <button onClick={() => setAttempt(a => a + 1)}>Try again</button></p>}
      <label className="check">
        <input type="checkbox" checked={special} onChange={e => setSpecial(e.target.checked)} />
        <span>Include promos, Secret Lair and The List</span>
      </label>
      {groups.map(g => {
        const unique = g.cards.filter(c => !c.alsoIn.length).length
        const multi = g.cards.length - unique
        return (
        <section key={g.set}>
          <h4>{g.setName} ({g.set.toUpperCase()}) · {g.cards.length} {g.cards.length === 1 ? 'card' : 'cards'}{tokensIn(g.set).length > 0 && ` + ${tokensIn(g.set).length} ${tokensIn(g.set).length === 1 ? 'token' : 'tokens'}`}</h4>
          <p className="muted tally">{unique} unique · {multi} multi-set</p>
          {g.cards.map(c => (
            <div className="line" style={colorStyle(items.find(i => i.name === c.name)?.colors)} key={key(c.name)}>
              <button className="peek" onClick={() => setOpen(c)}>
                <span>
                  {items.find(i => i.name === c.name)?.starred ? '★ ' : ''}{qty(c.name) > 1 ? `${qty(c.name)}× ` : ''}{c.name}
                  <i>
                    #{c.print.cn}{items.find(i => i.name === c.name)?.category && ` (${items.find(i => i.name === c.name)!.category})`}
                    {c.alsoIn.length === 0 ? ' · Unique' : ` · Multi-set: also ${c.alsoIn.slice(0, 4).join(', ').toUpperCase()}`}
                    {c.alsoIn.length > 4 && ` +${c.alsoIn.length - 4}`}
                  </i>
                </span>
                <small>{money(c.print.price)}</small>
              </button>
              {(() => {
                const starred = !!items.find(i => i.name === c.name)?.starred
                return <button className="star" aria-pressed={starred} aria-label={`${starred ? 'Unstar' : 'Star'} ${c.name}`}
                  onClick={() => onStar(c.name, !starred)}>{starred ? '★' : '☆'}</button>
              })()}
              <button onClick={() => onGot(c.name, c.print)}>Got it</button>
            </div>
          ))}
          {tokensIn(g.set).map(({ token, print }) => (
            <TokenRow key={token.key} token={token} print={print} note={`#${print.cn} · For ${token.sources.join(', ')}`} ctx={ctx} finder={tokens!} onGot={tokens!.gotToken} />
          ))}
        </section>
        )
      })}
      {elsewhere.length > 0 && <h4>Tokens not in these sets</h4>}
      {elsewhere.map(t => (
        <TokenRow key={t.key} token={t} note={setList(tokens!.prints[t.key]?.list) || `For ${t.sources.join(', ')}`} ctx={ctx} finder={tokens!} onGot={tokens!.gotToken} />
      ))}
      {missing.length > 0 && !error && <p className="muted">No printings found for: {missing.join(', ')}.</p>}
      {open && (
        <Preview ctx={ctx} name={open.name} close={() => setOpen(null)}
          info={{ ...open.print, name: open.name, typeLine: '', colors: [], at: 0 }} />
      )}
    </>
  )
}
