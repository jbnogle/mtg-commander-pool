// Theme-based card suggestions. Themes come from the commander and pool; candidates come from Scryfall.
import { Deck, findCard, key } from './model'
import { Info, printKey } from './scryfall'

export interface Theme {
  id: string
  label: string
  query: string // Scryfall search fragment
  test: (info: Info) => boolean
  weight: number
  count: number // pool cards that match
  fromCommander: boolean
}

type Rule = [id: string, label: string, query: string, pattern: RegExp]

const RULES: Rule[] = [
  ['food', 'Food', '(o:food or t:food)', /\bfood\b/i],
  ['treasure', 'Treasure', 'o:treasure', /\btreasure\b/i],
  ['tokens', 'Tokens', 'o:/creates? .*tokens?/', /\bcreates? .*\btokens?\b/i],
  ['counters', '+1/+1 counters', 'o:"+1/+1 counter"', /\+1\/\+1 counter/i],
  ['dies', 'Death triggers', 'o:/whenever .* dies/', /whenever .*\bdies\b/i],
  ['sacrifice', 'Sacrifice', 'o:sacrifice', /\bsacrifice\b/i],
  ['graveyard', 'Graveyard', 'o:"from your graveyard"', /from your graveyard/i],
  ['lifegain', 'Lifegain', '(o:/you gain .* life/ or kw:lifelink)', /you gain .*\blife\b|\blifelink\b/i],
  ['drain', 'Life drain', 'o:/(opponent|player).* loses? .* life/', /(opponent|player).*\bloses? .*\blife\b/i],
  ['artifacts', 'Artifacts', 'o:/artifacts? you control|artifact enters/', /artifacts? you control|artifact enters/i],
  ['deathtouch', 'Deathtouch', 'o:deathtouch', /\bdeathtouch\b/i],
  ['reach', 'Reach', 'o:reach', /\breach\b/i],
  ['fight', 'Fight and bite', '(o:fights or o:"damage equal to its power")', /\bfights?\b|damage equal to its power/i],
  ['equipment', 'Equipment', '(t:equipment or o:equipped)', /\bequip(ped|ment)?\b/i],
  ['landfall', 'Landfall', 'o:/landfall|land you control enters/', /\blandfall\b|land you control enters/i],
  ['enchantments', 'Enchantments', 'o:/enchantments? you control|enchantment enters/', /enchantments? you control|enchantment enters/i],
  ['spells', 'Instants and sorceries', 'o:/instant (or|and) sorcery/', /instant (or|and) sorcery/i],
  ['flying', 'Flying', 'kw:flying', /\bflying\b/i],
  ['proliferate', 'Proliferate', 'o:proliferate', /\bproliferate\b/i],
  ['poison', 'Poison', '(kw:infect or kw:toxic or o:poison)', /\binfect\b|\btoxic\b|\bpoison\b/i],
  ['untap', 'Untap', 'o:untap', /\buntaps?\b(?! step)/i],
]

/** Rules text without reminder text or abilities quoted onto other objects. */
const own = (text = '') => text.replace(/\([^)]*\)|"[^"]*"/g, '')

const subtypes = (info: Info) =>
  info.typeLine.split(' // ').flatMap(face =>
    /Creature|Kindred/.test(face) ? face.split('—')[1]?.trim().split(/\s+/) ?? [] : [])

const IRREGULAR: Record<string, string> = { Elf: 'Elves', Dwarf: 'Dwarves', Wolf: 'Wolves', Werewolf: 'Werewolves' }
export const plural = (type: string) => IRREGULAR[type] ?? `${type}s`
const mentions = (text: string, type: string) => new RegExp(`\\b(${type}|${plural(type)})\\b`, 'i').test(text)

export function findThemes(deck: Deck, info: (name: string) => Info | undefined): Theme[] {
  const boss = info(deck.commander)
  const bossText = own(boss?.text)
  const pool = deck.cards
    .filter(c => key(c.name) !== key(deck.commander))
    .map(c => info(c.name))
    .filter((i): i is Info => !!i && !i.typeLine.startsWith('Land'))
  const enough = Math.max(5, Math.round(pool.length * 0.1))

  const make = (id: string, label: string, query: string, test: Theme['test'], fromCommander: boolean): Theme => {
    const count = pool.filter(test).length
    return { id, label, query, test, count, fromCommander,
      weight: (fromCommander ? 2 : 0) + 1 + (pool.length ? (2 * count) / pool.length : 0) }
  }

  const types = new Map<string, number>()
  for (const i of pool) for (const t of new Set(subtypes(i))) types.set(t, (types.get(t) ?? 0) + 1)
  for (const t of boss ? subtypes(boss) : []) if (mentions(bossText, t) && !types.has(t)) types.set(t, 0)
  const tribes = [...types]
    .filter(([t, n]) => mentions(bossText, t) || n >= Math.max(8, enough))
    .map(([t]) => make(`type:${t.toLowerCase()}`, plural(t), `(t:${t.toLowerCase()} or o:${t.toLowerCase()})`,
      i => subtypes(i).includes(t) || mentions(own(i.text), t), mentions(bossText, t)))

  const rules = RULES
    .map(([id, label, query, re]) => make(id, label, query, i => re.test(own(i.text)), re.test(bossText)))
    .filter(t => t.fromCommander || t.count >= enough)

  return [...tribes, ...rules].sort((a, b) => b.weight - a.weight)
}

const ROLES: [string, RegExp][] = [
  ['Ramp', /\badd \{|search your library for [^.]*\b(land|forest|swamp|island|mountain|plains)\b/i],
  ['Draw', /\bdraws? (a|two|three|x|that many|\d+)? ?(additional )?cards?\b/i],
  ['Removal', /(destroy|exile) target|\bfights?\b|deals [^.]*damage[^.]*to target/i],
]
export const role = (info: Info) => ROLES.find(([, re]) => re.test(own(info.text)))?.[0]

export interface Suggestion { info: Info; score: number; reasons: string[]; category: string }

export function rank(deck: Deck, candidates: Info[], themes: Theme[]): Suggestion[] {
  const seen = new Set<string>()
  const size = (category: string) => deck.cards.filter(c => c.category === category).reduce((n, c) => n + c.qty, 0)
  const categories = new Set(deck.cards.map(c => c.category))
  const out: Suggestion[] = []
  for (const info of candidates) {
    const k = key(info.name)
    if (seen.has(k) || findCard(deck, info.name) || info.typeLine.startsWith('Land')) continue
    seen.add(k)
    const hits = themes.filter(t => t.test(info))
    if (!hits.length) continue
    const job = role(info)
    const thin = job != null && size(job) < 10
    const popularity = info.rank ? Math.max(0, 1 - info.rank / 20000) : 0
    const themed = hits.find(t => categories.has(t.label))?.label
    out.push({
      info,
      score: hits.reduce((n, t) => n + t.weight, 0) + 4 * popularity + (thin ? 1 : 0),
      reasons: [...hits.map(t => t.label), ...(thin ? [`${job} is thin`] : [])],
      category: job && categories.has(job) ? job : themed ?? job ?? 'Other',
    })
  }
  return out.sort((a, b) => b.score - a.score)
}

/** Synergy decides; popularity (under 1, less than any theme) separates similar cards. */
export function score(info: Info | undefined, themes: Theme[]): number {
  if (!info) return 0
  const synergy = themes.filter(t => t.test(info)).reduce((n, t) => n + t.weight, 0)
  return synergy + (info.rank ? 0.9 * Math.max(0, 1 - info.rank / 20000) : 0)
}

export const BUCKETS = ['1 or less', '2', '3', '4+'] as const
export const bucket = (info: Info) => BUCKETS[Math.min(3, Math.max(0, Math.floor(info.cmc ?? 0) - 1))]

export const infoFor = (deck: Deck, cache: Record<string, Info>) => (name: string) => {
  const c = findCard(deck, name)
  return c ? cache[printKey(c.name, c.set, c.cn)] : undefined
}
