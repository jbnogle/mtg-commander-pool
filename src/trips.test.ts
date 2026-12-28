import { describe, expect, it } from 'vitest'
import { State, activeTrip, addToTrip, addTrip, deleteTrip, finishTrip, inActiveTrip, renameTrip, setActiveTrip, toggleTrip } from './model'

const empty: State = { decks: [], owned: {}, basicsOwned: true }

describe('trip lists', () => {
  it('makes a list on first use and toggles cards', () => {
    const a = toggleTrip(empty, 'Sol Ring')
    expect(activeTrip(a)!.name).toBe('Trip')
    expect(inActiveTrip(a, 'sol ring')).toBe(true)
    expect(inActiveTrip(toggleTrip(a, 'Sol Ring'), 'Sol Ring')).toBe(false)
  })
  it('keeps several lists and switches between them', () => {
    let s = addTrip(empty, 'Local shop')
    s = addToTrip(s, activeTrip(s)!.id, ['A', 'B', 'A'])
    const first = activeTrip(s)!.id
    s = addTrip(s, 'Online')
    expect(activeTrip(s)!.names).toEqual([])
    s = setActiveTrip(s, first)
    expect(activeTrip(s)!.names).toEqual(['A', 'B'])
    s = renameTrip(s, first, 'Shop')
    expect(activeTrip(s)!.name).toBe('Shop')
    expect(activeTrip(deleteTrip(s, first))!.name).toBe('Online')
  })
  it('finishing drops cards you no longer need', () => {
    let s = addTrip(empty, 'T')
    s = addToTrip(s, activeTrip(s)!.id, ['A', 'B'])
    expect(activeTrip(finishTrip(s, activeTrip(s)!.id, ['b']))!.names).toEqual(['B'])
  })
})
