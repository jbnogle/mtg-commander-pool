import { useState } from 'react'
import { DeckToken, TokenPrints } from '../tokens'
import { tokenLabel, tokenSets } from '../tokenSets'
import { money } from './DeckView'

export interface TokenFinder { needed: DeckToken[]; prints: TokenPrints }

/** Every set a token can be found in, for digging through a shop's set boxes. */
export function TokenSets({ token, finder, close }: { token: DeckToken; finder: TokenFinder; close: () => void }) {
  const [special, setSpecial] = useState(false)
  const known = !!finder.prints[token.key]
  const hits = tokenSets(token, finder.needed, finder.prints, special)
  return (
    <div className="backdrop" onClick={close}>
      <div className="sheet" role="dialog" aria-label={`Sets with ${tokenLabel(token)}`} onClick={e => e.stopPropagation()}>
        <button className="x" onClick={close} aria-label="Close">✕</button>
        <h2>{tokenLabel(token)}</h2>
        <p className="muted">{token.info.typeLine}{token.info.text ? ` · ${token.info.text}` : ''}</p>
        <p className="muted">Only printings that match this token exactly are listed. Sets that also hold more of your needed tokens come first.</p>
        <label className="check">
          <input type="checkbox" checked={special} onChange={e => setSpecial(e.target.checked)} />
          <span>Include promos, Secret Lair and The List</span>
        </label>
        {!known && <p className="muted" role="status">Looking up printings…</p>}
        {known && !hits.length && <p className="muted">No printings found.</p>}
        {hits.map(h => (
          <div className="line setrow" key={h.set}>
            <div>
              <strong>{h.setName}</strong> <small>{h.set.toUpperCase()} #{h.print.cn} · {money(h.print.price)}</small>
              {h.others.length > 0 && <small>Also has {h.others.length} other needed {h.others.length === 1 ? 'token' : 'tokens'}:</small>}
              {h.others.map(o => <small key={o.key}>• {o.label} · {money(o.price)}</small>)}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
