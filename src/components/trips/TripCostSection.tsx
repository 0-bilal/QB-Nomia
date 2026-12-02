import { useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { haptic } from '../../lib/haptics'
import { formatDate } from '../../lib/format'
import { localIso } from '../../lib/homeFeed'
import { HOME_PLACE_ID, journeyKm, legsOf, routeKey, routePeriod, WORK_PLACE_ID } from '../../lib/trips'
import type { ActiveJourney } from '../../types'
import { TripIcon } from './TripIcons'
import { TripMap, type TripMapHandle } from './TripMap'
import { EditGlyph, MapZoomControls } from './TripPlaces'
import { Hint, NoRateHint, PairIcons, useJourneyCost, type TripSheetState } from './TripSheets'
import { dayCount, legsCount, n0, n1, n2, soft, timesCount, useTripData, VEHICLE, WORK } from './useTripData'

const WHITE_BTN = { background: 'linear-gradient(150deg, var(--color-accent-a), var(--color-accent-b))' }

export function Money({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="num font-bold" style={{ fontSize: size }}>
      {n2(value)}
      <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">ر.س</span>
    </span>
  )
}

export const routePath = (a: string, b: string) => `/vehicle/trips/route/${encodeURIComponent(routeKey(a, b))}`

/**
 * قسم «تكلفة المشاوير» داخل صيانة السيارة: خريطة أماكنك، بدء مشوار (أو المشوار
 * الجاري بمحطاته)، أماكن العمل، أعلى المسارات تكلفة، وآخر المشاوير.
 */
export function TripCostSection({ onOpen, onExpandMap, freshPlaceId, selectedPlace }: { onOpen: (s: TripSheetState) => void; onExpandMap: (sel: string) => void; freshPlaceId?: string | null; selectedPlace?: string | null }) {
  const navigate = useNavigate()
  const { mapPlaces, activeJourney, routeOf, perKmFor, workPerKm, routes, workPlaces, tripJourneys, place } = useTripData()
  const [sel, setSel] = useState<string>(selectedPlace ?? freshPlaceId ?? WORK_PLACE_ID)
  const mapRef = useRef<TripMapHandle>(null)
  const selected = mapPlaces.some((p) => p.id === sel) ? sel : WORK_PLACE_ID

  // ---------- الخريطة ----------
  let map: ReactNode
  let info: ReactNode
  if (activeJourney) {
    const path = activeJourney.mode === 'quick' ? [activeJourney.stops[0].placeId, activeJourney.viaPlaceId ?? ''] : activeJourney.stops.map((s) => s.placeId)
    map = <TripMap ref={mapRef} places={mapPlaces} path={path} tap="none" />
    info = (
      <>
        <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px]" style={{ background: soft(VEHICLE) }}>
          <span className="qb-trip-pulse h-2 w-2 rounded-full" style={{ background: VEHICLE }} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold">المشوار الجاري</span>
          <span className="block text-[11px] text-[var(--color-text-3)]">المحطات مرقّمة · المسافة من العداد</span>
        </span>
      </>
    )
  } else {
    const route = routeOf(HOME_PLACE_ID, selected)
    const pk = perKmFor(route ?? { isWork: !!place(selected)?.isWork })
    const ghosts = routes.filter((r) => r.a === HOME_PLACE_ID && r.b !== selected && mapPlaces.some((p) => p.id === r.b)).map((r) => [r.a, r.b] as [string, string])
    map = (
      <TripMap
        ref={mapRef}
        places={mapPlaces}
        from={HOME_PLACE_ID}
        to={selected}
        car={place(selected)?.isWork ? 'loop' : 'go'}
        label={route ? `${n1(route.oneWay)} كم${pk ? ` · ${n2(route.oneWay * pk.total)} ر.س` : ''}` : 'ما سُجّل بعد'}
        ghosts={ghosts}
        freshId={freshPlaceId}
        onPlace={(id) => {
          haptic('tick')
          setSel(id === HOME_PLACE_ID ? WORK_PLACE_ID : id)
        }}
      />
    )
    const P = place(selected)!
    info = (
      <>
        <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px]" style={P.isWork ? { background: soft(WORK), color: WORK } : { background: 'var(--color-surface-high)', color: 'var(--color-text-2)' }}>
          <TripIcon name={P.icon} size={16} />
        </span>
        <button type="button" disabled={!route} onClick={() => navigate(routePath(HOME_PLACE_ID, selected))} className="min-w-0 flex-1 text-right">
          <span className="block truncate text-[13px] font-semibold">المنزل ↔ {P.name}</span>
          <span className="block text-[11px] text-[var(--color-text-3)]">{route ? `${timesCount(route.trips)} · اضغط للسجل` : 'أول مشوار له يحسب المسافة'}</span>
        </button>
        <button
          type="button"
          aria-label="تعديل المكان"
          onClick={() => onOpen({ kind: 'place', id: selected })}
          className="qb-press grid h-[30px] w-[30px] flex-none place-items-center rounded-full border border-[var(--color-border-strong)] bg-white/[0.06] text-[var(--color-text-2)]"
        >
          <EditGlyph />
        </button>
        {route && pk ? (
          <span className="flex-none text-left">
            <Money value={route.both * pk.total} />
            <span className="block text-[10.5px] text-[var(--color-text-3)]">ذهاب وعودة</span>
          </span>
        ) : route ? (
          <span className="num flex-none text-[14px] font-bold">{n1(route.oneWay)} كم</span>
        ) : null}
      </>
    )
  }

  const month = localIso(new Date()).slice(0, 7)
  const ranked = routes
    .map((r) => {
      const p = routePeriod(r, month)
      const pk = perKmFor(r)
      return { r, ...p, cost: pk ? p.km * pk.total : null }
    })
    .filter((x) => x.trips > 0)
    .sort((x, y) => (y.cost ?? y.km) - (x.cost ?? x.km))
  const monthTotal = ranked.reduce((s, x) => s + (x.cost ?? 0), 0)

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
            <div className="text-[10.5px] text-[var(--color-text-3)]">{activeJourney ? 'المشوار الجاري' : 'النقطة الزرقاء الصغيرة = مكان عمل'}</div>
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
              <span className="num">{mapPlaces.length}</span>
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

      {activeJourney ? (
        <ActiveCard journey={activeJourney} onOpen={onOpen} />
      ) : (
        <button type="button" onClick={() => onOpen({ kind: 'start' })} className="qb-press flex h-[50px] w-full items-center justify-center gap-2 rounded-[17px] text-[14px] font-semibold text-[var(--color-on-accent)]" style={WHITE_BTN}>
          <TripIcon name="play" size={16} />
          بدء مشوار
        </button>
      )}

      {workPlaces.length > 0 && (
        <>
          <div className="mb-2.5 mt-6 flex items-center justify-between px-1">
            <div className="qb-section-title">أماكن العمل</div>
            <span className="text-[11.5px] text-[var(--color-text-3)]">اضغط للتفاصيل</span>
          </div>
          {workPlaces.map((w) => (
            <WorkPlaceCard key={w.placeId} w={w} />
          ))}
        </>
      )}

      {ranked.length > 0 && (
        <>
          <div className="mb-2.5 mt-6 flex items-center justify-between px-1">
            <div className="qb-section-title">مساراتي</div>
            <button type="button" onClick={() => navigate('/vehicle/trips/routes')} className="qb-press inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--color-text-2)]">
              الكل · <span className="num">{routes.length}</span>
              <TripIcon name="chevL" size={13} />
            </button>
          </div>
          {workPerKm && (
            <Hint icon="route" color={VEHICLE}>
              مشاوير هالشهر <b className="num">{n2(monthTotal)}</b> ر.س · الأعلى تكلفة:
            </Hint>
          )}
          <div className="qb-card mt-2 overflow-hidden">
            {ranked.slice(0, 3).map((x, i) => (
              <RouteRow key={x.r.key} a={x.r.a} b={x.r.b} sub={`${timesCount(x.trips)} هالشهر · ${n1(x.r.oneWay)} كم`} cost={x.cost} km={x.km} share={(x.cost ?? x.km) / (ranked[0].cost ?? ranked[0].km)} divider={i > 0} />
            ))}
          </div>
        </>
      )}

      {tripJourneys.length > 0 && <RecentJourneys onOpen={onOpen} />}
    </section>
  )
}

export function RouteRow({ a, b, sub, cost, km, share, divider, badge, pct }: { a: string; b: string; sub: string; cost: number | null; km: number; share: number; divider?: boolean; badge?: boolean; pct?: number }) {
  const navigate = useNavigate()
  const { placeName } = useTripData()
  return (
    <button type="button" onClick={() => navigate(routePath(a, b))} className={`qb-press flex w-full items-center gap-3 px-3.5 py-3 text-right ${divider ? 'border-t border-[var(--color-border)]' : ''}`}>
      <PairIcons a={a} b={b} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-[13.5px] font-semibold">
          <span className="truncate">
            {placeName(a)} ↔ {placeName(b)}
          </span>
          {badge && (
            <span className="flex-none rounded-full px-[7px] py-px text-[10px] font-semibold" style={{ background: soft(WORK), color: WORK }}>
              عمل
            </span>
          )}
        </span>
        <span className="num mt-0.5 block truncate text-[11px] text-[var(--color-text-3)]">{sub}</span>
        <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-[var(--color-surface-high)]">
          <i className="block h-full rounded-full" style={{ width: `${Math.max(3, Math.min(100, share * 100))}%`, background: VEHICLE, transition: 'width .5s cubic-bezier(.22,1,.36,1)' }} />
        </span>
      </span>
      <span className="flex-none text-left">
        {cost !== null ? <Money value={cost} /> : <span className="num text-[14px] font-bold">{n1(km)} كم</span>}
        {pct !== undefined && <span className="num mt-0.5 block text-[11px] text-[var(--color-text-3)]">{Math.round(pct * 100)}%</span>}
      </span>
    </button>
  )
}

function WorkPlaceCard({ w }: { w: ReturnType<typeof useTripData>['workPlaces'][number] }) {
  const navigate = useNavigate()
  const { place } = useTripData()
  const P = place(w.placeId)!
  const r = w.route
  return (
    <button type="button" disabled={!r} onClick={() => navigate(routePath(HOME_PLACE_ID, w.placeId))} className="qb-card-elevated qb-press mb-2 block w-full p-4 text-right">
      <span className="flex items-center gap-3">
        <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[14px]" style={{ background: soft(WORK), color: WORK }}>
          <TripIcon name={P.icon} size={19} width={1.8} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14.5px] font-semibold">{P.name}</span>
          <span className="block text-[11px] text-[var(--color-text-3)]">
            مكان عمل · <span className="num">{dayCount(w.workDays)}</span> بالأسبوع
          </span>
        </span>
        {w.dailyCost !== null ? (
          <span className="flex-none text-left">
            <span className="num block text-[20px] font-bold">
              {n2(w.dailyCost)}
              <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">ر.س</span>
            </span>
            <span className="block text-[10.5px] text-[var(--color-text-3)]">باليوم</span>
          </span>
        ) : w.dailyKm !== null ? (
          <span className="num flex-none text-[16px] font-bold">{n1(w.dailyKm)} كم</span>
        ) : null}
      </span>
      {r ? (
        <span className="mt-3 flex gap-3.5 text-[11.5px] text-[var(--color-text-2)]">
          {r.go && (
            <span>
              ذهاب <b className="num text-[var(--color-text)]">{n1(r.go.mean)}</b> كم
            </span>
          )}
          {r.back && (
            <span>
              عودة <b className="num text-[var(--color-text)]">{n1(r.back.mean)}</b> كم
            </span>
          )}
          {!r.go && !r.back && r.roundTrip && (
            <span>
              ذهاب وعودة <b className="num text-[var(--color-text)]">{n1(r.roundTrip.mean)}</b> كم
            </span>
          )}
          {w.monthCost !== null && (
            <span className="ms-auto">
              بالشهر <b className="num text-[var(--color-text)]">{n0(w.monthCost)}</b> ر.س
            </span>
          )}
        </span>
      ) : (
        <span className="mt-2.5 block text-[11.5px] text-[var(--color-text-3)]">ما سجّلت مشوار له بعد. ابدأ مشوار من المنزل ووصّله.</span>
      )}
      {r && !w.dailyCost && <NoRateHint />}
    </button>
  )
}

function ActiveCard({ journey, onOpen }: { journey: ActiveJourney; onOpen: (s: TripSheetState) => void }) {
  const { placeName, place, perKmFor, isWorkRoute, cancelJourney, finishActiveJourney } = useTripData()
  const [confirm, setConfirm] = useState(false)
  const stops = journey.stops
  const n = stops.length
  const quick = journey.mode === 'quick'
  const soFar = stops[n - 1].km - stops[0].km
  const started = new Date(journey.startedAt)

  return (
    <div className="qb-card-elevated p-4" style={{ borderColor: soft(VEHICLE, 35) }}>
      <div className="flex items-center gap-3">
        <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[14px]" style={{ background: soft(VEHICLE), color: VEHICLE }}>
          <TripIcon name="route" size={20} width={1.8} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">مشوار جاري</span>
          <span className="block text-[11px] text-[var(--color-text-3)]">
            {quick ? `سريع · ${placeName(journey.viaPlaceId ?? '')} ذهاب وعودة` : 'بمحطات · كل وصول جزء بمساره'} · بدأ{' '}
            <span className="num">{started.toLocaleTimeString('ar-SA-u-nu-latn', { hour: 'numeric', minute: '2-digit' })}</span>
            {started.toDateString() !== new Date().toDateString() && <> · {formatDate(journey.startedAt.slice(0, 10))}</>}
          </span>
        </span>
        <span className="inline-flex h-[22px] items-center gap-1.5 rounded-full px-2 text-[10.5px] font-semibold" style={{ background: soft(VEHICLE), color: VEHICLE }}>
          <span className="qb-trip-pulse h-1.5 w-1.5 rounded-full" style={{ background: VEHICLE }} />
          جاري
        </span>
      </div>

      <div className="mt-3.5 flex flex-col">
        {stops.map((s, i) => {
          const leg = i > 0 ? s.km - stops[i - 1].km : 0
          const pk = i > 0 ? perKmFor({ isWork: isWorkRoute(stops[i - 1].placeId, s.placeId) }) : null
          return (
            <div key={i}>
              <div className="relative flex gap-3 pb-3">
                <span className="absolute bottom-0 top-[28px] w-px" style={{ right: 13.5, background: VEHICLE }} />
                <span className="z-[1] grid h-[28px] w-[28px] flex-none place-items-center rounded-full" style={{ background: VEHICLE, color: '#0a0a0c' }}>
                  <TripIcon name={place(s.placeId)?.icon ?? 'pin'} size={13} />
                </span>
                <span className="flex min-h-[28px] flex-1 items-center justify-between">
                  <span>
                    <span className="block text-[13px] font-semibold">{placeName(s.placeId)}</span>
                    <span className="block text-[10.5px] text-[var(--color-text-3)]">{i === 0 ? 'البداية' : 'وصلت'}</span>
                  </span>
                  <span className="text-left">
                    <span className="num block text-[13px] font-semibold">{n0(s.km)}</span>
                    {i > 0 && (
                      <span className="num block text-[11px] font-semibold" style={{ color: VEHICLE }}>
                        +{n1(leg)} كم
                      </span>
                    )}
                  </span>
                </span>
              </div>
              {i > 0 && i < n && (
                <span className="num -mt-1 mb-2.5 ms-10 inline-flex h-6 items-center rounded-full border px-2.5 text-[10.5px] font-semibold" style={{ color: VEHICLE, borderColor: soft(VEHICLE, 25), background: soft(VEHICLE, 10) }}>
                  {placeName(stops[i - 1].placeId)} ↔ {placeName(s.placeId)}
                  {pk ? ` · ${n2(leg * pk.total)} ر.س` : ''}
                </span>
              )}
            </div>
          )
        })}
        <div className="flex gap-3">
          <span className="grid h-[28px] w-[28px] flex-none place-items-center rounded-full border-2 border-dashed" style={{ borderColor: VEHICLE, color: VEHICLE }}>
            <TripIcon name="pin" size={13} />
          </span>
          <span className="flex min-h-[28px] flex-1 flex-col justify-center">
            <span className="text-[13px] font-semibold" style={{ color: VEHICLE }}>
              {quick ? `الرجوع لـ${placeName(stops[0].placeId)}` : 'المحطة الجاية'}
            </span>
            <span className="text-[10.5px] text-[var(--color-text-3)]">{quick ? 'سجّل العداد لما ترجع' : 'اضغط «وصلت» واختر المكان'}</span>
          </span>
        </div>
      </div>

      {n > 1 && (
        <div className="mt-3 flex items-center justify-between rounded-[16px] border border-[var(--color-border)] bg-white/[0.035] px-3 py-2.5 text-[11.5px] text-[var(--color-text-2)]">
          <span>
            حتى الآن <b className="num text-[var(--color-text)]">{n1(soFar)}</b> كم · {legsCount(n - 1)}
          </span>
        </div>
      )}

      <div className="mt-3.5 grid gap-2" style={{ gridTemplateColumns: quick ? '1fr' : '1.5fr 1fr' }}>
        <button type="button" onClick={() => onOpen({ kind: 'arrive' })} className="qb-press flex h-[50px] items-center justify-center gap-2 rounded-[17px] text-[14px] font-semibold text-[var(--color-on-accent)]" style={WHITE_BTN}>
          <TripIcon name="pin" size={15} />
          {quick ? 'رجعت' : 'وصلت'}
        </button>
        {!quick && (
          <button
            type="button"
            disabled={n < 2}
            onClick={() => {
              const j = finishActiveJourney()
              if (j) onOpen({ kind: 'result', journey: j })
            }}
            className="qb-press h-[50px] rounded-[17px] border border-[var(--color-border-strong)] bg-white/[0.06] text-[14px] font-semibold disabled:opacity-35"
          >
            إنهاء
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => {
          if (!confirm) {
            haptic('tick')
            setConfirm(true)
            return
          }
          haptic('warning')
          cancelJourney()
        }}
        className="mt-2.5 w-full text-center text-[12px] font-semibold"
        style={{ color: confirm ? 'var(--color-expense)' : 'var(--color-text-3)' }}
      >
        {confirm ? 'اضغط مرة ثانية لإلغاء المشوار بدون حفظ' : 'إلغاء المشوار'}
      </button>
    </div>
  )
}

function RecentJourneys({ onOpen }: { onOpen: (s: TripSheetState) => void }) {
  const { tripJourneys, placeName } = useTripData()
  const costOf = useJourneyCost()
  const list = [...tripJourneys].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '')).slice(0, 12)
  return (
    <>
      <div className="mb-2.5 mt-6 flex items-center justify-between px-1">
        <div className="qb-section-title">آخر المشاوير</div>
        <span className="text-[11.5px] text-[var(--color-text-3)]">اضغط للتعديل</span>
      </div>
      <div className="qb-card overflow-hidden">
        {list.map((j, i) => {
          const km = journeyKm(j)
          const cost = costOf(j)
          const legs = legsOf(j)
          const names = j.mode === 'quick' ? `${placeName(j.stops[0].placeId)} ↔ ${placeName(j.viaPlaceId ?? '')}` : j.stops.map((s) => placeName(s.placeId)).join(' ← ')
          const excluded = legs.length > 0 && legs.every((l) => l.excluded)
          return (
            <button key={j.id} type="button" onClick={() => onOpen({ kind: 'edit', journeyId: j.id })} className={`qb-press flex w-full items-center gap-3 px-3.5 py-3 text-right ${i ? 'border-t border-[var(--color-border)]' : ''}`} style={excluded ? { opacity: 0.6 } : undefined}>
              <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[14px]" style={{ background: soft(VEHICLE), color: VEHICLE }}>
                <TripIcon name="route" size={18} width={1.8} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold leading-snug">{names}</span>
                <span className="num mt-[3px] block truncate text-[11px] text-[var(--color-text-3)]">
                  {formatDate(j.date)} · {j.mode === 'quick' ? 'سريع' : legsCount(legs.length)} · {n1(km)} كم{excluded ? ' · مستبعد' : ''}
                </span>
              </span>
              <span className="flex-none text-left">
                {cost ? <Money value={cost.total} /> : <span className="num text-[14px] font-bold">{n1(km)} كم</span>}
                <span className="mt-0.5 flex items-center justify-end gap-1 text-[10.5px] text-[var(--color-text-3)]">
                  <EditGlyph />
                  تعديل
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </>
  )
}
