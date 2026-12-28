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

/** Where a card sits in the shop: one printing of it. */
export interface Place { set: string; setName: string; cn: string; price: number | null }
export type Placed<T> = T & { place?: Place; also?: string[] }

export interface Section<T> {
  tier: Tier
  title: string
  count: number
  total: number
  groups: { heading: string; lines: Placed<T>[] }[]
}

type Line = { name: string; qty: number; price: number | null; set?: string; cn?: string }

/** Printings a shop might stock: promos and the like only when asked for. */
function stocked(prints: Print[], special: boolean) {
  const usable = special || !prints.some(p => !p.special) ? prints : prints.filter(p => !p.special)
  const sets = new Map<string, Print>()
  for (const p of usable) {
    const old = sets.get(p.set)
    if (!old || (p.price ?? Infinity) < (old.price ?? Infinity)) sets.set(p.set, p)
  }
  return [...sets.values()]
}

/**
 * Cards go in the lowest price tier any of their printings reaches. Under $1 a card is shown
 * under a set only if another card on the list is also under $1 there, so a card printed
 * everywhere doesn't fill the list; a card with no shared set sits in its cheapest one.
 */
export function shopLayout<T extends Line>(
  lines: T[], infoOf: (l: T) => Info | undefined, prints: Prints = {}, special = false,
): Section<T>[] {
  const options = new Map(lines.map(l => {
    const list = prints[key(l.name)]?.list
    const found = list?.length ? stocked(list, special) : []
    const priced = found.filter(p => p.price != null)
    return [l, { found, price: priced.length ? Math.min(...priced.map(p => p.price!)) : list?.length ? null : l.price }]
  }))
  const tierFor = (l: T) => tierOf(options.get(l)!.price)

  // How many cheap cards each set has under $1.
  const cheapSets = new Map<T, Print[]>()
  const crowd = new Map<string, number>()
  for (const l of lines.filter(x => tierFor(x) === 'cheap')) {
    const under = options.get(l)!.found.filter(p => p.price != null && p.price < 1)
    cheapSets.set(l, under)
    for (const p of under) crowd.set(p.set, (crowd.get(p.set) ?? 0) + 1)
  }

  const byName = (a: T, b: T) => a.name.localeCompare(b.name)
  return TIERS.flatMap(tier => {
    const mine = lines.filter(l => tierFor(l) === tier)
    if (!mine.length) return []
    const groups = new Map<string, { heading: string; lines: Placed<T>[] }>()
    const put = (heading: string, l: Placed<T>) => {
      const g = groups.get(heading) ?? { heading, lines: [] }
      g.lines.push(l)
      groups.set(heading, g)
    }
    for (const l of mine) {
      if (tier === 'cheap') {
        const under = cheapSets.get(l)!
        const shared = under.filter(p => (crowd.get(p.set) ?? 0) > 1)
        const chosen = shared.length ? shared : [under.sort((a, b) => a.price! - b.price! || b.released.localeCompare(a.released))[0]]
        for (const p of chosen) {
          const heading = `${p.setName} (${p.set.toUpperCase()})`
          put(heading, { ...l, place: { set: p.set, setName: p.setName, cn: p.cn, price: p.price }, also: chosen.filter(x => x !== p).map(x => x.set.toUpperCase()) })
        }
      } else if (tier === 'none') {
        put(setLabel(l, infoOf(l)), l)
      } else {
        put(boxOf(infoOf(l), tier), { ...l, place: undefined, price: options.get(l)!.price })
      }
    }
    const ordered = [...groups.values()].sort((a, b) =>
      tier === 'cheap' || tier === 'none' ? a.heading.localeCompare(b.heading) : boxRank(a.heading) - boxRank(b.heading) || a.heading.localeCompare(b.heading))
    const cn = (l: Placed<T>) => l.place?.cn ?? l.cn ?? ''
    return [{
      tier, title: TIER_TITLES[tier], count: mine.reduce((n, l) => n + l.qty, 0),
      total: mine.reduce((n, l) => n + (options.get(l)!.price ?? 0) * l.qty, 0),
      groups: ordered.map(g => ({
        heading: g.heading,
        lines: g.lines.sort(tier === 'cheap' || tier === 'none' ? (a, b) => cn(a).localeCompare(cn(b), undefined, { numeric: true }) || byName(a, b) : byName),
      })),
    }]
  })
}
