import { useState } from 'react'
import { Print } from '../printings'
import { DeckToken } from '../tokens'
import { colorStyle } from './colors'
import { money } from './DeckView'
import { Preview } from './Preview'
import { TokenFinder, TokenSets } from './TokenSets'

interface Props { token: DeckToken; note: string; print?: Print; finder?: TokenFinder; onGot: (key: string) => void }

export function TokenRow({ token, note, print, finder, onGot }: Props) {
  const [open, setOpen] = useState(false)
  const [sets, setSets] = useState(false)
  const { info } = token
  return (
    <div className="line" style={colorStyle(info.colors)}>
      <button className="peek" onClick={() => setOpen(true)}>
        <span>{info.name}{info.stats ? ` ${info.stats}` : ''} <b>Token</b><i>{note}</i></span>
        {print && <small>{money(print.price)}</small>}
      </button>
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
