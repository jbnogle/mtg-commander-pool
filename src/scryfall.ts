// Card data from Scryfall, cached on the device. Prices change daily, so refresh after 24 hours.
import { key } from './model'

const API = 'https://api.scryfall.com'
const CACHE = 'mtg-card-cache-v1'
const DAY = 24 * 60 * 60 * 1000

export interface Info {
  name: string
  set: string
  setName?: string
  cn: string
  image: string
  typeLine: string
  manaCost?: string
  text?: string
  cmc?: number
  rank?: number
  tokens?: string[] // ids of the tokens and emblems this card makes
  stats?: string // power/toughness
  rarity?: string // common, uncommon, rare, mythic
  colors: string[] // color identity
  price: number | null
  url: string
  at: number
}

export type Cache = Record<string, Info>
export const printKey = (name: string, set?: string, cn?: string) =>
  set && cn ? `${set}/${cn}`.toLowerCase() : key(name)

export function loadCache(): Cache {
  try {
    return JSON.parse(localStorage.getItem(CACHE) ?? '{}')
  } catch {
    return {}
  }
}

export function saveCache(c: Cache) {
  try {
    localStorage.setItem(CACHE, JSON.stringify(c))
  } catch {
    // Cache is optional. Saved decks matter more than saved card data.
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toInfo(card: any): Info {
  const face = card.image_uris ? card : card.card_faces?.[0]
  const price = card.prices?.usd ?? card.prices?.usd_foil ?? card.prices?.usd_etched
  return {
    name: card.name,
    set: card.set,
    setName: card.set_name ?? '',
    cn: card.collector_number,
    image: face?.image_uris?.normal ?? '',
    typeLine: card.type_line ?? '',
    manaCost: card.mana_cost ??
      card.card_faces?.map((x: { mana_cost?: string }) => x.mana_cost).filter(Boolean).join(' // ') ?? '',
    text: card.oracle_text ?? card.card_faces?.map((x: { oracle_text?: string }) => x.oracle_text ?? '').join('\n') ?? '',
    cmc: card.cmc ?? 0,
    rank: card.edhrec_rank,
    rarity: card.rarity,
    stats: card.power != null ? `${card.power}/${card.toughness}` : '',
    tokens: (card.all_parts ?? [])
      .filter((p: { id: string; component: string; type_line?: string }) =>
        p.id !== card.id && (p.component === 'token' || p.type_line?.startsWith('Emblem')))
      .map((p: { id: string }) => p.id),
    colors: card.color_identity ?? card.colors ?? [],
    price: price ? Number(price) : null,
    url: card.scryfall_uri ?? '',
    at: Date.now(),
  }
}

let last = 0
async function request(path: string, init?: RequestInit) {
  // Keep requests spaced out, as Scryfall asks.
  const wait = last + 550 - Date.now()
  last = Math.max(Date.now(), last + 550)
  if (wait > 0) await new Promise(r => setTimeout(r, wait))
  const res = await fetch(API + path, init)
  if (res.status === 404) return { data: [] }
  if (!res.ok) throw new Error(`Scryfall returned ${res.status}`)
  return res.json()
}

export interface Ref { name: string; set?: string; cn?: string }

/** Which of these cards match a search term. Null if Scryfall didn't understand the term. */
export async function matchNames(term: string, names: string[]): Promise<string[] | null> {
  const list = names.map(n => `!"${n}"`).join(' or ')
  let json
  try {
    json = await request(`/cards/search?q=${encodeURIComponent(`${term} (${list})`)}`)
  } catch (e) {
    if (e instanceof Error && /returned 4(00|22)/.test(e.message)) return null
    throw e
  }
  if (json.warnings?.length) return null
  // Double-faced cards may be saved under either the full name or the front.
  return (json.data ?? []).flatMap((c: { name: string }) => [key(c.name), key(c.name.split(' // ')[0])])
}

/** Fetch whatever is missing or older than a day. Returns only the new entries. */
export async function fetchCards(refs: Ref[], cache: Cache, force = false): Promise<Cache> {
  const stale = new Map<string, Ref>()
  for (const r of refs) {
    const k = printKey(r.name, r.set, r.cn)
    if (force || !cache[k] || cache[k].manaCost === undefined || cache[k].rarity === undefined || Date.now() - cache[k].at > DAY) stale.set(k, r)
  }
  const found: Cache = {}
  const run = async (list: [string, Ref][], byName: boolean) => {
    for (let i = 0; i < list.length; i += 75) {
      const batch = list.slice(i, i + 75)
      const identifiers = batch.map(([, r]) =>
        !byName && r.set && r.cn
          ? { set: r.set, collector_number: r.cn }
          : { name: r.name.split(' // ')[0] })
      const json = await request('/cards/collection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifiers }),
      })
      const infos: Info[] = (json.data ?? []).map(toInfo)
      for (const [k, r] of batch) {
        const info = infos.find(x => printKey(x.name, x.set, x.cn) === k) ??
          infos.find(x => key(x.name) === key(r.name))
        if (info) found[k] = info
      }
    }
  }
  await run([...stale], false)
  // Printings Scryfall doesn't recognise fall back to a lookup by name.
  await run([...stale].filter(([k]) => !found[k]), true)
  return found
}

const plain = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’]/g, "'").trim().toLowerCase()

/** The result whose full or front-face name is exactly what was typed. */
export const exactMatch = (text: string, results: Info[]) =>
  results.find(r => plain(r.name) === plain(text) || plain(r.name.split(' // ')[0]) === plain(text))

/** Commander-legal cards whose name matches, within the commander's colors. */
export async function searchCards(text: string, colors: string[] | null): Promise<Info[]> {
  const words = text.replace(/["():]/g, ' ').trim().split(/\s+/).map(w => `name:"${w}"`).join(' ')
  const identity = colors ? ` id<=${colors.join('').toLowerCase() || 'c'}` : ''
  const q = `${words}${identity} legal:commander`
  const json = await request(`/cards/search?order=edhrec&q=${encodeURIComponent(q)}`)
  const all: Info[] = (json.data ?? []).map(toInfo)
  let exact = exactMatch(text, all)
  // Short names like "Opt" can be pushed off the first page, so ask for them directly.
  if (!exact && json.has_more) {
    const only = await request(`/cards/search?q=${encodeURIComponent(`!"${text.replace(/"/g, '')}"${identity} legal:commander`)}`)
    exact = exactMatch(text, (only.data ?? []).map(toInfo))
  }
  return exact ? [exact, ...all.filter(r => r.name !== exact.name)].slice(0, 20) : all.slice(0, 20)
}

export async function searchCommanders(text: string): Promise<Info[]> {
  const words = text.replace(/["():]/g, ' ').trim().split(/\s+/).map(w => `name:"${w}"`).join(' ')
  const json = await request(
    `/cards/search?order=edhrec&q=${encodeURIComponent(`${words} is:commander legal:commander`)}`)
  return (json.data ?? []).slice(0, 20).map(toInfo)
}

/** Popular non-land cards matching a theme, within the commander's colors. */
export async function searchTheme(query: string, colors: string[]): Promise<Info[]> {
  const q = `${query} id<=${colors.join('').toLowerCase() || 'c'} legal:commander -t:land game:paper`
  const json = await request(`/cards/search?order=edhrec&q=${encodeURIComponent(q)}`)
  return (json.data ?? []).map(toInfo)
}

const SPECIAL_TYPES = ['promo', 'memorabilia', 'token', 'box', 'masterpiece']

/** All paper printings of several cards at once, following every page of results. */
export async function searchPrintings(names: string[]) {
  const any = names.map(n => `!"${n.split(' // ')[0].replace(/"/g, '')}"`).join(' or ')
  let path = `/cards/search?unique=prints&q=${encodeURIComponent(`(${any}) game:paper`)}`
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out: any[] = []
  while (path) {
    const json = await request(path)
    out.push(...(json.data ?? []))
    path = json.has_more ? json.next_page.replace(API, '') : ''
  }
  return out.map(card => {
    const info = toInfo(card)
    return {
      name: info.name,
      print: {
        set: info.set, setName: info.setName ?? '', cn: info.cn, price: info.price,
        released: card.released_at ?? '', image: info.image, url: info.url, rarity: info.rarity,
        special: SPECIAL_TYPES.includes(card.set_type) || ['plst', 'sld'].includes(info.set),
      },
    }
  })
}

export async function fetchById(ids: string[]) {
  const found: Cache = {}
  for (let i = 0; i < ids.length; i += 75) {
    const json = await request('/cards/collection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifiers: ids.slice(i, i + 75).map(id => ({ id })) }),
    })
    for (const card of json.data ?? []) found[card.id] = toInfo(card)
  }
  return found
}

/** Every paper printing of tokens and emblems with these names, one entry per face. */
export async function searchTokenPrintings(names: string[]) {
  const any = names.map(n => `!"${n.replace(/"/g, '')}"`).join(' or ')
  let path = `/cards/search?unique=prints&include_extras=true&q=${encodeURIComponent(`(${any}) game:paper`)}`
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out: { face: Info; released: string; setType: string }[] = []
  while (path) {
    const json = await request(path)
    for (const card of json.data ?? []) {
      const whole = toInfo(card)
      for (const f of card.card_faces ?? [card]) {
        // Faces of double-sided tokens carry their own name, type and text.
        const face: Info = {
          ...whole,
          name: f.name ?? whole.name,
          typeLine: f.type_line ?? whole.typeLine,
          text: f.oracle_text ?? whole.text,
          stats: f.power != null ? `${f.power}/${f.toughness}` : '',
          colors: f.colors ?? whole.colors,
          image: f.image_uris?.normal ?? whole.image,
        }
        if (/Token|Emblem/.test(face.typeLine)) {
          out.push({ face, released: card.released_at ?? '', setType: card.set_type ?? '' })
        }
      }
    }
    path = json.has_more ? json.next_page.replace(API, '') : ''
  }
  return out
}

export async function printings(name: string): Promise<Info[]> {
  const q = `!"${name.split(' // ')[0]}" game:paper`
  const json = await request(`/cards/search?unique=prints&order=released&q=${encodeURIComponent(q)}`)
  return (json.data ?? []).map(toInfo)
}
