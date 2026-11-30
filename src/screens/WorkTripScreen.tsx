import { useNavigate } from 'react-router-dom'
import { ScreenScroll } from '../components/ScreenScroll'
import { ScreenHeader } from '../components/ScreenHeader'
import { Segmented } from '../components/ui'
import { TripIcon } from '../components/trips/TripIcons'
import { ACCURACY_META, dayCount, FUEL, n0, n1, n2, soft, useTripData, VEHICLE } from '../components/trips/useTripData'
import { haptic } from '../lib/haptics'
import { notify } from '../lib/notify'
import { formatDate } from '../lib/format'
import { rise } from '../lib/motion'
import { ACCURACY_GOOD_DAYS, ACCURACY_HIGH_DAYS, calibrationStartKm, monthlyFromDaily, tripDistance } from '../lib/trips'
import type { TripMode } from '../types'
import type { ReactNode } from 'react'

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

/** تفاصيل مشوار العمل: التكلفة، الدقة، المسافة، الاستهلاك والمعايرة، تكلفة الكيلو، والإعدادات. */
export function WorkTripScreen() {
  const navigate = useNavigate()
  const { work, workPerKm, rates, accuracy, calibration, tripSettings, updateTripSettings, tripLogs, fuelLogs, vehicleOdometerKm } = useTripData()
  const meta = ACCURACY_META[accuracy]
  const lvIdx = { low: 0, mid: 1, high: 2 }[accuracy]
  const daily = work.daily?.mean ?? 0
  const dailyCost = workPerKm ? daily * workPerKm.total : null
  const monthCost = dailyCost !== null ? monthlyFromDaily(dailyCost, tripSettings.workDaysPerWeek) : null

  // آخر 14 يوم دوام — الزمن من اليسار (الأقدم) لليمين (الأحدث).
  const history = tripLogs
    .filter((l) => l.kind === 'work')
    .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
    .slice(-14)
  const maxKm = Math.max(1, ...history.map(tripDistance)) * 1.12

  function setDays(delta: number) {
    haptic('tick')
    updateTripSettings({ workDaysPerWeek: Math.min(7, Math.max(1, tripSettings.workDaysPerWeek + delta)) })
  }

  return (
    <ScreenScroll header={<ScreenHeader title="مشوار العمل" onBack={() => navigate(-1)} />}>
      <div className="-mt-3 mb-4 text-[12px] text-[var(--color-text-3)]">البيت ← العمل ← البيت</div>

      <div className="qb-card-elevated qb-rise mb-5 grid grid-cols-3 gap-2 p-4" style={rise(0)}>
        {[
          ['اليوم', dailyCost],
          ['الشهر', monthCost],
          ['السنة', monthCost !== null ? monthCost * 12 : null],
        ].map(([k, v], i) => (
          <div key={k as string}>
            <div className="text-[11px] text-[var(--color-text-3)]">{k}</div>
            <div className="num mt-1 text-[19px] font-bold">
              {v === null ? '—' : i === 0 ? n2(v as number) : n0(v as number)}
              <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">ر.س</span>
            </div>
          </div>
        ))}
      </div>

      <Section
        i={1}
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
            <Check ok={work.days >= ACCURACY_GOOD_DAYS} title={`${ACCURACY_GOOD_DAYS} أيام مسجّلة`} desc="لدقة «جيد» في المسافة" progress={`${Math.min(work.days, ACCURACY_GOOD_DAYS)}/${ACCURACY_GOOD_DAYS}`} />
            <Check ok={work.days >= ACCURACY_HIGH_DAYS} title={`${ACCURACY_HIGH_DAYS} أيام مسجّلة`} desc="عدادك بدون كسور، والمتوسط يلغي فرق التقريب" progress={`${Math.min(work.days, ACCURACY_HIGH_DAYS)}/${ACCURACY_HIGH_DAYS}`} />
            <Check ok={calibration.status === 'done'} title="معايرة الاستهلاك بالخزان" desc="كم/لتر خاص بمشوار العمل بدل معدل كل المشاوير" progress={calibration.status === 'done' ? 'تم' : undefined} />
          </div>
        </div>
      </Section>

      <Section i={2} title="المسافة" meta={<span className="text-[11.5px] text-[var(--color-text-3)]">متوسط {dayCount(work.days)}</span>}>
        <div className="qb-card p-3.5">
          <div className="grid grid-cols-2 gap-2">
            {work.go && work.back ? (
              <>
                <DistTile icon="work" label="ذهاب" km={work.go.mean} err={work.go.err} />
                <DistTile icon="home" label="عودة" km={work.back.mean} err={work.back.err} />
              </>
            ) : (
              <>
                <DistTile icon="work" label="باليوم" km={daily} err={work.daily?.err ?? 0} />
                <div className="rounded-[16px] border border-[var(--color-border)] bg-white/[0.035] px-3 py-2.5 text-[11px] leading-relaxed text-[var(--color-text-3)]">سجّل يوم بالطريقة المفصّلة عشان يطلع الذهاب والعودة كل واحد لحاله.</div>
              </>
            )}
          </div>
          {history.length > 0 && (
            <>
              <div dir="ltr" className="relative mt-4 flex h-[92px] items-end gap-[5px] pt-1.5">
                {history.map((l) => (
                  <div
                    key={l.id}
                    className="flex-1 rounded-t-[6px] rounded-b-[3px]"
                    style={{
                      height: `${(tripDistance(l) / maxKm) * 100}%`,
                      transformOrigin: 'bottom',
                      animation: 'qb-col-grow 600ms cubic-bezier(.22,1,.36,1) both',
                      ...(l.excluded ? { background: 'repeating-linear-gradient(135deg, var(--color-surface-high) 0 4px, transparent 4px 8px)', border: '1px dashed var(--color-border-strong)' } : { background: soft(VEHICLE, 55) }),
                    }}
                  />
                ))}
                {work.daily && (
                  <div className="absolute inset-x-0 border-t border-dashed border-white/40" style={{ bottom: `${(work.daily.mean / maxKm) * 100}%` }}>
                    <span className="num absolute -top-[17px] right-0 bg-[var(--color-surface)] px-1 text-[10px] font-semibold text-[var(--color-text-2)]">{n1(work.daily.mean)} كم</span>
                  </div>
                )}
              </div>
              <div dir="ltr" className="mt-1.5 flex justify-between text-[10.5px] text-[var(--color-text-3)]">
                <span className="num">{formatDate(history[0].date)}</span>
                {history.some((l) => l.excluded) && <span>المخطّط مستبعد</span>}
                <span>الأحدث</span>
              </div>
            </>
          )}
        </div>
      </Section>

      <Section i={3} title="الاستهلاك" meta={workPerKm && <span className="num text-[11.5px] text-[var(--color-text-3)]">{n1(workPerKm.kmPerLiter)} كم/لتر</span>}>
        <div className="qb-card p-3.5">
          {calibration.status === 'done' ? (
            <>
              <Row icon="check" color="var(--color-income)" title="معايَر لمشوار العمل" sub={`${formatDate(calibration.fromDate)} ← ${formatDate(calibration.toDate)} · ${n0(calibration.km)} كم · ${n1(calibration.liters)} لتر`} />
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-[16px] border border-[var(--color-border)] bg-white/[0.035] px-3 py-2.5">
                  <div className="text-[10.5px] text-[var(--color-text-3)]">مشوار العمل</div>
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

      <Section i={4} title="تكلفة الكيلومتر" meta={workPerKm && <span className="num text-[11.5px] text-[var(--color-text-3)]">{workPerKm.total.toFixed(3)} ر.س</span>}>
        <div className="qb-card overflow-hidden">
          <div className="px-3.5 py-3">
            <Row
              icon="fuel"
              color={FUEL}
              title="بنزين"
              sub={rates.pricePerLiter && workPerKm ? `سعر آخر تعبئة ${rates.pricePerLiter.toFixed(2)} ÷ ${n1(workPerKm.kmPerLiter)} كم/لتر` : 'يحتاج تعبئتين كاملتين بسعرهما'}
              end={workPerKm ? workPerKm.fuel.toFixed(3) : '—'}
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

      <Section i={5} title="الإعدادات">
        <div className="qb-card overflow-hidden">
          <div className="flex items-center gap-3 px-3.5 py-3">
            <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px] bg-[var(--color-surface-high)] text-[var(--color-text-2)]">
              <TripIcon name="cal" size={16} />
            </span>
            <span className="flex-1">
              <span className="block text-[13.5px] font-semibold">أيام الدوام بالأسبوع</span>
              <span className="block text-[11px] text-[var(--color-text-3)]">للتقدير الشهري والسنوي</span>
            </span>
            <span dir="ltr" className="flex items-center gap-1.5">
              <button type="button" onClick={() => setDays(-1)} className="qb-press grid h-8 w-8 place-items-center rounded-full bg-white/[0.07]" aria-label="أقل">
                <TripIcon name="minus" size={14} width={2.6} />
              </button>
              <b className="num min-w-[22px] text-center text-[15px]">{tripSettings.workDaysPerWeek}</b>
              <button type="button" onClick={() => setDays(1)} className="qb-press grid h-8 w-8 place-items-center rounded-full bg-white/[0.07]" aria-label="أكثر">
                <TripIcon name="plus" size={14} width={2.6} />
              </button>
            </span>
          </div>
          <div className="border-t border-[var(--color-border)] px-3.5 py-3">
            <div className="mb-2 flex items-center gap-3">
              <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px] bg-[var(--color-surface-high)] text-[var(--color-text-2)]">
                <TripIcon name="route" size={16} />
              </span>
              <span className="flex-1">
                <span className="block text-[13.5px] font-semibold">طريقة التسجيل</span>
                <span className="block text-[11px] text-[var(--color-text-3)]">تقدر تغيّرها عند كل بدء</span>
              </span>
            </div>
            <Segmented<TripMode>
              options={[
                ['quick', 'سريع'],
                ['detailed', 'مفصّل'],
              ]}
              value={tripSettings.defaultMode}
              onChange={(m) => updateTripSettings({ defaultMode: m })}
              className=""
            />
          </div>
        </div>
      </Section>
    </ScreenScroll>
  )
}

function DistTile({ icon, label, km, err }: { icon: 'work' | 'home'; label: string; km: number; err: number }) {
  return (
    <div className="rounded-[16px] border border-[var(--color-border)] bg-white/[0.035] px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--color-text-3)]">
        <TripIcon name={icon} size={13} />
        {label}
      </div>
      <div className="num mt-1 text-[16px] font-bold">
        {n1(km)}
        <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">كم</span>
      </div>
      <div className="num mt-0.5 text-[11px] text-[var(--color-text-3)]">± {n1(err)} كم</div>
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
