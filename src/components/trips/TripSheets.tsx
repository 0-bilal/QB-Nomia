import { useState, type ReactNode } from 'react'
import { AmountPad } from '../AmountPad'
import { SheetHandle } from '../SheetHandle'
import { haptic } from '../../lib/haptics'
import { notify } from '../../lib/notify'
import { isOutlierDay, isWorkTrip, perKmCost, PLACE_ICONS, routeDistance, tripDistance, tripSteps, workTripStats } from '../../lib/trips'
import type { TripLog, TripMode, TripPlaceIcon } from '../../types'
import { TripIcon } from './TripIcons'
import { TripMap } from './TripMap'
import { FUEL, n0, n1, n2, soft, useTripData, VEHICLE } from './useTripData'

export type TripSheetState = { kind: 'start'; from: string; to: string | null } | { kind: 'reading' } | { kind: 'result'; log: TripLog } | { kind: 'place' }

// ---------- عناصر مشتركة ----------

function Shell({ title, lead, onClose, children, footer }: { title: string; lead?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  return (
    <div dir="rtl" className="fixed inset-0 z-[65] flex items-end justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[6px]" style={{ animation: 'fade-in 180ms ease-out both' }} onClick={onClose} aria-hidden="true" />
      <div
        className="relative flex max-h-[94dvh] w-full max-w-[480px] flex-col rounded-t-[32px] border-x border-t border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-5 shadow-[0_-24px_60px_-20px_rgba(0,0,0,0.85)]"
        style={{ animation: 'sheet-in 420ms var(--ease-out-expo) both' }}
      >
        <SheetHandle onDismiss={onClose} />
        <div className="min-h-0 flex-1 overflow-y-auto pb-3 [scrollbar-width:none]">
          <div className="text-center text-[17px] font-semibold">{title}</div>
          {lead && <div className="mt-0.5 text-center text-[11.5px] leading-relaxed text-[var(--color-text-3)]">{lead}</div>}
          {children}
        </div>
        {footer && <div className="safe-bottom flex-none pb-4">{footer}</div>}
        {!footer && <div className="safe-bottom flex-none pb-2" />}
      </div>
    </div>
  )
}

function Readout({ label, value, compact = false }: { label: string; value: string; compact?: boolean }) {
  const [whole, dec] = value.split('.')
  const shown = whole ? Number(whole).toLocaleString('en-US') + (dec !== undefined ? `.${dec}` : '') : '0'
  return (
    <div className={compact ? 'mt-1 text-center' : 'mt-3 text-center'}>
      <div className="text-[12px] text-[var(--color-text-2)]">{label}</div>
      <div dir="ltr" className="mt-0.5 flex items-baseline justify-center gap-2" style={{ color: VEHICLE }}>
        <span key={value} className={`num font-bold tracking-tight ${compact ? 'text-[32px] leading-tight' : 'text-[40px]'}`} style={{ animation: 'qb-pop 260ms var(--ease-spring) both' }}>
          {shown}
        </span>
        <span className="text-[15px] font-medium text-[var(--color-text-3)]">كم</span>
      </div>
    </div>
  )
}

function Pill({ tone = 'neutral', children }: { tone?: 'neutral' | 'good' | 'bad'; children: ReactNode }) {
  const c = tone === 'good' ? VEHICLE : tone === 'bad' ? 'var(--color-expense)' : null
  return (
    <span
      className="inline-flex h-[26px] items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-semibold"
      style={c ? { color: c, borderColor: soft(c, 40), background: soft(c, 12) } : { color: 'var(--color-text-2)', borderColor: 'var(--color-border-strong)', background: 'rgba(255,255,255,.06)' }}
    >
      {children}
    </span>
  )
}

function CheckGlyph() {
  return <TripIcon name="check" size={22} width={2.6} />
}

export function ModeCards({ value, onChange }: { value: TripMode; onChange: (m: TripMode) => void }) {
  const card = (m: TripMode, title: string, desc: string, points: number) => {
    const on = value === m
    return (
      <button
        key={m}
        type="button"
        onClick={() => {
          haptic('tick')
          onChange(m)
        }}
        className="qb-press rounded-[16px] border p-3 text-right transition-colors"
        style={on ? { borderColor: soft(VEHICLE, 55), background: soft(VEHICLE, 9) } : { borderColor: 'var(--color-border)', background: 'rgba(255,255,255,.035)' }}
      >
        <span className="flex items-center justify-between text-[13px] font-semibold">
          {title}
          <span className="h-4 w-4 rounded-full" style={on ? { border: `5px solid ${VEHICLE}` } : { border: '1.5px solid var(--color-border-strong)' }} />
        </span>
        <span className="mt-1 block text-[10.5px] leading-relaxed text-[var(--color-text-3)]">{desc}</span>
        <span className="mt-2 flex items-center gap-[3px]">
          {Array.from({ length: points }, (_, i) => (
            <span key={i} className="contents">
              {i > 0 && <span className="h-px flex-1" style={{ background: soft(VEHICLE, 45) }} />}
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: VEHICLE }} />
            </span>
          ))}
        </span>
      </button>
    )
  }
  return (
    <div className="mt-2.5 grid grid-cols-2 gap-2">
      {card('quick', 'سريع', 'قراءتان: خروجك من البيت ورجوعك له', 2)}
      {card('detailed', 'مفصّل', 'الذهاب والعودة كل واحد لحاله', 4)}
    </div>
  )
}

// ---------- بدء مشوار ----------

export function TripStartSheet({ initialFrom, initialTo, onClose }: { initialFrom: string; initialTo: string | null; onClose: () => void }) {
  const { tripPlaces, tripLogs, tripSettings, vehicleOdometerKm, startTrip, place } = useTripData()
  const [from, setFrom] = useState(initialFrom)
  const [to, setTo] = useState<string | null>(initialTo)
  const [picking, setPicking] = useState<'from' | 'to'>('to')
  const [mode, setMode] = useState<TripMode>(tripSettings.defaultMode)
  const [value, setValue] = useState(vehicleOdometerKm !== null ? String(vehicleOdometerKm) : '')

  const F = place(from)
  const T = place(to)
  const work = !!to && isWorkTrip(from, to)
  const avg = to && from !== to ? routeDistance(tripLogs, from, to) : null
  const v = Number(value || 0)
  const last = vehicleOdometerKm ?? 0
  const routeOk = !!to && from !== to
  const valueOk = value.trim() !== '' && v > 0 && v >= last

  function tapPlace(id: string) {
    haptic('tick')
    if (picking === 'from') {
      setFrom(id)
      setPicking('to')
    } else setTo(id)
  }

  const chip = (k: 'from' | 'to', P: typeof F, lbl: string) => (
    <button
      type="button"
      onClick={() => setPicking(k)}
      className="qb-press flex h-12 min-w-0 flex-1 items-center gap-2 rounded-[15px] border px-2.5 text-right transition-colors"
      style={picking === k ? { borderColor: soft(VEHICLE, 60), background: soft(VEHICLE, 9) } : { borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}
    >
      <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px]" style={P ? { background: soft(VEHICLE), color: VEHICLE } : { background: 'var(--color-surface-high)', color: 'var(--color-text-2)' }}>
        <TripIcon name={P ? P.icon : 'pin'} size={15} />
      </span>
      <span className="min-w-0">
        <span className="block text-[10px] text-[var(--color-text-3)]">{lbl}</span>
        <span className={`block truncate text-[12.5px] font-semibold ${P ? '' : 'text-[var(--color-text-3)]'}`}>{P ? P.name : 'اختر'}</span>
      </span>
    </button>
  )

  let kindLine: ReactNode
  if (!to) kindLine = <Line icon="pin">اضغط على مكان الوصول بالخريطة</Line>
  else if (from === to) kindLine = <Line icon="info">البداية والنهاية نفس المكان: اختر مكان وصول</Line>
  else if (work)
    kindLine = (
      <>
        <Line icon="work">
          <b className="font-semibold text-[var(--color-text)]">مشوار العمل</b> · ذهاب وعودة
        </Line>
        <ModeCards value={mode} onChange={setMode} />
      </>
    )
  else
    kindLine = (
      <Line icon="route">
        مشوار عادي ·{' '}
        {avg ? (
          <>
            متوسطه <b className="num font-semibold text-[var(--color-text)]">{n1(avg.mean)}</b> كم
          </>
        ) : (
          'أول مرة: يتسجّل متوسطه لهالمسار'
        )}
      </Line>
    )

  return (
    <Shell
      title="مشوار جديد"
      lead="من وين وإلى وين؟ اضغط على الخريطة"
      onClose={onClose}
      footer={
        <>
          <Readout label="قراءة العداد الحين" value={value} compact />
          <div className="mb-2.5 mt-0.5 flex min-h-[26px] flex-wrap justify-center gap-2">
            {value.trim() !== '' &&
              (vehicleOdometerKm === null ? null : v === last ? (
                <Pill>نفس آخر قراءة مسجّلة</Pill>
              ) : v > last ? (
                <Pill tone="good">+{n0(v - last)} كم من آخر قراءة · يتحدث العداد</Pill>
              ) : (
                <Pill tone="bad">أقل من آخر قراءة {n0(last)}</Pill>
              ))}
          </div>
        <AmountPad
          value={value}
          onChange={setValue}
          color={VEHICLE}
          action={{
            label: 'بدء المشوار',
            icon: <TripIcon name="play" size={20} />,
            color: VEHICLE,
            disabled: !routeOk || !valueOk,
            onPress: () => {
              startTrip({ fromPlaceId: from, toPlaceId: to!, mode, odometerKm: v })
              notify('success', work ? 'بدأ يوم الدوام' : 'بدأ المشوار')
              onClose()
            },
          }}
        />
        </>
      }
    >
      <div className="mb-2.5 mt-3 flex items-center gap-1.5">
        {chip('from', F, 'من')}
        <span className="text-[var(--color-text-3)]">
          <TripIcon name="chevL" size={16} />
        </span>
        {chip('to', T, 'إلى')}
      </div>
      <TripMap places={tripPlaces} from={from} to={to} car={work ? 'loop' : 'go'} tap="pick" onPlace={tapPlace} />
      {kindLine}
    </Shell>
  )
}

function Line({ icon, children }: { icon: Parameters<typeof TripIcon>[0]['name']; children: ReactNode }) {
  return (
    <div className="mt-3 flex items-center gap-1.5 text-[12px] text-[var(--color-text-2)]">
      <TripIcon name={icon} size={14} />
      <span>{children}</span>
    </div>
  )
}

// ---------- تسجيل قراءة ----------

export function TripReadingSheet({ onClose, onFinished }: { onClose: () => void; onFinished: (log: TripLog) => void }) {
  const { activeTrip, recordTripReading, placeName, rates } = useTripData()
  const prev = activeTrip ? activeTrip.readings[activeTrip.readings.length - 1] : 0
  const [value, setValue] = useState(String(prev))
  if (!activeTrip) return null
  const steps = tripSteps(activeTrip, placeName)
  const n = activeTrip.readings.length
  const step = steps[n]
  const last = n === steps.length - 1
  const v = Number(value || 0)
  const d = v - prev
  const pk = perKmCost(rates, activeTrip.kind)
  const leaveWork = step.key === 'leaveWork'

  return (
    <Shell
      title={step.label}
      lead={
        <>
          القراءة السابقة <span className="num">{n0(prev)}</span> كم · {steps[n - 1].label}
        </>
      }
      onClose={onClose}
      footer={
        <AmountPad
          value={value}
          onChange={setValue}
          color={VEHICLE}
          action={{
            label: last ? 'إنهاء وحساب التكلفة' : 'حفظ القراءة',
            icon: <CheckGlyph />,
            color: VEHICLE,
            disabled: value.trim() === '' || d < 0,
            onPress: () => {
              const log = recordTripReading(v)
              if (log) onFinished(log)
              else onClose()
            },
          }}
        />
      }
    >
      <Readout label="قراءة العداد" value={value} />
      <div className="mb-3 mt-1 flex min-h-[26px] flex-wrap justify-center gap-2">
        {value.trim() !== '' &&
          (d < 0 ? (
            <Pill tone="bad">أقل من القراءة السابقة {n0(prev)}</Pill>
          ) : leaveWork && d === 0 ? (
            <Pill tone="good">السيارة ما تحركت أثناء الدوام</Pill>
          ) : (
            <>
              <Pill tone="good">+{n1(d)} كم</Pill>
              {pk && <Pill>{n2(d * pk.total)} ر.س</Pill>}
            </>
          ))}
        {leaveWork && d !== 0 && (
          <Pill>
            <button type="button" className="font-bold text-[var(--color-text)]" onClick={() => setValue(String(prev))}>
              نفس قراءة الوصول
            </button>
          </Pill>
        )}
      </div>
    </Shell>
  )
}

// ---------- النتيجة ----------

export function TripResultSheet({ log, onClose }: { log: TripLog; onClose: () => void }) {
  const { rates, tripLogs, placeName, setTripExcluded } = useTripData()
  const pk = perKmCost(rates, log.kind)
  const km = tripDistance(log)
  const isWork = log.kind === 'work'
  const others = workTripStats(tripLogs.filter((l) => l.id !== log.id)).daily
  const outlier = isWork && isOutlierDay(km, others)
  const diff = others ? km - others.mean : 0

  return (
    <Shell
      title={isWork ? 'انتهى يوم الدوام' : `${placeName(log.fromPlaceId)} ← ${placeName(log.toPlaceId)}`}
      lead={
        <span className="num">
          {n1(km)} كم{pk ? ` · ${n1(km / pk.kmPerLiter)} لتر تقريبًا` : ''}
        </span>
      }
      onClose={onClose}
    >
      {pk ? (
        <>
          <div className="mb-1 mt-4 text-center">
            <span className="num text-[44px] font-bold tracking-tight">{n2(km * pk.total)}</span>
            <span className="ms-1 text-[15px] text-[var(--color-text-3)]">ر.س</span>
          </div>
          <SplitBar fuel={km * pk.fuel} oil={km * pk.oil} center />
        </>
      ) : (
        <NoRateHint />
      )}
      {isWork && log.goKm !== undefined && log.backKm !== undefined && (
        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <LegTile icon="work" label="ذهاب" km={log.goKm} cost={pk ? log.goKm * pk.total : null} />
          <LegTile icon="home" label="عودة" km={log.backKm} cost={pk ? log.backKm * pk.total : null} />
        </div>
      )}
      {isWork && others && (
        <Hint icon={outlier ? 'info' : 'target'} color={outlier ? 'var(--color-subscription)' : VEHICLE}>
          {Math.abs(diff) <= 1 ? 'قريب من متوسطك' : diff > 0 ? <>أطول من متوسطك بـ <b className="num">{n1(diff)}</b> كم</> : <>أقصر من متوسطك بـ <b className="num">{n1(-diff)}</b> كم</>}
          {outlier ? '. مريت على مكان؟ استبعده عشان ما يأثر على المتوسط.' : '. دخل في المتوسط.'}
        </Hint>
      )}
      <div className={`mt-4 grid gap-2 ${outlier ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {outlier && (
          <button
            type="button"
            className="qb-press h-[50px] rounded-[17px] border border-[var(--color-border-strong)] bg-white/[0.06] text-[14px] font-semibold"
            onClick={() => {
              setTripExcluded(log.id, true)
              notify('info', 'استُبعد اليوم من المتوسط')
              onClose()
            }}
          >
            استبعاد
          </button>
        )}
        <button type="button" className="qb-press h-[50px] rounded-[17px] text-[14px] font-semibold text-[var(--color-on-accent)]" style={{ background: 'linear-gradient(150deg, var(--color-accent-a), var(--color-accent-b))' }} onClick={onClose}>
          تم
        </button>
      </div>
      <div className="mt-3 text-center text-[11px] leading-loose text-[var(--color-text-3)]">
        للتقدير فقط · ما يُسجَّل مصروف لأن البنزين محسوب من التعبئات
        <br />
        آخر قراءة حدّثت عداد السيارة تلقائيًا
      </div>
    </Shell>
  )
}

export function SplitBar({ fuel, oil, center = false }: { fuel: number; oil: number; center?: boolean }) {
  return (
    <>
      <div className="my-3 flex h-2 gap-0.5 overflow-hidden rounded-full">
        <i className="block h-full rounded-full" style={{ flex: Math.max(fuel, 0.0001), background: FUEL }} />
        {oil > 0 && <i className="block h-full rounded-full" style={{ flex: oil, background: VEHICLE }} />}
      </div>
      <div className={`flex gap-3.5 text-[11px] text-[var(--color-text-2)] ${center ? 'justify-center' : ''}`}>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-[7px] w-[7px] rounded-full" style={{ background: FUEL }} />
          بنزين <span className="num font-semibold text-[var(--color-text)]">{n2(fuel)}</span>
          <span className="text-[var(--color-text-3)]">ر.س</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-[7px] w-[7px] rounded-full" style={{ background: VEHICLE }} />
          زيت <span className="num font-semibold text-[var(--color-text)]">{n2(oil)}</span>
          <span className="text-[var(--color-text-3)]">ر.س</span>
        </span>
      </div>
    </>
  )
}

export function LegTile({ icon, label, km, cost, err }: { icon: 'work' | 'home'; label: string; km: number; cost: number | null; err?: number }) {
  return (
    <div className="rounded-[16px] border border-[var(--color-border)] bg-white/[0.035] px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--color-text-3)]">
        <TripIcon name={icon} size={13} />
        {label}
      </div>
      <div className="num mt-1 text-[16px] font-bold">
        {cost !== null ? (
          <>
            {n2(cost)}
            <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">ر.س</span>
          </>
        ) : (
          <>
            {n1(km)}
            <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">كم</span>
          </>
        )}
      </div>
      {(cost !== null || err !== undefined) && (
        <div className="num mt-0.5 text-[11px] text-[var(--color-text-3)]">
          {cost !== null ? `${n1(km)} كم` : ''}
          {err !== undefined ? ` ± ${n1(err)}` : ''}
        </div>
      )}
    </div>
  )
}

export function Hint({ icon, color, children, onClick }: { icon: Parameters<typeof TripIcon>[0]['name']; color: string; children: ReactNode; onClick?: () => void }) {
  const inner = (
    <>
      <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px]" style={{ background: soft(color), color }}>
        <TripIcon name={icon} size={16} />
      </span>
      <span className="flex-1 text-[11.5px] leading-relaxed text-[var(--color-text-2)] [&_b]:font-semibold [&_b]:text-[var(--color-text)]">{children}</span>
      {onClick && (
        <span className="text-[var(--color-text-3)]">
          <TripIcon name="chevL" size={16} />
        </span>
      )}
    </>
  )
  const cls = 'mt-2.5 flex w-full items-center gap-2.5 rounded-[16px] border border-[var(--color-border)] bg-white/[0.035] px-3 py-2.5 text-right'
  return onClick ? (
    <button type="button" onClick={onClick} className={`qb-press ${cls}`}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  )
}

export function NoRateHint() {
  return (
    <Hint icon="fuel" color={FUEL}>
      المسافة محسوبة. <b>للتكلفة</b> سجّل تعبئتين كاملتين بسعرهما على الأقل.
    </Hint>
  )
}

// ---------- مكان جديد ----------

export function TripPlaceSheet({ onClose, onSaved }: { onClose: () => void; onSaved: (id: string) => void }) {
  const { tripPlaces, addTripPlace } = useTripData()
  const [name, setName] = useState('')
  const [icon, setIcon] = useState<TripPlaceIcon>('gym')
  const [pin, setPin] = useState<{ x: number; y: number } | null>(null)

  return (
    <Shell title="مكان جديد" lead="اضغط على الخريطة بمكانه التقريبي، ما يحتاج دقة" onClose={onClose}>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="اسم المكان · مثال: السوق"
        maxLength={24}
        className="mt-3 h-12 w-full rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[14px] outline-none focus:border-[var(--color-accent-line)]"
      />
      <div className="mt-2.5 flex gap-2">
        {PLACE_ICONS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              haptic('tick')
              setIcon(k)
            }}
            className="qb-press grid h-11 flex-1 place-items-center rounded-[14px] border transition-colors"
            style={icon === k ? { background: 'var(--color-accent)', color: 'var(--color-on-accent)', borderColor: 'var(--color-accent)' } : { background: 'rgba(255,255,255,.04)', color: 'var(--color-text-2)', borderColor: 'var(--color-border)' }}
            aria-label={k}
          >
            <TripIcon name={k} size={18} />
          </button>
        ))}
      </div>
      <div className="mt-3">
        <TripMap
          places={tripPlaces}
          tap="pin"
          pin={pin ? { ...pin, icon, name: name.trim() } : null}
          onPin={(p) => {
            haptic('select')
            setPin(p)
          }}
        />
      </div>
      <Hint icon="info" color="var(--color-text-2)">
        الخريطة للتوضيح فقط. <b>المسافة تنحسب من العداد</b> أول مرة تروح له.
      </Hint>
      <button
        type="button"
        disabled={!pin}
        onClick={() => {
          if (!pin) return
          haptic('success')
          const id = addTripPlace({ name, icon, x: pin.x, y: pin.y })
          notify('success', 'انحفظ المكان')
          onSaved(id)
        }}
        className="qb-press mt-3.5 flex h-[50px] w-full items-center justify-center gap-2 rounded-[17px] text-[14px] font-semibold text-[var(--color-on-accent)] disabled:opacity-35"
        style={{ background: 'linear-gradient(150deg, var(--color-accent-a), var(--color-accent-b))' }}
      >
        <TripIcon name="check" size={17} width={2.6} />
        حفظ المكان
      </button>
    </Shell>
  )
}

