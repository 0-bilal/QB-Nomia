import { beforeEach, describe, expect, it } from 'vitest'
import { getHomeShortcut, resolveHomeShortcut, setHomeShortcut } from './homeShortcut'

describe('homeShortcut', () => {
  beforeEach(() => localStorage.clear())

  it('is off by default', () => {
    expect(getHomeShortcut()).toBeNull()
  })

  it('saves and clears the chosen route', () => {
    setHomeShortcut('/calculator')
    expect(getHomeShortcut()).toBe('/calculator')
    setHomeShortcut(null)
    expect(getHomeShortcut()).toBeNull()
  })

  it('resolves only routes that still exist', () => {
    const items = [{ to: '/goals' }, { to: '/reports' }]
    expect(resolveHomeShortcut('/reports', items)).toEqual({ to: '/reports' })
    expect(resolveHomeShortcut('/removed', items)).toBeNull()
    expect(resolveHomeShortcut(null, items)).toBeNull()
  })
})
