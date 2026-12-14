// Filling a deck's open spots with owned cards, matching the mix of the cards picked for it.
import { defaultTargets } from './finish'
import { Deck, Owned, State, copyLimit, findCard, freeCopies, isBasic, isCommander, key } from './model'
import { Info } from './scryfall'
import { categoryFor, doubtful } from './categorize'
import { Theme, score } from './suggest'

/** The deck category an owned card would count toward. */
export function guessCategory(deck: Deck, info: Info, saved: string | undefined, infoOf: (name: string) => Info | undefined) {
  const known = saved && saved !== 'Other' && !doubtful(saved, info) &&
    deck.cards.some(c => !c.borrowed && c.category === saved)
  return known ? saved : categoryFor(deck, info, infoOf)
}

/** How many more of each category the deck wants, going by its picks. */
export function gaps(deck: Deck): Record<string, number> {
  const picks = deck.cards.filter(c => !c.borrowed).map(c => ({ ...c, qty: c.qty - (c.extra ?? 0) }))
  const targets = { ...defaultTargets({ ...deck, cards: picks }), ...deck.targets }
  const out: Record<string, number> = {}
  for (const [category, target] of Object.entries(targets)) {
    const have = deck.cards.filter(c => c.category === category).reduce((n, c) => n + c.inDeck, 0)
    if (category !== 'Commander' && target > have) out[category] = target - have
  }
  return out
}

const BASICS: Record<string, string> = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' }
/** Basic lands that suit these colors. */
export const basicsFor = (colors: string[]) => colors.length ? colors.map(c => BASICS[c]).filter(Boolean) : ['Wastes']

export interface Filler { card: Owned & { category: string }; info: Info; wanted: boolean; reasons: string[]; score: number }

/** Owned, unused cards that are legal in this deck's colors, best first. */
export function fillers(s: State, deck: Deck, infoFor: (card: Owned) => Info | undefined, colors: string[], themes: Theme[]) {
  const infoByName = (name: string) => {
    const c = findCard(deck, name)
    return c ? infoFor(c) : undefined
  }
  const out: Filler[] = []
  for (const k of Object.keys(s.owned)) {
    const saved = s.collection?.[k] ?? { name: k }
    if (isBasic(saved.name) || isCommander(deck, saved.name) || !freeCopies(s, saved.name)) continue
    const entry = findCard(deck, saved.name)
    if (entry && entry.inDeck >= copyLimit(saved.name)) continue
    const info = infoFor(saved)
    if (!info || info.colors.some(c => !colors.includes(c))) continue
    const wanted = !!entry && entry.qty > entry.inDeck || !!s.wantedFor?.[key(saved.name)]?.includes(deck.id)
    const hits = themes.filter(t => t.test(info))
    out.push({
      card: { name: info.name, set: saved.set, cn: saved.cn, category: entry?.category ?? guessCategory(deck, info, saved.category, infoByName) },
      info,
      wanted,
      reasons: hits.slice(0, 3).map(t => t.label),
      score: score(info, themes),
    })
  }
  return out.sort((a, b) => b.score - a.score || a.card.name.localeCompare(b.card.name))
}
