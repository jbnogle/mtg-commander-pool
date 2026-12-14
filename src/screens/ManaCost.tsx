// The printed mana symbols, served by Scryfall. "{2/W}" lives at 2W.svg.
export const symbolUrl = (symbol: string) =>
  `https://svgs.scryfall.io/card-symbols/${symbol.replace(/[{}/]/g, '')}.svg`

export function ManaCost({ cost }: { cost?: string }) {
  if (!cost) return null
  return (
    <span className="mana" role="img" aria-label={`Mana cost ${cost}`}>
      {(cost.match(/\{[^}]+\}|\/\//g) ?? []).map((s, i) =>
        s === '//' ? <span key={i}>//</span> : <img key={i} src={symbolUrl(s)} alt={s} />)}
    </span>
  )
}
