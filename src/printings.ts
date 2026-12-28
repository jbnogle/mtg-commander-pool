// Every paper printing of the cards on a shopping list, and which sets to look through first.
import { key } from './model'
import { Info, searchPrintings } from './scryfall'

export interface Print {
  set: string
  setName: string
  cn: string
  price: number | null
  released: string
  special: boolean // promos, Secret Lair and the like, which shops rarely file by set
  image: string
  url: string
  rarity?: string
}
/** The card's data as printed in another set. Oracle text, type and colors are the same in every printing. */
export const asPrinting = (base: Info, p: Print): Info =>
  ({ ...base, set: p.set, setName: p.setName, cn: p.cn, image: p.image, price: p.price, url: p.url, rarity: p.rarity ?? base.rarity, at: Date.now() })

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
  alsoIn: string[] // other sets it was printed in; empty means unique to this one
}

/**
 * Pick enough sets to cover every card (greedy set cover, cheaper then newer on ties),
 * then list under each one every card it holds. No set is a card's "main" one.
 * Including special printings only ever adds sets: the regular ones are picked without them.
 */
export function bestSets(names: string[], prints: Prints, includeSpecial: boolean) {
  // Per card: the cheapest printing in each set.
  const cheapestBySet = (list: Print[]) => {
    const sets = new Map<string, Print>()
    for (const p of list) {
      const old = sets.get(p.set)
      if (!old || (p.price ?? Infinity) < (old.price ?? Infinity)) sets.set(p.set, p)
    }
    return sets
  }
  const regular = new Map<string, Map<string, Print>>()
  const options = new Map<string, Map<string, Print>>()
  for (const name of names) {
    const all = prints[key(name)]?.list ?? []
    // A card that only has special printings keeps them either way.
    const plain = all.some(p => !p.special) ? all.filter(p => !p.special) : all
    regular.set(name, cheapestBySet(plain))
    options.set(name, cheapestBySet(includeSpecial ? all : plain))
  }

  const entry = (name: string, set: string): SetCard => ({
    name,
    print: options.get(name)!.get(set)!,
    alsoIn: [...options.get(name)!.keys()].filter(s => s !== set),
  })

  const left = new Set(names.filter(n => regular.get(n)!.size))
  const groups: SetGroup[] = []
  while (left.size) {
    const tally = new Map<string, { names: string[]; cost: number; print: Print }>()
    for (const name of left) {
      for (const [set, print] of regular.get(name)!) {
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
      cards: [],
    })
    best.names.forEach(n => left.delete(n))
  }
  if (includeSpecial) {
    const picked = new Set(groups.map(g => g.set))
    for (const name of names) {
      for (const [set, print] of options.get(name)!) {
        if (print.special && !picked.has(set)) {
          picked.add(set)
          groups.push({ set, setName: print.setName, cards: [] })
        }
      }
    }
  }
  for (const g of groups) {
    g.cards = names
      .filter(n => options.get(n)!.has(g.set))
      .map(n => entry(n, g.set))
      .sort((a, b) => a.print.cn.localeCompare(b.print.cn, undefined, { numeric: true }))
  }
  // Fullest set first. Sets that tie keep the order they were picked in.
  groups.sort((a, b) => b.cards.length - a.cards.length)
  return { groups, missing: names.filter(n => !options.get(n)!.size) }
}
