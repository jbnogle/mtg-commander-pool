/** Checking Shopify storefronts for the cards on a trip list. */

export interface OnlineShop { domain: string; name: string }
export interface Listing {
  title: string; url: string; price: number; was: number | null; available: boolean; variant: string
}
export interface ShopHit { name: string; listings: Listing[] }
export interface ShopResult { shop: OnlineShop; hits: ShopHit[]; failed: string }

/** "https://www.Foo.com/collections/x" -> "www.foo.com". Empty when it isn't a web address. */
export function shopDomain(input: string) {
  const host = input.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').split(/[/?#\s]/)[0]
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : ''
}

const plain = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

// Shops sell more than singles. Titles like these are almost never the card.
const NOT_A_SINGLE = /\b(playmat|sleeves?|deck box|binder|booster|bundle|display|proxy|art series|toploader|dice|poster|lot)\b/

/** Does the product title name this card (its front face), as whole words? */
export function titleHasCard(title: string, card: string) {
  const front = plain(card.split(' // ')[0])
  const t = plain(title)
  if (!front || !` ${t} `.includes(` ${front} `)) return false
  return !NOT_A_SINGLE.test(t.replace(front, ''))
}

interface Suggested {
  title?: string; url?: string; price?: string | number; available?: boolean
  compare_at_price_max?: string | number
  variants?: { title?: string; price?: string | number; available?: boolean; compare_at_price?: string | number | null }[]
}
const num = (v: unknown) => (v == null || v === '' ? NaN : Number(v))

/** Turn a /search/suggest.json answer into listings for one card. */
export function parseSuggest(json: unknown, card: string, domain: string): Listing[] {
  const products = ((json as { resources?: { results?: { products?: Suggested[] } } })?.resources?.results?.products) ?? []
  const out: Listing[] = []
  for (const p of products) {
    if (!p.title || !titleHasCard(p.title, card)) continue
    const v = p.variants?.[0]
    const price = num(v?.price ?? p.price)
    if (!Number.isFinite(price)) continue
    const wasRaw = num(v ? v.compare_at_price : p.compare_at_price_max)
    out.push({
      title: p.title,
      url: p.url ? new URL(p.url, `https://${domain}`).toString() : `https://${domain}`,
      price,
      was: Number.isFinite(wasRaw) && wasRaw > price ? wasRaw : null,
      available: v?.available ?? p.available ?? false,
      variant: v?.title && v.title !== 'Default Title' ? v.title : '',
    })
  }
  return out
}

interface GqlProduct {
  title?: string; onlineStoreUrl?: string | null; handle?: string; availableForSale?: boolean
  priceRange?: { minVariantPrice?: { amount?: string } }
  compareAtPriceRange?: { minVariantPrice?: { amount?: string } }
}
export function parseGraphql(json: unknown, card: string, domain: string): Listing[] {
  const nodes = ((json as { data?: { search?: { nodes?: GqlProduct[] } } })?.data?.search?.nodes) ?? []
  const out: Listing[] = []
  for (const p of nodes) {
    if (!p.title || !titleHasCard(p.title, card)) continue
    const price = num(p.priceRange?.minVariantPrice?.amount)
    if (!Number.isFinite(price)) continue
    const was = num(p.compareAtPriceRange?.minVariantPrice?.amount)
    out.push({
      title: p.title, url: p.onlineStoreUrl ?? `https://${domain}/products/${p.handle ?? ''}`, price,
      was: Number.isFinite(was) && was > price ? was : null, available: !!p.availableForSale, variant: '',
    })
  }
  return out
}

type Fetcher = typeof fetch
const GQL = `query($q:String!){search(query:$q,first:10,types:PRODUCT){nodes{... on Product{title handle onlineStoreUrl availableForSale priceRange{minVariantPrice{amount}} compareAtPriceRange{minVariantPrice{amount}}}}}}`

/** Look one card up at one shop. Throws if the shop won't answer this app. */
export async function searchShop(domain: string, card: string, f: Fetcher = fetch): Promise<Listing[]> {
  const q = card.split(' // ')[0]
  try {
    const url = `https://${domain}/search/suggest.json?q=${encodeURIComponent(q)}&resources[type]=product&resources[limit]=10&resources[options][unavailable_products]=last`
    let r = await f(url)
    if (r.status === 429) {
      await new Promise(done => setTimeout(done, Math.min(5, Number(r.headers.get('Retry-After')) || 2) * 1000))
      r = await f(url)
    }
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return parseSuggest(await r.json(), card, domain)
  } catch (first) {
    // Some shops block the plain search address but allow Shopify's storefront API.
    try {
      const r = await f(`https://${domain}/api/2025-07/graphql.json`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: GQL, variables: { q } }),
      })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const json = await r.json()
      if (json.errors) throw new Error('the shop refused the search')
      return parseGraphql(json, card, domain)
    } catch {
      throw first
    }
  }
}

/** Cheapest listing first, in stock before out of stock. */
export const bestFirst = (a: Listing, b: Listing) => Number(b.available) - Number(a.available) || a.price - b.price

/** Search every card at one shop, a few at a time. A shop that never answers is reported, not retried forever. */
export async function checkShop(
  shop: OnlineShop, cards: string[], f: Fetcher = fetch, progress: () => void = () => undefined,
): Promise<ShopResult> {
  const hits: ShopHit[] = []
  let failed = ''
  let errors = 0
  let next = 0
  const worker = async () => {
    while (next < cards.length && errors < 3) {
      const name = cards[next++]
      try {
        const listings = (await searchShop(shop.domain, name, f)).sort(bestFirst)
        if (listings.length) hits.push({ name, listings })
      } catch (e) {
        errors++
        failed = e instanceof Error && !/Failed to fetch|NetworkError|Load failed/i.test(e.message) ? e.message : "blocked this app's request"
      }
      progress()
    }
  }
  await Promise.all([worker(), worker(), worker()])
  const order = new Map(cards.map((c, i) => [c, i]))
  hits.sort((a, b) => order.get(a.name)! - order.get(b.name)!)
  return { shop, hits, failed: errors >= 3 || (!hits.length && errors > 0) ? failed : '' }
}

/** In-stock cards a shop has, and what the cheapest of each would cost. */
export function summary(r: ShopResult) {
  const stocked = r.hits.map(h => h.listings.find(l => l.available)).filter((l): l is Listing => !!l)
  return { cards: stocked.length, total: stocked.reduce((n, l) => n + l.price, 0), sale: stocked.filter(l => l.was).length }
}

/** Shops with the most of your cards first, then the cheaper total. */
export const rankShops = (results: ShopResult[]) =>
  [...results].sort((a, b) => {
    const x = summary(a), y = summary(b)
    return y.cards - x.cards || y.sale - x.sale || x.total - y.total
  })
