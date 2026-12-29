import { useState } from 'react'
import { Ctx } from '../App'
import { inActiveTripToken, toggleTripToken } from '../model'
import { Print } from '../printings'
import { DeckToken } from '../tokens'
import { colorStyle } from './colors'
import { money } from './DeckView'
import { Preview } from './Preview'
import { TokenFinder, TokenSets } from './TokenSets'

interface Props { token: DeckToken; note: string; print?: Print; finder?: TokenFinder; ctx?: Ctx; onGot: (key: string) => void }

export function TokenRow({ token, note, print, finder, ctx, onGot }: Props) {
  const [open, setOpen] = useState(false)
  const [sets, setSets] = useState(false)
  const { info } = token
  return (
    <div className="line" style={colorStyle(info.colors)}>
      <button className="peek" onClick={() => setOpen(true)}>
        <span>{info.name}{info.stats ? ` ${info.stats}` : ''} <b>Token</b><i>{note}</i></span>
        {print && <small>{money(print.price)}</small>}
      </button>
      {ctx && <TripButton ctx={ctx} tokenKey={token.key} label={info.name + (info.stats ? ` ${info.stats}` : '')} />}
      {finder && <button aria-label={`Sets with ${info.name}${info.stats ? ` ${info.stats}` : ''}`} onClick={() => setSets(true)}>Sets</button>}
      <button onClick={() => onGot(token.key)}>Have</button>
      {sets && finder && <TokenSets token={token} finder={finder} close={() => setSets(false)} />}
      {open && <Preview name={info.name} info={print ? { ...info, ...print } : info} hidePrice={!print} close={() => setOpen(false)} />}
    </div>
  )
}

/** "Sets: LTR, MKM +3" */
export const setList = (prints: Print[] = []) => {
  const codes = [...new Set(prints.map(p => p.set.toUpperCase()))]
  return codes.length ? `Sets: ${codes.slice(0, 5).join(', ')}${codes.length > 5 ? ` +${codes.length - 5}` : ''}` : ''
}

export function TripButton({ ctx, tokenKey, label }: { ctx: Ctx; tokenKey: string; label: string }) {
  const on = inActiveTripToken(ctx.state, tokenKey)
  return (
    <button className="trip" aria-pressed={on} aria-label={`${on ? 'Take off' : 'Add to'} trip list: ${label}`}
      onClick={() => ctx.update(toggleTripToken(ctx.state, tokenKey))}>{on ? '✓ Trip' : '+ Trip'}</button>
  )
}
