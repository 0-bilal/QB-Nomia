/**
 * تكلفة المشاوير: المسافة من قراءات العداد، والاستهلاك من التعبئات، والزيت من
 * آخر تغيير. مشوار العمل (المنزل ← العمل ← المنزل) يتجمّع ويؤخذ متوسطه، وأي
 * مشوار بين مكانين ثانيين له متوسطه الخاص. المشاوير للتقدير فقط وما تُسجَّل مصروف.
 */
import type { ActiveTrip, FuelLog, OilChangeLog, TripKind, TripLog, TripMode, TripPlace, TripPlaceIcon, TripSettings } from '../types'
import { computeFuelStats } from './fuelConsumption'

export const HOME_PLACE_ID = 'home'
export const WORK_PLACE_ID = 'work'

export const DEFAULT_TRIP_PLACES: TripPlace[] = [
  { id: HOME_PLACE_ID, name: 'المنزل', icon: 'home', x: 64, y: 146 },
  { id: WORK_PLACE_ID, name: 'العمل', icon: 'work', x: 282, y: 56 },
]

export const DEFAULT_TRIP_SETTINGS: TripSettings = { workDaysPerWeek: 5, defaultMode: 'detailed', calibrationAfterKm: null }

export const PLACE_ICONS: TripPlaceIcon[] = ['gym', 'people', 'cart', 'star', 'pin']

/** المنزل والعمل موجودين دائمًا (حتى لو النسخة الاحتياطية أقدم من الميزة). */
export function ensureDefaultPlaces(places: TripPlace[]): TripPlace[] {
  const missing = DEFAULT_TRIP_PLACES.filter((d) => !places.some((p) => p.id === d.id))
  return missing.length ? [...missing, ...places] : places
}

export function isWorkTrip(fromId: string, toId: string): boolean {
  return fromId === HOME_PLACE_ID && toId === WORK_PLACE_ID
}

export function tripKindFor(fromId: string, toId: string): TripKind {
  return isWorkTrip(fromId, toId) ? 'work' : 'once'
}

// ---------- الخطوات ----------

export type TripStepKey = 'leaveHome' | 'arriveWork' | 'leaveWork' | 'arriveHome' | 'backHome' | 'start' | 'end'

export interface TripStep {
  key: TripStepKey
  label: string
  /** المكان اللي يخص الخطوة (لأيقونتها). */
  placeId: string
}

export function tripSteps(trip: Pick<ActiveTrip, 'kind' | 'mode' | 'fromPlaceId' | 'toPlaceId'>, placeName: (id: string) => string): TripStep[] {
  if (trip.kind === 'once') {
    return [
      { key: 'start', label: `من ${placeName(trip.fromPlaceId)}`, placeId: trip.fromPlaceId },
      { key: 'end', label: `وصول ${placeName(trip.toPlaceId)}`, placeId: trip.toPlaceId },
    ]
  }
  if (trip.mode === 'quick') {
    return [
      { key: 'leaveHome', label: 'خروج من البيت', placeId: HOME_PLACE_ID },
      { key: 'backHome', label: 'الرجوع للبيت', placeId: HOME_PLACE_ID },
    ]
  }
  return [
    { key: 'leaveHome', label: 'خروج من البيت', placeId: HOME_PLACE_ID },
    { key: 'arriveWork', label: 'وصول العمل', placeId: WORK_PLACE_ID },
    { key: 'leaveWork', label: 'خروج من العمل', placeId: WORK_PLACE_ID },
    { key: 'arriveHome', label: 'وصول البيت', placeId: HOME_PLACE_ID },
  ]
}

export function stepCount(trip: Pick<ActiveTrip, 'kind' | 'mode'>): number {
  return trip.kind === 'once' || trip.mode === 'quick' ? 2 : 4
}

/** يحوّل المشوار الجاري المكتمل (كل قراءاته) لسجل. */
export function finishTrip(trip: ActiveTrip, id: string, date: string): TripLog {
  const r = trip.readings
  const log: TripLog = {
    id,
    date,
    kind: trip.kind,
    mode: trip.kind === 'work' ? trip.mode : undefined,
    fromPlaceId: trip.fromPlaceId,
    toPlaceId: trip.toPlaceId,
    startKm: r[0],
    endKm: r[r.length - 1],
    createdAt: new Date().toISOString(),
  }
  if (trip.kind === 'work' && trip.mode === 'detailed' && r.length === 4) {
    log.goKm = r[1] - r[0]
    log.backKm = r[3] - r[2]
  }
  return log
}

export const tripDistance = (log: Pick<TripLog, 'startKm' | 'endKm'>) => log.endKm - log.startKm

// ---------- الإحصاءات ----------

export interface DistanceStat {
  n: number
  mean: number
  /** هامش الخطأ التقريبي للمتوسط بالكيلو — العداد بدون كسور (فرق تقريب حتى نصف كيلو بكل قراءة) + تذبذب الأيام، ويصغر مع كل يوم. */
  err: number
}

/** تباين فرق قراءتين مقرّبتين لأقرب كيلو: 2 × (1/12). */
const ROUNDING_VARIANCE = 1 / 6

export function distanceStat(values: number[]): DistanceStat | null {
  const n = values.length
  if (!n) return null
  const mean = values.reduce((s, v) => s + v, 0) / n
  const variance = n > 1 ? values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1) : 0
  return { n, mean, err: Math.sqrt((variance + ROUNDING_VARIANCE) / n) }
}

export interface WorkTripStats {
  /** أيام الدوام المحسوبة (غير المستبعدة). */
  days: number
  /** ذهاب + عودة باليوم. */
  daily: DistanceStat | null
  go: DistanceStat | null
  back: DistanceStat | null
}

export function workTripStats(logs: TripLog[]): WorkTripStats {
  const work = logs.filter((l) => l.kind === 'work' && !l.excluded)
  const detailed = work.filter((l) => l.goKm !== undefined && l.backKm !== undefined)
  return {
    days: work.length,
    daily: distanceStat(work.map(tripDistance)),
    go: distanceStat(detailed.map((l) => l.goKm!)),
    back: distanceStat(detailed.map((l) => l.backKm!)),
  }
}

const samePair = (l: TripLog, a: string, b: string) => (l.fromPlaceId === a && l.toPlaceId === b) || (l.fromPlaceId === b && l.toPlaceId === a)

/** متوسط مسافة مشوار (اتجاه واحد) بين مكانين — المنزل والعمل من أيام الدوام. */
export function routeDistance(logs: TripLog[], a: string, b: string): DistanceStat | null {
  if ((a === HOME_PLACE_ID && b === WORK_PLACE_ID) || (a === WORK_PLACE_ID && b === HOME_PLACE_ID)) {
    const w = workTripStats(logs)
    if (w.go) return w.go
    if (w.daily) return { ...w.daily, mean: w.daily.mean / 2, err: w.daily.err / 2 }
  }
  return distanceStat(logs.filter((l) => l.kind === 'once' && !l.excluded && samePair(l, a, b)).map(tripDistance))
}

export type TripAccuracy = 'low' | 'mid' | 'high'

export const ACCURACY_GOOD_DAYS = 5
export const ACCURACY_HIGH_DAYS = 10

export function tripAccuracy(days: number, calibrated: boolean): TripAccuracy {
  if (days >= ACCURACY_HIGH_DAYS && calibrated) return 'high'
  if (days >= ACCURACY_GOOD_DAYS) return 'mid'
  return 'low'
}

/** يوم أطول (أو أقصر) بوضوح من المتوسط — غالبًا فيه لفّة إضافية، فنقترح استبعاده. */
export function isOutlierDay(totalKm: number, daily: DistanceStat | null): boolean {
  if (!daily || daily.n < 3) return false
  return Math.abs(totalKm - daily.mean) > Math.max(3, daily.mean * 0.1)
}

export function monthlyFromDaily(daily: number, workDaysPerWeek: number): number {
  return (daily * workDaysPerWeek * 52) / 12
}

// ---------- المعايرة بالخزان ----------

export type CalibrationState =
  | { status: 'off' }
  /** تنتظر أول تعبئة كاملة. */
  | { status: 'waiting' }
  /** بدأت من تعبئة كاملة وتنتظر الثانية. */
  | { status: 'running'; fromDate: string; fromKm: number }
  | { status: 'done'; kmPerLiter: number; fromDate: string; toDate: string; km: number; liters: number }

export function calibrationState(fuelLogs: FuelLog[], afterKm: number | null | undefined): CalibrationState {
  if (afterKm === null || afterKm === undefined) return { status: 'off' }
  const after = [...fuelLogs].filter((l) => l.odometerKm > afterKm).sort((a, b) => a.odometerKm - b.odometerKm)
  const fullIdx = after.flatMap((l, i) => (l.isFullTank ? [i] : []))
  if (!fullIdx.length) return { status: 'waiting' }
  const from = after[fullIdx[0]]
  if (fullIdx.length < 2) return { status: 'running', fromDate: from.date, fromKm: from.odometerKm }
  const to = after[fullIdx[1]]
  const km = to.odometerKm - from.odometerKm
  const liters = after.slice(fullIdx[0] + 1, fullIdx[1] + 1).reduce((s, l) => s + l.liters, 0)
  if (km <= 0 || liters <= 0) return { status: 'running', fromDate: from.date, fromKm: from.odometerKm }
  return { status: 'done', kmPerLiter: km / liters, fromDate: from.date, toDate: to.date, km, liters }
}

/** نقطة بداية معايرة جديدة: بعد أعلى عداد بالتعبئات الحالية، فأول تعبئة كاملة جاية تبدأ منها. */
export function calibrationStartKm(fuelLogs: FuelLog[]): number {
  return fuelLogs.reduce((m, l) => Math.max(m, l.odometerKm), 0)
}

// ---------- تكلفة الكيلو ----------

export interface TripRates {
  /** سعر اللتر من آخر تعبئة مسجّل لها تكلفة. */
  pricePerLiter: number | null
  /** معدل كل المشاوير من التعبئات. */
  generalKmPerLiter: number | null
  /** معدل مشوار العمل لو المعايرة مكتملة. */
  workKmPerLiter: number | null
  oilPerKm: number
  /** actual: تكلفة آخر تغيير ÷ الكيلومترات بين آخر تغييرين. interval: ÷ الفاصل. none: ما فيه تكلفة زيت مسجّلة. */
  oilSource: 'actual' | 'interval' | 'none'
  oilCost: number | null
  oilKm: number | null
}

export function tripRates(fuelLogs: FuelLog[], oilChanges: OilChangeLog[], oilIntervalKm: number, calibrationAfterKm?: number | null): TripRates {
  const priced = fuelLogs.filter((l) => (l.cost ?? 0) > 0 && l.liters > 0).sort((a, b) => b.odometerKm - a.odometerKm || b.date.localeCompare(a.date))
  const pricePerLiter = priced.length ? priced[0].cost! / priced[0].liters : null
  const generalKmPerLiter = computeFuelStats(fuelLogs, null).avgKmPerLiter
  const cal = calibrationState(fuelLogs, calibrationAfterKm)
  const workKmPerLiter = cal.status === 'done' ? cal.kmPerLiter : null

  const oils = [...oilChanges].sort((a, b) => b.odometerKm - a.odometerKm)
  const last = oils.find((o) => (o.cost ?? 0) > 0)
  let oilPerKm = 0
  let oilSource: TripRates['oilSource'] = 'none'
  let oilKm: number | null = null
  if (last) {
    const prev = oils.find((o) => o.odometerKm < last.odometerKm)
    const span = prev ? last.odometerKm - prev.odometerKm : 0
    oilKm = span > 0 ? span : oilIntervalKm
    oilSource = span > 0 ? 'actual' : 'interval'
    oilPerKm = oilKm > 0 ? last.cost! / oilKm : 0
  }
  return { pricePerLiter, generalKmPerLiter, workKmPerLiter, oilPerKm, oilSource, oilCost: last?.cost ?? null, oilKm }
}

export interface PerKm {
  fuel: number
  oil: number
  total: number
  kmPerLiter: number
}

/** تكلفة الكيلو لنوع المشوار — null لو ما فيه سعر لتر أو معدل استهلاك بعد. */
export function perKmCost(rates: TripRates, kind: TripKind): PerKm | null {
  const kpl = (kind === 'work' && rates.workKmPerLiter) || rates.generalKmPerLiter
  if (!kpl || !rates.pricePerLiter) return null
  const fuel = rates.pricePerLiter / kpl
  return { fuel, oil: rates.oilPerKm, total: fuel + rates.oilPerKm, kmPerLiter: kpl }
}

export const isTripMode = (v: unknown): v is TripMode => v === 'quick' || v === 'detailed'
