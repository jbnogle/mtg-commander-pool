// Every paper printing of the cards on a shopping list, and which sets to look through first.
import { key } from './model'
import { searchPrintings } from './scryfall'

export interface Print {
  set: string
  setName: string
  cn: string
  price: number | null
  released: string
  special: boolean // promos, Secret Lair and the like, which shops rarely file by set
  image: string
  url: string
}
export type Prints = Record<string, { at: number; list: Print[] }>

const CACHE = 'mtg-prints-v1'
const DAY = 24 * 60 * 60 * 1000

export function loadPrints(): Prints {
  try {
    return JSON.parse(localStorage.getItem(CACHE) ?? '{}')
  } catch {
    return {}
  }
}

/** Saved printings, topped up from Scryfall for anything missing or older than a day. */
export async function fetchPrints(names: string[]): Promise<Prints> {
  const cache = loadPrints()
  const stale = names.filter(n => !cache[key(n)] || Date.now() - cache[key(n)].at > DAY)
  for (let i = 0; i < stale.length; i += 12) {
    const batch = stale.slice(i, i + 12)
    const found = await searchPrintings(batch)
    for (const n of batch) {
      cache[key(n)] = { at: Date.now(), list: found.filter(f => key(f.name) === key(n)).map(f => f.print) }
    }
  }
  try {
    localStorage.setItem(CACHE, JSON.stringify(cache))
  } catch {
    // Saved printings are optional.
  }
  return cache
}

export interface SetGroup {
  set: string
  setName: string
  cards: SetCard[]
}
export interface SetCard {
  name: string
  print: Print
  alsoIn: string[]
  home?: string // set when this is a repeat of a card counted under an earlier or later set
}

/**
 * Repeatedly take the set holding the most cards not yet covered (greedy set cover).
 * Ties go to the cheaper set, then the newer one.
 */
export function bestSets(names: string[], prints: Prints, includeSpecial: boolean) {
  // Per card: the cheapest printing in each set.
  const options = new Map<string, Map<string, Print>>()
  for (const name of names) {
    let list = prints[key(name)]?.list ?? []
    if (!includeSpecial && list.some(p => !p.special)) list = list.filter(p => !p.special)
    const sets = new Map<string, Print>()
    for (const p of list) {
      const old = sets.get(p.set)
      if (!old || (p.price ?? Infinity) < (old.price ?? Infinity)) sets.set(p.set, p)
    }
    options.set(name, sets)
  }

  const entry = (name: string, set: string): SetCard => ({
    name,
    print: options.get(name)!.get(set)!,
    alsoIn: [...options.get(name)!.keys()].filter(s => s !== set),
  })

  const left = new Set(names.filter(n => options.get(n)!.size))
  const groups: SetGroup[] = []
  while (left.size) {
    const tally = new Map<string, { names: string[]; cost: number; print: Print }>()
    for (const name of left) {
      for (const [set, print] of options.get(name)!) {
        const t = tally.get(set) ?? { names: [], cost: 0, print }
        t.names.push(name)
        t.cost += print.price ?? 1000
        tally.set(set, t)
      }
    }
    const [set, best] = [...tally].sort(([, a], [, b]) =>
      b.names.length - a.names.length || a.cost - b.cost || b.print.released.localeCompare(a.print.released))[0]
    groups.push({
      set,
      setName: best.print.setName,
      cards: best.names
        .map(name => entry(name, set)),
    })
    best.names.forEach(n => left.delete(n))
  }
  // Repeat each card under the other sets on the route, so it can be picked up from any of them.
  const homes = groups.flatMap(g => g.cards.map(c => ({ name: c.name, home: g.set })))
  for (const g of groups) {
    for (const { name, home } of homes) {
      if (home !== g.set && options.get(name)!.has(g.set)) g.cards.push({ ...entry(name, g.set), home })
    }
    g.cards.sort((a, b) => a.print.cn.localeCompare(b.print.cn, undefined, { numeric: true }))
  }
  // Fullest set first, counting repeats. Sets that tie keep their route order.
  groups.sort((a, b) => b.cards.length - a.cards.length)
  return { groups, missing: names.filter(n => !options.get(n)!.size) }
}
