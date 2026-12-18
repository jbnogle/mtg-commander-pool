import { colorStyle } from './colors'
import { Fragment, useEffect, useState } from 'react'
import { Ctx } from '../App'
import { setStar, buyList, forDeck, key, findCard } from '../model'
import { printKey } from '../scryfall'
import { money } from './DeckView'
import { Preview } from './Preview'
import { BestSets } from './BestSets'
import { TokenRow, setList } from './TokenRow'
import { useNeededTokens } from './tokenHooks'
import { bySet, collectorNumber, setLabel } from './sets'

export function BuyList({ ctx }: { ctx: Ctx }) {
  const { state, cache, need, update } = ctx
  const [perDeck, setPerDeck] = useState(false)
  const [sort, setSort] = useState<'price' | 'name' | 'set' | 'best'>('price')
  const [copied, setCopied] = useState(false)
  const [open, setOpen] = useState('')
  const [deckId, setDeckId] = useState('')
  const only = state.decks.find(d => d.id === deckId)
  const [showTokens, setShowTokens] = useState(true)
  const tokens = useNeededTokens(ctx, only ? [only] : state.decks)
  const neededTokens = showTokens ? tokens.needed : []
  const everything = buyList(state, perDeck)
  const starOf = (name: string) => state.decks.some(d => (!only || d.id === only.id) && findCard(d, name)?.starred)
  const lines = (only ? forDeck(everything, only) : everything).map(l => ({ ...l, starred: starOf(l.name), price: cache[printKey(l.name, l.set, l.cn)]?.price ?? null }))
  lines.sort((a, b) => (sort === 'price' ? (b.price ?? -1) - (a.price ?? -1) : 0) || a.name.localeCompare(b.name))
  const info = (l: { name: string; set?: string; cn?: string }) => cache[printKey(l.name, l.set, l.cn)]
  const setOf = (l: (typeof lines)[number]) => setLabel(l, info(l))
  const cnOf = (l: (typeof lines)[number]) => collectorNumber(l, info(l))
  if (sort === 'set') lines.sort(bySet(info))
  else lines.sort((a, b) => Number(b.starred) - Number(a.starred))
  const total = lines.reduce((n, l) => n + (l.price ?? 0) * l.qty, 0)
  const unpriced = lines.filter(l => l.price == null).length

  const refs = lines.map(l => printKey(l.name, l.set, l.cn)).sort().join()
  useEffect(() => { void need(lines) }, [refs, need]) // eslint-disable-line react-hooks/exhaustive-deps

  const got = (name: string) => {
    // The chosen deck gets the card, otherwise the first one still waiting for it.
    const deck = only ?? state.decks.find(d => {
      const c = findCard(d, name)
      return c && c.inDeck < c.qty
    })!
    ctx.acquire(deck.id, name)
  }

  const copy = async () => {
    await navigator.clipboard.writeText(lines.map(l => `${l.qty} ${l.name}`).join('\n'))
    setCopied(true)
  }

  const shown = lines.find(l => l.name === open)

  return (
    <main>
      <h1>Buy list</h1>
      <p className="counts"><strong>{lines.reduce((n, l) => n + l.qty, 0)} cards · {money(total)}</strong></p>
      {unpriced > 0 && <p className="muted">{unpriced} without a price are not in the total.</p>}
      {ctx.offline && <p className="warn">{ctx.offline}</p>}
      {state.decks.length > 0 && (
        <label>Deck
          <select value={only?.id ?? ''} onChange={e => { setDeckId(e.target.value); setCopied(false) }}>
            <option value="">All decks</option>
            {state.decks.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
      )}
      <label className="check">
        <input type="checkbox" checked={perDeck} onChange={e => setPerDeck(e.target.checked)} />
        <span>Buy a separate copy for every deck</span>
      </label>
      <label className="check">
        <input type="checkbox" checked={showTokens} onChange={e => setShowTokens(e.target.checked)} />
        <span>Include tokens ({tokens.needed.length} needed)</span>
      </label>
      {tokens.error && <p className="warn">Couldn't look up some tokens.</p>}
      <div className="chips">
        <button className={sort === 'price' ? 'on' : ''} onClick={() => setSort('price')}>By price</button>
        <button className={sort === 'name' ? 'on' : ''} onClick={() => setSort('name')}>By name</button>
        <button className={sort === 'set' ? 'on' : ''} onClick={() => setSort('set')}>By set</button>
        <button className={sort === 'best' ? 'on' : ''} onClick={() => setSort('best')}>Best sets</button>
        {lines.length > 0 && <button onClick={copy}>{copied ? 'Copied' : 'Copy list'}</button>}
      </div>
      {sort === 'best' && (lines.length > 0 || neededTokens.length > 0) && <BestSets key={`${deckId}|${perDeck}`} items={lines.map(l => ({ ...l, category: l.categories?.join(', '), colors: info(l)?.colors }))} onGot={got} onStar={(name, starred) => update(setStar(state, name, starred, only?.id))} tokens={{ ...tokens, needed: neededTokens }} />}
      {sort !== 'best' && lines.map((l, i) => (
        <Fragment key={key(l.name)}>
          {sort === 'set' && (i === 0 || setOf(l) !== setOf(lines[i - 1])) && <h3>{setOf(l)}</h3>}
        <div className="line" style={colorStyle(info(l)?.colors)}>
          <button className="peek" onClick={() => setOpen(l.name)}>
            <span>{l.starred ? '★ ' : ''}{l.qty > 1 ? `${l.qty}× ` : ''}{l.name}<i>{sort === 'set' && cnOf(l) ? `#${cnOf(l)} · ` : ''}{l.decks.join(', ')}{l.categories?.length ? ` (${l.categories.join(', ')})` : ''}</i></span>
            <small>{money(l.price)}</small>
          </button>
          <button className="star" aria-pressed={l.starred} aria-label={`${l.starred ? 'Unstar' : 'Star'} ${l.name}`}
            onClick={() => update(setStar(state, l.name, !l.starred, only?.id))}>{l.starred ? '★' : '☆'}</button>
          <button onClick={() => got(l.name)}>Got it</button>
        </div>
        </Fragment>
      ))}
      {sort !== 'best' && neededTokens.length > 0 && <h3>Tokens</h3>}
      {sort !== 'best' && neededTokens.map(t => (
        <TokenRow key={t.key} token={t} note={setList(tokens.prints[t.key]?.list) || `For ${t.sources.join(', ')}`} onGot={tokens.gotToken} />
      ))}
      {!lines.length && !neededTokens.length && <p className="muted">Nothing to buy.</p>}
      {shown && <Preview name={shown.name} info={cache[printKey(shown.name, shown.set, shown.cn)]} close={() => setOpen('')} />}
    </main>
  )
}
