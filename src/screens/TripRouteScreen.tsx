import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ScreenScroll } from '../components/ScreenScroll'
import { ScreenHeader } from '../components/ScreenHeader'
import { EmptyState } from '../components/ui'
import { TripIcon } from '../components/trips/TripIcons'
import { TripMap } from '../components/trips/TripMap'
import { PairIcons, TripEditJourneySheet } from '../components/trips/TripSheets'
import { ACCURACY_META, dayCount, FUEL, n0, n1, n2, soft, timesCount, useTripData, VEHICLE, WORK } from '../components/trips/useTripData'
import { haptic } from '../lib/haptics'
import { notify } from '../lib/notify'
import { formatDate } from '../lib/format'
import { localIso } from '../lib/homeFeed'
import { rise } from '../lib/motion'
import { showUndoToast } from '../lib/undoToast'
import { ACCURACY_GOOD_DAYS, ACCURACY_HIGH_DAYS, calibrationStartKm, routePeriod, tripAccuracy, type TripLeg } from '../lib/trips'

const WHITE_BTN = { background: 'linear-gradient(150deg, var(--color-accent-a), var(--color-accent-b))' }

function Section({ title, meta, children, i }: { title: string; meta?: ReactNode; children: ReactNode; i: number }) {
  return (
    <section className="qb-rise mb-5" style={rise(i)}>
      <div className="mb-2.5 flex items-center justify-between px-1">
        <div className="qb-section-title">{title}</div>
        {meta}
      </div>
      {children}
    </section>
  )
}

function Check({ ok, title, desc, progress }: { ok: boolean; title: string; desc: string; progress?: string }) {
  return (
    <div className="flex items-center gap-2.5 py-2.5 [&+&]:border-t [&+&]:border-[var(--color-border)]">
      <span
        className="grid h-[22px] w-[22px] flex-none place-items-center rounded-full border-[1.5px]"
        style={ok ? { background: 'var(--color-income)', borderColor: 'var(--color-income)', color: '#0a0a0c' } : { borderColor: 'var(--color-border-strong)', color: 'transparent' }}
      >
        <TripIcon name="check" size={12} width={3} />
      </span>
      <span className="flex-1 text-[12.5px]">
        {title}
        <span className="mt-px block text-[10.5px] text-[var(--color-text-3)]">{desc}</span>
      </span>
      {progress && <span className="num text-[12px] font-semibold text-[var(--color-text-3)]">{progress}</span>}
    </div>
  )
}

/**
 * سجل مسار واحد (مكانين، الاتجاهين بسجل واحد): الذهاب والعودة كل واحد بمتوسطه،
 * مجموع الشهر، رسم كل مرة، والسجل مع استبعاد أو تعديل المشوار أو حذفه. مسار العمل
 * (المنزل ↔ مكان عمل) يضيف أيام الدوام والدقة ومعايرة الاستهلاك.
 */
export function TripRouteScreen() {
  const navigate = useNavigate()
  const { key = '' } = useParams()
  const [x, y] = decodeURIComponent(key).split('~')
  const d = useTripData()
  const { routeOf, perKmFor, place, placeName, mapPlaces, rates, calibration, updateTripSettings, fuelLogs, vehicleOdometerKm, updateTripPlace, setLegExcluded, deleteJourney } = d
  const route = x && y ? routeOf(x, y) : null
  const [openRow, setOpenRow] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)

  if (!route) {
    return (
      <ScreenScroll header={<ScreenHeader title="المسار" onBack={() => navigate(-1)} />}>
        <EmptyState title="ما فيه مشاوير لهالمسار" desc="لو عدّلت آخر مشوار له، انتقل لمسار ثاني." actionLabel="رجوع" onAction={() => navigate(-1)} />
      </ScreenScroll>
    )
  }

  const { a, b } = route
  const A = place(a)
  const B = place(b)
  const pk = perKmFor(route)
  const month = localIso(new Date()).slice(0, 7)
  const thisMonth = routePeriod(route, month)
  const workPlace = route.isWork ? B : undefined
  const workDays = workPlace?.workDays ?? 5
  const accuracy = tripAccuracy(route.journeys, calibration.status === 'done')
  const meta = ACCURACY_META[accuracy]
  const lvIdx = { low: 0, mid: 1, high: 2 }[accuracy]
  const daily = route.both
  const dailyCost = pk ? daily * pk.total : null

  const legs = [...route.legs].sort((p, q) => q.date.localeCompare(p.date) || q.journeyId.localeCompare(p.journeyId) || q.index - p.index)
  const bars = [...legs].reverse().slice(-16)
  const barKm = (l: TripLeg) => (l.roundTrip ? l.km / 2 : l.km)
  const maxKm = Math.max(1, ...bars.map(barKm)) * 1.15
  const legTitle = (l: TripLeg) => (l.roundTrip ? 'ذهاب وعودة (سريع)' : `${placeName(l.from)} ← ${placeName(l.to)}`)
  const rowId = (l: TripLeg) => `${l.journeyId}-${l.index}`

  function removeJourney(id: string) {
    const removed = deleteJourney(id)
    if (!removed) return
    haptic('warning')
    setOpenRow(null)
    showUndoToast('تم حذف المشوار', (data) => data.restoreJourney(removed))
  }

  return (
    <ScreenScroll header={<ScreenHeader title={`${A?.name ?? ''} ↔ ${B?.name ?? ''}`} onBack={() => navigate(-1)} />}>
      {editing && <TripEditJourneySheet journeyId={editing} onClose={() => setEditing(null)} />}
      <div className="-mt-3 mb-3 flex items-center gap-2 text-[12px] text-[var(--color-text-3)]">
        <PairIcons a={a} b={b} size={26} />
        <span>
          {timesCount(route.trips)} مسجّلة{route.isWork ? ' · مسار عمل' : ''}
        </span>
      </div>

      <div className="qb-rise mb-2.5" style={rise(0)}>
        <TripMap places={mapPlaces} from={a} to={b} car="loop" tap="none" />
      </div>

      <div className="qb-rise mb-2 grid grid-cols-2 gap-2" style={rise(1)}>
        <DirTile icon={A?.icon ?? 'pin'} label={`${placeName(a)} ← ${placeName(b)}`} stat={route.go} pk={pk?.total ?? null} />
        <DirTile icon={B?.icon ?? 'pin'} label={`${placeName(b)} ← ${placeName(a)}`} stat={route.back} pk={pk?.total ?? null} />
      </div>
      {route.roundTrip && (
        <div className="qb-rise mb-2 flex items-center justify-between rounded-[16px] border border-[var(--color-border)] bg-white/[0.035] px-3 py-2.5 text-[11.5px] text-[var(--color-text-2)]" style={rise(1)}>
          <span>ذهاب وعودة (سريع) · {timesCount(route.roundTrip.n)}</span>
          <span className="num font-semibold text-[var(--color-text)]">{n1(route.roundTrip.mean)} كم</span>
        </div>
      )}

      <div className="qb-card-elevated qb-rise mb-5 grid grid-cols-3 gap-2 p-4" style={rise(2)}>
        <div>
          <div className="text-[10.5px] text-[var(--color-text-3)]">ذهاب وعودة</div>
          <div className="num mt-1 text-[17px] font-bold">
            {dailyCost !== null ? n2(dailyCost) : n1(daily)}
            <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">{dailyCost !== null ? 'ر.س' : 'كم'}</span>
          </div>
        </div>
        <div>
          <div className="text-[10.5px] text-[var(--color-text-3)]">هالشهر</div>
          <div className="num mt-1 text-[17px] font-bold">
            {pk ? n2(thisMonth.km * pk.total) : n1(thisMonth.km)}
            <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">{pk ? 'ر.س' : 'كم'}</span>
          </div>
        </div>
        <div>
          <div className="text-[10.5px] text-[var(--color-text-3)]">مرات هالشهر</div>
          <div className="num mt-1 text-[17px] font-bold">{thisMonth.trips}</div>
        </div>
      </div>

      {route.isWork && workPlace && (
        <Section i={3} title="يوم الدوام" meta={<span className="text-[11.5px] text-[var(--color-text-3)]">{workPlace.name}</span>}>
          <div className="qb-card overflow-hidden">
            <div className="grid grid-cols-2 gap-2 p-3.5">
              <div>
                <div className="text-[10.5px] text-[var(--color-text-3)]">الشهر تقريبًا</div>
                <div className="num mt-1 text-[19px] font-bold">
                  {dailyCost !== null ? n0((dailyCost * workDays * 52) / 12) : '—'}
                  <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">ر.س</span>
                </div>
              </div>
              <div>
                <div className="text-[10.5px] text-[var(--color-text-3)]">السنة تقريبًا</div>
                <div className="num mt-1 text-[19px] font-bold">
                  {dailyCost !== null ? n0(dailyCost * workDays * 52) : '—'}
                  <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">ر.س</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 border-t border-[var(--color-border)] px-3.5 py-3">
              <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px]" style={{ background: soft(WORK), color: WORK }}>
                <TripIcon name="cal" size={16} />
              </span>
              <span className="flex-1">
                <span className="block text-[13.5px] font-semibold">أيام الدوام بالأسبوع</span>
                <span className="block text-[11px] text-[var(--color-text-3)]">{dayCount(workDays)} · للتقدير الشهري والسنوي</span>
              </span>
              <span dir="ltr" className="flex items-center gap-1.5">
                <button type="button" aria-label="أقل" onClick={() => updateTripPlace(workPlace.id, { workDays: Math.max(1, workDays - 1) })} className="qb-press grid h-8 w-8 place-items-center rounded-full bg-white/[0.07]">
                  <TripIcon name="minus" size={14} width={2.6} />
                </button>
                <b className="num min-w-[22px] text-center text-[15px]">{workDays}</b>
                <button type="button" aria-label="أكثر" onClick={() => updateTripPlace(workPlace.id, { workDays: Math.min(7, workDays + 1) })} className="qb-press grid h-8 w-8 place-items-center rounded-full bg-white/[0.07]">
                  <TripIcon name="plus" size={14} width={2.6} />
                </button>
              </span>
            </div>
          </div>
        </Section>
      )}

      {route.isWork && (
        <Section
          i={4}
          title="الدقة"
          meta={
            <span className="inline-flex h-[22px] items-center gap-1.5 rounded-full px-2 text-[10.5px] font-semibold" style={{ background: soft(meta.color), color: meta.color }}>
              <i className="h-1.5 w-1.5 rounded-full" style={{ background: meta.color }} />
              {meta.label}
            </span>
          }
        >
          <div className="qb-card p-3.5">
            <div className="mb-1.5 mt-1 grid grid-cols-3 gap-1">
              {[0, 1, 2].map((i) => (
                <i key={i} className="h-1.5 rounded-full" style={{ background: i <= lvIdx ? meta.color : 'var(--color-surface-high)', transition: 'background .4s' }} />
              ))}
            </div>
            <div className="grid grid-cols-3 text-center text-[10.5px] text-[var(--color-text-3)]">
              {(['low', 'mid', 'high'] as const).map((k, i) => (
                <span key={k} className={i === lvIdx ? 'font-semibold text-[var(--color-text)]' : ''}>
                  {ACCURACY_META[k].label}
                </span>
              ))}
            </div>
            <div className="mt-2.5">
              <Check ok={route.journeys >= ACCURACY_GOOD_DAYS} title={`${ACCURACY_GOOD_DAYS} أيام مسجّلة`} desc="لدقة «جيد» في المسافة" progress={`${Math.min(route.journeys, ACCURACY_GOOD_DAYS)}/${ACCURACY_GOOD_DAYS}`} />
              <Check ok={route.journeys >= ACCURACY_HIGH_DAYS} title={`${ACCURACY_HIGH_DAYS} أيام مسجّلة`} desc="عدادك بدون كسور، والمتوسط يلغي فرق التقريب" progress={`${Math.min(route.journeys, ACCURACY_HIGH_DAYS)}/${ACCURACY_HIGH_DAYS}`} />
              <Check ok={calibration.status === 'done'} title="معايرة الاستهلاك بالخزان" desc="كم/لتر خاص بمشاوير العمل بدل معدل كل المشاوير" progress={calibration.status === 'done' ? 'تم' : undefined} />
            </div>
          </div>
        </Section>
      )}

      <Section i={5} title="كل مرة" meta={<span className="text-[11.5px] text-[var(--color-text-3)]">الأحدث يمين</span>}>
        <div className="qb-card p-3.5">
          <div dir="ltr" className="relative flex h-[84px] items-end gap-[5px]">
            {bars.map((l) => (
              <div
                key={rowId(l)}
                className="flex-1 rounded-t-[6px] rounded-b-[3px]"
                style={{
                  height: `${(barKm(l) / maxKm) * 100}%`,
                  transformOrigin: 'bottom',
                  animation: 'qb-col-grow 600ms cubic-bezier(.22,1,.36,1) both',
                  ...(l.excluded
                    ? { background: 'repeating-linear-gradient(135deg, var(--color-surface-high) 0 4px, transparent 4px 8px)', border: '1px dashed var(--color-border-strong)' }
                    : { background: soft(l.from === b && !l.roundTrip ? WORK : VEHICLE, 55) }),
                }}
              />
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-3.5 text-[11px] text-[var(--color-text-2)]">
            <span className="inline-flex items-center gap-1.5">
              <i className="h-[7px] w-[7px] rounded-full" style={{ background: soft(VEHICLE, 55) }} />
              {placeName(a)} ← {placeName(b)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="h-[7px] w-[7px] rounded-full" style={{ background: soft(WORK, 55) }} />
              {placeName(b)} ← {placeName(a)}
            </span>
            {route.roundTrip && <span>السريع: نص المسافة</span>}
          </div>
        </div>
      </Section>

      <Section i={5} title="السجل" meta={<span className="num text-[11.5px] text-[var(--color-text-3)]">{timesCount(legs.length)}</span>}>
        <div className="qb-card overflow-hidden">
          {legs.map((l, i) => {
            const open = openRow === rowId(l)
            return (
              <div key={rowId(l)} className={i ? 'border-t border-[var(--color-border)]' : ''}>
                <button
                  type="button"
                  onClick={() => {
                    haptic('tick')
                    setOpenRow(open ? null : rowId(l))
                  }}
                  className="flex w-full items-center gap-3 px-3.5 py-3 text-right"
                  style={l.excluded ? { opacity: 0.6 } : undefined}
                >
                  <span className="grid h-[22px] w-[22px] flex-none place-items-center rounded-[7px] bg-[var(--color-surface-high)] text-[var(--color-text-2)]">
                    <TripIcon name={l.roundTrip ? 'route' : l.from === a ? 'chevL' : 'chevR'} size={12} width={2.4} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                      <span className="truncate">{legTitle(l)}</span>
                      {l.excluded && <span className="flex-none rounded-full bg-[var(--color-surface-high)] px-[7px] py-px text-[10px] font-semibold text-[var(--color-text-2)]">مستبعد</span>}
                    </span>
                    <span className="num mt-0.5 block text-[11px] text-[var(--color-text-3)]">
                      {formatDate(l.date)} · {n1(l.km)} كم
                    </span>
                  </span>
                  <span className="flex-none text-left">
                    {pk ? (
                      <span className="num block text-[14px] font-bold">
                        {n2(l.km * pk.total)}
                        <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">ر.س</span>
                      </span>
                    ) : (
                      <span className="num block text-[14px] font-bold">{n1(l.km)} كم</span>
                    )}
                    {pk && <span className="num mt-0.5 block text-[11px] text-[var(--color-text-3)]">{n1(l.km / pk.kmPerLiter)} لتر</span>}
                  </span>
                </button>
                <div className="grid" style={{ gridTemplateRows: open ? '1fr' : '0fr', transition: 'grid-template-rows 420ms var(--ease-out-expo)' }}>
                  <div className="overflow-hidden">
                    <div className="flex gap-1.5 px-3.5 pb-3.5" style={{ opacity: open ? 1 : 0, transition: 'opacity 250ms ease' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setLegExcluded(l.journeyId, l.index, !l.excluded)
                          setOpenRow(null)
                        }}
                        className="qb-press h-[38px] flex-1 rounded-[13px] border border-[var(--color-border-strong)] bg-white/[0.05] text-[12px] font-semibold"
                      >
                        {l.excluded ? 'إرجاع للمتوسط' : 'استبعاد'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenRow(null)
                          setEditing(l.journeyId)
                        }}
                        className="qb-press h-[38px] flex-1 rounded-[13px] border border-[var(--color-border-strong)] bg-white/[0.05] text-[12px] font-semibold"
                      >
                        تعديل المشوار
                      </button>
                      <button type="button" onClick={() => removeJourney(l.journeyId)} className="qb-press h-[38px] flex-1 rounded-[13px] text-[12px] font-semibold" style={{ background: soft('var(--color-expense)', 14), color: 'var(--color-expense)' }}>
                        حذف
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
        <div className="mt-2 px-1 text-[11px] leading-relaxed text-[var(--color-text-3)]">اخترت مكان غلط؟ «تعديل المشوار» ينقل أجزاءه لمساراتها الصحيحة. الحذف يحذف المشوار كامل مع تراجع.</div>
      </Section>

      {route.isWork && (
        <>
      <Section i={6} title="الاستهلاك" meta={pk && <span className="num text-[11.5px] text-[var(--color-text-3)]">{n1(pk.kmPerLiter)} كم/لتر</span>}>
        <div className="qb-card p-3.5">
          {calibration.status === 'done' ? (
            <>
              <Row icon="check" color="var(--color-income)" title="معايَر لمشاوير العمل" sub={`${formatDate(calibration.fromDate)} ← ${formatDate(calibration.toDate)} · ${n0(calibration.km)} كم · ${n1(calibration.liters)} لتر`} />
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-[16px] border border-[var(--color-border)] bg-white/[0.035] px-3 py-2.5">
                  <div className="text-[10.5px] text-[var(--color-text-3)]">مشاوير العمل</div>
                  <div className="num mt-1 text-[16px] font-bold" style={{ color: 'var(--color-income)' }}>
                    {n1(calibration.kmPerLiter)}
                    <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">كم/لتر</span>
                  </div>
                </div>
                <div className="rounded-[16px] border border-[var(--color-border)] bg-white/[0.035] px-3 py-2.5">
                  <div className="text-[10.5px] text-[var(--color-text-3)]">كل المشاوير</div>
                  <div className="num mt-1 text-[16px] font-bold">
                    {rates.generalKmPerLiter ? n1(rates.generalKmPerLiter) : '—'}
                    <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">كم/لتر</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  updateTripSettings({ calibrationAfterKm: calibrationStartKm(fuelLogs) })
                  notify('info', 'المعايرة تبدأ من التعبئة الكاملة الجاية')
                }}
                className="qb-press mt-3 h-11 w-full rounded-[15px] border border-[var(--color-border-strong)] bg-white/[0.06] text-[13px] font-semibold"
              >
                إعادة المعايرة
              </button>
            </>
          ) : (
            <>
              <Row icon="fuel" color={FUEL} title="معدل كل المشاوير" sub="من آخر 5 فترات بين تعبئتين كاملتين" end={rates.generalKmPerLiter ? n1(rates.generalKmPerLiter) : '—'} />
              <div className="mt-3.5 border-t border-[var(--color-border)] pt-3">
                <div className="text-[13px] font-semibold">معايرة الاستهلاك بالخزان</div>
                {calibration.status === 'off' && (
                  <>
                    <Steps
                      items={['عبّ الخزان كامل وسجّل التعبئة «كاملة».', 'استخدم السيارة لمشاوير العمل بس، وسجّلها هنا.', 'عبّ كامل مرة ثانية. التطبيق يحسب كم/لتر لمشوارك.']}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        haptic('success')
                        updateTripSettings({ calibrationAfterKm: calibrationStartKm(fuelLogs) })
                        notify('success', 'المعايرة تبدأ مع التعبئة الكاملة الجاية')
                      }}
                      className="qb-press mt-2.5 h-[46px] w-full rounded-[16px] text-[13.5px] font-semibold text-[var(--color-on-accent)]"
                      style={WHITE_BTN}
                    >
                      بدء المعايرة مع التعبئة الجاية
                    </button>
                  </>
                )}
                {calibration.status !== 'off' && (
                  <>
                    <div className="mt-2 text-[12px] leading-relaxed text-[var(--color-text-2)]">
                      {calibration.status === 'waiting' ? (
                        'بانتظار تعبئة كاملة تبدأ منها. سجّلها من «تعبئة وقود» واختر «كاملة».'
                      ) : (
                        <>
                          بدأت من تعبئة {formatDate(calibration.fromDate)}
                          {vehicleOdometerKm !== null && vehicleOdometerKm > calibration.fromKm && (
                            <>
                              {' '}· مشيت <span className="num font-semibold text-[var(--color-text)]">{n0(vehicleOdometerKm - calibration.fromKm)}</span> كم
                            </>
                          )}
                          . استخدم السيارة لمشاوير العمل بس، وعبّ كامل مرة ثانية.
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => updateTripSettings({ calibrationAfterKm: null })}
                      className="qb-press mt-3 h-11 w-full rounded-[15px] border border-[var(--color-border-strong)] bg-white/[0.06] text-[13px] font-semibold"
                    >
                      إلغاء المعايرة
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </Section>

        </>
      )}
      <Section i={7} title="تكلفة الكيلومتر" meta={pk && <span className="num text-[11.5px] text-[var(--color-text-3)]">{pk.total.toFixed(3)} ر.س</span>}>
        <div className="qb-card overflow-hidden">
          <div className="px-3.5 py-3">
            <Row
              icon="fuel"
              color={FUEL}
              title="بنزين"
              sub={rates.pricePerLiter && pk ? `سعر آخر تعبئة ${rates.pricePerLiter.toFixed(2)} ÷ ${n1(pk.kmPerLiter)} كم/لتر` : 'يحتاج تعبئتين كاملتين بسعرهما'}
              end={pk ? pk.fuel.toFixed(3) : '—'}
            />
          </div>
          <div className="border-t border-[var(--color-border)] px-3.5 py-3">
            <Row
              icon="oil"
              color={VEHICLE}
              title="زيت"
              sub={
                rates.oilSource === 'none'
                  ? 'سجّل تكلفة تغيير الزيت عشان تنحسب'
                  : `آخر تغيير ${n0(rates.oilCost!)} ÷ ${n0(rates.oilKm!)} كم${rates.oilSource === 'interval' ? ' (الفاصل)' : ''}`
              }
              end={rates.oilPerKm.toFixed(3)}
            />
          </div>
        </div>
      </Section>

    </ScreenScroll>
  )
}

function DirTile({ icon, label, stat, pk }: { icon: Parameters<typeof TripIcon>[0]['name']; label: string; stat: { mean: number; err: number; n: number } | null; pk: number | null }) {
  return (
    <div className="rounded-[16px] border border-[var(--color-border)] bg-white/[0.035] px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--color-text-3)]">
        <TripIcon name={icon} size={13} />
        <span className="truncate">{label}</span>
      </div>
      {stat ? (
        <>
          <div className="num mt-1 text-[16px] font-bold">
            {pk !== null ? n2(stat.mean * pk) : n1(stat.mean)}
            <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">{pk !== null ? 'ر.س' : 'كم'}</span>
          </div>
          <div className="num mt-0.5 text-[11px] text-[var(--color-text-3)]">
            {n1(stat.mean)} كم ± {n1(stat.err)} · {timesCount(stat.n)}
          </div>
        </>
      ) : (
        <div className="mt-1.5 text-[11.5px] text-[var(--color-text-3)]">ما سجّلت هالاتجاه</div>
      )}
    </div>
  )
}

function Row({ icon, color, title, sub, end }: { icon: 'fuel' | 'oil' | 'check'; color: string; title: string; sub: string; end?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px]" style={{ background: soft(color), color }}>
        <TripIcon name={icon} size={16} width={icon === 'check' ? 2.6 : 2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-semibold">{title}</span>
        <span className="num block truncate text-[11px] text-[var(--color-text-3)]">{sub}</span>
      </span>
      {end && <span className="num flex-none text-[14px] font-bold">{end}</span>}
    </div>
  )
}

function Steps({ items }: { items: string[] }) {
  return (
    <div className="mt-2">
      {items.map((t, i) => (
        <div key={i} className="flex gap-2.5 py-1 text-[12px] leading-relaxed text-[var(--color-text-2)]">
          <span className="num mt-px grid h-5 w-5 flex-none place-items-center rounded-full bg-[var(--color-surface-high)] text-[10.5px] font-bold text-[var(--color-text)]">{i + 1}</span>
          {t}
        </div>
      ))}
    </div>
  )
}
