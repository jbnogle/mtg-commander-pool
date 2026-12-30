import { colorStyle } from './colors'
import { Fragment, useEffect, useState } from 'react'
import { Ctx } from '../App'
import {
  Trip, activeTrip, addToTrip, addTrip, buyList, deleteTrip, finishTrip, findCard, forDeck, inActiveTrip, key, renameTrip,
  setActiveTrip, setStar, toggleTrip,
} from '../model'
import { printKey } from '../scryfall'
import { money } from './DeckView'
import { Preview } from './Preview'
import { BestSets } from './BestSets'
import { OnlineShops } from './OnlineShops'
import { TokenRow, setList } from './TokenRow'
import { useNeededTokens } from './tokenHooks'
import { bySet, collectorNumber, setLabel } from './sets'
import { Placed, SetOrder, shopLayout } from '../shop'
import { Print, Prints, asPrinting, fetchPrints, loadPrints } from '../printings'

const RARITY: Record<string, string> = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', mythic: 'Mythic', special: 'Special', bonus: 'Bonus' }

export function BuyList({ ctx }: { ctx: Ctx }) {
  const { state, cache, need, update } = ctx
  const [perDeck, setPerDeck] = useState(false)
  const [sort, setSort] = useState<'price' | 'name' | 'set' | 'best' | 'shop'>('price')
  const [copied, setCopied] = useState(false)
  const [open, setOpen] = useState('')
  const [deckId, setDeckId] = useState('')
  const only = state.decks.find(d => d.id === deckId)
  const [showTokens, setShowTokens] = useState(true)
  const [view, setView] = useState<'all' | 'trip'>('all')
  const [naming, setNaming] = useState<'new' | 'rename' | null>(null)
  const [draft, setDraft] = useState('')
  const [note, setNote] = useState('')
  const trips = state.trips ?? []
  const trip: Trip | undefined = activeTrip(state)
  const onTrip = view === 'trip'
  const tokens = useNeededTokens(ctx, only ? [only] : state.decks)
  const neededTokens = showTokens && !onTrip ? tokens.needed : []
  const tripTokens = onTrip && trip ? tokens.needed.filter(t => trip.tokens?.includes(t.key)) : []
  const everything = buyList(state, perDeck)
  const starOf = (name: string) => state.decks.some(d => (!only || d.id === only.id) && findCard(d, name)?.starred)
  const lines = (only ? forDeck(everything, only) : everything).filter(l => !onTrip || inActiveTrip(state, l.name)).map(l => ({ ...l, starred: starOf(l.name), price: cache[printKey(l.name, l.set, l.cn)]?.price ?? null }))
  lines.sort((a, b) => (sort === 'price' ? (b.price ?? -1) - (a.price ?? -1) : 0) || a.name.localeCompare(b.name))
  const info = (l: { name: string; set?: string; cn?: string }) => cache[printKey(l.name, l.set, l.cn)]
  const setOf = (l: (typeof lines)[number]) => setLabel(l, info(l))
  const cnOf = (l: (typeof lines)[number]) => collectorNumber(l, info(l))
  if (sort === 'set') lines.sort(bySet(info))
  else lines.sort((a, b) => Number(b.starred) - Number(a.starred))
  // Cards on the trip list that aren't showing, and why.
  const hidden = onTrip && trip
    ? trip.names.filter(n => !lines.some(l => key(l.name) === key(n))).map(n => ({
        name: n,
        why: !everything.some(l => key(l.name) === key(n)) ? 'you already have it' : `not on ${only?.name}'s wishlist (deck filter)`,
      }))
    : []
  const total = lines.reduce((n, l) => n + (l.price ?? 0) * l.qty, 0)
  const unpriced = lines.filter(l => l.price == null).length

  const refs = lines.map(l => printKey(l.name, l.set, l.cn)).sort().join()
  useEffect(() => { void need(lines) }, [refs, need]) // eslint-disable-line react-hooks/exhaustive-deps

  const got = (name: string, print?: Print) => {
    // The chosen deck gets the card, otherwise the first one still waiting for it.
    const deck = only ?? state.decks.find(d => {
      const c = findCard(d, name)
      return c && c.inDeck < c.qty
    })!
    // Buying a printing other than the wishlist's: switch the deck's card to it.
    const base = print && lines.find(l => l.name === name)
    if (print && base && info(base)) ctx.addInfo({ [printKey(name, print.set, print.cn)]: asPrinting(info(base)!, print) })
    ctx.acquire(deck.id, name, print)
  }

  const copy = async () => {
    await navigator.clipboard.writeText(lines.map(l => `${l.qty} ${l.name}`).join('\n'))
    setCopied(true)
  }

  const row = (l: Placed<(typeof lines)[number]>, withNumber = false, withRarity = false) => (
        <div className={`line${l.decks.length > 1 ? ' multi' : ''}`} key={key(l.name) + (l.place?.set ?? '')} style={colorStyle(info(l)?.colors)}>
          <button className="peek" onClick={() => setOpen(l.name)}>
            <span>{l.starred ? '★ ' : ''}{l.qty > 1 ? `${l.qty}× ` : ''}{l.name}<i>{l.decks.length > 1 ? <b className="multibadge">{l.decks.length} decks</b> : null}{withNumber && (l.place?.cn || cnOf(l)) ? `#${l.place?.cn || cnOf(l)} · ` : ''}{withRarity && (l.place?.rarity ?? info(l)?.rarity) ? `${RARITY[(l.place?.rarity ?? info(l)?.rarity)!] ?? l.place?.rarity ?? info(l)?.rarity} · ` : ''}{l.also?.length ? `also listed under ${l.also.join(', ')} · ` : ''}{l.elsewhere ? `on file: ${l.elsewhere} · ` : ''}{l.decks.join(', ')}{l.categories?.length ? ` (${l.categories.join(', ')})` : ''}</i></span>
            <small>{money(l.place ? l.place.price : l.price)}</small>
          </button>
          <button className="star" aria-pressed={l.starred} aria-label={`${l.starred ? 'Unstar' : 'Star'} ${l.name}`}
            onClick={() => update(setStar(state, l.name, !l.starred, only?.id))}>{l.starred ? '★' : '☆'}</button>
          <button className="trip" aria-pressed={inActiveTrip(state, l.name)} aria-label={`${inActiveTrip(state, l.name) ? 'Take off' : 'Add to'} trip list: ${l.name}`}
            onClick={() => update(toggleTrip(state, l.name))}>{inActiveTrip(state, l.name) ? '✓ Trip' : '+ Trip'}</button>
          <button onClick={() => got(l.name, l.place)}>Got it</button>
        </div>
  )

  const [prints, setPrints] = useState<Prints>(loadPrints)
  const [special, setSpecial] = useState(false)
  const [order, setOrder] = useState<SetOrder>('count')
  const [looking, setLooking] = useState(false)
  const wanted = sort === 'shop' ? lines.map(l => key(l.name)).sort().join() : ''
  useEffect(() => {
    if (!wanted) return
    let stop = false
    setLooking(true)
    fetchPrints(lines.map(l => l.name))
      .then(p => { if (!stop) setPrints(p) })
      .catch(() => {})
      .finally(() => { if (!stop) setLooking(false) })
    return () => { stop = true }
  }, [wanted]) // eslint-disable-line react-hooks/exhaustive-deps
  const sections = sort === 'shop' ? shopLayout(lines, info, prints, special, order) : []
  const shown = lines.find(l => l.name === open)

  const addMany = (names: string[]) => {
    const base = trip ? state : addTrip(state, 'Trip')
    update(addToTrip(base, activeTrip(base)!.id, names))
    setNote(`Added to ${activeTrip(base)!.name}.`)
  }
  const saveName = () => {
    update(naming === 'new' ? addTrip(state, draft) : renameTrip(state, trip!.id, draft))
    setNaming(null)
    setNote('')
  }
  const finish = () => {
    const before = trip!.names.length
    const beforeTokens = trip!.tokens?.length ?? 0
    const next = finishTrip(state, trip!.id, everything.map(l => l.name), tokens.needed.map(t => t.key))
    update(next)
    const gone = before + beforeTokens - activeTrip(next)!.names.length - (activeTrip(next)!.tokens?.length ?? 0)
    setNote(gone ? `Cleared ${gone} ${gone === 1 ? 'card' : 'cards'} you got. The rest stay on the list.` : 'Nothing to clear yet.')
  }

  return (
    <main>
      <h1>Buy list</h1>
      <div className="chips">
        <button className={!onTrip ? 'on' : ''} aria-pressed={!onTrip} onClick={() => { setView('all'); setNote(''); if (sort === 'shop') setSort('price') }}>Everything</button>
        <button className={onTrip ? 'on' : ''} aria-pressed={onTrip} onClick={() => { setView('trip'); setSort('shop'); setNote('') }}>Trip lists{trips.length ? ` (${trips.length})` : ''}</button>
      </div>
      {onTrip && (
        <section>
          {trips.length > 0 && !naming && (
            <label>List
              <select value={trip?.id ?? ''} onChange={e => { update(setActiveTrip(state, e.target.value)); setNote('') }}>
                {trips.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
          )}
          {naming && (
            <label>{naming === 'new' ? 'New list name' : 'Rename list'}
              <input value={draft} autoFocus onChange={e => setDraft(e.target.value)} onKeyDown={e => e.key === 'Enter' && saveName()} />
            </label>
          )}
          <div className="chips">
            {naming ? (
              <>
                <button className="primary" onClick={saveName}>Save</button>
                <button onClick={() => setNaming(null)}>Cancel</button>
              </>
            ) : (
              <>
                <button onClick={() => { setDraft(''); setNaming('new') }}>New list</button>
                {trip && <button onClick={() => { setDraft(trip.name); setNaming('rename') }}>Rename</button>}
                {trip && <button onClick={finish}>Finish trip</button>}
                {trip && <button className="danger" onClick={() => { if (window.confirm(`Delete "${trip.name}"?`)) update(deleteTrip(state, trip.id)) }}>Delete</button>}
              </>
            )}
          </div>
          {note && <p className="muted" role="status">{note}</p>}
          {trip && !naming && <OnlineShops ctx={ctx} names={lines.map(l => l.name)} tokens={tripTokens} />}
          {!trip && !naming && <p className="muted">No lists yet. Make one, or tap + Trip on any card to start one.</p>}
        </section>
      )}
      {hidden.length > 0 && (
        <p className="muted" role="note">
          Not showing: {hidden.map(h => `${h.name} (${h.why})`).join(', ')}.
        </p>
      )}
      {!onTrip && note && <p className="muted" role="status">{note}</p>}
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
      {!onTrip && <label className="check">
        <input type="checkbox" checked={showTokens} onChange={e => setShowTokens(e.target.checked)} />
        <span>Include tokens ({tokens.needed.length} needed)</span>
      </label>}
      {tokens.error && <p className="warn">Couldn't look up some tokens.</p>}
      <div className="chips">
        {onTrip && <button className={sort === 'shop' ? 'on' : ''} onClick={() => setSort('shop')}>Shop layout</button>}
        <button className={sort === 'price' ? 'on' : ''} onClick={() => setSort('price')}>By price</button>
        <button className={sort === 'name' ? 'on' : ''} onClick={() => setSort('name')}>By name</button>
        <button className={sort === 'set' ? 'on' : ''} onClick={() => setSort('set')}>By set</button>
        <button className={sort === 'best' ? 'on' : ''} onClick={() => setSort('best')}>Best sets</button>
        {!onTrip && lines.length > 0 && <button onClick={() => addMany(lines.map(l => l.name))}>Add all to trip</button>}
        {!onTrip && lines.some(l => l.starred) && <button onClick={() => addMany(lines.filter(l => l.starred).map(l => l.name))}>Add starred to trip</button>}
        {lines.length > 0 && <button onClick={copy}>{copied ? 'Copied' : 'Copy list'}</button>}
      </div>
      {sort === 'best' && (lines.length > 0 || neededTokens.length > 0) && <BestSets ctx={ctx} key={`${deckId}|${perDeck}`} items={lines.map(l => ({ ...l, category: l.categories?.join(', '), colors: info(l)?.colors }))} onGot={got} onStar={(name, starred) => update(setStar(state, name, starred, only?.id))} tokens={{ ...tokens, needed: neededTokens }} />}
      {sort === 'shop' && (
        <>
          <label className="check">
            <input type="checkbox" checked={special} onChange={e => setSpecial(e.target.checked)} />
            <span>Include promos, Secret Lair and The List</span>
          </label>
          <label>Order sets by
            <select value={order} onChange={e => setOrder(e.target.value as SetOrder)}>
              <option value="count">Most cards first</option>
              <option value="name">Name (A to Z)</option>
              <option value="starred">Most starred first</option>
            </select>
          </label>
          {looking && <p className="muted" role="status">Looking up every printing…</p>}
        </>
      )}
      {sort === 'shop' && sections.map(sec => (
        <section key={sec.tier}>
          <h2>{sec.title} <small>{sec.count} {sec.count === 1 ? 'card' : 'cards'} · {money(sec.total)}</small></h2>
          {sec.groups.map(g => (
            <Fragment key={g.heading}>
              <h3>{g.heading}</h3>
              {g.lines.map(l => row(l, sec.tier === 'cheap' || sec.tier === 'none', true))}
            </Fragment>
          ))}
        </section>
      ))}
      {sort !== 'best' && sort !== 'shop' && lines.map((l, i) => (
        <Fragment key={key(l.name)}>
          {sort === 'set' && (i === 0 || setOf(l) !== setOf(lines[i - 1])) && <h3>{setOf(l)}</h3>}
        {row(l, sort === 'set')}
        </Fragment>
      ))}
      {sort !== 'best' && sort !== 'shop' && neededTokens.length > 0 && <h3>Tokens</h3>}
      {sort !== 'best' && sort !== 'shop' && neededTokens.map(t => (
        <TokenRow key={t.key} token={t} note={setList(tokens.prints[t.key]?.list) || `For ${t.sources.join(', ')}`} ctx={ctx} finder={tokens} onGot={tokens.gotToken} />
      ))}
      {onTrip && tripTokens.length > 0 && <h2>Tokens <small>{tripTokens.length} · usually in the bulk token boxes, or in any set box</small></h2>}
      {onTrip && tripTokens.map(t => (
        <TokenRow key={t.key} token={t} note={setList(tokens.prints[t.key]?.list) || `For ${t.sources.join(', ')}`} ctx={ctx} finder={tokens} onGot={tokens.gotToken} />
      ))}
      {!lines.length && !neededTokens.length && !tripTokens.length && <p className="muted">{onTrip ? 'Nothing on this list.' : 'Nothing to buy.'}</p>}
      {shown && <Preview ctx={ctx} name={shown.name} info={cache[printKey(shown.name, shown.set, shown.cn)]} close={() => setOpen('')} />}
    </main>
  )
}
