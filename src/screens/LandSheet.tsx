import { useState } from 'react'
import { Ctx } from '../App'
import { COLOR_NAMES, applyLands, defaultLands, planLands } from '../lands'
import { DECK_SIZE, Deck, Owned, deckCount } from '../model'
import { printKey } from '../scryfall'
import { Stepper } from './Stepper'

/** Preview of new basic land counts. Nothing changes until it's confirmed. */
export function LandSheet({ ctx, deck, close }: { ctx: Ctx; deck: Deck; close: (note?: string) => void }) {
  const infoOf = (c: Owned) => ctx.cache[printKey(c.name, c.set, c.cn)]
  const [total, setTotal] = useState(() => defaultLands(deck, infoOf))
  const plan = planLands(ctx.state, deck, infoOf, total)
  const changed = plan.lines.some(l => l.from !== l.to)
  const shares = Object.entries(plan.weights).sort((a, b) => b[1] - a[1])

  return (
    <div className="backdrop" onClick={() => close()}>
      <div className="sheet" role="dialog" aria-label="Optimize basic lands" onClick={e => e.stopPropagation()}>
        <button className="x" onClick={() => close()} aria-label="Close">✕</button>
        <h2>Optimize basic lands</h2>
        <Stepper label="Total lands" value={total}
          less={total > plan.nonbasic ? () => setTotal(total - 1) : undefined}
          more={total < 60 ? () => setTotal(total + 1) : undefined} />

        {plan.lines.map(l => (
          <div className="line landline" key={l.name}>
            <span>{l.name}</span>
            <strong>{l.from} → {l.to}</strong>
            <em>{l.to === l.from ? 'No change' : l.to > l.from ? `+${l.to - l.from}` : `−${l.from - l.to}`}</em>
          </div>
        ))}
        <p>
          Deck {deckCount(deck)} → <strong>{plan.cards}</strong> of {DECK_SIZE}.
          {plan.nonbasic > 0 && Object.keys(plan.sources).length > 0 && ` Your other lands already make ${Object.entries(plan.sources).map(([c, n]) => `${n} ${COLOR_NAMES[c].toLowerCase()}`).join(', ')}, so fewer basics of those colors are needed.`}
          {plan.nonbasic > 0 && ` Your ${plan.nonbasic} other ${plan.nonbasic === 1 ? 'land stays' : 'lands stay'} as ${plan.nonbasic === 1 ? 'it is' : 'they are'}.`}
        </p>
        <p className="muted">
          Split by the colored mana symbols in your cards: {shares.map(([c, w]) => `${COLOR_NAMES[c]} ${Math.round(w * 100)}%`).join(', ')}.
          {plan.estimated > 0 && ` This includes an estimate for ${plan.estimated} cards still to come, based on your ${plan.source}.`}
        </p>
        {plan.short > 0 && (
          <p className="warn">
            {plan.short} fewer basics than the total calls for: {plan.cards >= DECK_SIZE ? 'the deck has no more room.' : 'you don’t have enough spare.'}
          </p>
        )}
        {plan.missing > 0 && <p className="warn">Waiting for card data on {plan.missing} {plan.missing === 1 ? 'card' : 'cards'}.</p>}
        <div className="actions">
          <button className="primary" disabled={!changed || plan.missing > 0}
            onClick={() => { ctx.update(applyLands(ctx.state, deck.id, plan)); close('Updated your basic lands.') }}>
            Apply changes
          </button>
          <button onClick={() => close()}>Cancel</button>
        </div>
      </div>
    </div>
  )
}
