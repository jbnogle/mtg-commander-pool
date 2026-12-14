// What each card does, from Scryfall's community "Tagger" tags. Cached on the device.
import { key } from './model'
import { matchNames } from './scryfall'

const STORE = 'mtg-card-tags-v1'
const MONTH = 30 * 24 * 60 * 60 * 1000

// Search term -> the tag recorded for cards that match it.
const TERMS: [string, string][] = [
  ['otag:ramp', 'ramp'], ['otag:boardwipe', 'wipe'], ['otag:sweeper', 'wipe'], ['otag:removal', 'removal'],
  ['otag:counterspell', 'removal'], ['otag:draw', 'draw'], ['otag:tutor', 'tutor'], ['otag:recursion', 'recursion'],
  ['otag:gives-hexproof', 'protection'], ['otag:gives-indestructible', 'protection'],
]

type Saved = Record<string, { tags: string[]; at: number }>
let saved: Saved | undefined

function load(): Saved {
  if (!saved) {
    try {
      saved = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Saved
    } catch {
      saved = {}
    }
  }
  return saved
}

/** Undefined until the card has been looked up. */
export const getTags = (name: string): string[] | undefined => load()[key(name)]?.tags

export const untagged = (names: string[]) =>
  [...new Set(names.map(key))].filter(k => {
    const entry = load()[k]
    return !entry || Date.now() - entry.at > MONTH
  })

/** Short enough groups to fit in one search. */
function batches(names: string[]): string[][] {
  const out: string[][] = [[]]
  let length = 0
  for (const n of names) {
    if (length + n.length > 700 && out[out.length - 1].length) {
      out.push([])
      length = 0
    }
    out[out.length - 1].push(n)
    length += n.length + 8
  }
  return out
}

export async function fetchTags(names: string[]) {
  const unknown = new Set<string>()
  for (const batch of batches(names)) {
    const found = new Map(batch.map(n => [n, new Set<string>()]))
    for (const [term, tag] of TERMS) {
      if (unknown.has(term)) continue
      const hits = await matchNames(term, batch)
      // A term that matches nearly everything was probably ignored.
      if (!hits || (batch.length >= 20 && new Set(hits.filter(h => found.has(h))).size > batch.length * 0.9)) unknown.add(term)
      else for (const h of hits) found.get(h)?.add(tag)
    }
    for (const [n, tags] of found) load()[n] = { tags: [...tags], at: Date.now() }
    try {
      localStorage.setItem(STORE, JSON.stringify(load()))
    } catch {
      // Tags can be fetched again.
    }
  }
}
