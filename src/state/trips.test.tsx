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
})
