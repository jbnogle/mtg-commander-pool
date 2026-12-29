import { colorStyle } from './colors'
import { useState } from 'react'
import { Ctx } from '../App'
import {
  DECK_SIZE, Deck, addOne, copyLimit, deckCount, findCard, findDeck, freeCopies, holders, isBasic, isCommander, key,
  lostCopy, release, removeFromPool, updateCard,
} from '../model'
import { Info, printKey, printings } from '../scryfall'
import { money } from './DeckView'
import { OFF_COLOR } from '../legal'
import { Stepper } from './Stepper'
import { FindSets } from './FindSets'
import { Decks } from './Preview'

export function CardSheet({ ctx, deck, name, close }: { ctx: Ctx; deck: Deck; name: string; close: (note?: string) => void }) {
  const { state, update, cache } = ctx
  const card = findCard(deck, name)!
  const info = cache[printKey(card.name, card.set, card.cn)]
  const [hole, setHole] = useState('') // deck we just took this card from
  const [prints, setPrints] = useState<Info[] | null>(null)
  const [category, setCategory] = useState(card.category)
  const [finding, setFinding] = useState(false)

  const basic = state.basicsOwned && isBasic(card.name)
  const owned = state.owned[key(card.name)] ?? 0
  const free = freeCopies(state, card.name)
  const others = holders(state, card.name, deck.id)
  const full = deckCount(deck) >= DECK_SIZE
  const wantsMore = card.inDeck < card.qty
  const limit = copyLimit(card.name)
  const fit = ctx.fit(deck, card)
  const canAdd = fit === 'ok' && !full && free > 0 && (wantsMore || card.qty < limit)

  const showPrints = async () => {
    try {
      setPrints(await printings(card.name))
    } catch {
      setPrints([])
    }
  }

  return (
    <div className="backdrop" onClick={() => close()}>
      <div className="sheet" role="dialog" aria-label={card.name} onClick={e => e.stopPropagation()}>
        <button className="x" onClick={() => close()} aria-label="Close">✕</button>
        <h2>{card.name}</h2>
        {info?.image && <img src={info.image} alt={card.name} />}
        <p>
          {money(info?.price)}
          {info?.url && <> · <a href={info.url} target="_blank" rel="noreferrer">View on Scryfall</a></>}
        </p>
        <p className="muted">
          {basic ? 'Basic lands are treated as always owned.' : `You own ${owned}. ${free} free in your collection.`}
          {others.length > 0 && ` In: ${others.map(d => d.name).join(', ')}.`}
          {card.borrowed && ' Filled in here from your collection.'}
        </p>

        {fit === 'off' && <p className="warn">{OFF_COLOR}, so it can't be added to this deck.</p>}
        {fit === 'unknown' && <p className="muted">Loading card colors before it can be added…</p>}

        <Stepper label="In this deck" value={card.inDeck}
          less={card.inDeck > 0 ? () => {
            const next = release(state, deck.id, name)
            update(next)
            if (!findCard(findDeck(next, deck.id), name)) close(`Moved ${card.name} to your collection.`)
          } : undefined}
          more={canAdd ? () => update(addOne(state, deck.id, name)) : undefined} />
        {!basic && (
          <Stepper label="You own" value={owned}
            less={owned > 0 ? () => {
              const next = lostCopy(state, name, deck.id)
              update(next)
              if (!findCard(findDeck(next, deck.id), name)) close()
            } : undefined}
            more={() => ctx.acquire(deck.id, name)} />
        )}
        {(limit > 1 || card.qty > 1) && (
          <Stepper label="Copies wanted" value={card.qty}
            less={card.qty > Math.max(1, card.inDeck) ? () => update(updateCard(state, deck.id, name, { qty: card.qty - 1 })) : undefined}
            more={card.qty < limit ? () => update(updateCard(state, deck.id, name, { qty: card.qty + 1 })) : undefined} />
        )}
        {fit === 'ok' && wantsMore && full && free > 0 && (
          <div className="actions">
            <button className="primary" onClick={() => ctx.place(deck.id, { kind: 'add', card })}>Swap in now</button>
          </div>
        )}
        {fit === 'ok' && wantsMore && free === 0 && others.length > 0 && (
          <div className="actions">
            {others.map(o => (
              <button className="primary" key={o.id}
                onClick={() => { if (!full) setHole(o.id); ctx.place(deck.id, { kind: 'move', card, from: o.id }) }}>
                Move here from {o.name}
              </button>
            ))}
          </div>
        )}
        {hole && (
          <p className="hole">
            {findDeck(state, hole).name} is now one short. <a href={`#/deck/${hole}/fill`}>Fill it ›</a>
          </p>
        )}

        {!basic && card.qty > card.inDeck && (
          <label className="check">
            <input type="checkbox" checked={!!card.ownCopy}
              onChange={e => update(updateCard(state, deck.id, name, { ownCopy: e.target.checked || undefined }))} />
            <span>Buy a copy for this deck <small>(don't borrow one from another deck)</small></span>
          </label>
        )}
        {!basic && !isCommander(deck, name) && <Decks ctx={ctx} name={name} info={info} except={deck.id} />}

        <label>Category
          <input value={category} onChange={e => setCategory(e.target.value)}
            onBlur={() => update(updateCard(state, deck.id, name, { category: category.trim() || 'Other' }))} />
        </label>
        <div className="actions">
          {!basic && owned === 0 && <button onClick={() => setFinding(!finding)}>Where to find it</button>}
          <button onClick={showPrints}>Change printing</button>
          <button className="danger" onClick={() => { update(removeFromPool(state, deck.id, name)); close() }}>
            {isCommander(deck, name) ? 'Remove commander' : card.inDeck > 0 ? 'Remove from deck and wishlist' : 'Remove from wishlist'}
          </button>
        </div>
        {finding && <FindSets ctx={ctx} deck={deck} name={name} />}
        {prints && !prints.length && <p className="warn">Couldn't load printings.</p>}
        {prints?.map(p => (
          <button className="line" key={p.set + p.cn}
            onClick={() => {
              ctx.addInfo({ [printKey(p.name, p.set, p.cn)]: p })
              update(updateCard(state, deck.id, name, { set: p.set, cn: p.cn }))
              setPrints(null)
            }}>
            <span>{p.set.toUpperCase()} {p.cn}</span><small>{money(p.price)}</small>
          </button>
        ))}
      </div>
    </div>
  )
}
