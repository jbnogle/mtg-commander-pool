import { Print } from './printings'
import { DeckToken, TokenPrints } from './tokens'

export interface TokenSetHit { set: string; setName: string; print: Print; others: { key: string; label: string; price: number | null }[] }

export const tokenLabel = (t: DeckToken) => `${t.info.name}${t.info.stats ? ` ${t.info.stats}` : ''}`

/** Sets that hold this exact token, with the other tokens still needed that each set also holds. */
export function tokenSets(token: DeckToken, needed: DeckToken[], prints: TokenPrints, special: boolean): TokenSetHit[] {
  const cheapest = (list: Print[]) => {
    const sets = new Map<string, Print>()
    for (const p of list) {
      const old = sets.get(p.set)
      if (!old || (p.price ?? Infinity) < (old.price ?? Infinity)) sets.set(p.set, p)
    }
    return sets
  }
  const usable = (t: DeckToken) => {
    const all = prints[t.key]?.list ?? []
    return !special && all.some(p => !p.special) ? all.filter(p => !p.special) : all
  }
  const theirs = needed.filter(t => t.key !== token.key).map(t => ({ t, sets: cheapest(usable(t)) }))
  return [...cheapest(usable(token))].map(([set, print]) => ({
    set, setName: print.setName, print,
    others: theirs.filter(o => o.sets.has(set)).map(o => ({ key: o.t.key, label: tokenLabel(o.t), price: o.sets.get(set)!.price })),
  })).sort((a, b) => b.others.length - a.others.length || (a.print.price ?? Infinity) - (b.print.price ?? Infinity) || a.set.localeCompare(b.set))
}
