import { Ctx } from '../App'
import { OFF_COLOR, colorFit } from '../legal'
import { addToPool, findCard, isBasic, isCommander, removeFromPool } from '../model'
import { Info, printKey } from '../scryfall'
import { money } from './DeckView'

interface Props { name: string; info?: Info; close: () => void; hidePrice?: boolean; ctx?: Ctx }

/** Put the card on, or take it off, each deck's wishlist. */
export function Decks({ ctx, name, info, except }: { ctx: Ctx; name: string; info?: Info; except?: string }) {
  const decks = ctx.state.decks.filter(d => d.id !== except)
  if (!decks.length) return null
  const data = info?.typeLine ? info : ctx.cache[printKey(name)]
  const card = { name, set: info?.typeLine ? info.set : undefined, cn: info?.typeLine ? info.cn : undefined }
  const add = (deckId: string) => {
    if (info?.typeLine) ctx.addInfo({ [printKey(info.name, info.set, info.cn)]: info })
    ctx.update(addToPool(ctx.state, deckId, { ...card, category: data?.typeLine.includes('Land') ? 'Land' : 'Other' }))
  }
  return (
    <section>
      <h3>{except ? 'Other decks' : 'Wishlists'}</h3>
      {decks.map(d => {
        const c = findCard(d, name)
        const fit = colorFit(d, card, x => (x.name === name && data ? data : ctx.cache[printKey(x.name, x.set, x.cn)]))
        return (
          <div className="line" key={d.id}>
            <span>{d.name}<i>{isCommander(d, name) ? 'Commander' : c && c.inDeck > 0 ? 'In the deck' : c ? 'On the wishlist' : fit === 'off' ? OFF_COLOR : ''}</i></span>
            {!c && <button disabled={fit !== 'ok'} aria-label={`Add to ${d.name} wishlist`} onClick={() => add(d.id)}>{fit === 'unknown' ? 'Loading…' : 'Add'}</button>}
            {c && c.inDeck === 0 && <button aria-label={`Remove from ${d.name} wishlist`} onClick={() => ctx.update(removeFromPool(ctx.state, d.id, name))}>Remove</button>}
          </div>
        )
      })}
    </section>
  )
}

export function Preview({ name, info, close, hidePrice, ctx }: Props) {
  return (
    <div className="backdrop" onClick={close}>
      <div className="sheet" role="dialog" aria-label={name} onClick={e => e.stopPropagation()}>
        <button className="x" onClick={close} aria-label="Close">✕</button>
        <h2>{name}</h2>
        {info?.image ? <img src={info.image} alt={name} /> : <p className="muted">No image loaded for this card yet.</p>}
        <p>
          {!hidePrice && <>{money(info?.price)}{info?.url && ' · '}</>}
          {info?.url && <><a href={info.url} target="_blank" rel="noreferrer">View on Scryfall</a></>}
        </p>
        {ctx && !isBasic(name) && ctx.state.decks.length > 0 && <Decks ctx={ctx} name={name} info={info} />}
      </div>
    </div>
  )
}
