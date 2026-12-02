import { describe, expect, it } from 'vitest'
import {
  allRoutes,
  calibrationStartKm,
  calibrationState,
  distanceStat,
  ensureDefaultPlaces,
  finishJourney,
  invalidStopIndex,
  legsOf,
  migrateLegacyActive,
  migrateLegacyLogs,
  monthlyFromDaily,
  perKmCost,
  routeBetween,
  routePeriod,
  tripAccuracy,
  tripRates,
} from './trips'
import type { FuelLog, LegacyTripLog, OilChangeLog, TripJourney, TripPlace } from '../types'

const fuel = (id: string, odometerKm: number, liters: number, isFullTank: boolean, cost?: number, date = '2026-11-01'): FuelLog => ({ id, date, odometerKm, liters, isFullTank, cost })
const oil = (id: string, odometerKm: number, cost?: number): OilChangeLog => ({ id, date: '2026-11-01', odometerKm, cost })
const places: TripPlace[] = ensureDefaultPlaces([
  { id: 'office', name: 'المكتب', icon: 'work', x: 0, y: 0, isWork: true, workDays: 2 },
  { id: 'mall', name: 'السوق', icon: 'cart', x: 0, y: 0 },
])
const j = (id: string, stops: [string, number][], extra: Partial<TripJourney> = {}): TripJourney => ({ id, date: '2026-11-30', mode: 'stops', stops: stops.map(([placeId, km]) => ({ placeId, km })), ...extra })

describe('places', () => {
  it('always keeps home and work, and old «work» becomes a work place with the old work days', () => {
    expect(ensureDefaultPlaces([]).map((p) => p.id)).toEqual(['home', 'work'])
    const old = ensureDefaultPlaces([{ id: 'work', name: 'الدوام', icon: 'work', x: 1, y: 1 }], 6)
    expect(old.find((p) => p.id === 'work')).toMatchObject({ name: 'الدوام', isWork: true, workDays: 6 })
    expect(ensureDefaultPlaces([{ id: 'work', name: 'x', icon: 'work', x: 1, y: 1, isWork: false }]).find((p) => p.id === 'work')!.isWork).toBe(false)
  })
})

describe('legs & routes', () => {
  it('each pair of stops is a leg on its own route', () => {
    const journey = j('a', [['home', 100], ['work', 117], ['mall', 123], ['home', 134]])
    expect(legsOf(journey).map((l) => [l.from, l.to, l.km])).toEqual([
      ['home', 'work', 17],
      ['work', 'mall', 6],
      ['mall', 'home', 11],
    ])
    const routes = allRoutes([journey], places)
    expect(routes.map((r) => r.key).sort()).toEqual(['home~mall', 'home~work', 'mall~work'])
  })

  it('both directions share one route, with go and back averaged separately', () => {
    const r = routeBetween([j('a', [['home', 0], ['work', 17], ['home', 35]]), j('b', [['work', 100], ['home', 119]])], places, 'work', 'home')!
    expect(r.a).toBe('home')
    expect(r.go!.mean).toBe(17)
    expect(r.back!.mean).toBe(18.5)
    expect(r.both).toBe(35.5)
    expect(r.isWork).toBe(true)
    expect(r.journeys).toBe(2)
  })

  it('home → work and home → office are separate routes', () => {
    const routes = allRoutes([j('a', [['home', 0], ['work', 17]]), j('b', [['home', 0], ['office', 12]])], places)
    expect(routes.find((r) => r.b === 'office')).toMatchObject({ isWork: true, oneWay: 12 })
    expect(routes.find((r) => r.b === 'work')).toMatchObject({ oneWay: 17 })
  })

  it('a quick journey is one round trip on its route', () => {
    const q: TripJourney = { id: 'q', date: '2026-11-30', mode: 'quick', viaPlaceId: 'work', stops: [{ placeId: 'home', km: 0 }, { placeId: 'home', km: 36 }] }
    const r = routeBetween([q], places, 'home', 'work')!
    expect(r.roundTrip!.mean).toBe(36)
    expect(r.oneWay).toBe(18)
    expect(r.both).toBe(36)
    expect(r.trips).toBe(2)
  })

  it('excluded legs stay in the log but leave the averages', () => {
    const r = routeBetween([j('a', [['home', 0], ['work', 17]]), j('b', [['home', 0], ['work', 30]], { excludedLegs: [0] })], places, 'home', 'work')!
    expect(r.go!.mean).toBe(17)
    expect(r.legs).toHaveLength(2)
  })

  it('period totals', () => {
    const r = routeBetween([j('a', [['home', 0], ['work', 17]]), { ...j('b', [['home', 0], ['work', 18]]), date: '2026-10-02' }], places, 'home', 'work')!
    expect(routePeriod(r, '2026-11')).toEqual({ km: 17, trips: 1 })
    expect(routePeriod(r, null)).toEqual({ km: 35, trips: 2 })
  })

  it('finds a reading lower than the one before', () => {
    expect(invalidStopIndex([{ placeId: 'home', km: 10 }, { placeId: 'work', km: 9 }])).toBe(1)
    expect(invalidStopIndex([{ placeId: 'home', km: 10 }, { placeId: 'work', km: 10 }])).toBe(-1)
  })

  it('finishing keeps the stops, and via only for quick', () => {
    const done = finishJourney({ mode: 'stops', viaPlaceId: 'x', startedAt: '', stops: [{ placeId: 'home', km: 1 }, { placeId: 'mall', km: 5 }] }, 'id', '2026-12-01')
    expect(done).toMatchObject({ id: 'id', mode: 'stops', viaPlaceId: undefined, stops: [{ placeId: 'home' }, { placeId: 'mall' }] })
  })
})

describe('migration from before 6.0.0', () => {
  const legacy: LegacyTripLog[] = [
    { id: 'd', date: '2026-11-24', kind: 'work', mode: 'detailed', fromPlaceId: 'home', toPlaceId: 'work', startKm: 45000, endKm: 45035, goKm: 17, backKm: 18 },
    { id: 'm', date: '2026-11-25', kind: 'work', mode: 'detailed', fromPlaceId: 'home', toPlaceId: 'work', startKm: 45040, endKm: 45080, goKm: 17, backKm: 18, excluded: true },
    { id: 'q', date: '2026-11-26', kind: 'work', mode: 'quick', fromPlaceId: 'home', toPlaceId: 'work', startKm: 45080, endKm: 45116 },
    { id: 'o', date: '2026-11-27', kind: 'once', fromPlaceId: 'home', toPlaceId: 'mall', startKm: 45120, endKm: 45131 },
  ]
  const out = migrateLegacyLogs(legacy)

  it('a detailed day splits into go and back (and keeps a move at work as its own leg)', () => {
    expect(out[0].stops.map((s) => [s.placeId, s.km])).toEqual([['home', 45000], ['work', 45017], ['home', 45035]])
    expect(out[1].stops).toHaveLength(4)
    expect(out[1].excludedLegs).toEqual([0, 1, 2])
  })

  it('quick stays a round trip and one-offs become one leg', () => {
    expect(out[2]).toMatchObject({ mode: 'quick', viaPlaceId: 'work' })
    expect(legsOf(out[3])).toMatchObject([{ from: 'home', to: 'mall', km: 11 }])
    const r = routeBetween(out, places, 'home', 'work')!
    expect(r.go!.mean).toBe(17)
    expect(r.roundTrip!.mean).toBe(36)
  })

  it('an active detailed day becomes stops (car not moved at work = no extra stop)', () => {
    const a = migrateLegacyActive({ kind: 'work', mode: 'detailed', fromPlaceId: 'home', toPlaceId: 'work', startedAt: 's', readings: [100, 117, 117] })
    expect(a).toMatchObject({ mode: 'stops', stops: [{ placeId: 'home', km: 100 }, { placeId: 'work', km: 117 }] })
    expect(migrateLegacyActive({ kind: 'work', mode: 'quick', fromPlaceId: 'home', toPlaceId: 'work', startedAt: 's', readings: [100] })).toMatchObject({ mode: 'quick', viaPlaceId: 'work' })
  })
})

describe('stats, calibration & rates', () => {
  it('distance error shrinks with more trips', () => {
    expect(distanceStat([36])!.err).toBeCloseTo(Math.sqrt(1 / 6))
    expect(distanceStat(Array(10).fill(36))!.err).toBeLessThan(0.15)
  })

  it('accuracy and monthly estimate', () => {
    expect(tripAccuracy(2, false)).toBe('low')
    expect(tripAccuracy(12, false)).toBe('mid')
    expect(tripAccuracy(12, true)).toBe('high')
    expect(monthlyFromDaily(12, 5)).toBeCloseTo(260)
  })

  it('calibration from full fill to full fill', () => {
    const before = [fuel('a', 1000, 40, true)]
    const start = calibrationStartKm(before)
    expect(calibrationState(before, start).status).toBe('waiting')
    const done = [...before, fuel('b', 1100, 10, true, undefined, '2026-11-14'), fuel('c', 1300, 8, false), fuel('d', 1512, 30, true, undefined, '2026-11-26')]
    expect(calibrationState(done, start)).toMatchObject({ status: 'done', km: 412, liters: 38 })
  })

  it('cost per km from last price, consumption and oil', () => {
    const rates = tripRates([fuel('a', 1000, 40, true, 80), fuel('b', 1472, 40, true, 87.2)], [oil('o1', 0, 150), oil('o2', 5000, 180)], 5000)
    const pk = perKmCost(rates, true)!
    expect(pk.fuel).toBeCloseTo(2.18 / 11.8)
    expect(pk.oil).toBeCloseTo(0.036)
    expect(perKmCost(tripRates([fuel('a', 1000, 40, true, 80)], [], 5000), true)).toBeNull()
  })
})
