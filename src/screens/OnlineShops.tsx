import { useState } from 'react'
import { Ctx } from '../App'
import { DEFAULT_SHOPS } from '../defaultShops'
import { DeckToken } from '../tokens'
import { OnlineShop, ShopResult, Want, checkShop, rankShops, shopDomain, summary } from '../onlineShops'
import { money } from './DeckView'

const niceName = (domain: string) => domain.replace(/^www\./, '').replace(/\.(com|net|org|shop|store|myshopify\.com)$/, '')

/** Look the trip list up at online card shops. Only for the list you're on. */
export function OnlineShops({ ctx, names, tokens = [] }: { ctx: Ctx; names: string[]; tokens?: DeckToken[] }) {
  const { state, update } = ctx
  const shops = state.onlineShops ?? DEFAULT_SHOPS
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [results, setResults] = useState<ShopResult[] | null>(null)
  const [done, setDone] = useState(0)
  const [running, setRunning] = useState(false)
  const wants: Want[] = [
    ...[...new Set(names)].map(name => ({ label: name, name })),
    ...tokens.map(t => ({ label: `${t.info.name}${t.info.stats ? ` ${t.info.stats}` : ''} token`, name: t.info.name, token: { stats: t.info.stats ?? '' } })),
  ]
  const unique = wants.map(w => w.label)

  const add = () => {
    const domain = shopDomain(draft)
    if (!domain) return setError('Enter the shop\'s web address, like cardshop.com.')
    if (shops.some(s => s.domain === domain)) return setError('That shop is already on the list.')
    update({ ...state, onlineShops: [...shops, { domain, name: niceName(domain) }] })
    setDraft(''); setError('')
  }
  const remove = (s: OnlineShop) => {
    update({ ...state, onlineShops: shops.filter(x => x.domain !== s.domain) })
    setResults(r => r && r.filter(x => x.shop.domain !== s.domain))
  }
  const run = async () => {
    setRunning(true); setDone(0); setResults(null)
    const all = await Promise.all(shops.map(s => checkShop(s, wants, fetch, () => setDone(n => n + 1))))
    setResults(rankShops(all))
    setRunning(false)
  }
  const found = new Set(results?.flatMap(r => r.hits.filter(h => h.listings.some(l => l.available)).map(h => h.name)))

  return (
    <details className="online">
      <summary>Shop online ({shops.length} {shops.length === 1 ? 'shop' : 'shops'})</summary>
      <p className="muted">Checks the cards and tokens on this list at online card shops that run on Shopify. Matches are by card name, so check the printing and condition on the shop's page.</p>
      {shops.map(s => (
        <div className="line" key={s.domain}>
          <span>{s.name}<i>{s.domain}</i></span>
          <button aria-label={`Remove ${s.name}`} onClick={() => remove(s)}>Remove</button>
        </div>
      ))}
      <label>Add a shop
        <input value={draft} placeholder="cardshop.com" inputMode="url" autoCapitalize="none"
          onChange={e => { setDraft(e.target.value); setError('') }} onKeyDown={e => e.key === 'Enter' && add()} />
      </label>
      <div className="chips">
        <button onClick={add} disabled={!draft.trim()}>Add shop</button>
        <button className="primary" disabled={running || !shops.length || !unique.length} onClick={() => void run()}>
          Check {unique.length} {unique.length === 1 ? 'item' : 'items'}
        </button>
      </div>
      {error && <p className="warn">{error}</p>}
      {!unique.length && <p className="muted">Nothing on this list to look up.</p>}
      {running && <p className="muted" role="status">Checking… {done} of {unique.length * shops.length} lookups</p>}
      {results && (
        <section>
          {results.map(r => {
            const sum = summary(r)
            return (
              <div className="shopresult" key={r.shop.domain}>
                <h3><a href={`https://${r.shop.domain}`} target="_blank" rel="noreferrer">{r.shop.name}</a>
                  {!r.failed && <small> {sum.cards} of {unique.length} in stock · {money(sum.total)}{sum.sale > 0 && ` · ${sum.sale} on sale`}</small>}</h3>
                {r.failed && <p className="warn">Couldn't search this shop: it {r.failed}. Some shops don't allow other sites to search them.</p>}
                {!r.failed && unique.map(label => {
                  const h = r.hits.find(x => x.name === label)
                  if (!h) return (
                    <div className="line missing" key={label}>
                      <span>{label}<i>Not found at this shop</i></span>
                    </div>
                  )
                  const best = h.listings.find(l => l.available) ?? h.listings[0]
                  return (
                    <div className={`line${best.available ? '' : ' missing'}`} key={h.name}>
                      <span>
                        <a href={best.url} target="_blank" rel="noreferrer">{h.name}</a>
                        <i>{best.title}{best.variant ? ` · ${best.variant}` : ''}</i>
                        {!best.available && <i>Out of stock</i>}
                        {best.size === 'unknown' && <i>Size not in the title, check the listing</i>}
                        {h.listings.length > 1 && <i>+{h.listings.length - 1} more {h.listings.length === 2 ? 'listing' : 'listings'} on the shop</i>}
                      </span>
                      <small>{money(best.price)}{best.was && <> <em className="need">Sale, was {money(best.was)}</em></>}</small>
                    </div>
                  )
                })}
              </div>
            )
          })}
          {unique.some(n => !found.has(n)) && (
            <p className="muted">Not in stock at any of these shops: {unique.filter(n => !found.has(n)).join(', ')}.</p>
          )}
        </section>
      )}
    </details>
  )
}
