import { colorStyle } from './colors'
import { Fragment, useEffect, useState } from 'react'
import { Ctx } from '../App'
import { plan } from '../finish'
import { DECK_SIZE, Deck, DeckCard, key, setStar } from '../model'
import { printKey } from '../scryfall'
import { asPrinting } from '../printings'
import { money } from './DeckView'
import { Preview } from './Preview'
import { BestSets } from './BestSets'
import { activeThemes, bestPlan, reasons, score } from '../best'
import { Considering } from './Suggest'
import { OwnedFill } from './Fill'
import { bySet, collectorNumber, setLabel } from './sets'

export function Finish({ ctx, deck }: { ctx: Ctx; deck: Deck }) {
  const { state, cache, need, update } = ctx
  const [open, setOpen] = useState('')
  const [group, setGroup] = useState<'category' | 'set' | 'best'>('category')
  const [mode, setMode] = useState<'owned' | 'cheapest' | 'best'>('owned')
  const owned = Object.keys(state.owned).map(k => state.collection?.[k] ?? { name: k })
  const refs = [...deck.cards, ...owned].map(c => `${c.name}|${c.set}|${c.cn}`).join()
  useEffect(() => { void need([...deck.cards, ...owned]) }, [refs, need]) // eslint-disable-line react-hooks/exhaustive-deps

  const info = (c: { name: string; set?: string; cn?: string }) => cache[printKey(c.name, c.set, c.cn)]
  // Off-color wishlist cards can't finish the deck, so they're left out of the plan.
  const offColor = deck.cards.filter(c => c.qty > c.inDeck && ctx.fit(deck, c) === 'off')
  const usable = { ...deck, cards: deck.cards.map(c => (offColor.includes(c) ? { ...c, qty: c.inDeck } : c)) }
  const best = mode === 'best'
  const themes = activeThemes(deck, info)
  const p = best
    ? bestPlan(state, deck, info, c => ctx.fit(deck, c) === 'ok')
    : plan(state, usable, c => ({
      price: info(c)?.price ?? null,
      creature: info(c)?.typeLine.split(' // ')[0].includes('Creature') ?? false,
    }))
  const unloaded = deck.cards.filter(c => !info(c)).length
  const buy = p.picks.filter(x => !x.owned)
  const free = p.picks.filter(x => x.owned)
  const categories = Object.keys(p.targets).filter(c => c !== 'Commander').sort()
  const targetTotal = Object.values(p.targets).reduce((n, t) => n + t, 0)

  const patch = (change: Partial<Deck>) =>
    update({ ...state, decks: state.decks.map(d => (d.id === deck.id ? { ...d, ...change } : d)) })

  const line = (x: (typeof p.picks)[number]) => (
    <div className="line" style={colorStyle(info(x.card)?.colors)} key={key(x.card.name) + x.owned}>
      <button className="peek" onClick={() => setOpen(x.card.name)}>
        <span>{x.card.starred ? '★ ' : ''}{x.qty > 1 ? `${x.qty}× ` : ''}{x.card.name}<i>{group === 'set' && !x.owned && collectorNumber(x.card, info(x.card)) ? `#${collectorNumber(x.card, info(x.card))} · ` : ''}{group === 'set' ? `(${x.card.category})` : x.card.category}{best && reasons(info(x.card), themes).length > 0 ? ` · ${reasons(info(x.card), themes).join(', ')}` : ''}</i></span>
        <small>{x.owned ? 'Owned' : money(x.price)}</small>
      </button>
      <button className="star" aria-pressed={!!x.card.starred} aria-label={`${x.card.starred ? 'Unstar' : 'Star'} ${x.card.name}`}
        onClick={() => update(setStar(state, x.card.name, !x.card.starred, deck.id))}>{x.card.starred ? '★' : '☆'}</button>
      {x.owned
        ? <button aria-label={`Add ${x.card.name}`} onClick={() => ctx.place(deck.id, { kind: 'add', card: x.card })}>Add</button>
        : <button onClick={() => ctx.acquire(deck.id, x.card.name)}>Got it</button>}
    </div>
  )

  const inSetOrder = bySet<DeckCard>(info)
  const sorted = [...buy].sort((a, b) => group === 'set'
    ? inSetOrder(a.card, b.card)
    : a.card.category.localeCompare(b.card.category) ||
      (best ? score(info(b.card), themes) - score(info(a.card), themes) : (a.price ?? 0) - (b.price ?? 0)))
  const heading = (x: (typeof buy)[number]) =>
    group === 'set' ? setLabel(x.card, info(x.card)) : x.card.category

  const shown = deck.cards.find(c => c.name === open) ?? p.picks.find(x => x.card.name === open)?.card

  return (
    <main>
      <a href={`#/deck/${deck.id}`} className="back">‹ {deck.name}</a>
      <h1>Finish the deck</h1>
      <div className="chips">
        {(['owned', 'cheapest', 'best'] as const).map(m => (
          <button key={m} className={m === mode ? 'on' : ''} aria-pressed={m === mode} onClick={() => setMode(m)}>
            {m === 'owned' ? 'Owned' : m === 'cheapest' ? 'Cheapest' : 'Best'}
          </button>
        ))}
      </div>
      {mode === 'owned' ? <OwnedFill ctx={ctx} deck={deck} /> : <>
      {best && (
        <>
          <p className="muted">
            Strongest fit from your wishlist and collection, balanced by category.
            {themes.length > 0 ? ` Ranked for ${themes.map(t => t.label).join(', ')} (change themes under Worth considering), then popularity.` : ' No clear themes yet, so ranked by popularity.'}
          </p>
          <label>Most to pay per card{' '}
            <select value={deck.maxPrice ?? ''} onChange={e => patch({ maxPrice: e.target.value ? Number(e.target.value) : undefined })}>
              <option value="">No limit</option>
              {[1, 2, 5, 10, 20, 50].map(n => <option key={n} value={n}>${n}</option>)}
            </select>
          </label>
        </>
      )}
      <p className="counts"><strong>Buy {buy.reduce((n, x) => n + x.qty, 0)} cards · {money(p.cost)}</strong></p>
      {ctx.offline && <p className="warn">{ctx.offline}</p>}
      {unloaded > 0 && <p className="warn">Card data is missing for {unloaded} cards, so prices and creature counts are incomplete.</p>}
      {offColor.length > 0 && <p className="muted">Left out, outside commander colors: {offColor.map(c => c.name).join(', ')}.</p>}
      {p.unpriced > 0 && <p className="muted">{p.unpriced} picks have no price and aren't in the total.</p>}
      {p.empty > 0 && <p className="warn">Your deck and wishlist are {p.empty} cards short of {DECK_SIZE}. Add to the wishlist, or <button onClick={() => setMode('owned')}>see what you own</button>.</p>}
      {p.overCreatures && <p className="warn">Needed {p.creatures} creatures to fill the deck, over your limit of {p.maxCreatures}.</p>}
      {p.overTarget.length > 0 && <p className="muted">Over target to reach {DECK_SIZE}: {p.overTarget.join(', ')}.</p>}

      <details>
        <summary>Balance · {p.creatures} creatures</summary>
        <Target label="Creature limit" now={p.creatures} value={p.maxCreatures}
          set={v => patch({ maxCreatures: v })} />
        {categories.map(c => (
          <Target key={c} label={c} now={p.counts[c] ?? 0} value={p.targets[c]}
            set={v => patch({ targets: { ...deck.targets, [c]: v } })} />
        ))}
        <p className="muted">Targets, including the commander, add up to {targetTotal} of {DECK_SIZE}.</p>
        {(deck.targets || deck.maxCreatures != null) && (
          <button onClick={() => patch({ targets: undefined, maxCreatures: undefined })}>Reset to automatic</button>
        )}
      </details>

      {buy.length > 0 && <h3>To buy</h3>}
      {buy.length > 0 && (
        <div className="chips">
          <button className={group === 'category' ? 'on' : ''} onClick={() => setGroup('category')}>By category</button>
          <button className={group === 'set' ? 'on' : ''} onClick={() => setGroup('set')}>By set</button>
          <button className={group === 'best' ? 'on' : ''} onClick={() => setGroup('best')}>Best sets</button>
        </div>
      )}
      {group === 'best' && buy.length > 0 && (
        <BestSets ctx={ctx} onStar={(name, starred) => update(setStar(state, name, starred, deck.id))} items={buy.map(x => ({ name: x.card.name, qty: x.qty, starred: x.card.starred, category: x.card.category, colors: info(x.card)?.colors }))}
          onGot={(name, print) => {
            const found = buy.find(x => x.card.name === name)
            const base = found && info(found.card)
            if (base) ctx.addInfo({ [printKey(name, print.set, print.cn)]: asPrinting(base, print) })
            ctx.acquire(deck.id, name, print)
          }} />
      )}
      {group !== 'best' && sorted.map((x, i) => (
        <Fragment key={key(x.card.name)}>
          {(i === 0 || heading(x) !== heading(sorted[i - 1])) && <h4>{heading(x)}</h4>}
          {line(x)}
        </Fragment>
      ))}
      {free.length > 0 && <h3>Add from cards you own</h3>}
      {free.map(line)}
      {best && <Considering ctx={ctx} deck={deck} />}
      </>}
      {shown && <Preview ctx={ctx} name={shown.name} info={info(shown)} close={() => setOpen('')} />}
    </main>
  )
}

function Target({ label, now, value, set }: { label: string; now: number; value: number; set: (v: number) => void }) {
  return (
    <div className="row stepper">
      <span>{label} <small>{now} in plan</small></span>
      <button aria-label={`${label}: lower`} disabled={value <= 0} onClick={() => set(value - 1)}>−</button>
      <strong>{value}</strong>
      <button aria-label={`${label}: raise`} disabled={value >= DECK_SIZE} onClick={() => set(value + 1)}>+</button>
    </div>
  )
}
