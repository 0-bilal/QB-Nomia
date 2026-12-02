import { useMemo } from 'react'
import { useData } from '../../state/DataContext'
import { allRoutes, calibrationState, HOME_PLACE_ID, perKmCost, routeKey, tripAccuracy, tripRates, type RouteStats, type TripAccuracy } from '../../lib/trips'

export const VEHICLE = 'var(--color-vehicle)'
export const FUEL = 'var(--color-fuel)'
/** لون مكان العمل والاتجاه الراجع (عودة). */
export const WORK = 'var(--color-commitment)'

export const ACCURACY_META: Record<TripAccuracy, { label: string; color: string }> = {
  low: { label: 'تقريبي', color: 'var(--color-subscription)' },
  mid: { label: 'جيد', color: 'var(--color-vehicle)' },
  high: { label: 'دقيق', color: 'var(--color-income)' },
}

export const soft = (c: string, pct = 16) => `color-mix(in srgb, ${c} ${pct}%, transparent)`
export const n1 = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 })
export const n2 = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const n0 = (n: number) => Math.round(n).toLocaleString('en-US')
/** «يوم واحد» / «يومين» / «5 أيام» / «12 يوم». */
export const dayCount = (n: number) => (n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : n >= 3 && n <= 10 ? `${n} أيام` : `${n} يوم`)
/** «مرة» / «مرتين» / «3 مرات» / «12 مرة». */
export const timesCount = (n: number) => (n === 1 ? 'مرة' : n === 2 ? 'مرتين' : n >= 3 && n <= 10 ? `${n} مرات` : `${n} مرة`)
/** «جزء» / «جزأين» / «3 أجزاء». */
export const legsCount = (n: number) => (n === 1 ? 'جزء' : n === 2 ? 'جزأين' : n >= 3 && n <= 10 ? `${n} أجزاء` : `${n} جزء`)

export interface WorkPlaceStats {
  placeId: string
  route: RouteStats | null
  /** ذهاب وعودة باليوم بالكيلو. */
  dailyKm: number | null
  dailyCost: number | null
  monthCost: number | null
  workDays: number
  accuracy: TripAccuracy
}

/** كل ما تحتاجه شاشات المشاوير من البيانات، محسوبًا مرة وحدة. */
export function useTripData() {
  const data = useData()
  const { tripJourneys, tripPlaces, fuelLogs, oilChanges, vehicleOilIntervalKm, tripSettings } = data
  return useMemo(() => {
    const rates = tripRates(fuelLogs, oilChanges, vehicleOilIntervalKm, tripSettings.calibrationAfterKm)
    const calibration = calibrationState(fuelLogs, tripSettings.calibrationAfterKm)
    const routes = allRoutes(tripJourneys, tripPlaces)
    const byKey = new Map(routes.map((r) => [r.key, r]))
    const workPerKm = perKmCost(rates, true)
    const oncePerKm = perKmCost(rates, false)
    const perKmFor = (r: { isWork: boolean } | null | undefined) => (r?.isWork ? workPerKm : oncePerKm)
    const place = (id: string | null | undefined) => tripPlaces.find((p) => p.id === id)
    const placeName = (id: string) => place(id)?.name ?? 'مكان'
    const mapPlaces = tripPlaces.filter((p) => !p.archived)

    const workPlaces: WorkPlaceStats[] = mapPlaces
      .filter((p) => p.isWork && p.id !== HOME_PLACE_ID)
      .map((p) => {
        const route = byKey.get(routeKey(HOME_PLACE_ID, p.id)) ?? null
        const dailyKm = route ? route.both : null
        const dailyCost = dailyKm !== null && workPerKm ? dailyKm * workPerKm.total : null
        const workDays = p.workDays ?? 5
        return {
          placeId: p.id,
          route,
          dailyKm,
          dailyCost,
          monthCost: dailyCost !== null ? (dailyCost * workDays * 52) / 12 : null,
          workDays,
          accuracy: tripAccuracy(route?.journeys ?? 0, calibration.status === 'done'),
        }
      })

    return {
      ...data,
      rates,
      calibration,
      routes,
      routeOf: (a: string, b: string) => byKey.get(routeKey(a, b)) ?? null,
      workPlaces,
      workPerKm,
      oncePerKm,
      perKmFor,
      place,
      placeName,
      /** الأماكن الظاهرة على الخريطة (بدون المحذوفة اللي لها مشاوير بالسجل). */
      mapPlaces,
      isWorkRoute: (a: string, b: string) => (a === HOME_PLACE_ID && !!place(b)?.isWork) || (b === HOME_PLACE_ID && !!place(a)?.isWork),
    }
  }, [data, tripJourneys, tripPlaces, fuelLogs, oilChanges, vehicleOilIntervalKm, tripSettings])
}
