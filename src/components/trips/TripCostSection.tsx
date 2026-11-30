import { useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { haptic } from '../../lib/haptics'
import { formatDate } from '../../lib/format'
import { ACCURACY_GOOD_DAYS, HOME_PLACE_ID, monthlyFromDaily, routeDistance, tripDistance, tripSteps, WORK_PLACE_ID } from '../../lib/trips'
import { showUndoToast } from '../../lib/undoToast'
import type { ActiveTrip, TripLog } from '../../types'
import { TripIcon } from './TripIcons'
import { TripMap, type CarMotion, type TripMapHandle } from './TripMap'
import { EditGlyph, MapZoomControls } from './TripPlaces'
import { Hint, LegTile, NoRateHint, SplitBar, type TripSheetState } from './TripSheets'
import { ACCURACY_META, dayCount, n0, n1, n2, soft, useTripData, VEHICLE } from './useTripData'

const WHITE_BTN = { background: 'linear-gradient(150deg, var(--color-accent-a), var(--color-accent-b))' }

function carState(a: ActiveTrip): { from: string; to: string; car: CarMotion; msg: string; name?: string } {
  const n = a.readings.length
  if (a.kind === 'once') return { from: a.fromPlaceId, to: a.toPlaceId, car: 'go', msg: 'في الطريق إلى', name: a.toPlaceId }
  if (a.mode === 'quick') return { from: HOME_PLACE_ID, to: WORK_PLACE_ID, car: 'loop', msg: 'يوم الدوام جاري · بانتظار رجوعك للبيت' }
  if (n === 1) return { from: HOME_PLACE_ID, to: WORK_PLACE_ID, car: 'go', msg: 'في الطريق إلى العمل' }
  if (n === 2) return { from: HOME_PLACE_ID, to: WORK_PLACE_ID, car: 'park', msg: 'السيارة واقفة عند العمل' }
  return { from: HOME_PLACE_ID, to: WORK_PLACE_ID, car: 'back', msg: 'في الطريق إلى البيت' }
}

function Money({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="num font-bold" style={{ fontSize: size }}>
      {n2(value)}
      <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">ر.س</span>
    </span>
  )
}

/**
 * قسم «تكلفة المشاوير» داخل صيانة السيارة: خريطة أماكنك، بطاقة مشوار العمل (أو
 * المشوار الجاري)، «مشوار آخر»، وآخر المشاوير.
 */
export function TripCostSection({ onOpen, onExpandMap, freshPlaceId, selectedPlace }: { onOpen: (s: TripSheetState) => void; onExpandMap: (sel: string) => void; freshPlaceId?: string | null; selectedPlace?: string | null }) {
  const navigate = useNavigate()
  const d = useTripData()
  const { mapPlaces: tripPlaces, tripLogs, activeTrip, work, workPerKm, oncePerKm, accuracy, calibration, placeName } = d
  const [sel, setSel] = useState<string>(selectedPlace ?? freshPlaceId ?? WORK_PLACE_ID)
  const mapRef = useRef<TripMapHandle>(null)
  const selected = tripPlaces.some((p) => p.id === sel) ? sel : WORK_PLACE_ID

  // ---------- الخريطة ----------
  let map: ReactNode
  let info: ReactNode
  if (activeTrip) {
    const c = carState(activeTrip)
    map = <TripMap ref={mapRef} places={tripPlaces} from={c.from} to={c.to} car={c.car} tap="none" />
    info = (
      <>
        <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px]" style={{ background: soft(VEHICLE) }}>
          <span className="qb-trip-pulse h-2 w-2 rounded-full" style={{ background: VEHICLE }} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold">{c.name ? `${c.msg} ${placeName(c.name)}` : c.msg}</span>
          <span className="block text-[11px] text-[var(--color-text-3)]">الخريطة توضيحية · المسافة من العداد</span>
        </span>
      </>
    )
  } else {
    const isWork = selected === WORK_PLACE_ID
    const dist = routeDistance(tripLogs, HOME_PLACE_ID, selected)
    const pk = isWork ? workPerKm : oncePerKm
    const ghosts = tripPlaces
      .filter((p) => p.id !== HOME_PLACE_ID && p.id !== selected && routeDistance(tripLogs, HOME_PLACE_ID, p.id))
      .map((p) => [HOME_PLACE_ID, p.id] as [string, string])
    const label = dist ? `${n1(dist.mean)} كم${pk ? ` · ${n2(dist.mean * pk.total)} ر.س` : ''}` : 'ما سُجّل بعد'
    map = (
      <TripMap
        ref={mapRef}
        places={tripPlaces}
        from={HOME_PLACE_ID}
        to={selected}
        car={isWork ? 'loop' : 'go'}
        label={label}
        ghosts={ghosts}
        freshId={freshPlaceId}
        onPlace={(id) => {
          haptic('tick')
          setSel(id === HOME_PLACE_ID ? WORK_PLACE_ID : id)
        }}
      />
    )
    const P = tripPlaces.find((p) => p.id === selected)!
    info = (
      <>
        <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px]" style={isWork ? { background: soft(VEHICLE), color: VEHICLE } : { background: 'var(--color-surface-high)', color: 'var(--color-text-2)' }}>
          <TripIcon name={P.icon} size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold">المنزل ← {P.name}</span>
          <span className="block text-[11px] text-[var(--color-text-3)]">{dist ? (isWork ? 'مشوار العمل · ذهاب وعودة باليوم' : 'متوسط من مشاويرك المسجّلة') : 'أول مشوار له يحسب المسافة'}</span>
        </span>
        <button
          type="button"
          aria-label="تعديل المكان"
          onClick={() => onOpen({ kind: 'place', id: selected })}
          className="qb-press grid h-[30px] w-[30px] flex-none place-items-center rounded-full border border-[var(--color-border-strong)] bg-white/[0.06] text-[var(--color-text-2)]"
        >
          <EditGlyph />
        </button>
        {dist ? (
          pk ? (
            <span className="flex-none text-left">
              <Money value={dist.mean * 2 * pk.total} />
              <span className="block text-[10.5px] text-[var(--color-text-3)]">ذهاب وعودة</span>
            </span>
          ) : (
            <span className="num flex-none text-[14px] font-bold">{n1(dist.mean)} كم</span>
          )
        ) : (
          <button
            type="button"
            onClick={() => onOpen({ kind: 'start', from: HOME_PLACE_ID, to: selected })}
            className="qb-press inline-flex h-[30px] flex-none items-center gap-1.5 rounded-full border border-[var(--color-border-strong)] bg-white/[0.06] px-3 text-[11.5px] font-semibold"
          >
            <TripIcon name="play" size={12} />
            ابدأ
          </button>
        )}
      </>
    )
  }

  return (
    <section className="qb-rise mb-6">
      <div className="mb-3 flex items-center justify-between px-1">
        <div className="qb-section-title">تكلفة المشاوير</div>
        {workPerKm && <span className="num text-[11.5px] text-[var(--color-text-3)]">{workPerKm.total.toFixed(3)} ر.س/كم</span>}
      </div>

      <div className="qb-card mb-2.5 overflow-hidden">
        <div className="flex items-center justify-between px-3.5 pb-2.5 pt-3">
          <div>
            <div className="text-[13.5px] font-semibold">أماكنك</div>
            <div className="text-[10.5px] text-[var(--color-text-3)]">{activeTrip ? 'المشوار الجاري' : 'اضغط مكان، وكبّر بإصبعين أو ضغطتين'}</div>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              aria-label="قائمة الأماكن"
              onClick={() => onOpen({ kind: 'places' })}
              className="qb-press inline-flex h-[30px] items-center gap-1.5 rounded-full border border-[var(--color-border-strong)] bg-white/[0.06] px-3 text-[11.5px] font-semibold"
            >
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
              </svg>
              <span className="num">{tripPlaces.length}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpen({ kind: 'place' })}
              className="qb-press inline-flex h-[30px] items-center gap-1.5 rounded-full border border-[var(--color-border-strong)] bg-white/[0.06] px-3 text-[11.5px] font-semibold"
            >
              <TripIcon name="plus" size={13} width={2.4} />
              مكان
            </button>
          </div>
        </div>
        <div className="relative px-2.5">
          {map}
          <MapZoomControls mapRef={mapRef} onExpand={() => onExpandMap(selected)} className="left-[18px] top-2" />
        </div>
        <div className="flex items-center gap-2.5 px-3.5 py-3">{info}</div>
      </div>

      {activeTrip ? <ActiveCard trip={activeTrip} onOpen={onOpen} /> : <WorkCard onOpen={onOpen} />}

      {!activeTrip && work.days > 0 && (
        <>
          {accuracy === 'low' && (
            <Hint icon="target" color="var(--color-subscription)" onClick={() => navigate('/vehicle/trips/work')}>
              سجّل <b className="num">{dayCount(ACCURACY_GOOD_DAYS - work.days)}</b> زيادة وتصير الدقة <b>جيد</b>.
            </Hint>
          )}
          {accuracy === 'mid' && (
            <Hint icon="fuel" color={VEHICLE} onClick={() => navigate('/vehicle/trips/work')}>
              {calibration.status === 'off' ? (
                <>
                  للدقة الكاملة: <b>معايرة الاستهلاك بالخزان</b>. الحين نستخدم معدل كل مشاويرك.
                </>
              ) : calibration.status === 'waiting' ? (
                <>
                  المعايرة تنتظر <b>تعبئة كاملة</b> تبدأ منها.
                </>
              ) : calibration.status === 'running' ? (
                <>
                  المعايرة جارية: مشاوير العمل بس، وعبّ <b>كامل</b> مرة ثانية.
                </>
              ) : (
                <>
                  الاستهلاك معايَر. سجّل <b className="num">{dayCount(Math.max(1, 10 - work.days))}</b> زيادة للدقة الكاملة.
                </>
              )}
            </Hint>
          )}
          {accuracy === 'high' && calibration.status === 'done' && (
            <Hint icon="check" color="var(--color-income)">
              الاستهلاك <b>معايَر لمشوار العمل</b>: <span className="num">{n1(calibration.kmPerLiter)}</span> كم/لتر.
            </Hint>
          )}
        </>
      )}

      {!activeTrip && (
        <div className="qb-card mt-2.5 overflow-hidden">
          <button
            type="button"
            onClick={() => {
              const other = tripPlaces.find((p) => p.id !== HOME_PLACE_ID && p.id !== WORK_PLACE_ID)
              onOpen({ kind: 'start', from: HOME_PLACE_ID, to: other?.id ?? null })
            }}
            className="qb-press flex w-full items-center gap-3 px-3.5 py-3 text-right"
          >
            <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[14px] bg-[var(--color-surface-high)] text-[var(--color-text-2)]">
              <TripIcon name="route" size={19} width={1.8} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-semibold">مشوار آخر</span>
              <span className="block text-[11px] text-[var(--color-text-3)]">اختر من وين وإلى وين على الخريطة</span>
            </span>
            <span className="text-[var(--color-text-3)]">
              <TripIcon name="chevL" size={18} />
            </span>
          </button>
        </div>
      )}

      {tripLogs.length > 0 && <RecentTrips />}
    </section>
  )
}

function WorkCard({ onOpen }: { onOpen: (s: TripSheetState) => void }) {
  const navigate = useNavigate()
  const { work, workPerKm, accuracy, tripSettings } = useTripData()
  const meta = ACCURACY_META[accuracy]
  const start = () => onOpen({ kind: 'start', from: HOME_PLACE_ID, to: WORK_PLACE_ID })

  const head = (
    <div className="flex items-center gap-3">
      <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[14px]" style={{ background: soft(VEHICLE), color: VEHICLE }}>
        <TripIcon name="work" size={20} width={1.8} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">مشوار العمل</span>
        <span className="block text-[11px] text-[var(--color-text-3)]">
          ذهاب وعودة{work.days > 0 && (
            <>
              {' '}· <span className="num">{dayCount(work.days)}</span> مسجّلة
            </>
          )}
        </span>
      </span>
      {work.days > 0 && (
        <span className="inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-[10.5px] font-semibold" style={{ background: soft(meta.color), color: meta.color }}>
          <i className="h-1.5 w-1.5 rounded-full" style={{ background: meta.color }} />
          دقة {meta.label}
        </span>
      )}
    </div>
  )

  const buttons = (
    <div className="mt-3.5 grid gap-2" style={{ gridTemplateColumns: work.days > 0 ? '1.6fr 1fr' : '1fr' }}>
      <button type="button" onClick={start} className="qb-press flex h-[50px] items-center justify-center gap-2 rounded-[17px] text-[14px] font-semibold text-[var(--color-on-accent)]" style={WHITE_BTN}>
        <TripIcon name="play" size={16} />
        بدء يوم دوام
      </button>
      {work.days > 0 && (
        <button type="button" onClick={() => navigate('/vehicle/trips/work')} className="qb-press h-[50px] rounded-[17px] border border-[var(--color-border-strong)] bg-white/[0.06] text-[14px] font-semibold">
          التفاصيل
        </button>
      )}
    </div>
  )

  if (!work.daily) {
    return (
      <div className="qb-card-elevated p-4">
        {head}
        <p className="mt-3 text-[12.5px] leading-relaxed text-[var(--color-text-2)]">
          سجّل العداد وأنت طالع من البيت، ولما ترجع. التطبيق يحسب تكلفة يومك ذهاب وعودة، ويأخذ المتوسط مع كل يوم.
        </p>
        {buttons}
      </div>
    )
  }

  const daily = work.daily.mean
  const pk = workPerKm
  const hasLegs = work.go && work.back
  return (
    <div className="qb-card-elevated p-4">
      {head}
      <div className="mt-4 flex items-baseline gap-2">
        {pk ? (
          <>
            <span className="num text-[40px] font-bold leading-none tracking-tight">{n2(daily * pk.total)}</span>
            <span className="text-[15px] text-[var(--color-text-3)]">ر.س</span>
          </>
        ) : (
          <>
            <span className="num text-[40px] font-bold leading-none tracking-tight">{n1(daily)}</span>
            <span className="text-[15px] text-[var(--color-text-3)]">كم</span>
          </>
        )}
        <span className="me-0 ms-auto text-[12px] text-[var(--color-text-3)]">باليوم</span>
      </div>
      {pk && (
        <div className="mt-1 text-[12px] text-[var(--color-text-2)]">
          بالشهر تقريبًا <b className="num text-[var(--color-text)]">{n0(monthlyFromDaily(daily * pk.total, tripSettings.workDaysPerWeek))}</b> <span className="text-[var(--color-text-3)]">ر.س</span> ·{' '}
          <span className="num">{dayCount(tripSettings.workDaysPerWeek)}</span> دوام بالأسبوع
        </div>
      )}
      <div className="mt-3.5 grid grid-cols-2 gap-2">
        {hasLegs ? (
          <>
            <LegTile icon="work" label="ذهاب" km={work.go!.mean} cost={pk ? work.go!.mean * pk.total : null} err={work.go!.err} />
            <LegTile icon="home" label="عودة" km={work.back!.mean} cost={pk ? work.back!.mean * pk.total : null} err={work.back!.err} />
          </>
        ) : (
          <>
            <div className="rounded-[16px] border border-[var(--color-border)] bg-white/[0.035] px-3 py-2.5">
              <div className="text-[10.5px] text-[var(--color-text-3)]">المسافة باليوم</div>
              <div className="num mt-1 text-[16px] font-bold">
                {n1(daily)}
                <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">كم</span>
              </div>
              <div className="num mt-0.5 text-[11px] text-[var(--color-text-3)]">± {n1(work.daily.err)}</div>
            </div>
            <div className="rounded-[16px] border border-[var(--color-border)] bg-white/[0.035] px-3 py-2.5">
              <div className="text-[10.5px] text-[var(--color-text-3)]">بنزين باليوم</div>
              <div className="num mt-1 text-[16px] font-bold">
                {pk ? n1(daily / pk.kmPerLiter) : '—'}
                <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">لتر</span>
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--color-text-3)]">الذهاب والعودة بالمفصّل</div>
            </div>
          </>
        )}
      </div>
      {pk ? <SplitBar fuel={daily * pk.fuel} oil={daily * pk.oil} /> : <NoRateHint />}
      {buttons}
    </div>
  )
}

function ActiveCard({ trip, onOpen }: { trip: ActiveTrip; onOpen: (s: TripSheetState) => void }) {
  const { placeName, cancelTrip, workPerKm, oncePerKm, place } = useTripData()
  const [confirm, setConfirm] = useState(false)
  const steps = tripSteps(trip, placeName)
  const n = trip.readings.length
  const soFar = n > 1 ? trip.readings[n - 1] - trip.readings[0] : 0
  const pk = trip.kind === 'work' ? workPerKm : oncePerKm
  const title = trip.kind === 'once' ? `${placeName(trip.fromPlaceId)} ← ${placeName(trip.toPlaceId)}` : trip.mode === 'quick' ? 'يوم دوام · سريع' : 'يوم دوام · مفصّل'
  const started = new Date(trip.startedAt)

  return (
    <div className="qb-card-elevated p-4" style={{ borderColor: soft(VEHICLE, 35) }}>
      <div className="flex items-center gap-3">
        <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[14px]" style={{ background: soft(VEHICLE), color: VEHICLE }}>
          <TripIcon name={trip.kind === 'once' ? 'route' : 'work'} size={20} width={1.8} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{title}</span>
          <span className="block text-[11px] text-[var(--color-text-3)]">
            بدأ <span className="num">{started.toLocaleTimeString('ar-SA-u-nu-latn', { hour: 'numeric', minute: '2-digit' })}</span>
            {started.toDateString() !== new Date().toDateString() && <> · {formatDate(trip.startedAt.slice(0, 10))}</>}
          </span>
        </span>
        <span className="inline-flex h-[22px] items-center gap-1.5 rounded-full px-2 text-[10.5px] font-semibold" style={{ background: soft(VEHICLE), color: VEHICLE }}>
          <span className="qb-trip-pulse h-1.5 w-1.5 rounded-full" style={{ background: VEHICLE }} />
          جاري
        </span>
      </div>

      <div className="mt-3.5 flex flex-col">
        {steps.map((s, i) => {
          const done = i < n
          const now = i === n
          const isLast = i === steps.length - 1
          return (
            <div key={s.key} className="relative flex gap-3" style={{ paddingBottom: isLast ? 0 : 14 }}>
              {!isLast && <span className="absolute bottom-0 top-[26px] w-px" style={{ right: 12.5, background: done ? VEHICLE : 'var(--color-border-strong)' }} />}
              <span
                className="z-[1] grid h-[26px] w-[26px] flex-none place-items-center rounded-full border"
                style={done ? { background: VEHICLE, borderColor: VEHICLE, color: '#0a0a0c' } : now ? { borderColor: VEHICLE, borderWidth: 2, color: VEHICLE } : { background: 'var(--color-surface-high)', borderColor: 'var(--color-border-strong)', color: 'var(--color-text-3)' }}
              >
                <TripIcon name={done ? 'check' : (place(s.placeId)?.icon ?? 'pin')} size={13} width={done ? 3 : 2} />
              </span>
              <span className="flex min-h-[26px] flex-1 items-center justify-between">
                <span className={`text-[13px] ${!done && !now ? 'font-medium text-[var(--color-text-3)]' : 'font-semibold'}`}>{s.label}</span>
                <span className="text-left">
                  {done ? (
                    <span className="num text-[13px] font-semibold">{n0(trip.readings[i])}</span>
                  ) : now ? (
                    <span className="text-[11.5px] font-semibold" style={{ color: VEHICLE }}>
                      بانتظار القراءة
                    </span>
                  ) : null}
                  {done && i > 0 && (
                    <span className="num block text-[11px] font-semibold" style={{ color: VEHICLE }}>
                      +{n1(trip.readings[i] - trip.readings[i - 1])} كم
                    </span>
                  )}
                </span>
              </span>
            </div>
          )
        })}
      </div>

      {n > 1 && (
        <div className="mt-3 flex items-center justify-between rounded-[16px] border border-[var(--color-border)] bg-white/[0.035] px-3 py-2.5 text-[11.5px] text-[var(--color-text-2)]">
          <span>
            حتى الآن <b className="num text-[var(--color-text)]">{n1(soFar)}</b> كم
          </span>
          {pk && <Money value={soFar * pk.total} size={13} />}
        </div>
      )}

      <div className="mt-3.5 grid gap-2" style={{ gridTemplateColumns: '1.6fr 1fr' }}>
        <button type="button" onClick={() => onOpen({ kind: 'reading' })} className="qb-press h-[50px] truncate rounded-[17px] px-2 text-[14px] font-semibold text-[var(--color-on-accent)]" style={WHITE_BTN}>
          سجّل: {steps[n].label}
        </button>
        {confirm ? (
          <button
            type="button"
            onClick={() => {
              cancelTrip()
              setConfirm(false)
            }}
            className="qb-press h-[50px] rounded-[17px] text-[13px] font-semibold"
            style={{ background: soft('var(--color-expense)', 16), color: 'var(--color-expense)' }}
          >
            تأكيد الإلغاء
          </button>
        ) : (
          <button type="button" onClick={() => setConfirm(true)} className="qb-press h-[50px] rounded-[17px] border border-[var(--color-border-strong)] bg-white/[0.06] text-[14px] font-semibold">
            إلغاء
          </button>
        )}
      </div>
    </div>
  )
}

function RecentTrips() {
  const { tripLogs, placeName, workPerKm, oncePerKm, setTripExcluded, deleteTripLog } = useTripData()
  const [openId, setOpenId] = useState<string | null>(null)
  const list = [...tripLogs].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '')).slice(0, 12)

  function remove(l: TripLog) {
    const removed = deleteTripLog(l.id)
    if (!removed) return
    haptic('warning')
    setOpenId(null)
    showUndoToast('تم حذف المشوار', (data) => data.restoreTripLog(removed))
  }

  return (
    <>
      <div className="mb-3 mt-6 flex items-center justify-between px-1">
        <div className="qb-section-title">آخر المشاوير</div>
        <span className="text-[11.5px] text-[var(--color-text-3)]">للتقدير · ما تُسجَّل مصروف</span>
      </div>
      <div className="qb-card overflow-hidden">
        {list.map((l, i) => {
          const km = tripDistance(l)
          const pk = l.kind === 'work' ? workPerKm : oncePerKm
          const open = openId === l.id
          const sub =
            l.kind === 'once'
              ? `${formatDate(l.date)} · ${n1(km)} كم`
              : l.goKm !== undefined && l.backKm !== undefined
                ? `${formatDate(l.date)} · ذهاب ${n1(l.goKm)} · عودة ${n1(l.backKm)} كم`
                : `${formatDate(l.date)} · سريع · ${n1(km)} كم`
          return (
            <div key={l.id} className={i ? 'border-t border-[var(--color-border)]' : ''}>
              <button
                type="button"
                onClick={() => {
                  haptic('tick')
                  setOpenId(open ? null : l.id)
                }}
                className="flex w-full items-center gap-3 px-3.5 py-3 text-right"
                style={l.excluded ? { opacity: 0.6 } : undefined}
              >
                <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[14px]" style={l.kind === 'work' ? { background: soft(VEHICLE), color: VEHICLE } : { background: 'var(--color-surface-high)', color: 'var(--color-text-2)' }}>
                  <TripIcon name={l.kind === 'work' ? 'work' : 'route'} size={19} width={1.8} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[13.5px] font-semibold">
                    <span className="truncate">{l.kind === 'work' ? 'يوم دوام' : `${placeName(l.fromPlaceId)} ← ${placeName(l.toPlaceId)}`}</span>
                    {l.excluded && <span className="flex-none rounded-full bg-[var(--color-surface-high)] px-[7px] py-px text-[10px] font-semibold text-[var(--color-text-2)]">مستبعد</span>}
                  </span>
                  <span className="num mt-[3px] block truncate text-[11px] text-[var(--color-text-3)]">{sub}</span>
                </span>
                <span className="flex-none text-left">
                  {pk ? <Money value={km * pk.total} /> : <span className="num text-[14px] font-bold">{n1(km)} كم</span>}
                  {pk && <span className="num mt-0.5 block text-[11px] text-[var(--color-text-3)]">{n1(km / pk.kmPerLiter)} لتر</span>}
                </span>
              </button>
              <div className="grid" style={{ gridTemplateRows: open ? '1fr' : '0fr', transition: 'grid-template-rows 420ms var(--ease-out-expo)' }}>
                <div className="overflow-hidden">
                  <div className="flex gap-2 px-3.5 pb-3.5" style={{ opacity: open ? 1 : 0, transition: 'opacity 250ms ease' }}>
                    {l.kind === 'work' && (
                      <button
                        type="button"
                        onClick={() => {
                          setTripExcluded(l.id, !l.excluded)
                          setOpenId(null)
                        }}
                        className="qb-press flex h-[38px] flex-1 items-center justify-center rounded-[13px] border border-[var(--color-border-strong)] bg-white/[0.05] text-[12.5px] font-semibold"
                      >
                        {l.excluded ? 'إرجاعه للمتوسط' : 'استبعاد من المتوسط'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => remove(l)}
                      className="qb-press flex h-[38px] flex-1 items-center justify-center rounded-[13px] text-[12.5px] font-semibold"
                      style={{ background: soft('var(--color-expense)', 14), color: 'var(--color-expense)' }}
                    >
                      حذف
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}
