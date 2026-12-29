import { State, emptyState, migrate, restoreWishlist } from './model'

const KEY = 'mtg-commander-pool-v1'
export const OLD_BACKUP = `${KEY}-before-redesign`

export function isState(x: unknown): x is State {
  const s = x as State
  return !!s && Array.isArray(s.decks) && typeof s.owned === 'object' &&
    s.decks.every(d => typeof d.id === 'string' && typeof d.name === 'string' && Array.isArray(d.cards))
}

export function load(): State {
  const raw = localStorage.getItem(KEY)
  if (!raw) return emptyState()
  try {
    const s = JSON.parse(raw)
    if (isState(s)) {
      if (s.version === 2) {
        const fixed = restoreWishlist(s)
        if (fixed !== s) save(fixed)
        return fixed
      }
      // Keep the data exactly as it was before converting it.
      if (!localStorage.getItem(OLD_BACKUP)) localStorage.setItem(OLD_BACKUP, raw)
      const next = migrate(s)
      save(next)
      return next
    }
  } catch {
    // fall through
  }
  // Never overwrite data we couldn't read.
  localStorage.setItem(`${KEY}-unreadable-${Date.now()}`, raw)
  return emptyState()
}

export const save = (s: State) => localStorage.setItem(KEY, JSON.stringify(s))
