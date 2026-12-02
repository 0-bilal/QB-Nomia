import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../lib/sheetsSync', async (importOriginal) => {
  const real = await importOriginal<typeof import('../lib/sheetsSync')>()
  return { ...real, pushToSheets: vi.fn().mockResolvedValue(undefined), pullFromSheets: vi.fn() }
})

import { DataProvider, useData } from './DataContext'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement | null = null
const probe: { data?: ReturnType<typeof useData> } = {}

function Probe() {
  const value = useData()
  useLayoutEffect(() => {
    probe.data = value
  })
  return null
}

/** يفتح التطبيق (أو يعيد فتحه بعد إغلاقه) — كل الحالة تُقرأ من التخزين من جديد. */
function open() {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(<DataProvider><Probe /></DataProvider>))
}

function close() {
  act(() => root?.unmount())
  container?.remove()
  root = null
  probe.data = undefined
}

beforeEach(() => {
  localStorage.clear()
  open()
})
afterEach(close)

type Data = ReturnType<typeof useData>

describe('trips in DataContext', () => {
  it('a started journey survives closing and reopening the app', () => {
    act(() => probe.data!.startJourney({ mode: 'stops', placeId: 'home', odometerKm: 45248 }))
    act(() => void probe.data!.arriveAt('work', 45265))
    close()
    open()
    expect(probe.data!.activeJourney).toMatchObject({ mode: 'stops', stops: [{ placeId: 'home', km: 45248 }, { placeId: 'work', km: 45265 }] })
    expect(probe.data!.vehicleOdometerKm).toBe(45265)
  })

  it('finishing saves the journey; a quick one finishes on return', () => {
    act(() => probe.data!.startJourney({ mode: 'stops', placeId: 'home', odometerKm: 100 }))
    act(() => void probe.data!.arriveAt('work', 117))
    act(() => void probe.data!.arriveAt('home', 135))
    let j: ReturnType<Data['finishActiveJourney']> = null
    act(() => {
      j = probe.data!.finishActiveJourney()
    })
    expect(j).toMatchObject({ mode: 'stops', stops: [{ placeId: 'home' }, { placeId: 'work' }, { placeId: 'home' }] })
    expect(probe.data!.activeJourney).toBeNull()

    act(() => probe.data!.startJourney({ mode: 'quick', placeId: 'home', viaPlaceId: 'work', odometerKm: 200 }))
    let q: ReturnType<Data['arriveAt']> = null
    act(() => {
      q = probe.data!.arriveAt('home', 236)
    })
    expect(q).toMatchObject({ mode: 'quick', viaPlaceId: 'work' })
    close()
    open()
    expect(probe.data!.tripJourneys).toHaveLength(2)
    expect(probe.data!.tripSettings.defaultMode).toBe('quick')
  })

  it('editing a stop moves its legs to the right route (picked the wrong place)', () => {
    let office = ''
    act(() => {
      office = probe.data!.addTripPlace({ name: 'المكتب', icon: 'work', x: 1, y: 1, isWork: true, workDays: 2 })
    })
    act(() => probe.data!.startJourney({ mode: 'stops', placeId: 'home', odometerKm: 100 }))
    act(() => void probe.data!.arriveAt('work', 112))
    act(() => void probe.data!.arriveAt('home', 125))
    let j: ReturnType<Data['finishActiveJourney']> = null
    act(() => {
      j = probe.data!.finishActiveJourney()
    })
    const stops = j!.stops.map((st, i) => (i === 1 ? { ...st, placeId: office } : st))
    act(() => probe.data!.updateJourney(j!.id, { stops }))
    expect(probe.data!.tripJourneys[0].stops.map((st) => st.placeId)).toEqual(['home', office, 'home'])
    expect(probe.data!.tripPlaces.find((p) => p.id === office)).toMatchObject({ isWork: true, workDays: 2 })
  })

  it('excluding a leg, deleting and restoring a journey', () => {
    act(() => probe.data!.startJourney({ mode: 'stops', placeId: 'home', odometerKm: 0 }))
    act(() => void probe.data!.arriveAt('work', 17))
    let j: ReturnType<Data['finishActiveJourney']> = null
    act(() => {
      j = probe.data!.finishActiveJourney()
    })
    act(() => probe.data!.setLegExcluded(j!.id, 0, true))
    expect(probe.data!.tripJourneys[0].excludedLegs).toEqual([0])
    act(() => probe.data!.setLegExcluded(j!.id, 0, false))
    expect(probe.data!.tripJourneys[0].excludedLegs).toBeUndefined()
    let removed: ReturnType<Data['deleteJourney']> = null
    act(() => {
      removed = probe.data!.deleteJourney(j!.id)
    })
    expect(probe.data!.tripJourneys).toHaveLength(0)
    act(() => probe.data!.restoreJourney(removed!))
    expect(probe.data!.tripJourneys).toHaveLength(1)
  })

  it('data from before 6.0.0 on this device is converted once', () => {
    close()
    localStorage.clear()
    localStorage.setItem('qbnomia.trips.logs', JSON.stringify([{ id: 'd', date: '2026-11-24', kind: 'work', mode: 'detailed', fromPlaceId: 'home', toPlaceId: 'work', startKm: 0, endKm: 35, goKm: 17, backKm: 18 }]))
    localStorage.setItem('qbnomia.trips.settings', JSON.stringify({ workDaysPerWeek: 6, defaultMode: 'detailed' }))
    localStorage.setItem('qbnomia.trips.active', JSON.stringify({ kind: 'work', mode: 'quick', fromPlaceId: 'home', toPlaceId: 'work', startedAt: 's', readings: [50] }))
    open()
    expect(probe.data!.tripJourneys[0].stops.map((st) => st.placeId)).toEqual(['home', 'work', 'home'])
    expect(probe.data!.tripPlaces.find((p) => p.id === 'work')).toMatchObject({ isWork: true, workDays: 6 })
    expect(probe.data!.tripSettings.defaultMode).toBe('stops')
    expect(probe.data!.activeJourney).toMatchObject({ mode: 'quick', viaPlaceId: 'work' })
  })

  it('an old backup with tripLogs is converted on import', () => {
    const snap = probe.data!.exportSnapshot()
    expect(snap.tripJourneys).toEqual([])
    act(() => probe.data!.importSnapshot({ ...snap, tripJourneys: undefined, tripLogs: [{ id: 'o', date: '2026-11-27', kind: 'once', fromPlaceId: 'home', toPlaceId: 'work', startKm: 0, endKm: 9 }] }))
    expect(probe.data!.tripJourneys).toMatchObject([{ id: 'o', mode: 'stops' }])
  })

  it('home and work always exist, and places go into the backup', () => {
    expect(probe.data!.tripPlaces.map((p) => p.id)).toEqual(['home', 'work'])
    let id = ''
    act(() => {
      id = probe.data!.addTripPlace({ name: 'النادي', icon: 'gym', x: 136, y: 52 })
    })
    const snap = probe.data!.exportSnapshot()
    expect(snap.tripPlaces?.some((p) => p.id === id)).toBe(true)
    act(() => probe.data!.importSnapshot({ ...snap, tripPlaces: [] }))
    expect(probe.data!.tripPlaces.map((p) => p.id)).toEqual(['home', 'work'])
  })

  it('deleting a place: unused is removed, used is archived, and both undo', () => {
    let gym = ''
    let mall = ''
    act(() => {
      gym = probe.data!.addTripPlace({ name: 'النادي', icon: 'gym', x: 136, y: 52 })
    })
    act(() => {
      mall = probe.data!.addTripPlace({ name: 'السوق', icon: 'cart', x: 182, y: 150 })
    })
    act(() => probe.data!.startJourney({ mode: 'stops', placeId: 'home', odometerKm: 100 }))
    act(() => void probe.data!.arriveAt(mall, 111))
    act(() => void probe.data!.finishActiveJourney())
    let r1: ReturnType<Data['deleteTripPlace']> = null
    let r2: ReturnType<Data['deleteTripPlace']> = null
    act(() => {
      r1 = probe.data!.deleteTripPlace(gym)
    })
    act(() => {
      r2 = probe.data!.deleteTripPlace(mall)
    })
    expect(r1).toMatchObject({ archived: false })
    expect(r2).toMatchObject({ archived: true })
    act(() => probe.data!.restoreTripPlace(r1!))
    act(() => probe.data!.restoreTripPlace(r2!))
    expect(probe.data!.tripPlaces.find((p) => p.id === gym)).toBeTruthy()
    expect(probe.data!.tripPlaces.find((p) => p.id === mall)!.archived).toBeUndefined()
  })

  it('home and work cannot be deleted; home cannot become a work place', () => {
    let r: ReturnType<Data['deleteTripPlace']> = null
    act(() => {
      r = probe.data!.deleteTripPlace('home')
    })
    expect(r).toBeNull()
    act(() => probe.data!.updateTripPlace('home', { name: 'بيتي', x: 70.33, isWork: true }))
    expect(probe.data!.tripPlaces.find((p) => p.id === 'home')).toMatchObject({ name: 'بيتي', x: 70.3 })
    expect(probe.data!.tripPlaces.find((p) => p.id === 'home')!.isWork).toBeUndefined()
  })
})
