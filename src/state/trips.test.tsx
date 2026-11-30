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

describe('trips in DataContext', () => {
  it('a started trip survives closing and reopening the app', () => {
    act(() => probe.data!.startTrip({ fromPlaceId: 'home', toPlaceId: 'work', mode: 'detailed', odometerKm: 45248 }))
    act(() => void probe.data!.recordTripReading(45265))
    close()
    open()
    expect(probe.data!.activeTrip).toMatchObject({ kind: 'work', mode: 'detailed', readings: [45248, 45265] })
    expect(probe.data!.vehicleOdometerKm).toBe(45265)
  })

  it('the last reading finishes the day, saves it and clears the active trip', () => {
    act(() => probe.data!.startTrip({ fromPlaceId: 'home', toPlaceId: 'work', mode: 'quick', odometerKm: 1000 }))
    let log: ReturnType<ReturnType<typeof useData>['recordTripReading']> = null
    act(() => {
      log = probe.data!.recordTripReading(1036)
    })
    expect(log).toMatchObject({ kind: 'work', startKm: 1000, endKm: 1036 })
    expect(probe.data!.activeTrip).toBeNull()
    close()
    open()
    expect(probe.data!.activeTrip).toBeNull()
    expect(probe.data!.tripLogs).toHaveLength(1)
  })

  it('home and work always exist, and trips go into the backup', () => {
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

  it('deleting a place: unused is removed, used is archived (its trips keep its name), and both undo', () => {
    let gym = ''
    let mall = ''
    act(() => {
      gym = probe.data!.addTripPlace({ name: 'النادي', icon: 'gym', x: 136, y: 52 })
    })
    act(() => {
      mall = probe.data!.addTripPlace({ name: 'السوق', icon: 'cart', x: 182, y: 150 })
    })
    act(() => probe.data!.startTrip({ fromPlaceId: 'home', toPlaceId: mall, mode: 'quick', odometerKm: 100 }))
    act(() => void probe.data!.recordTripReading(111))

    let r1: ReturnType<ReturnType<typeof useData>['deleteTripPlace']> = null
    let r2: ReturnType<ReturnType<typeof useData>['deleteTripPlace']> = null
    act(() => {
      r1 = probe.data!.deleteTripPlace(gym)
    })
    act(() => {
      r2 = probe.data!.deleteTripPlace(mall)
    })
    expect(r1).toMatchObject({ archived: false })
    expect(r2).toMatchObject({ archived: true })
    expect(probe.data!.tripPlaces.find((p) => p.id === gym)).toBeUndefined()
    expect(probe.data!.tripPlaces.find((p) => p.id === mall)).toMatchObject({ name: 'السوق', archived: true })

    act(() => probe.data!.restoreTripPlace(r1!))
    act(() => probe.data!.restoreTripPlace(r2!))
    expect(probe.data!.tripPlaces.find((p) => p.id === gym)).toBeTruthy()
    expect(probe.data!.tripPlaces.find((p) => p.id === mall)!.archived).toBeUndefined()
  })

  it('home and work cannot be deleted, but can be moved and renamed', () => {
    let r: ReturnType<ReturnType<typeof useData>['deleteTripPlace']> = null
    act(() => {
      r = probe.data!.deleteTripPlace('home')
    })
    expect(r).toBeNull()
    act(() => probe.data!.updateTripPlace('home', { name: 'بيتي', x: 70.33, y: 140 }))
    expect(probe.data!.tripPlaces.find((p) => p.id === 'home')).toMatchObject({ name: 'بيتي', x: 70.3, y: 140, icon: 'home' })
    act(() => probe.data!.updateTripPlace('home', { name: '   ' }))
    expect(probe.data!.tripPlaces.find((p) => p.id === 'home')!.name).toBe('بيتي')
  })
})
