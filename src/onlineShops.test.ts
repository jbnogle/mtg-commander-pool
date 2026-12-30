import { describe, expect, it } from 'vitest'
import { OnlineShop, Want, checkShop, parseSuggest, rankShops, searchShop, shopDomain, summary, titleHasCard, tokenMatch } from './onlineShops'

const suggest = (products: object[]) => ({ resources: { results: { products } } })
const product = (title: string, price: string, extra: object = {}) => ({ title, url: '/products/x', price, available: true, ...extra })
const card = (name: string): Want => ({ label: name, name })
const reply = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))

describe('online shops', () => {
  it('cleans up shop addresses', () => {
    expect(shopDomain('https://www.Foo.com/collections/mtg?x=1')).toBe('www.foo.com')
    expect(shopDomain('foo.myshopify.com')).toBe('foo.myshopify.com')
    expect(shopDomain('not a site')).toBe('')
  })
  it('matches the card name as whole words and skips accessories', () => {
    expect(titleHasCard('Sol Ring - Commander Masters (NM)', 'Sol Ring')).toBe(true)
    expect(titleHasCard('Wrath of God Playmat', 'Wrath of God')).toBe(false)
    expect(titleHasCard('Sol Ringleader', 'Sol Ring')).toBe(false)
    expect(titleHasCard('Fynn, the Fangbearer', 'Fynn, the Fangbearer')).toBe(true)
    expect(titleHasCard('Delver of Secrets', 'Delver of Secrets // Insectile Aberration')).toBe(true)
  })
  it('reads prices, stock and sale prices from a suggest answer', () => {
    const l = parseSuggest(suggest([
      product('Sol Ring', '1.50', { variants: [{ title: 'Near Mint', price: '1.50', available: true, compare_at_price: '2.00' }] }),
      product('Sol Ring Playmat', '20.00'),
      product('Arcane Signet', '0.50'),
    ]), card('Sol Ring'), 'shop.com')
    expect(l).toHaveLength(1)
    expect(l[0]).toMatchObject({ price: 1.5, was: 2, available: true, variant: 'Near Mint', url: 'https://shop.com/products/x' })
  })
  it('falls back to the storefront API when the search address is refused', async () => {
    const calls: string[] = []
    const f = ((url: string) => {
      calls.push(url)
      if (url.includes('suggest')) return Promise.reject(new TypeError('Failed to fetch'))
      return reply({ data: { search: { nodes: [{ title: 'Sol Ring', handle: 'sol-ring', availableForSale: true, priceRange: { minVariantPrice: { amount: '1.25' } }, compareAtPriceRange: { minVariantPrice: { amount: '0.0' } } }] } } })
    }) as unknown as typeof fetch
    const l = await searchShop('shop.com', card('Sol Ring'), f)
    expect(l[0]).toMatchObject({ price: 1.25, was: null, url: 'https://shop.com/products/sol-ring' })
    expect(calls).toHaveLength(2)
  })
  it('reports a shop that blocks the app, and ranks shops by cards in stock', async () => {
    const shops: OnlineShop[] = [{ domain: 'a.com', name: 'A' }, { domain: 'b.com', name: 'B' }, { domain: 'c.com', name: 'C' }]
    const f = ((url: string) => {
      if (url.includes('c.com')) return Promise.reject(new TypeError('Failed to fetch'))
      const q = decodeURIComponent(new URL(url).searchParams.get('q') ?? '')
      if (url.includes('a.com')) return reply(suggest(q === 'Sol Ring' ? [product('Sol Ring', '2.00')] : []))
      return reply(suggest([product(q, '1.00'), ]))
    }) as unknown as typeof fetch
    const cards = [card('Sol Ring'), card('Arcane Signet')]
    const results = await Promise.all(shops.map(s => checkShop(s, cards, f)))
    expect(results[2].failed).toMatch(/blocked/)
    expect(rankShops(results).map(r => r.shop.name)).toEqual(['B', 'A', 'C'])
    expect(summary(results[1])).toEqual({ cards: 2, total: 2, sale: 0 })
  })
  it('matches tokens by name and size, and rules out a different size', () => {
    expect(tokenMatch('Spider Token 1/2 (Commander)', 'Spider', '1/2')).toBe('match')
    expect(tokenMatch('Spider Token (Commander: Bloomburrow)', 'Spider', '1/2')).toBe('unknown')
    expect(tokenMatch('Spider Token 2/1 Menace', 'Spider', '1/2')).toBeNull()
    expect(tokenMatch('Spider', 'Spider', '1/2')).toBeNull()
    expect(tokenMatch('Spider Token Playmat', 'Spider', '1/2')).toBeNull()
  })
  it('searches tokens with "token" and lists exact-size matches first', async () => {
    const urls: string[] = []
    const f = ((url: string) => {
      urls.push(url)
      return reply(suggest([product('Spider Token (Set)', '0.10'), product('Spider Token 1/2 (Set)', '0.30'), product('Spider Token 2/1', '0.05')]))
    }) as unknown as typeof fetch
    const r = await checkShop({ domain: 'a.com', name: 'A' }, [{ label: 'Spider 1/2 token', name: 'Spider', token: { stats: '1/2' } }], f)
    expect(decodeURIComponent(urls[0])).toContain('q=Spider token')
    expect(r.hits[0].listings.map(l => [l.size, l.price])).toEqual([['match', 0.3], ['unknown', 0.1]])
  })
})
