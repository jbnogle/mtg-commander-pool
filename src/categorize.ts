// Choosing a category for a card: what it does, then the deck's themes, then its card type.
import { Deck, State, findCard, isCommander, updateCard } from './model'
import { Info } from './scryfall'
import { findThemes, role } from './suggest'
import { getTags } from './tags'

const FUNCTIONS: { tag: string; label: string; alias: RegExp }[] = [
  { tag: 'ramp', label: 'Ramp', alias: /ramp|mana/i },
  { tag: 'wipe', label: 'Board wipe', alias: /wipe|sweeper/i },
  { tag: 'removal', label: 'Removal', alias: /removal|interaction/i },
  { tag: 'draw', label: 'Draw', alias: /draw|card advantage/i },
  { tag: 'tutor', label: 'Tutor', alias: /tutor/i },
  { tag: 'recursion', label: 'Recursion', alias: /recursion|reanimat/i },
  { tag: 'protection', label: 'Protection', alias: /protect/i },
]

const TYPES = ['Land', 'Creature', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Planeswalker', 'Battle']
export const mainType = (info?: Info) => {
  const front = info?.typeLine.split(' // ')[0] ?? ''
  return TYPES.find(t => front.includes(t))
}

/** Without tags, fall back to reading the card text. */
const tagsOf = (info: Info) => getTags(info.name) ?? [role(info)?.toLowerCase()].filter((t): t is string => !!t)

/** True for a category like "Ramp" that this card doesn't seem to do. */
export function doubtful(category: string, info: Info) {
  const jobs = FUNCTIONS.filter(f => f.alias.test(category))
  return jobs.length > 0 && !jobs.some(f => tagsOf(info).includes(f.tag))
}

/** `infoOf` looks up the deck's own cards, to read its themes. */
export function categoryFor(deck: Deck, info: Info, infoOf: (name: string) => Info | undefined): string {
  const categories = [...new Set(deck.cards.filter(c => !c.borrowed).map(c => c.category))]
    .filter(c => c !== 'Commander' && c !== 'Other')
  const type = mainType(info)
  if (type === 'Land') return categories.find(c => /^lands?$/i.test(c)) ?? 'Land'

  const jobs = FUNCTIONS.filter(f => tagsOf(info).includes(f.tag))
  for (const job of jobs) {
    const used = categories.find(c => job.alias.test(c))
    if (used) return used
  }
  if (jobs.length) return jobs[0].label

  const text = (info.text ?? '').replace(/\([^)]*\)/g, '')
  const themes = findThemes(deck, infoOf)
  const stem = (s: string) => s.toLowerCase().replace(/s$/, '')
  const themed = categories.find(c =>
    (/anthem/i.test(c) && /creatures you control get \+/i.test(text)) ||
    (/counter/i.test(c) && /\+1\/\+1 counter/i.test(text)) ||
    themes.some(t => (stem(t.label).includes(stem(c)) || t.id.includes(stem(c))) && t.test(info)))
  if (themed) return themed

  return categories.find(c => stem(c) === stem(type ?? '')) ?? type ?? 'Other'
}

type InfoOf = (c: { name: string; set?: string; cn?: string }) => Info | undefined

const byName = (deck: Deck, infoOf: InfoOf) => (name: string) => {
  const c = findCard(deck, name)
  return c && infoOf(c)
}

/** Give uncategorized ("Other") cards a category once their data has arrived. */
export function sortUncategorized(s: State, infoOf: InfoOf): State {
  let next = s
  for (const deck of s.decks) {
    for (const c of deck.cards) {
      if (c.category !== 'Other' || isCommander(deck, c.name)) continue
      const info = infoOf(c)
      if (!info || !getTags(c.name)) continue
      const category = categoryFor(deck, info, byName(deck, infoOf))
      if (category !== 'Other') next = updateCard(next, deck.id, c.name, { category })
    }
  }
  return next
}

export interface Change { name: string; from: string; to: string; borrowed: boolean }

/** Categories worth a second look: unsupported job labels, and guesses made for filler cards. */
export function reviewCategories(deck: Deck, infoOf: InfoOf): Change[] {
  const out: Change[] = []
  for (const c of deck.cards) {
    const info = infoOf(c)
    if (!info || isCommander(deck, c.name)) continue
    if (!c.borrowed && !doubtful(c.category, info)) continue
    const to = categoryFor(deck, info, byName(deck, infoOf))
    if (to !== c.category) out.push({ name: c.name, from: c.category, to, borrowed: !!c.borrowed })
  }
  return out.sort((a, b) => Number(b.borrowed) - Number(a.borrowed) || a.name.localeCompare(b.name))
}
