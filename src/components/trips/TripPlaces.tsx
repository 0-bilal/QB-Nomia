import { useRef, useState, type RefObject } from 'react'
import { haptic } from '../../lib/haptics'
import { notify } from '../../lib/notify'
import { showUndoToast } from '../../lib/undoToast'
import { DEFAULT_WORK_DAYS, HOME_PLACE_ID, PLACE_ICONS, WORK_PLACE_ID } from '../../lib/trips'
import type { TripPlaceIcon } from '../../types'
import { TripIcon, type TripIconName } from './TripIcons'
import { TripMap, type TripMapHandle } from './TripMap'
import { Hint, Shell } from './TripSheets'
import { dayCount, n1, n2, soft, useTripData, VEHICLE, WORK } from './useTripData'

const WHITE_BTN = { background: 'linear-gradient(150deg, var(--color-accent-a), var(--color-accent-b))' }
const isCore = (id: string) => id === HOME_PLACE_ID || id === WORK_PLACE_ID

/** عدد مشاوير مكان (من أو إلى). */
/** عدد المشاوير اللي مرّت بمكان. */
function useTripCount() {
  const { tripJourneys } = useTripData()
  return (id: string) => tripJourneys.filter((j) => j.viaPlaceId === id || j.stops.some((s) => s.placeId === id)).length
}
const tripsWord = (n: number) => (n === 1 ? 'مشوار واحد' : n === 2 ? 'مشوارين' : n <= 10 ? `${n} مشاوير` : `${n} مشوار`)

/** أزرار + و− وتوسيع/عرض الكل فوق الخريطة. */
export function MapZoomControls({ mapRef, onExpand, onFit, zoom, className = '' }: { mapRef: RefObject<TripMapHandle | null>; onExpand?: () => void; onFit?: () => void; zoom?: number; className?: string }) {
  function run(action: 'in' | 'out' | 'expand' | 'fit') {
    haptic('tick')
    if (action === 'in') mapRef.current?.zoomBy(1.6)
    else if (action === 'out') mapRef.current?.zoomBy(1 / 1.6)
    else if (action === 'expand') onExpand?.()
    else onFit?.()
  }
  const btn = (icon: TripIconName | 'expand' | 'fit', label: string, action: 'in' | 'out' | 'expand' | 'fit') => (
    <button
      type="button"
      aria-label={label}
      onClick={() => run(action)}
      className="qb-press grid h-[34px] w-[34px] place-items-center rounded-[12px] border border-[var(--color-border-strong)] text-[var(--color-text)]"
      style={{ background: 'rgba(28,28,33,.88)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' }}
    >
      {icon === 'expand' ? (
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        </svg>
      ) : icon === 'fit' ? (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="5" width="14" height="14" rx="3" />
          <path d="M9 12h6M12 9v6" />
        </svg>
      ) : (
        <TripIcon name={icon} size={15} width={2.4} />
      )}
    </button>
  )
  return (
    <div className={`absolute z-[2] flex flex-col gap-1.5 ${className}`}>
      {btn('plus', 'تكبير', 'in')}
      {zoom !== undefined && <div className="num text-center text-[10px] font-bold text-[var(--color-text-3)]">{zoom.toFixed(1).replace('.0', '')}×</div>}
      {btn('minus', 'تصغير', 'out')}
      {onExpand && btn('expand', 'ملء الشاشة', 'expand')}
      {onFit && <div className="mt-1.5">{btn('fit', 'عرض الكل', 'fit')}</div>}
    </div>
  )
}

// ---------- مكان جديد / تعديل مكان ----------

export function TripPlaceSheet({ placeId, onClose, onSaved, onDeleted }: { placeId?: string; onClose: () => void; onSaved: (id: string) => void; onDeleted?: () => void }) {
  const { mapPlaces, place, addTripPlace, updateTripPlace, deleteTripPlace, activeJourney } = useTripData()
  const count = useTripCount()
  const editing = placeId ? place(placeId) : undefined
  const core = !!editing && isCore(editing.id)
  const [name, setName] = useState(editing?.name ?? '')
  const [icon, setIcon] = useState<TripPlaceIcon>(editing?.icon ?? 'gym')
  const [isWork, setIsWork] = useState(!!editing?.isWork)
  const [workDays, setWorkDays] = useState(editing?.workDays ?? DEFAULT_WORK_DAYS)
  const [pin, setPin] = useState<{ x: number; y: number } | null>(editing ? { x: editing.x, y: editing.y } : null)
  const [confirm, setConfirm] = useState(false)
  const trips = editing ? count(editing.id) : 0
  const inTrip = !!editing && !!activeJourney && (activeJourney.viaPlaceId === editing.id || activeJourney.stops.some((st) => st.placeId === editing.id))
  const isHome = editing?.id === HOME_PLACE_ID

  function save() {
    if (!pin) return
    haptic('success')
    if (editing) {
      updateTripPlace(editing.id, { name, icon: core ? undefined : icon, x: pin.x, y: pin.y, isWork: isHome ? undefined : isWork, workDays: isWork ? workDays : undefined })
      notify('success', 'انحفظ التعديل')
      onSaved(editing.id)
    } else {
      const id = addTripPlace({ name, icon, x: pin.x, y: pin.y, isWork, workDays })
      notify('success', 'انحفظ المكان')
      onSaved(id)
    }
  }

  function remove() {
    if (!editing) return
    const removal = deleteTripPlace(editing.id)
    if (!removal) return
    haptic('warning')
    showUndoToast(`تم حذف «${editing.name}»`, (data) => data.restoreTripPlace(removal))
    onDeleted?.()
    onClose()
  }

  return (
    <Shell title={editing ? 'تعديل المكان' : 'مكان جديد'} lead={editing ? 'اسحب الدبوس أو اضغط مكانه الجديد · كبّر بإصبعين' : 'اضغط على الخريطة بمكانه التقريبي، ما يحتاج دقة'} onClose={onClose}>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="اسم المكان · مثال: السوق"
        maxLength={24}
        className="mt-3 h-12 w-full rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[14px] outline-none focus:border-[var(--color-accent-line)]"
      />
      {!core && (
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
      )}
      <div className="mt-3">
        <TripMap
          places={mapPlaces.filter((p) => p.id !== editing?.id)}
          tap="pin"
          initial={editing ? { z: 2.2, x: editing.x, y: editing.y } : undefined}
          pin={pin ? { ...pin, icon: editing && core ? editing.icon : icon, name: name.trim() } : null}
          onPin={(p) => {
            if (!pin) haptic('select')
            setPin(p)
          }}
        />
      </div>
      {editing && core ? (
        <Hint icon="info" color={VEHICLE}>
          {editing.name} مكان <b>أساسي</b>: تقدر تنقله وتغيّر اسمه، لكن ما ينحذف.
        </Hint>
      ) : editing ? (
        <Hint icon="route" color="var(--color-text-2)">
          {trips ? (
            <>
              <b>{tripsWord(trips)}</b> لهالمكان
            </>
          ) : (
            'ما فيه مشاوير لهالمكان بعد'
          )}
        </Hint>
      ) : (
        <Hint icon="info" color="var(--color-text-2)">
          الخريطة للتوضيح فقط. <b>المسافة تنحسب من العداد</b> أول مرة تروح له.
        </Hint>
      )}
      {!isHome && (
        <div className="qb-card mt-2.5 overflow-hidden">
          <button
            type="button"
            onClick={() => {
              haptic('tick')
              setIsWork(!isWork)
            }}
            className="flex w-full items-center gap-3 px-3.5 py-3 text-right"
          >
            <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px]" style={{ background: soft(WORK), color: WORK }}>
              <TripIcon name="work" size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-semibold">مكان عمل</span>
              <span className="block text-[11px] text-[var(--color-text-3)]">يظهر ببطاقة أماكن العمل بتكلفة يوم وشهر</span>
            </span>
            <span className="relative h-7 w-[46px] flex-none rounded-full transition-colors" style={{ background: isWork ? WORK : 'var(--color-surface-high)' }} role="switch" aria-checked={isWork}>
              <span className="absolute top-[3px] h-[22px] w-[22px] rounded-full bg-white" style={{ right: 3, transform: isWork ? 'translateX(-18px)' : 'none', transition: 'transform 350ms var(--ease-spring)' }} />
            </span>
          </button>
          {isWork && (
            <div className="flex items-center gap-3 border-t border-[var(--color-border)] px-3.5 py-3">
              <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px] bg-[var(--color-surface-high)] text-[var(--color-text-2)]">
                <TripIcon name="cal" size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-semibold">أيام الدوام فيه بالأسبوع</span>
                <span className="block text-[11px] text-[var(--color-text-3)]">{dayCount(workDays)} · للتقدير الشهري</span>
              </span>
              <span dir="ltr" className="flex items-center gap-1.5">
                <button type="button" aria-label="أقل" onClick={() => setWorkDays(Math.max(1, workDays - 1))} className="qb-press grid h-8 w-8 place-items-center rounded-full bg-white/[0.07]">
                  <TripIcon name="minus" size={14} width={2.6} />
                </button>
                <b className="num min-w-[20px] text-center text-[15px]">{workDays}</b>
                <button type="button" aria-label="أكثر" onClick={() => setWorkDays(Math.min(7, workDays + 1))} className="qb-press grid h-8 w-8 place-items-center rounded-full bg-white/[0.07]">
                  <TripIcon name="plus" size={14} width={2.6} />
                </button>
              </span>
            </div>
          )}
        </div>
      )}
      <button
        type="button"
        disabled={!pin}
        onClick={save}
        className="qb-press mt-3.5 flex h-[50px] w-full items-center justify-center gap-2 rounded-[17px] text-[14px] font-semibold text-[var(--color-on-accent)] disabled:opacity-35"
        style={WHITE_BTN}
      >
        <TripIcon name="check" size={17} width={2.6} />
        {editing ? 'حفظ' : 'حفظ المكان'}
      </button>
      {editing && !core && (
        confirm ? (
          <div className="mt-2.5 rounded-[16px] border p-3 text-[12px] leading-relaxed text-[var(--color-text-2)]" style={{ borderColor: soft('var(--color-expense)', 35), background: soft('var(--color-expense)', 8), animation: 'qb-rise 300ms var(--ease-out-expo) both' }}>
            تحذف <b className="text-[var(--color-text)]">«{editing.name}»</b> من الخريطة؟{trips > 0 && <> مشاويره السابقة ({tripsWord(trips)}) تبقى بالسجل باسمه.</>}
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setConfirm(false)} className="qb-press h-11 rounded-[15px] border border-[var(--color-border-strong)] bg-white/[0.06] text-[13px] font-semibold text-[var(--color-text)]">
                تراجع
              </button>
              <button type="button" onClick={remove} className="qb-press flex h-11 items-center justify-center gap-1.5 rounded-[15px] text-[13px] font-semibold" style={{ background: soft('var(--color-expense)', 14), color: 'var(--color-expense)' }}>
                <TrashGlyph />
                حذف
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (inTrip) return notify('warn', 'المكان مستخدم بالمشوار الجاري')
              haptic('tick')
              setConfirm(true)
            }}
            className="qb-press mt-2 flex h-[46px] w-full items-center justify-center gap-1.5 rounded-[16px] text-[13.5px] font-semibold"
            style={{ background: soft('var(--color-expense)', 14), color: 'var(--color-expense)' }}
          >
            <TrashGlyph />
            حذف المكان
          </button>
        )
      )}
    </Shell>
  )
}

function TrashGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6.5 7l1 12a1.5 1.5 0 0 0 1.5 1.4h6a1.5 1.5 0 0 0 1.5-1.4l1-12" />
    </svg>
  )
}

// ---------- قائمة الأماكن ----------

export function TripPlacesListSheet({ onClose, onEdit, onAdd }: { onClose: () => void; onEdit: (id: string) => void; onAdd: () => void }) {
  const { mapPlaces, routeOf } = useTripData()
  const count = useTripCount()
  return (
    <Shell title="أماكنك" lead="اضغط أي مكان لتعديله أو حذفه" onClose={onClose}>
      <div className="qb-card mt-3.5 overflow-hidden">
        {mapPlaces.map((p, i) => {
          const n = count(p.id)
          const r = p.id === HOME_PLACE_ID ? null : routeOf(HOME_PLACE_ID, p.id)
          const d = r ? { mean: r.oneWay } : null
          return (
            <button key={p.id} type="button" onClick={() => onEdit(p.id)} className={`qb-press flex w-full items-center gap-3 px-3.5 py-3 text-right ${i ? 'border-t border-[var(--color-border)]' : ''}`}>
              <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px]" style={p.id === HOME_PLACE_ID ? { background: soft(VEHICLE), color: VEHICLE } : p.isWork ? { background: soft(WORK), color: WORK } : { background: 'var(--color-surface-high)', color: 'var(--color-text-2)' }}>
                <TripIcon name={p.icon} size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-[13.5px] font-semibold">
                  <span className="truncate">{p.name}</span>
                  {isCore(p.id) && <span className="flex-none rounded-full bg-[var(--color-surface-high)] px-[7px] py-px text-[10px] font-semibold text-[var(--color-text-2)]">أساسي</span>}
                </span>
                <span className="num mt-0.5 block text-[11px] text-[var(--color-text-3)]">
                  {p.id === HOME_PLACE_ID ? 'نقطة البداية' : n ? `${tripsWord(n)}${d ? ` · ${n1(d.mean)} كم` : ''}` : 'ما فيه مشاوير'}
                </span>
              </span>
              <span className="text-[var(--color-text-3)]">
                <TripIcon name="chevL" size={16} />
              </span>
            </button>
          )
        })}
      </div>
      <button type="button" onClick={onAdd} className="qb-press mt-3 flex h-[46px] w-full items-center justify-center gap-1.5 rounded-[16px] border border-[var(--color-border-strong)] bg-white/[0.06] text-[13.5px] font-semibold">
        <TripIcon name="plus" size={15} width={2.4} />
        إضافة مكان
      </button>
    </Shell>
  )
}

// ---------- الخريطة بملء الشاشة ----------

export function TripMapFull({ initialSel, onClose, onStart, onEdit, onList, onAdd }: { initialSel: string; onClose: () => void; onStart: (to: string) => void; onEdit: (id: string) => void; onList: () => void; onAdd: () => void }) {
  const { mapPlaces, routeOf, perKmFor } = useTripData()
  const count = useTripCount()
  const mapRef = useRef<TripMapHandle>(null)
  const [sel, setSel] = useState(mapPlaces.some((p) => p.id === initialSel) ? initialSel : WORK_PLACE_ID)
  const [zoom, setZoom] = useState(1)
  const chipsRef = useRef<HTMLDivElement>(null)
  const selected = mapPlaces.find((p) => p.id === sel) ?? mapPlaces[0]
  const isHome = selected.id === HOME_PLACE_ID
  const isWork = !!selected.isWork
  const route = isHome ? null : routeOf(HOME_PLACE_ID, selected.id)
  const dist = route ? { mean: route.oneWay } : null
  const pk = perKmFor({ isWork })
  const n = count(selected.id)
  const fitted = useRef(false)

  function pick(id: string, focus: boolean) {
    haptic('tick')
    setSel(id)
    if (focus) mapRef.current?.focus(id)
    requestAnimationFrame(() => chipsRef.current?.querySelector<HTMLElement>(`[data-id="${id}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }))
  }

  return (
    <div dir="rtl" className="fixed inset-0 z-[60] bg-[var(--color-bg)]" style={{ animation: 'qb-screen-in 420ms var(--ease-out-expo) both' }}>
      <TripMap
        ref={(h) => {
          mapRef.current = h
          if (h && !fitted.current) {
            fitted.current = true
            requestAnimationFrame(() => h.fit())
          }
        }}
        places={mapPlaces}
        from={isHome ? null : HOME_PLACE_ID}
        to={isHome ? HOME_PLACE_ID : selected.id}
        car={isHome ? null : isWork ? 'loop' : 'go'}
        label={dist ? `${n1(dist.mean)} كم${pk ? ` · ${n2(dist.mean * pk.total)} ر.س` : ''}` : isHome ? null : 'ما سُجّل بعد'}
        fill
        gesture="full"
        insets={{ top: 76, bottom: 236 }}
        onPlace={(id) => pick(id, false)}
        onZoomChange={setZoom}
      />

      <div className="safe-top pointer-events-none absolute inset-x-0 top-0 z-[3] flex items-center justify-between px-4 pt-3">
        <button type="button" onClick={onClose} aria-label="رجوع" className="qb-glass-circle qb-press pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full border">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9,5 16,12 9,19" />
          </svg>
        </button>
        <span
          className="flex h-10 items-center gap-2 rounded-full border px-4 text-[13.5px] font-bold"
          style={{ background: 'rgba(28,28,33,.9)', borderColor: 'var(--color-border-strong)', backdropFilter: 'blur(20px) saturate(1.6)', WebkitBackdropFilter: 'blur(20px) saturate(1.6)' }}
        >
          أماكنك
          <span className="h-[3px] w-[3px] rounded-full bg-[var(--color-text-3)]" />
          <span className="num text-[var(--color-text-2)]">{mapPlaces.length}</span>
        </span>
        <button type="button" onClick={onList} aria-label="قائمة الأماكن" className="qb-glass-circle qb-press pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full border">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
          </svg>
        </button>
      </div>

      <MapZoomControls mapRef={mapRef} zoom={zoom} onFit={() => mapRef.current?.fit()} className="left-4 top-[calc(env(safe-area-inset-top)+76px)]" />

      <div className="safe-bottom absolute inset-x-0 bottom-0 z-[3] pb-4" style={{ background: 'linear-gradient(to top, rgba(5,5,6,.96) 55%, transparent)' }}>
        <div ref={chipsRef} data-own-gesture className="flex gap-1.5 overflow-x-auto px-4 pb-2.5 pt-7 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {mapPlaces.map((p) => (
            <button
              key={p.id}
              data-id={p.id}
              type="button"
              onClick={() => pick(p.id, true)}
              className="qb-press inline-flex h-[34px] flex-none items-center gap-1.5 rounded-full border pe-3 ps-2.5 text-[12px] font-semibold transition-colors"
              style={p.id === sel ? { background: VEHICLE, color: '#0a0a0c', borderColor: VEHICLE } : { background: 'rgba(28,28,33,.9)', color: 'var(--color-text-2)', borderColor: 'var(--color-border-strong)' }}
            >
              <TripIcon name={p.icon} size={14} />
              {p.name}
            </button>
          ))}
          <button type="button" onClick={onAdd} className="qb-press inline-flex h-[34px] flex-none items-center gap-1.5 rounded-full border border-[var(--color-border-strong)] pe-3 ps-2.5 text-[12px] font-semibold" style={{ background: 'rgba(28,28,33,.9)' }}>
            <TripIcon name="plus" size={14} width={2.4} />
            مكان
          </button>
        </div>
        <div key={selected.id} className="mx-4 rounded-[22px] border border-[var(--color-border-strong)] p-3.5" style={{ background: 'rgba(26,26,31,.94)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', animation: 'qb-rise 400ms var(--ease-out-expo) both' }}>
          <div className="flex items-center gap-3">
            <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[14px]" style={isHome ? { background: soft(VEHICLE), color: VEHICLE } : isWork ? { background: soft(WORK), color: WORK } : { background: 'var(--color-surface-high)', color: 'var(--color-text-2)' }}>
              <TripIcon name={selected.icon} size={19} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">{selected.name}</span>
              <span className="block text-[11px] text-[var(--color-text-3)]">{isHome ? 'نقطة بداية مشاويرك' : isWork ? 'مكان عمل · ذهاب وعودة باليوم' : n ? `${tripsWord(n)} من المنزل` : 'ما سجّلت له مشوار بعد'}</span>
            </span>
            {isCore(selected.id) && <span className="rounded-full bg-[var(--color-surface-high)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-text-2)]">أساسي</span>}
          </div>
          {dist && (
            <div className="mt-2.5 flex gap-3.5 text-[11.5px] text-[var(--color-text-2)]">
              <span>
                المسافة <b className="num text-[13px] text-[var(--color-text)]">{n1(dist.mean)}</b> كم
              </span>
              {pk && (
                <span>
                  ذهاب وعودة <b className="num text-[13px] text-[var(--color-text)]">{n2(route!.both * pk.total)}</b> ر.س
                </span>
              )}
            </div>
          )}
          <div className="mt-3 grid gap-2" style={{ gridTemplateColumns: '1.4fr 1fr' }}>
            <button type="button" disabled={isHome} onClick={() => onStart(selected.id)} className="qb-press flex h-[46px] items-center justify-center gap-1.5 rounded-[16px] text-[13.5px] font-semibold text-[var(--color-on-accent)] disabled:opacity-35" style={WHITE_BTN}>
              <TripIcon name="play" size={15} />
              ابدأ مشوار
            </button>
            <button type="button" onClick={() => onEdit(selected.id)} className="qb-press flex h-[46px] items-center justify-center gap-1.5 rounded-[16px] border border-[var(--color-border-strong)] bg-white/[0.06] text-[13.5px] font-semibold">
              <EditGlyph />
              تعديل
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function EditGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3Z" />
      <path d="M13.5 8 16 10.5" />
    </svg>
  )
}
