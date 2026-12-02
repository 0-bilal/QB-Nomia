import { useMemo, useState, type ReactNode } from 'react'
import { AmountPad } from '../AmountPad'
import { SheetHandle } from '../SheetHandle'
import { haptic } from '../../lib/haptics'
import { notify } from '../../lib/notify'
import { showUndoToast } from '../../lib/undoToast'
import { formatDate } from '../../lib/format'
import { invalidStopIndex, journeyKm, legsOf, routeKey } from '../../lib/trips'
import type { JourneyMode, TripJourney, TripPlace, TripStop } from '../../types'
import { TripIcon } from './TripIcons'
import { TripMap } from './TripMap'
import { FUEL, legsCount, n0, n1, n2, soft, useTripData, VEHICLE } from './useTripData'

export type TripSheetState =
  | { kind: 'start'; placeId?: string; viaPlaceId?: string; mode?: JourneyMode }
  | { kind: 'arrive'; pick?: string }
  | { kind: 'result'; journey: TripJourney }
  | { kind: 'edit'; journeyId: string }
  /** بدون id: مكان جديد. then: الورقة اللي نرجع لها بعد الحفظ (مثلًا «وصلت» بالمكان الجديد). */
  | { kind: 'place'; id?: string; then?: 'arrive' }
  | { kind: 'places' }

// ---------- عناصر مشتركة ----------

export function Shell({ title, lead, onClose, children, footer }: { title: string; lead?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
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

function Readout({ label, value }: { label: string; value: string }) {
  const [whole, dec] = value.split('.')
  const shown = whole ? Number(whole).toLocaleString('en-US') + (dec !== undefined ? `.${dec}` : '') : '0'
  return (
    <div className="mt-1 text-center">
      <div className="text-[12px] text-[var(--color-text-2)]">{label}</div>
      <div dir="ltr" className="mt-0.5 flex items-baseline justify-center gap-2" style={{ color: VEHICLE }}>
        <span key={value} className="num text-[32px] font-bold leading-tight tracking-tight" style={{ animation: 'qb-pop 260ms var(--ease-spring) both' }}>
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

function PillRow({ children }: { children: ReactNode }) {
  return <div className="mb-2.5 mt-0.5 flex min-h-[26px] flex-wrap justify-center gap-2">{children}</div>
}

function Label({ children }: { children: ReactNode }) {
  return <div className="mx-0.5 mb-1.5 mt-3 text-[11.5px] text-[var(--color-text-3)]">{children}</div>
}

/** شريط أماكن أفقي للاختيار السريع (مع الخريطة). */
function PlacePickRow({ places, value, onPick, extra }: { places: TripPlace[]; value: string | null | undefined; onPick: (id: string) => void; extra?: ReactNode }) {
  return (
    <div data-own-gesture className="-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {places.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => {
            haptic('tick')
            onPick(p.id)
          }}
          className="qb-press inline-flex h-[34px] flex-none items-center gap-1.5 rounded-full border pe-3 ps-2.5 text-[12px] font-semibold transition-colors"
          style={p.id === value ? { background: 'var(--color-accent)', color: 'var(--color-on-accent)', borderColor: 'var(--color-accent)' } : { background: 'var(--color-surface)', color: 'var(--color-text-2)', borderColor: 'var(--color-border-strong)' }}
        >
          <TripIcon name={p.icon} size={14} />
          {p.name}
        </button>
      ))}
      {extra}
    </div>
  )
}

function CheckGlyph() {
  return <TripIcon name="check" size={22} width={2.6} />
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

/** أيقونتين متداخلتين لمسار (مكان ← مكان). */
export function PairIcons({ a, b, size = 30 }: { a: string; b: string; size?: number }) {
  const { place } = useTripData()
  const A = place(a)
  const B = place(b)
  const chip = (p: TripPlace | undefined, first: boolean) => (
    <span
      className="grid flex-none place-items-center rounded-[10px] border-2 border-[var(--color-surface)]"
      style={{
        width: size,
        height: size,
        marginRight: first ? 0 : -9,
        ...(p?.id === 'home' ? { background: soft(VEHICLE), color: VEHICLE } : p?.isWork ? { background: soft('var(--color-commitment)'), color: 'var(--color-commitment)' } : { background: 'var(--color-surface-high)', color: 'var(--color-text-2)' }),
      }}
    >
      <TripIcon name={p?.icon ?? 'pin'} size={Math.round(size * 0.47)} />
    </span>
  )
  return (
    <span className="flex flex-none items-center">
      {chip(A, true)}
      {chip(B, false)}
    </span>
  )
}

function ModeCards({ value, onChange }: { value: JourneyMode; onChange: (m: JourneyMode) => void }) {
  const card = (m: JourneyMode, title: string, desc: string) => {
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
      </button>
    )
  }
  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      {card('stops', 'بمحطات', 'كل وصول لمكان جزء بسجل مساره')}
      {card('quick', 'سريع', 'قراءتين: خروج ورجوع لنفس المكان')}
    </div>
  )
}

// ---------- بدء مشوار ----------

export function TripStartSheet({ initial, onClose }: { initial: Extract<TripSheetState, { kind: 'start' }>; onClose: () => void }) {
  const { mapPlaces, tripSettings, vehicleOdometerKm, startJourney, placeName } = useTripData()
  const [mode, setMode] = useState<JourneyMode>(initial.mode ?? (initial.viaPlaceId && tripSettings.defaultMode === 'quick' ? 'quick' : tripSettings.defaultMode))
  const [placeId, setPlaceId] = useState(initial.placeId ?? 'home')
  const [via, setVia] = useState<string | null>(initial.viaPlaceId ?? null)
  const [picking, setPicking] = useState<'start' | 'via'>(initial.viaPlaceId || mode === 'stops' ? 'start' : 'via')
  const [value, setValue] = useState(vehicleOdometerKm !== null ? String(vehicleOdometerKm) : '')
  const v = Number(value || 0)
  const last = vehicleOdometerKm ?? 0
  const valueOk = value.trim() !== '' && v > 0 && v >= last
  const quickOk = mode === 'stops' || (!!via && via !== placeId)

  function pick(id: string) {
    haptic('tick')
    if (mode === 'quick' && picking === 'via') setVia(id)
    else {
      setPlaceId(id)
      if (mode === 'quick') setPicking('via')
    }
  }

  const chip = (k: 'start' | 'via', id: string | null, lbl: string) => (
    <button
      type="button"
      onClick={() => setPicking(k)}
      className="qb-press flex h-12 min-w-0 flex-1 items-center gap-2 rounded-[15px] border px-2.5 text-right transition-colors"
      style={picking === k ? { borderColor: soft(VEHICLE, 60), background: soft(VEHICLE, 9) } : { borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}
    >
      <span className="min-w-0">
        <span className="block text-[10px] text-[var(--color-text-3)]">{lbl}</span>
        <span className={`block truncate text-[12.5px] font-semibold ${id ? '' : 'text-[var(--color-text-3)]'}`}>{id ? placeName(id) : 'اختر'}</span>
      </span>
    </button>
  )

  return (
    <Shell
      title="بدء مشوار"
      lead={mode === 'stops' ? 'من وين بتبدأ؟ والمحطات تختارها وأنت توصل' : 'من وين، ووين رايح وراجع؟'}
      onClose={onClose}
      footer={
        <>
          <Readout label="قراءة العداد الحين" value={value} />
          <PillRow>
            {value.trim() !== '' &&
              vehicleOdometerKm !== null &&
              (v === last ? <Pill>نفس آخر قراءة مسجّلة</Pill> : v > last ? <Pill tone="good">+{n0(v - last)} كم من آخر قراءة · يتحدث العداد</Pill> : <Pill tone="bad">أقل من آخر قراءة {n0(last)}</Pill>)}
          </PillRow>
          <AmountPad
            value={value}
            onChange={setValue}
            color={VEHICLE}
            action={{
              label: 'بدء المشوار',
              icon: <TripIcon name="play" size={20} />,
              color: VEHICLE,
              disabled: !valueOk || !quickOk,
              onPress: () => {
                startJourney({ mode, placeId, viaPlaceId: via ?? undefined, odometerKm: v })
                notify('success', 'بدأ المشوار')
                onClose()
              },
            }}
          />
        </>
      }
    >
      <ModeCards
        value={mode}
        onChange={(m) => {
          setMode(m)
          setPicking(m === 'quick' && !via ? 'via' : 'start')
        }}
      />
      {mode === 'stops' ? (
        <>
          <Label>من وين بتبدأ؟</Label>
          <PlacePickRow places={mapPlaces} value={placeId} onPick={pick} />
        </>
      ) : (
        <div className="mt-3 flex items-center gap-1.5">
          {chip('start', placeId, 'من (وترجع له)')}
          <span className="text-[var(--color-text-3)]">
            <TripIcon name="chevL" size={16} />
          </span>
          {chip('via', via, 'رايح لـ')}
        </div>
      )}
      <div className="mt-2.5">
        <TripMap places={mapPlaces} from={mode === 'quick' && via ? placeId : null} to={mode === 'quick' ? via : null} path={mode === 'stops' ? [placeId] : null} car={mode === 'quick' && via ? 'loop' : null} tap="select" onPlace={pick} />
      </div>
    </Shell>
  )
}

// ---------- وصلت ----------

export function TripArriveSheet({ initialPick, onClose, onFinished, onAddPlace }: { initialPick?: string; onClose: () => void; onFinished: (j: TripJourney) => void; onAddPlace: () => void }) {
  const { activeJourney, arriveAt, mapPlaces, placeName, perKmFor, isWorkRoute } = useTripData()
  const lastStop = activeJourney ? activeJourney.stops[activeJourney.stops.length - 1] : null
  const [pick, setPick] = useState<string | null>(initialPick ?? null)
  const [value, setValue] = useState(lastStop ? String(lastStop.km) : '')
  if (!activeJourney || !lastStop) return null
  const quick = activeJourney.mode === 'quick'
  const start = activeJourney.stops[0].placeId
  const to = quick ? start : pick
  const v = Number(value || 0)
  const d = v - lastStop.km
  const from = quick ? start : lastStop.placeId
  const pk = to ? perKmFor({ isWork: quick ? isWorkRoute(start, activeJourney.viaPlaceId ?? '') : isWorkRoute(from, to) }) : null

  return (
    <Shell
      title={quick ? `الرجوع لـ${placeName(start)}` : 'وصلت وين؟'}
      lead={quick ? `رحت لـ${placeName(activeJourney.viaPlaceId ?? '')} · سجّل العداد` : `من ${placeName(lastStop.placeId)} · اختر المكان وسجّل العداد`}
      onClose={onClose}
      footer={
        <>
          <Readout label="قراءة العداد" value={value} />
          <PillRow>
            {value.trim() !== '' &&
              (d < 0 ? (
                <Pill tone="bad">أقل من القراءة السابقة {n0(lastStop.km)}</Pill>
              ) : to ? (
                <>
                  <Pill tone="good">
                    {quick ? 'ذهاب وعودة' : `${placeName(from)} ← ${placeName(to)}`} · +{n1(d)} كم
                  </Pill>
                  {pk && <Pill>{n2(d * pk.total)} ر.س</Pill>}
                </>
              ) : (
                <Pill>اختر المكان اللي وصلته</Pill>
              ))}
          </PillRow>
          <AmountPad
            value={value}
            onChange={setValue}
            color={VEHICLE}
            action={{
              label: quick ? 'إنهاء' : 'حفظ',
              icon: <CheckGlyph />,
              color: VEHICLE,
              disabled: !to || value.trim() === '' || d < 0,
              onPress: () => {
                const done = arriveAt(to!, v)
                if (done) onFinished(done)
                else {
                  notify('success', `وصلت ${placeName(to!)}`)
                  onClose()
                }
              },
            }}
          />
        </>
      }
    >
      {!quick && (
        <div className="mt-3">
          <PlacePickRow
            places={mapPlaces.filter((p) => p.id !== lastStop.placeId)}
            value={pick}
            onPick={setPick}
            extra={
              <button type="button" onClick={onAddPlace} className="qb-press inline-flex h-[34px] flex-none items-center gap-1.5 rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface)] pe-3 ps-2.5 text-[12px] font-semibold">
                <TripIcon name="plus" size={14} width={2.4} />
                مكان جديد
              </button>
            }
          />
        </div>
      )}
      <div className="mt-2.5">
        <TripMap
          places={mapPlaces}
          path={activeJourney.stops.map((s) => s.placeId)}
          next={to}
          tap={quick ? 'none' : 'select'}
          onPlace={(id) => {
            if (id === lastStop.placeId) return
            haptic('tick')
            setPick(id)
          }}
        />
      </div>
    </Shell>
  )
}

// ---------- النتيجة ----------

function LegRows({ journey, compareTo }: { journey: TripJourney; compareTo?: TripJourney }) {
  const { placeName, perKmFor, isWorkRoute } = useTripData()
  const legs = legsOf(journey)
  const before = compareTo && compareTo.stops.length === journey.stops.length && compareTo.mode === journey.mode ? legsOf(compareTo) : null
  return (
    <div className="qb-card overflow-hidden">
      {legs.map((l, i) => {
        const pk = perKmFor({ isWork: isWorkRoute(l.from, l.to) })
        const same = l.from === l.to
        const moved = before ? routeKey(before[i].from, before[i].to) !== routeKey(l.from, l.to) : false
        return (
          <div key={i} className={`flex items-center gap-3 px-3.5 py-2.5 ${i ? 'border-t border-[var(--color-border)]' : ''}`}>
            <PairIcons a={l.from} b={l.to} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                <span className="truncate">{l.roundTrip ? `${placeName(l.from)} ↔ ${placeName(l.to)}` : `${placeName(l.from)} ← ${placeName(l.to)}`}</span>
                {moved && <span className="flex-none rounded-full px-1.5 py-px text-[9.5px] font-bold text-[#0a0a0c]" style={{ background: 'var(--color-subscription)' }}>ينتقل</span>}
              </span>
              <span className={`num block truncate text-[11px] ${l.km < 0 ? 'text-[var(--color-expense)]' : 'text-[var(--color-text-3)]'}`}>
                {l.km < 0 ? 'القراءة أقل من اللي قبلها' : same ? `${n1(l.km)} كم · حول نفس المكان` : `${n1(l.km)} كم${l.roundTrip ? ' · ذهاب وعودة' : ''} · سجل «${placeName(l.from)} ↔ ${placeName(l.to)}»`}
              </span>
            </span>
            <span className="num flex-none text-[14px] font-bold">
              {pk && l.km >= 0 ? (
                <>
                  {n2(l.km * pk.total)}
                  <span className="ms-0.5 font-sans text-[10px] font-medium text-[var(--color-text-3)]">ر.س</span>
                </>
              ) : (
                '—'
              )}
            </span>
          </div>
        )
      })}
    </div>
  )
}

/** تكلفة المشوار كامل: كل جزء بتكلفة مساره (العمل قد يكون معايَر). */
export function useJourneyCost() {
  const { perKmFor, isWorkRoute } = useTripData()
  return (j: TripJourney) => {
    let fuel = 0
    let oil = 0
    let ok = true
    for (const l of legsOf(j)) {
      const pk = perKmFor({ isWork: isWorkRoute(l.from, l.to) })
      if (!pk) ok = false
      else {
        fuel += l.km * pk.fuel
        oil += l.km * pk.oil
      }
    }
    return ok ? { fuel, oil, total: fuel + oil } : null
  }
}

export function TripResultSheet({ journey, onClose }: { journey: TripJourney; onClose: () => void }) {
  const { mapPlaces, rates } = useTripData()
  const costOf = useJourneyCost()
  const cost = costOf(journey)
  const km = journeyKm(journey)
  const legs = legsOf(journey).length
  return (
    <Shell
      title="انتهى المشوار"
      lead={
        <span className="num">
          {n1(km)} كم · {legsCount(legs)}
          {rates.generalKmPerLiter ? ` · ${n1(km / rates.generalKmPerLiter)} لتر تقريبًا` : ''}
        </span>
      }
      onClose={onClose}
    >
      {cost ? (
        <>
          <div className="mb-1 mt-4 text-center">
            <span className="num text-[44px] font-bold tracking-tight">{n2(cost.total)}</span>
            <span className="ms-1 text-[15px] text-[var(--color-text-3)]">ر.س</span>
          </div>
          <SplitBar fuel={cost.fuel} oil={cost.oil} center />
        </>
      ) : (
        <NoRateHint />
      )}
      <div className="mt-3.5">
        <TripMap places={mapPlaces} path={journey.mode === 'quick' ? [journey.stops[0].placeId, journey.viaPlaceId ?? '', journey.stops[0].placeId] : journey.stops.map((s) => s.placeId)} tap="none" />
      </div>
      <div className="mt-2.5">
        <LegRows journey={journey} />
      </div>
      <button type="button" className="qb-press mt-4 h-[50px] w-full rounded-[17px] text-[14px] font-semibold text-[var(--color-on-accent)]" style={{ background: 'linear-gradient(150deg, var(--color-accent-a), var(--color-accent-b))' }} onClick={onClose}>
        تم
      </button>
      <div className="mt-3 text-center text-[11px] leading-loose text-[var(--color-text-3)]">
        للتقدير فقط · ما يُسجَّل مصروف لأن البنزين محسوب من التعبئات
        <br />
        اخترت مكان غلط؟ تقدر تعدّل المشوار من «آخر المشاوير»
      </div>
    </Shell>
  )
}

// ---------- تعديل المشوار ----------

export function TripEditJourneySheet({ journeyId, onClose }: { journeyId: string; onClose: () => void }) {
  const { tripJourneys, mapPlaces, placeName, place, updateJourney, deleteJourney } = useTripData()
  const original = useMemo(() => tripJourneys.find((j) => j.id === journeyId), [tripJourneys, journeyId])
  const [stops, setStops] = useState<TripStop[]>(() => original?.stops.map((s) => ({ ...s })) ?? [])
  const [via, setVia] = useState(original?.viaPlaceId)
  const [sel, setSel] = useState(original && original.stops.length > 1 ? 1 : 0)
  const [value, setValue] = useState(() => String(original?.stops[sel]?.km ?? ''))
  const [pickVia, setPickVia] = useState(false)
  if (!original) return null
  const quick = original.mode === 'quick'
  const draft: TripJourney = { ...original, stops, viaPlaceId: via }
  const bad = invalidStopIndex(stops)
  const validVia = !quick || (!!via && via !== stops[0]?.placeId)

  function select(i: number) {
    haptic('tick')
    setSel(i)
    setPickVia(false)
    setValue(String(stops[i].km))
  }
  function setPlace(id: string) {
    if (pickVia) return setVia(id)
    // بالسريع البداية والرجوع نفس المكان.
    setStops((cur) => cur.map((s, i) => (i === sel || (quick && (i === 0 || i === cur.length - 1)) ? { ...s, placeId: id } : s)))
  }
  function setKm(next: string) {
    setValue(next)
    setStops((cur) => cur.map((s, i) => (i === sel ? { ...s, km: Number(next || 0) } : s)))
  }
  function addStop() {
    const i = stops.length - 1
    const prev = stops[i - 1]
    const km = Math.round((prev.km + stops[i].km) / 2)
    const placeId = mapPlaces.find((p) => p.id !== prev.placeId && p.id !== stops[i].placeId)?.id ?? prev.placeId
    setStops([...stops.slice(0, i), { placeId, km }, ...stops.slice(i)])
    setSel(i)
    setValue(String(km))
  }
  function removeStop(i: number) {
    haptic('warning')
    const next = stops.filter((_, k) => k !== i)
    setStops(next)
    const s = Math.min(sel, next.length - 1)
    setSel(s)
    setValue(String(next[s].km))
  }
  function remove() {
    const removed = deleteJourney(journeyId)
    if (!removed) return
    haptic('warning')
    showUndoToast('تم حذف المشوار', (data) => data.restoreJourney(removed))
    onClose()
  }

  const current = pickVia ? via : stops[sel]?.placeId
  return (
    <Shell
      title="تعديل المشوار"
      lead={`${formatDate(original.date)} · اضغط محطة وغيّر مكانها أو قراءتها`}
      onClose={onClose}
      footer={
        <>
          <Readout label={quick ? (sel === 0 ? 'قراءة الخروج' : 'قراءة الرجوع') : `قراءة المحطة ${sel + 1}`} value={value} />
          <PillRow>{bad >= 0 ? <Pill tone="bad">قراءة المحطة {bad + 1} أقل من اللي قبلها</Pill> : !validVia ? <Pill tone="bad">اختر وين رحت</Pill> : <Pill>{n1(journeyKm(draft))} كم · {legsCount(legsOf(draft).length)}</Pill>}</PillRow>
          <AmountPad
            value={value}
            onChange={setKm}
            color={VEHICLE}
            action={{
              label: 'حفظ التعديل',
              icon: <CheckGlyph />,
              color: VEHICLE,
              disabled: bad >= 0 || !validVia,
              onPress: () => {
                updateJourney(journeyId, { stops, viaPlaceId: quick ? via : undefined })
                notify('success', 'انحفظ التعديل')
                onClose()
              },
            }}
          />
        </>
      }
    >
      <div className="qb-card mt-3 p-1.5">
        {stops.map((s, i) => {
          const on = i === sel && !pickVia
          return (
            <div
              key={i}
              role="button"
              tabIndex={0}
              onClick={() => select(i)}
              className="flex cursor-pointer items-center gap-2.5 rounded-[14px] border px-2.5 py-2"
              style={on ? { background: soft(VEHICLE, 9), borderColor: soft(VEHICLE, 45) } : { borderColor: 'transparent' }}
            >
              <span className="num grid h-[22px] w-[22px] flex-none place-items-center rounded-full text-[11px] font-bold" style={on ? { background: VEHICLE, color: '#0a0a0c' } : { background: 'var(--color-surface-high)' }}>
                {i + 1}
              </span>
              <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px] font-semibold">
                <TripIcon name={place(s.placeId)?.icon ?? 'pin'} size={15} />
                <span className="truncate">{quick ? (i === 0 ? `خروج من ${placeName(s.placeId)}` : `رجوع لـ${placeName(s.placeId)}`) : placeName(s.placeId)}</span>
                {original.stops[i] && original.stops[i].placeId !== s.placeId && stops.length === original.stops.length && (
                  <span className="flex-none rounded-full px-1.5 py-px text-[9.5px] font-bold text-[#0a0a0c]" style={{ background: 'var(--color-subscription)' }}>تغيّر</span>
                )}
              </span>
              <span className={`num text-[13px] font-semibold ${bad === i ? 'text-[var(--color-expense)]' : ''}`}>{n0(s.km)}</span>
              {!quick && i > 0 && i < stops.length - 1 ? (
                <button
                  type="button"
                  aria-label="حذف المحطة"
                  onClick={(e) => {
                    e.stopPropagation()
                    removeStop(i)
                  }}
                  className="qb-press grid h-[26px] w-[26px] place-items-center rounded-full"
                  style={{ color: 'var(--color-expense)', background: soft('var(--color-expense)', 12) }}
                >
                  <TripIcon name="minus" size={13} width={2.6} />
                </button>
              ) : (
                <span className="w-[26px]" />
              )}
            </div>
          )
        })}
        {quick ? (
          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              haptic('tick')
              setPickVia(true)
            }}
            className="flex cursor-pointer items-center gap-2.5 rounded-[14px] border px-2.5 py-2"
            style={pickVia ? { background: soft(VEHICLE, 9), borderColor: soft(VEHICLE, 45) } : { borderColor: 'transparent' }}
          >
            <span className="grid h-[22px] w-[22px] flex-none place-items-center rounded-full bg-[var(--color-surface-high)]">
              <TripIcon name="route" size={12} />
            </span>
            <span className="flex-1 text-[13px] font-semibold">
              رحت لـ{via ? placeName(via) : '…'}
              {original.viaPlaceId !== via && <span className="ms-1.5 rounded-full px-1.5 py-px text-[9.5px] font-bold text-[#0a0a0c]" style={{ background: 'var(--color-subscription)' }}>تغيّر</span>}
            </span>
          </div>
        ) : (
          <button type="button" onClick={addStop} className="qb-press flex w-full items-center gap-2.5 rounded-[14px] px-2.5 py-2 text-right text-[var(--color-text-2)]">
            <span className="grid h-[22px] w-[22px] place-items-center rounded-full bg-[var(--color-surface-high)]">
              <TripIcon name="plus" size={12} width={2.6} />
            </span>
            <span className="text-[13px]">إضافة محطة نسيتها</span>
          </button>
        )}
      </div>

      <Label>{pickVia ? 'وين رحت؟' : quick ? 'المكان اللي خرجت منه ورجعت له' : `مكان المحطة ${sel + 1}`}</Label>
      <PlacePickRow places={mapPlaces} value={current} onPick={setPlace} />
      <div className="mt-2.5">
        <TripMap places={mapPlaces} path={quick ? [stops[0].placeId, via ?? stops[0].placeId, stops[0].placeId] : stops.map((s) => s.placeId)} tap="select" onPlace={setPlace} />
      </div>
      <Label>بعد الحفظ</Label>
      <LegRows journey={draft} compareTo={original} />
      <button type="button" onClick={remove} className="qb-press mt-3 h-11 w-full rounded-[15px] text-[13px] font-semibold" style={{ background: soft('var(--color-expense)', 14), color: 'var(--color-expense)' }}>
        حذف المشوار كامل
      </button>
    </Shell>
  )
}
