import { useEffect, useState } from 'react'
import { Ctx } from '../App'
import { Deck } from '../model'
import { printKey } from '../scryfall'
import { collectTokens, fetchTokenPrints, fetchTokens, loadTokenPrints, loadTokens } from '../tokens'

/** Tokens these decks' pools make that aren't marked as owned, with the sets they appear in. */
export function useNeededTokens(ctx: Ctx, decks: Deck[]) {
  const { state, cache, need } = ctx
  const [tokens, setTokens] = useState(loadTokens)
  const [prints, setPrints] = useState(loadTokenPrints)
  const [error, setError] = useState(false)
  const cards = decks.flatMap(d => d.cards)
  const info = (c: Deck['cards'][number]) => cache[printKey(c.name, c.set, c.cn)]

  const refs = cards.map(c => `${c.name}|${c.set}|${c.cn}`).sort().join()
  useEffect(() => { void need(cards) }, [refs, need]) // eslint-disable-line react-hooks/exhaustive-deps

  const ids = [...new Set(cards.flatMap(c => info(c)?.tokens ?? []))].sort()
  useEffect(() => {
    fetchTokens(ids).then(setTokens).catch(() => setError(true))
  }, [ids.join()]) // eslint-disable-line react-hooks/exhaustive-deps

  const have = new Set(state.haveTokens ?? [])
  const merged: Deck = { id: '', name: '', commander: '', cards }
  const needed = collectTokens(merged, info, tokens, false).filter(t => !have.has(t.key))
  useEffect(() => {
    fetchTokenPrints(needed).then(setPrints).catch(() => setError(true))
  }, [needed.map(t => t.key).join()]) // eslint-disable-line react-hooks/exhaustive-deps

  const gotToken = (k: string) => ctx.update({ ...state, haveTokens: [...have, k] })
  return { needed, prints, error, gotToken }
}
