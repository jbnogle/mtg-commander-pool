import { useEffect, useState } from 'react'
import { Ctx } from '../App'
import { Deck } from '../model'
import { Info, printKey } from '../scryfall'
import { collectTokens, fetchTokenPrints, fetchTokens, loadTokenPrints, loadTokens } from '../tokens'
import { colorStyle } from './colors'
import { Preview } from './Preview'
import { TokenSets } from './TokenSets'
import { TripButton, setList } from './TokenRow'

export function Tokens({ ctx, deck }: { ctx: Ctx; deck: Deck }) {
  const { state, cache, need, update } = ctx
  const [tokens, setTokens] = useState(loadTokens)
  const [onlyInDeck, setOnlyInDeck] = useState(false)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [open, setOpen] = useState<Info | null>(null)
  const [prints, setPrints] = useState(loadTokenPrints)
  const [finding, setFinding] = useState('')

  const refs = deck.cards.map(c => `${c.name}|${c.set}|${c.cn}`).join()
  useEffect(() => { void need(deck.cards) }, [refs, need, attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  const info = (c: Deck['cards'][number]) => cache[printKey(c.name, c.set, c.cn)]
  const ids = [...new Set(deck.cards.flatMap(c => info(c)?.tokens ?? []))].sort()
  const wanted = ids.join()
  useEffect(() => {
    setError(false)
    fetchTokens(ids).then(setTokens).catch(() => setError(true))
  }, [wanted, attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  const list = collectTokens(deck, info, tokens, onlyInDeck)
  const have = new Set(state.haveTokens ?? [])
  const needed = list.filter(t => !have.has(t.key))
  const wantedPrints = list.map(t => t.key).join()
  useEffect(() => {
    if (list.length) fetchTokenPrints(list).then(setPrints).catch(() => undefined)
  }, [wantedPrints]) // eslint-disable-line react-hooks/exhaustive-deps
  const loading = !error && !ctx.offline &&
    (deck.cards.some(c => info(c)?.tokens === undefined) || ids.some(id => !tokens[id]))

  const toggle = (k: string) => {
    const next = new Set(have)
    if (!next.delete(k)) next.add(k)
    update({ ...state, haveTokens: [...next] })
  }

  return (
    <main>
      <a href={`#/deck/${deck.id}`} className="back">‹ {deck.name}</a>
      <h1>Tokens</h1>
      <p className="counts"><strong>{list.filter(t => have.has(t.key)).length} of {list.length} owned</strong></p>
      <p className="muted">Tokens don't count toward your deck. One you mark as owned is owned for every deck.</p>
      <label className="check">
        <input type="checkbox" checked={onlyInDeck} onChange={e => setOnlyInDeck(e.target.checked)} />
        <span>Only tokens for cards in the deck</span>
      </label>
      {(error || ctx.offline) && <p className="warn">Couldn't reach Scryfall, so this list may be incomplete. <button onClick={() => setAttempt(a => a + 1)}>Try again</button></p>}
      {loading && <p className="muted" role="status">Looking for tokens…</p>}
      {list.map(t => (
        <div className="line" key={t.key} style={colorStyle(t.info.colors)}>
          <button className="peek" onClick={() => setOpen(t.info)}>
            <span>
              {t.info.name}{t.info.stats ? ` ${t.info.stats}` : ''}
              <i>{t.info.typeLine}</i>
              <i>From: {t.sources.join(', ')}</i>
              {prints[t.key] && <i>{setList(prints[t.key].list) || 'No printings found'}</i>}
            </span>
          </button>
          <TripButton ctx={ctx} tokenKey={t.key} label={t.info.name + (t.info.stats ? ` ${t.info.stats}` : '')} />
          <button aria-label={`Sets with ${t.info.name}${t.info.stats ? ` ${t.info.stats}` : ''}`} onClick={() => setFinding(t.key)}>Sets</button>
          <button aria-pressed={have.has(t.key)} className={have.has(t.key) ? 'mark have' : 'mark need'} onClick={() => toggle(t.key)}>
            {have.has(t.key) ? 'Have' : 'Need'}
          </button>
        </div>
      ))}
      {!loading && !list.length && <p className="muted">No tokens found for these cards.</p>}
      {finding && list.find(t => t.key === finding) && (
        <TokenSets token={list.find(t => t.key === finding)!} finder={{ needed, prints }} close={() => setFinding('')} />
      )}
      {open && <Preview name={open.name} info={open} hidePrice close={() => setOpen(null)} />}
    </main>
  )
}
