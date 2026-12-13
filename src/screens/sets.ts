import { Info } from '../scryfall'

interface Printed { set?: string; cn?: string }

export function setLabel(card: Printed, info?: Info) {
  const code = (info?.set ?? card.set)?.toUpperCase()
  if (!code) return 'Unknown set'
  return info?.setName ? `${info.setName} (${code})` : code
}

export const collectorNumber = (card: Printed, info?: Info) => info?.cn ?? card.cn ?? ''

/** Set name first, then collector number, the order a shop's binder or box is likely in. */
export const bySet = <T extends Printed>(info: (card: T) => Info | undefined) => (a: T, b: T) =>
  setLabel(a, info(a)).localeCompare(setLabel(b, info(b))) ||
  collectorNumber(a, info(a)).localeCompare(collectorNumber(b, info(b)), undefined, { numeric: true })
