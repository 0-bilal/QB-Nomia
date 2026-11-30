import { describe, expect, it } from 'vitest'
import {
  calibrationStartKm,
  calibrationState,
  distanceStat,
  ensureDefaultPlaces,
  finishTrip,
  isOutlierDay,
  monthlyFromDaily,
  perKmCost,
  routeDistance,
  tripAccuracy,
  tripKindFor,
  tripRates,
  tripSteps,
  workTripStats,
} from './trips'
import type { ActiveTrip, FuelLog, OilChangeLog, TripLog } from '../types'

const fuel = (id: string, odometerKm: number, liters: number, isFullTank: boolean, cost?: number, date = '2026-11-01'): FuelLog => ({ id, date, odometerKm, liters, isFullTank, cost })
const oil = (id: string, odometerKm: number, cost?: number): OilChangeLog => ({ id, date: '2026-11-01', odometerKm, cost })
const work = (id: string, total: number, extra: Partial<TripLog> = {}): TripLog => ({ id, date: '2026-11-01', kind: 'work', mode: 'quick', fromPlaceId: 'home', toPlaceId: 'work', startKm: 1000, endKm: 1000 + total, ...extra })
const name = (id: string) => ({ home: 'المنزل', work: 'العمل', gym: 'النادي' })[id] ?? id

describe('places & kinds', () => {
  it('always keeps home and work', () => {
    expect(ensureDefaultPlaces([]).map((p) => p.id)).toEqual(['home', 'work'])
    const custom = [{ id: 'home', name: 'بيتي', icon: 'home' as const, x: 1, y: 1 }]
    expect(ensureDefaultPlaces(custom).map((p) => p.name)).toEqual(['العمل', 'بيتي'])
  })

  it('home → work is a work trip, anything else is a one-off', () => {
    expect(tripKindFor('home', 'work')).toBe('work')
    expect(tripKindFor('work', 'home')).toBe('once')
    expect(tripKindFor('home', 'gym')).toBe('once')
  })
})

describe('steps & finishing', () => {
  it('quick work day has two readings, detailed has four, one-off has two', () => {
    expect(tripSteps({ kind: 'work', mode: 'quick', fromPlaceId: 'home', toPlaceId: 'work' }, name).map((s) => s.key)).toEqual(['leaveHome', 'backHome'])
    expect(tripSteps({ kind: 'work', mode: 'detailed', fromPlaceId: 'home', toPlaceId: 'work' }, name).map((s) => s.key)).toEqual(['leaveHome', 'arriveWork', 'leaveWork', 'arriveHome'])
    expect(tripSteps({ kind: 'once', mode: 'quick', fromPlaceId: 'home', toPlaceId: 'gym' }, name).map((s) => s.label)).toEqual(['من المنزل', 'وصول النادي'])
  })

  it('a detailed day splits go and back (car parked at work does not count)', () => {
    const trip: ActiveTrip = { kind: 'work', mode: 'detailed', fromPlaceId: 'home', toPlaceId: 'work', startedAt: '', readings: [45248, 45265, 45265, 45284] }
    const log = finishTrip(trip, 'x', '2026-11-30')
    expect(log).toMatchObject({ startKm: 45248, endKm: 45284, goKm: 17, backKm: 19, mode: 'detailed' })
  })

  it('a quick day has only the total', () => {
    const log = finishTrip({ kind: 'work', mode: 'quick', fromPlaceId: 'home', toPlaceId: 'work', startedAt: '', readings: [100, 136] }, 'x', '2026-11-30')
    expect(log.goKm).toBeUndefined()
    expect(log.endKm - log.startKm).toBe(36)
  })
})

describe('distance statistics', () => {
  it('the error shrinks as days are added (integer odometer rounding)', () => {
    const one = distanceStat([36])!
    const many = distanceStat([36, 36, 36, 36, 36, 36, 36, 36, 36, 36])!
    expect(one.err).toBeCloseTo(Math.sqrt(1 / 6))
    expect(many.err).toBeLessThan(one.err / 3)
    expect(distanceStat([])).toBeNull()
  })

  it('excluded days are left out of the work averages', () => {
    const s = workTripStats([work('a', 36), work('b', 35), work('c', 60, { excluded: true }), work('d', 37, { mode: 'detailed', goKm: 18, backKm: 19 })])
    expect(s.days).toBe(3)
    expect(s.daily!.mean).toBeCloseTo(36)
    expect(s.go!.mean).toBe(18)
    expect(s.back!.mean).toBe(19)
  })

  it('home ↔ work distance uses go legs, or half the quick day', () => {
    expect(routeDistance([work('a', 36)], 'home', 'work')!.mean).toBe(18)
    expect(routeDistance([work('a', 36, { goKm: 17, backKm: 19 })], 'work', 'home')!.mean).toBe(17)
  })

  it('one-off routes average both directions between the same places', () => {
    const logs: TripLog[] = [
      { id: '1', date: '', kind: 'once', fromPlaceId: 'home', toPlaceId: 'gym', startKm: 0, endKm: 8 },
      { id: '2', date: '', kind: 'once', fromPlaceId: 'gym', toPlaceId: 'home', startKm: 8, endKm: 18 },
    ]
    expect(routeDistance(logs, 'home', 'gym')!.mean).toBe(9)
    expect(routeDistance(logs, 'home', 'work')).toBeNull()
  })

  it('accuracy levels', () => {
    expect(tripAccuracy(2, false)).toBe('low')
    expect(tripAccuracy(5, false)).toBe('mid')
    expect(tripAccuracy(12, false)).toBe('mid')
    expect(tripAccuracy(12, true)).toBe('high')
  })

  it('suggests excluding a clearly longer day only after 3 days', () => {
    const daily = distanceStat([36, 35, 36])
    expect(isOutlierDay(42, daily)).toBe(true)
    expect(isOutlierDay(37, daily)).toBe(false)
    expect(isOutlierDay(60, distanceStat([36, 36]))).toBe(false)
  })

  it('monthly estimate from work days per week', () => {
    expect(monthlyFromDaily(12, 5)).toBeCloseTo(260)
  })
})

describe('calibration', () => {
  it('waits for a full fill, runs until the next, then gives km per liter', () => {
    const before = [fuel('a', 1000, 40, true)]
    const start = calibrationStartKm(before)
    expect(start).toBe(1000)
    expect(calibrationState(before, null).status).toBe('off')
    expect(calibrationState(before, start).status).toBe('waiting')
    const running = [...before, fuel('b', 1100, 10, true, undefined, '2026-11-14')]
    expect(calibrationState(running, start)).toMatchObject({ status: 'running', fromKm: 1100 })
    const done = [...running, fuel('c', 1300, 8, false), fuel('d', 1512, 30, true, undefined, '2026-11-26')]
    expect(calibrationState(done, start)).toMatchObject({ status: 'done', km: 412, liters: 38, fromDate: '2026-11-14', toDate: '2026-11-26' })
  })
})

describe('rates', () => {
  const fills = [fuel('a', 1000, 40, true, 80), fuel('b', 1472, 40, true, 87.2)]

  it('fuel per km = last price / km per liter, oil per km from the last two changes', () => {
    const rates = tripRates(fills, [oil('o1', 0, 150), oil('o2', 5000, 180)], 5000)
    expect(rates.pricePerLiter).toBeCloseTo(2.18)
    expect(rates.generalKmPerLiter).toBeCloseTo(11.8)
    expect(rates.oilSource).toBe('actual')
    expect(rates.oilPerKm).toBeCloseTo(0.036)
    const pk = perKmCost(rates, 'work')!
    expect(pk.fuel).toBeCloseTo(2.18 / 11.8)
    expect(pk.total).toBeCloseTo(2.18 / 11.8 + 0.036)
  })

  it('falls back to the oil interval with one change, and to zero with no cost', () => {
    expect(tripRates(fills, [oil('o', 5000, 200)], 4000).oilPerKm).toBe(0.05)
    expect(tripRates(fills, [oil('o', 5000)], 4000)).toMatchObject({ oilPerKm: 0, oilSource: 'none' })
  })

  it('work trips use the calibrated rate when done', () => {
    const logs = [...fills, fuel('c', 1600, 20, true, 43.6), fuel('d', 1709, 10, true, 21.8)]
    const rates = tripRates(logs, [], 5000, 1500)
    expect(rates.workKmPerLiter).toBeCloseTo(10.9)
    expect(perKmCost(rates, 'work')!.kmPerLiter).toBeCloseTo(10.9)
    expect(perKmCost(rates, 'once')!.kmPerLiter).toBe(rates.generalKmPerLiter)
  })

  it('no cost without a price or a consumption rate', () => {
    expect(perKmCost(tripRates([fuel('a', 1000, 40, true, 80)], [], 5000), 'work')).toBeNull()
    expect(perKmCost(tripRates([fuel('a', 1000, 40, true), fuel('b', 1400, 40, true)], [], 5000), 'work')).toBeNull()
  })
})
