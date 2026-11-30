import { useMemo } from 'react'
import { useData } from '../../state/DataContext'
import { calibrationState, perKmCost, tripAccuracy, tripRates, workTripStats, type TripAccuracy } from '../../lib/trips'

export const VEHICLE = 'var(--color-vehicle)'
export const FUEL = 'var(--color-fuel)'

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

/** كل ما تحتاجه شاشات المشاوير من البيانات، محسوبًا مرة وحدة. */
export function useTripData() {
  const data = useData()
  const { tripLogs, tripPlaces, fuelLogs, oilChanges, vehicleOilIntervalKm, tripSettings } = data
  return useMemo(() => {
    const rates = tripRates(fuelLogs, oilChanges, vehicleOilIntervalKm, tripSettings.calibrationAfterKm)
    const work = workTripStats(tripLogs)
    const calibration = calibrationState(fuelLogs, tripSettings.calibrationAfterKm)
    const accuracy = tripAccuracy(work.days, calibration.status === 'done')
    const placeName = (id: string) => tripPlaces.find((p) => p.id === id)?.name ?? 'مكان'
    return {
      ...data,
      rates,
      work,
      calibration,
      accuracy,
      workPerKm: perKmCost(rates, 'work'),
      oncePerKm: perKmCost(rates, 'once'),
      placeName,
      place: (id: string | null | undefined) => tripPlaces.find((p) => p.id === id),
      /** الأماكن الظاهرة على الخريطة (بدون المحذوفة اللي لها مشاوير بالسجل). */
      mapPlaces: tripPlaces.filter((p) => !p.archived),
    }
  }, [data, tripLogs, tripPlaces, fuelLogs, oilChanges, vehicleOilIntervalKm, tripSettings])
}
