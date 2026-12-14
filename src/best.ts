// The best way to finish: the same balance as the cheapest way, but strongest fit first.
import { extras } from './export'
import { guessCategory } from './fill'
import { Plan, plan } from './finish'
import { Deck, DeckCard, Owned, State, findCard } from './model'
import { Info } from './scryfall'
import { Theme, findThemes, score } from './suggest'

export { score }

type InfoOf = (c: Owned) => Info | undefined
export const AUTO_THEMES = 4 // themes switched on until the user chooses

export function activeThemes(deck: Deck, infoOf: InfoOf): Theme[] {
  const themes = findThemes(deck, name => {
    const c = findCard(deck, name)
    return c && infoOf(c)
  })
  const chosen = deck.themes ?? themes.slice(0, AUTO_THEMES).map(t => t.id)
  return themes.filter(t => chosen.includes(t.id))
}

export function reasons(info: Info | undefined, themes: Theme[]): string[] {
  if (!info) return []
  const hits = themes.filter(t => t.test(info)).map(t => t.label).slice(0, 3)
  return info.rank && info.rank <= 500 ? [...hits, 'popular staple'] : hits
}

export function bestPlan(s: State, deck: Deck, infoOf: InfoOf, ok: (c: Owned) => boolean): Plan {
  const themes = activeThemes(deck, infoOf)
  const byName = (name: string) => {
    const c = findCard(deck, name)
    return c && infoOf(c)
  }
  const usable = { ...deck, cards: deck.cards.map(c => (c.qty > c.inDeck && !ok(c) ? { ...c, qty: c.inDeck } : c)) }
  // Spare cards that aren't already waiting on the wishlist.
  const extra: DeckCard[] = extras(s, deck, ok)
    .filter(e => {
      const c = findCard(deck, e.name)
      return !c || c.qty <= c.inDeck
    })
    .map(e => {
      const info = infoOf(e)
      const category = findCard(deck, e.name)?.category ?? (info ? guessCategory(deck, info, s.collection?.[e.name.split(' // ')[0].toLowerCase()]?.category, byName) : e.category)
      return { name: e.name, set: e.set, cn: e.cn, category, qty: e.qty, inDeck: 0 }
    })
  return plan(s, usable, c => ({
    price: infoOf(c)?.price ?? null,
    creature: infoOf(c)?.typeLine.split(' // ')[0].includes('Creature') ?? false,
    score: score(infoOf(c), themes),
  }), { by: 'score', extra, maxPrice: deck.maxPrice })
}
