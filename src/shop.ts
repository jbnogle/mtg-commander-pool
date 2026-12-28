// Laying a shopping list out the way a card shop keeps its stock.
// Under $1: boxes by set. $1 to $5: boxes by color and type. Over $5: binders by color.
import { pips } from './lands'
import { Info } from './scryfall'
import { bySet, setLabel } from './screens/sets'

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

export interface Section<T> {
  tier: Tier
  title: string
  count: number
  total: number
  groups: { heading: string; lines: T[] }[]
}

export function shopLayout<T extends { name: string; qty: number; price: number | null; set?: string; cn?: string }>(
  lines: T[], infoOf: (l: T) => Info | undefined,
): Section<T>[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name)
  return TIERS.flatMap(tier => {
    const mine = lines.filter(l => tierOf(l.price) === tier)
    if (!mine.length) return []
    const groups = new Map<string, T[]>()
    for (const l of mine) {
      const heading = tier === 'cheap' || tier === 'none' ? setLabel(l, infoOf(l)) : boxOf(infoOf(l), tier)
      groups.set(heading, [...(groups.get(heading) ?? []), l])
    }
    const ordered = [...groups].sort(([a], [b]) => (tier === 'cheap' || tier === 'none' ? a.localeCompare(b) : boxRank(a) - boxRank(b) || a.localeCompare(b)))
    return [{
      tier, title: TIER_TITLES[tier], count: mine.reduce((n, l) => n + l.qty, 0),
      total: mine.reduce((n, l) => n + (l.price ?? 0) * l.qty, 0),
      groups: ordered.map(([heading, ls]) => ({ heading, lines: ls.sort(tier === 'cheap' || tier === 'none' ? bySet(infoOf) : byName) })),
    }]
  })
}
