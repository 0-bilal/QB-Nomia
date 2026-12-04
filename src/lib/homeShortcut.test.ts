import { beforeEach, describe, expect, it } from 'vitest'
import { getHomeShortcut, getHomeShortcutPosition, resolveHomeShortcut, setHomeShortcut, setHomeShortcutPosition } from './homeShortcut'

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

  it('position defaults to right and keeps a saved choice', () => {
    expect(getHomeShortcutPosition()).toBe('right')
    setHomeShortcutPosition('apart')
    expect(getHomeShortcutPosition()).toBe('apart')
    setHomeShortcutPosition('group')
    expect(getHomeShortcutPosition()).toBe('group')
  })

  it('falls back to right for an unknown saved value', () => {
    localStorage.setItem('qbnomia.home.shortcutPosition', 'top')
    expect(getHomeShortcutPosition()).toBe('right')
  })
})
