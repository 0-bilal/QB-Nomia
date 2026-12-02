/**
 * تكلفة المشاوير: المسافة من قراءات العداد، والاستهلاك من التعبئات، والزيت من
 * آخر تغيير. المشوار محطات، وكل محطتين متتاليتين جزء ينحسب بسجل المسار بين
 * مكانيه — المسار = مكانين (الاتجاهين بسجل واحد، وداخله الذهاب والعودة كل واحد
 * بمتوسطه). المشاوير للتقدير فقط وما تُسجَّل مصروف.
 */
import type { ActiveJourney, FuelLog, JourneyMode, LegacyActiveTrip, LegacyTripLog, OilChangeLog, TripJourney, TripPlace, TripPlaceIcon, TripSettings, TripStop } from '../types'
import { computeFuelStats } from './fuelConsumption'

export const HOME_PLACE_ID = 'home'
export const WORK_PLACE_ID = 'work'
export const DEFAULT_WORK_DAYS = 5

export const DEFAULT_TRIP_PLACES: TripPlace[] = [
  { id: HOME_PLACE_ID, name: 'المنزل', icon: 'home', x: 64, y: 146 },
  { id: WORK_PLACE_ID, name: 'العمل', icon: 'work', x: 282, y: 56, isWork: true, workDays: DEFAULT_WORK_DAYS },
]

export const DEFAULT_TRIP_SETTINGS: TripSettings = { defaultMode: 'stops', calibrationAfterKm: null }

export const PLACE_ICONS: TripPlaceIcon[] = ['work', 'gym', 'people', 'cart', 'star', 'pin']

/**
 * المنزل والعمل موجودين دائمًا (حتى لو النسخة الاحتياطية أقدم من الميزة)، و«العمل»
 * من قبل 6.0.0 يصير مكان عمل بأيام الدوام اللي كانت بالإعدادات.
 */
export function ensureDefaultPlaces(places: TripPlace[], legacyWorkDays?: number): TripPlace[] {
  const missing = DEFAULT_TRIP_PLACES.filter((d) => !places.some((p) => p.id === d.id)).map((d) => (d.id === WORK_PLACE_ID && legacyWorkDays ? { ...d, workDays: legacyWorkDays } : d))
  const all = missing.length ? [...missing, ...places] : places
  return all.map((p) =>
    p.id === WORK_PLACE_ID && p.isWork === undefined ? { ...p, isWork: true, workDays: p.workDays ?? legacyWorkDays ?? DEFAULT_WORK_DAYS } : p,
  )
}

// ---------- الأجزاء والمسارات ----------

export interface TripLeg {
  journeyId: string
  /** رقم الجزء بالمشوار (يُستخدم للاستبعاد). */
  index: number
  date: string
  from: string
  to: string
  km: number
  /** «سريع»: ذهاب وعودة بقراءتين، ما ينقسم. */
  roundTrip: boolean
  excluded: boolean
}

export function legsOf(j: TripJourney): TripLeg[] {
  const excluded = new Set(j.excludedLegs ?? [])
  if (j.mode === 'quick') {
    const start = j.stops[0]
    const end = j.stops[j.stops.length - 1]
    if (!start || !end || !j.viaPlaceId) return []
    return [{ journeyId: j.id, index: 0, date: j.date, from: start.placeId, to: j.viaPlaceId, km: end.km - start.km, roundTrip: true, excluded: excluded.has(0) }]
  }
  const legs: TripLeg[] = []
  for (let i = 1; i < j.stops.length; i++) {
    legs.push({ journeyId: j.id, index: i - 1, date: j.date, from: j.stops[i - 1].placeId, to: j.stops[i].placeId, km: j.stops[i].km - j.stops[i - 1].km, roundTrip: false, excluded: excluded.has(i - 1) })
  }
  return legs
}

export const journeyKm = (j: TripJourney) => (j.stops.length ? j.stops[j.stops.length - 1].km - j.stops[0].km : 0)

/** مفتاح المسار — نفس المفتاح للاتجاهين. */
export const routeKey = (a: string, b: string) => [a, b].sort().join('~')

/** أول محطة قراءتها أقل من اللي قبلها — -1 لو كلها سليمة. */
export function invalidStopIndex(stops: TripStop[]): number {
  for (let i = 1; i < stops.length; i++) if (stops[i].km < stops[i - 1].km) return i
  return -1
}

// ---------- الإحصاءات ----------

export interface DistanceStat {
  n: number
  mean: number
  /** هامش الخطأ التقريبي للمتوسط بالكيلو — العداد بدون كسور (فرق تقريب حتى نصف كيلو بكل قراءة) + تذبذب المرات، ويصغر مع كل مرة. */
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

export interface RouteStats {
  key: string
  /** a: المنزل لو موجود، وإلا مكان العمل، وإلا أول مكان. */
  a: string
  b: string
  legs: TripLeg[]
  /** من a إلى b. */
  go: DistanceStat | null
  /** من b إلى a. */
  back: DistanceStat | null
  /** «سريع» ذهاب وعودة. */
  roundTrip: DistanceStat | null
  /** مسافة الاتجاه الواحد التقريبية. */
  oneWay: number
  /** ذهاب وعودة. */
  both: number
  /** مسار عمل: المنزل ↔ مكان عمل. */
  isWork: boolean
  /** مرات المسار (أجزاء غير مستبعدة؛ «سريع» = مرتين). */
  trips: number
  /** مشاوير المسار (لأيام الدوام). */
  journeys: number
}

function orient(a: string, b: string, places: TripPlace[]): [string, string] {
  if (b === HOME_PLACE_ID) return [b, a]
  if (a === HOME_PLACE_ID) return [a, b]
  const work = (id: string) => places.find((p) => p.id === id)?.isWork
  if (work(b) && !work(a)) return [b, a]
  return [a, b]
}

export function routeStatsFor(a0: string, b0: string, legs: TripLeg[], places: TripPlace[]): RouteStats {
  const [a, b] = orient(a0, b0, places)
  const counted = legs.filter((l) => !l.excluded)
  const go = distanceStat(counted.filter((l) => !l.roundTrip && l.from === a).map((l) => l.km))
  const back = distanceStat(counted.filter((l) => !l.roundTrip && l.from === b).map((l) => l.km))
  const roundTrip = distanceStat(counted.filter((l) => l.roundTrip).map((l) => l.km))
  const oneWay = go?.mean ?? back?.mean ?? (roundTrip ? roundTrip.mean / 2 : 0)
  const both = go && back ? go.mean + back.mean : roundTrip && !go && !back ? roundTrip.mean : oneWay * 2
  const isWork = a === HOME_PLACE_ID && !!places.find((p) => p.id === b)?.isWork
  return {
    key: routeKey(a, b),
    a,
    b,
    legs,
    go,
    back,
    roundTrip,
    oneWay,
    both,
    isWork,
    trips: counted.reduce((s, l) => s + (l.roundTrip ? 2 : 1), 0),
    journeys: new Set(counted.map((l) => l.journeyId)).size,
  }
}

/** كل المسارات من المشاوير (الأجزاء بين نفس المكان ما لها مسار). */
export function allRoutes(journeys: TripJourney[], places: TripPlace[]): RouteStats[] {
  const groups = new Map<string, TripLeg[]>()
  for (const j of journeys) {
    for (const l of legsOf(j)) {
      if (l.from === l.to) continue
      const k = routeKey(l.from, l.to)
      const list = groups.get(k)
      if (list) list.push(l)
      else groups.set(k, [l])
    }
  }
  return [...groups.values()].map((legs) => routeStatsFor(legs[0].from, legs[0].to, legs, places))
}

export function routeBetween(journeys: TripJourney[], places: TripPlace[], a: string, b: string): RouteStats | null {
  return allRoutes(journeys, places).find((r) => r.key === routeKey(a, b)) ?? null
}

/** كيلومترات ومرات المسار بفترة (بادئة التاريخ YYYY-MM، أو null للكل). */
export function routePeriod(r: RouteStats, prefix: string | null): { km: number; trips: number } {
  const legs = r.legs.filter((l) => !prefix || l.date.startsWith(prefix))
  return { km: legs.reduce((s, l) => s + l.km, 0), trips: legs.reduce((s, l) => s + (l.roundTrip ? 2 : 1), 0) }
}

export type TripAccuracy = 'low' | 'mid' | 'high'

export const ACCURACY_GOOD_DAYS = 5
export const ACCURACY_HIGH_DAYS = 10

export function tripAccuracy(days: number, calibrated: boolean): TripAccuracy {
  if (days >= ACCURACY_HIGH_DAYS && calibrated) return 'high'
  if (days >= ACCURACY_GOOD_DAYS) return 'mid'
  return 'low'
}

export function monthlyFromDaily(daily: number, workDaysPerWeek: number): number {
  return (daily * workDaysPerWeek * 52) / 12
}

// ---------- المشوار الجاري ----------

export function finishJourney(active: ActiveJourney, id: string, date: string): TripJourney {
  return {
    id,
    date,
    mode: active.mode,
    stops: active.stops,
    viaPlaceId: active.mode === 'quick' ? active.viaPlaceId : undefined,
    createdAt: new Date().toISOString(),
  }
}

// ---------- التحويل من شكل ما قبل 6.0.0 ----------

/** يوم الدوام المفصّل ينقسم ذهاب وعودة، والسريع ذهاب وعودة، والمشوار العادي جزء واحد. */
export function migrateLegacyLogs(logs: LegacyTripLog[]): TripJourney[] {
  return logs.map((l) => {
    const base = { id: l.id, date: l.date, createdAt: l.createdAt, excludedLegs: undefined as number[] | undefined }
    if (l.kind === 'work' && l.goKm !== undefined && l.backKm !== undefined) {
      const arrive = l.startKm + l.goKm
      const leave = l.endKm - l.backKm
      const stops: TripStop[] =
        leave > arrive
          ? [
              { placeId: l.fromPlaceId, km: l.startKm },
              { placeId: l.toPlaceId, km: arrive },
              { placeId: l.toPlaceId, km: leave },
              { placeId: l.fromPlaceId, km: l.endKm },
            ]
          : [
              { placeId: l.fromPlaceId, km: l.startKm },
              { placeId: l.toPlaceId, km: arrive },
              { placeId: l.fromPlaceId, km: l.endKm },
            ]
      return { ...base, mode: 'stops' as JourneyMode, stops, excludedLegs: l.excluded ? stops.slice(1).map((_, i) => i) : undefined }
    }
    if (l.kind === 'work') {
      return { ...base, mode: 'quick' as JourneyMode, viaPlaceId: l.toPlaceId, stops: [{ placeId: l.fromPlaceId, km: l.startKm }, { placeId: l.fromPlaceId, km: l.endKm }], excludedLegs: l.excluded ? [0] : undefined }
    }
    return { ...base, mode: 'stops' as JourneyMode, stops: [{ placeId: l.fromPlaceId, km: l.startKm }, { placeId: l.toPlaceId, km: l.endKm }], excludedLegs: l.excluded ? [0] : undefined }
  })
}

export function isLegacyActive(v: unknown): v is LegacyActiveTrip {
  return !!v && typeof v === 'object' && Array.isArray((v as LegacyActiveTrip).readings)
}

export function migrateLegacyActive(a: LegacyActiveTrip): ActiveJourney {
  if (a.kind === 'work' && a.mode === 'quick') return { mode: 'quick', viaPlaceId: a.toPlaceId, startedAt: a.startedAt, stops: [{ placeId: a.fromPlaceId, km: a.readings[0] }] }
  const places = a.kind === 'work' ? [a.fromPlaceId, a.toPlaceId, a.toPlaceId, a.fromPlaceId] : [a.fromPlaceId, a.toPlaceId]
  const stops: TripStop[] = []
  a.readings.forEach((km, i) => {
    const placeId = places[i] ?? a.fromPlaceId
    // «خروج من العمل» بنفس قراءة الوصول = السيارة ما تحركت — ما يحتاج محطة.
    if (i > 0 && placeId === stops[stops.length - 1].placeId && km === stops[stops.length - 1].km) return
    stops.push({ placeId, km })
  })
  return { mode: 'stops', startedAt: a.startedAt, stops }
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
  /** معدل مشاوير العمل لو المعايرة مكتملة. */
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

/** تكلفة الكيلو — مسارات العمل تستخدم المعايرة لو مكتملة. null لو ما فيه سعر لتر أو معدل استهلاك بعد. */
export function perKmCost(rates: TripRates, work: boolean): PerKm | null {
  const kpl = (work && rates.workKmPerLiter) || rates.generalKmPerLiter
  if (!kpl || !rates.pricePerLiter) return null
  const fuel = rates.pricePerLiter / kpl
  return { fuel, oil: rates.oilPerKm, total: fuel + rates.oilPerKm, kmPerLiter: kpl }
}
