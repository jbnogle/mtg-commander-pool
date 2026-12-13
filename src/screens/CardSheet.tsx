import { colorStyle } from './colors'
import { useState } from 'react'
import { Ctx } from '../App'
import {
  DECK_SIZE, Deck, addOne, copyLimit, deckCount, findCard, findDeck, freeCopies, gotCopy, holders, isBasic, key,
  lostCopy, moveCopy, putInDeck, removeFromPool, replacements, takeOne, updateCard,
} from '../model'
import { Info, printKey, printings } from '../scryfall'
import { money } from './DeckView'

export function CardSheet({ ctx, deck, name, close }: { ctx: Ctx; deck: Deck; name: string; close: () => void }) {
  const { state, update, cache } = ctx
  const card = findCard(deck, name)!
  const info = cache[printKey(card.name, card.set, card.cn)]
  const [hole, setHole] = useState('') // deck we just took this card from
  const [prints, setPrints] = useState<Info[] | null>(null)
  const [category, setCategory] = useState(card.category)

  const basic = state.basicsOwned && isBasic(card.name)
  const owned = state.owned[key(card.name)] ?? 0
  const free = freeCopies(state, card.name)
  const others = holders(state, card.name, deck.id)
  const full = deckCount(deck) >= DECK_SIZE
  const wantsMore = card.inDeck < card.qty
  const limit = copyLimit(card.name)
  const canAdd = !full && free > 0 && (wantsMore || card.qty < limit)

  const showPrints = async () => {
    try {
      setPrints(await printings(card.name))
    } catch {
      setPrints([])
    }
  }

  return (
    <div className="backdrop" onClick={close}>
      <div className="sheet" role="dialog" aria-label={card.name} onClick={e => e.stopPropagation()}>
        <button className="x" onClick={close} aria-label="Close">✕</button>
        <h2>{card.name}</h2>
        {info?.image && <img src={info.image} alt={card.name} />}
        <p>
          {money(info?.price)}
          {info?.url && <> · <a href={info.url} target="_blank" rel="noreferrer">View on Scryfall</a></>}
        </p>
        <p className="muted">
          {basic ? 'Basic lands are treated as always owned.' : `You own ${owned}. ${free} not in any deck.`}
          {others.length > 0 && ` In: ${others.map(d => d.name).join(', ')}.`}
        </p>

        {wantsMore && full && <p className="warn">This deck is at {DECK_SIZE}. Take a card out before adding this one.</p>}
        <Stepper label="In this deck" value={card.inDeck}
          less={card.inDeck > 0 ? () => update(takeOne(state, deck.id, name)) : undefined}
          more={canAdd ? () => update(addOne(state, deck.id, name)) : undefined} />
        {!basic && (
          <Stepper label="You own" value={owned}
            less={owned > 0 ? () => update(lostCopy(state, name, deck.id)) : undefined}
            more={() => update(gotCopy(state, deck.id, name))} />
        )}
        {(limit > 1 || card.qty > 1) && (
          <Stepper label="Wanted in pool" value={card.qty}
            less={card.qty > 1 ? () => update(updateCard(state, deck.id, name, { qty: card.qty - 1 })) : undefined}
            more={card.qty < limit ? () => update(updateCard(state, deck.id, name, { qty: card.qty + 1 })) : undefined} />
        )}
        {wantsMore && free === 0 && !full && others.length > 0 && (
          <div className="actions">
            {others.map(o => (
              <button className="primary" key={o.id}
                onClick={() => { update(moveCopy(state, o.id, deck.id, name)); setHole(o.id) }}>
                Move here from {o.name}
              </button>
            ))}
          </div>
        )}

        {hole && (
          <Replacements ctx={ctx} deckId={hole} name={name} />
        )}

        <label>Category
          <input value={category} onChange={e => setCategory(e.target.value)}
            onBlur={() => update(updateCard(state, deck.id, name, { category: category.trim() || 'Other' }))} />
        </label>
        <div className="actions">
          <button onClick={showPrints}>Change printing</button>
          <button className="danger" onClick={() => { update(removeFromPool(state, deck.id, name)); close() }}>
            Remove from pool
          </button>
        </div>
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

function Stepper({ label, value, less, more }: { label: string; value: number; less?: () => void; more?: () => void }) {
  return (
    <div className="row stepper">
      <span>{label}</span>
      <button aria-label={`${label}: one fewer`} disabled={!less} onClick={less}>−</button>
      <strong>{value}</strong>
      <button aria-label={`${label}: one more`} disabled={!more} onClick={more}>+</button>
    </div>
  )
}

function Replacements({ ctx, deckId, name }: { ctx: Ctx; deckId: string; name: string }) {
  const from = findDeck(ctx.state, deckId)
  const options = replacements(ctx.state, deckId, name)
  return (
    <div className="hole">
      <strong>{from.name} is now one short.</strong>
      {options.length ? <p>Owned cards in the same category:</p> : <p className="muted">No spare card in the same category.</p>}
      {options.map(o => (
        <button className="line" style={colorStyle(ctx.cache[printKey(o.name, o.set, o.cn)]?.colors)} key={o.name} onClick={() => ctx.update(putInDeck(ctx.state, deckId, o.name))}>
          <span>{o.name}</span><em>Put in</em>
        </button>
      ))}
    </div>
  )
}
