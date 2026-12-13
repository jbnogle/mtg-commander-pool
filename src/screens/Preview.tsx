import { Info } from '../scryfall'
import { money } from './DeckView'

export function Preview({ name, info, close, hidePrice }: { name: string; info?: Info; close: () => void; hidePrice?: boolean }) {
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
      </div>
    </div>
  )
}
