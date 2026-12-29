// Laying a shopping list out the way a card shop keeps its stock.
// Under $1: boxes by set. $1 to $5: boxes by color and type. Over $5: binders by color.
import { pips } from './lands'
import { key } from './model'
import { Print, Prints } from './printings'
import { Info } from './scryfall'
import { setLabel } from './screens/sets'

export type Tier = 'cheap' | 'mid' | 'high' | 'none'
export const TIER_TITLES: Record<Tier, string> = { cheap: 'Under $1', mid: '$1 to $5', high: 'Over $5', none: 'No price yet' }
const TIERS: Tier[] = ['cheap', 'mid', 'high', 'none']

const NAMES: Record<string, string> = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' }
const ORDER = ['W', 'U', 'B', 'R', 'G']

export const tierOf = (price: number | null): Tier => (price == null ? 'none' : price < 1 ? 'cheap' : price <= 5 ? 'mid' : 'high')

/** Colors from the front face's mana cost (color identity would also count what a card only mentions). */
function colorsOf(info: Info): string[] {
  const cost = pips(info.manaCost?.split(' // ')[0] ?? '')
  return ORDER.filter(c => cost[c])
}
const frontType = (info: Info) => info.typeLine.split(' // ')[0]

/** The label a card sits under in its price tier. */
export function boxOf(info: Info | undefined, tier: Tier): string {
  if (!info) return 'Not loaded yet'
  const type = frontType(info)
  const colors = colorsOf(info)
  const color = colors.length > 1 ? 'Multicolor' : colors.length ? NAMES[colors[0]] : 'Colorless'
  if (type.includes('Land')) return 'Lands'
  if (tier === 'high') return color
  if (!colors.length) return 'Artifacts and colorless'
  return `${color} ${type.includes('Creature') ? 'creatures' : 'spells'}`
}

const boxRank = (title: string) => {
  const order = ['Artifacts and colorless', ...ORDER.flatMap(c => [`${NAMES[c]} creatures`, `${NAMES[c]} spells`]),
    'Multicolor creatures', 'Multicolor spells', 'White', 'Blue', 'Black', 'Red', 'Green', 'Multicolor', 'Colorless', 'Lands']
  const i = order.indexOf(title)
  return i < 0 ? order.length : i
}

/** Another printing of a card, for listing it under a set it also appears in. */
export type Place = Print
export type Placed<T> = T & {
  place?: Place // set on a repeat listing: that printing's set, number and price
  also?: string[] // on the card's own listing: sets it is repeated under
  elsewhere?: string // on a repeat listing: the set of the printing on file
}

export interface Section<T> {
  tier: Tier
  title: string
  count: number
  total: number
  groups: { heading: string; lines: Placed<T>[] }[]
}

type Line = { name: string; qty: number; price: number | null; set?: string; cn?: string; starred?: boolean }
export type SetOrder = 'count' | 'name' | 'starred'

/** The cheapest printing in each set, leaving out promos and the like unless asked for. */
function stocked(prints: Print[], special: boolean) {
  const usable = special || !prints.some(p => !p.special) ? prints : prints.filter(p => !p.special)
  const sets = new Map<string, Print>()
  for (const p of usable) {
    const old = sets.get(p.set)
    if (!old || (p.price ?? Infinity) < (old.price ?? Infinity)) sets.set(p.set, p)
  }
  return sets
}

const heading = (l: { set?: string; cn?: string }, info?: Info) => setLabel(l, info)

/**
 * Every card is filed by the printing on file: its price picks the tier. Under $1 that printing's set
 * is its box. Any card is also listed again under another set when a cheap card is filed there and
 * this card has a printing there under $1, since you'd find it in that box too.
 */
export function shopLayout<T extends Line>(
  lines: T[], infoOf: (l: T) => Info | undefined, prints: Prints = {}, special = false, order: SetOrder = 'count',
): Section<T>[] {
  const own = (l: T) => (infoOf(l)?.set ?? l.set)?.toLowerCase()
  const cheap = lines.filter(l => tierOf(l.price) === 'cheap')
  const boxes = new Map<string, string>() // set code -> its heading, for sets a cheap card is filed under
  for (const l of cheap) if (own(l)) boxes.set(own(l)!, heading(l, infoOf(l)))

  const byName = (a: T, b: T) => a.name.localeCompare(b.name)
  const cn = (l: Placed<T>) => l.place?.cn ?? infoOf(l)?.cn ?? l.cn ?? ''
  const inBox = (a: Placed<T>, b: Placed<T>) => cn(a).localeCompare(cn(b), undefined, { numeric: true }) || byName(a, b)

  return TIERS.flatMap(tier => {
    const mine = lines.filter(l => tierOf(l.price) === tier)
    if (!mine.length) return []
    const groups = new Map<string, Placed<T>[]>()
    const put = (name: string, l: Placed<T>) => groups.set(name, [...(groups.get(name) ?? []), l])
    const repeatsOf = (l: T) => {
      const mainSet = own(l)
      return [...stocked(prints[key(l.name)]?.list ?? [], special).values()]
        .filter(p => p.set !== mainSet && boxes.has(p.set) && p.price != null && p.price < 1)
        .filter(p => cheap.some(o => o !== l && own(o) === p.set))
    }
    const repeat = (l: T, p: Print): Placed<T> => ({
      ...l,
      place: p,
      elsewhere: `${(own(l) ?? '').toUpperCase()}${tierOf(l.price) === 'cheap' ? '' : `, $${(l.price ?? 0).toFixed(2)}`}`,
    })
    for (const l of mine) {
      if (tier === 'mid' || tier === 'high') {
        put(boxOf(infoOf(l), tier), { ...l, also: repeatsOf(l).map(p => p.set.toUpperCase()) })
      } else if (tier === 'cheap') {
        const repeats = repeatsOf(l)
        put(heading(l, infoOf(l)), { ...l, also: repeats.map(p => p.set.toUpperCase()) })
        for (const p of repeats) put(boxes.get(p.set)!, repeat(l, p))
      } else {
        put(setLabel(l, infoOf(l)), l)
      }
    }
    // Pricier cards that also have a cheap printing in a box you'll be searching anyway.
    if (tier === 'cheap') {
      for (const l of lines.filter(x => ['mid', 'high'].includes(tierOf(x.price)))) {
        for (const p of repeatsOf(l)) put(boxes.get(p.set)!, repeat(l, p))
      }
    }
    // Set boxes by your choice of order. Color boxes keep the shop's order.
    const stars = (ls: Placed<T>[]) => ls.filter(l => l.starred).length
    const bySets = ([a, la]: [string, Placed<T>[]], [b, lb]: [string, Placed<T>[]]) =>
      (order === 'starred' ? stars(lb) - stars(la) : 0) || (order === 'name' ? 0 : lb.length - la.length) || a.localeCompare(b)
    const ordered = [...groups].sort((x, y) =>
      tier === 'cheap' || tier === 'none' ? bySets(x, y) : boxRank(x[0]) - boxRank(y[0]) || x[0].localeCompare(y[0]))
    return [{
      tier, title: TIER_TITLES[tier], count: mine.reduce((n, l) => n + l.qty, 0),
      total: mine.reduce((n, l) => n + (l.price ?? 0) * l.qty, 0),
      groups: ordered.map(([name, ls]) => ({ heading: name, lines: ls.sort(tier === 'cheap' || tier === 'none' ? inBox : byName) })),
    }]
  })
}
