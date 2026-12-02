import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../state/DataContext'
import { formatMoney } from '../lib/format'
import { computeOilChangeStatus } from '../lib/vehicleMaintenance'
import { computeFuelStats, computeVehicleCostStats } from '../lib/fuelConsumption'
import { ScreenScroll } from '../components/ScreenScroll'
import { ScreenHeader } from '../components/ScreenHeader'
import { AmountPad } from '../components/AmountPad'
import { SheetHandle } from '../components/SheetHandle'
import { IconBubble, RingProgress, Segmented, StatTile } from '../components/ui'
import { rise } from '../lib/motion'
import { VehicleLogSection, type LogScrollContext } from '../components/VehicleLogSection'
import { TripCostSection } from '../components/trips/TripCostSection'
import { TripCapsule } from '../components/trips/TripCapsule'
import { TripArriveSheet, TripEditJourneySheet, TripResultSheet, TripStartSheet, type TripSheetState } from '../components/trips/TripSheets'
import { TripMapFull, TripPlaceSheet, TripPlacesListSheet } from '../components/trips/TripPlaces'

function EditIcon() {
  return (
    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3Z" />
      <path d="M13.5 8 16 10.5" />
    </svg>
  )
}

function CarIcon({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 13.5 5 8a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 8l2 5.5" />
      <path d="M2.5 13.5h19v4a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1v-1h-11v1a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1v-4Z" />
      <circle cx="7" cy="15.5" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="17" cy="15.5" r="1.3" fill="currentColor" stroke="none" />
    </svg>
  )
}

function FuelIcon({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 21V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v15" />
      <path d="M4 21h10" />
      <path d="M6.5 11h5" />
      <path d="M14 8.5 17 11v6a1.5 1.5 0 0 0 3 0V9.5a1.5 1.5 0 0 0-.44-1.06L17.5 6.4" />
    </svg>
  )
}

/**
 * ورقة إدخال رقم (العداد، فاصل الزيت، سعة الخزان) — نفس لوحة الأرقام الثابتة
 * بزر الحفظ داخلها، بدل محرر مضمّن داخل البطاقة.
 */
function NumberSheet({
  label,
  unit,
  initialValue,
  color,
  onSave,
  onCancel,
}: {
  label: string
  unit: string
  initialValue: number | null
  color: string
  onSave: (value: number) => void
  onCancel: () => void
}) {
  const [value, setValue] = useState(initialValue ? String(initialValue) : '')
  const numeric = Number(value)
  const canSave = value.trim() !== '' && numeric > 0

  return (
    <div dir="rtl" className="fixed inset-0 z-[65] flex items-end justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[6px]" style={{ animation: 'fade-in 180ms ease-out both' }} onClick={onCancel} aria-hidden="true" />
      <div
        className="relative w-full max-w-[480px] rounded-t-[32px] border-x border-t border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-5 pb-4 shadow-[0_-24px_60px_-20px_rgba(0,0,0,0.85)]"
        style={{ animation: 'sheet-in 420ms var(--ease-out-expo) both' }}
      >
        <SheetHandle onDismiss={onCancel} />
        <div className="mb-1 text-center text-[12.5px] text-[var(--color-text-2)]">{label}</div>
        <div dir="ltr" className="mb-4 flex items-baseline justify-center gap-2" style={{ color }}>
          <span key={value} className="num text-[44px] font-bold tracking-tight" style={{ animation: 'qb-pop 260ms var(--ease-spring) both' }}>
            {value || '0'}
          </span>
          <span className="flex-shrink-0 text-[16px] font-medium opacity-60">{unit}</span>
        </div>
        <div className="safe-bottom">
          <AmountPad value={value} onChange={setValue} color={color} action={{ label: 'حفظ', icon: <CheckGlyph />, color, disabled: !canSave, onPress: () => onSave(numeric) }} />
        </div>
      </div>
    </div>
  )
}

function CheckGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  )
}

type OperationType = 'oil' | 'fuel'

export function VehicleScreen() {
  const navigate = useNavigate()
  const {
    vehicleOdometerKm,
    setVehicleOdometerKm,
    vehicleOilIntervalKm,
    setVehicleOilIntervalKm,
    vehicleOilBaselineKm,
    oilChanges,
    fuelTankCapacityL,
    setFuelTankCapacityL,
    fuelLogs,
    activeJourney,
  } = useData()
  const [tripSheet, setTripSheet] = useState<TripSheetState | null>(null)
  const [freshPlaceId, setFreshPlaceId] = useState<string | null>(null)
  const [mapFull, setMapFull] = useState<string | null>(null)
  const [sectionSel, setSectionSel] = useState<string | null>(null)
  const [sectionKey, setSectionKey] = useState(0)

  const [activeType, setActiveType] = useState<OperationType>('oil')
  // الكبسولة العائمة تعرض «سجل العمليات · 11/2026» أثناء التمرير داخل السجل.
  const [logCtx, setLogCtx] = useState<LogScrollContext | null>(null)
  const [editing, setEditing] = useState<'odometer' | 'interval' | 'fuelCapacity' | null>(null)

  const hasBaseline = vehicleOdometerKm !== null && vehicleOilBaselineKm !== null
  const oil = hasBaseline ? computeOilChangeStatus(vehicleOdometerKm!, vehicleOilBaselineKm!, vehicleOilIntervalKm) : null
  const pct = oil ? Math.min(100, Math.max(0, oil.pct)) : 0
  const nextChangeKm = hasBaseline ? vehicleOilBaselineKm! + vehicleOilIntervalKm : null

  const fuelStats = computeFuelStats(fuelLogs, fuelTankCapacityL)
  const costStats = computeVehicleCostStats(fuelLogs, oilChanges)


  const vColor = 'var(--color-vehicle)'
  const oilColor = oil ? (oil.overdue ? 'var(--color-expense)' : oil.dueSoon ? 'var(--color-subscription)' : vColor) : vColor

  return (
    <ScreenScroll header={<ScreenHeader title="صيانة السيارة" onBack={() => navigate(-1)} capsuleTitle={logCtx ? 'سجل العمليات' : undefined} capsuleMeta={logCtx?.month ?? undefined} capsule={activeJourney ? <TripCapsule journey={activeJourney} onArrive={() => setTripSheet({ kind: 'arrive' })} /> : undefined} />}>
      {tripSheet?.kind === 'start' && <TripStartSheet initial={tripSheet} onClose={() => setTripSheet(null)} />}
      {tripSheet?.kind === 'arrive' && activeJourney && (
        <TripArriveSheet
          key={tripSheet.pick ?? 'arrive'}
          initialPick={tripSheet.pick}
          onClose={() => setTripSheet(null)}
          onFinished={(journey) => setTripSheet({ kind: 'result', journey })}
          onAddPlace={() => setTripSheet({ kind: 'place', then: 'arrive' })}
        />
      )}
      {tripSheet?.kind === 'result' && <TripResultSheet journey={tripSheet.journey} onClose={() => setTripSheet(null)} />}
      {tripSheet?.kind === 'edit' && <TripEditJourneySheet journeyId={tripSheet.journeyId} onClose={() => setTripSheet(null)} />}
      {mapFull && (
        <TripMapFull
          key={sectionKey}
          initialSel={mapFull}
          onClose={() => setMapFull(null)}
          onStart={(to) => {
            setMapFull(null)
            setTripSheet({ kind: 'start', placeId: 'home', viaPlaceId: to === 'home' ? undefined : to })
          }}
          onEdit={(id) => setTripSheet({ kind: 'place', id })}
          onList={() => setTripSheet({ kind: 'places' })}
          onAdd={() => setTripSheet({ kind: 'place' })}
        />
      )}
      {tripSheet?.kind === 'places' && (
        <TripPlacesListSheet onClose={() => setTripSheet(null)} onEdit={(id) => setTripSheet({ kind: 'place', id })} onAdd={() => setTripSheet({ kind: 'place' })} />
      )}
      {tripSheet?.kind === 'place' && (
        <TripPlaceSheet
          key={tripSheet.id ?? 'new'}
          placeId={tripSheet.id}
          onClose={() => setTripSheet(tripSheet.then === 'arrive' && activeJourney ? { kind: 'arrive' } : null)}
          onSaved={(id) => {
            if (!tripSheet.id) setFreshPlaceId(id)
            setSectionSel(id === 'home' ? null : id)
            setSectionKey((k) => k + 1)
            if (mapFull) setMapFull(id)
            // مكان جديد من «وصلت»: نرجع لها والمكان مختار.
            setTripSheet(tripSheet.then === 'arrive' && activeJourney ? { kind: 'arrive', pick: id } : null)
          }}
          onDeleted={() => {
            setSectionSel(null)
            setSectionKey((k) => k + 1)
            if (mapFull) setMapFull('work')
          }}
        />
      )}
      {editing === 'odometer' && (
        <NumberSheet
          label="عداد السيارة الحالي"
          unit="كم"
          initialValue={vehicleOdometerKm}
          color={vColor}
          onSave={(v) => {
            setVehicleOdometerKm(v)
            setEditing(null)
          }}
          onCancel={() => setEditing(null)}
        />
      )}
      {editing === 'interval' && (
        <NumberSheet
          label="فاصل تغيير الزيت (كل كم كيلومتر توصي بالتغيير)"
          unit="كم"
          initialValue={vehicleOilIntervalKm}
          color={vColor}
          onSave={(v) => {
            setVehicleOilIntervalKm(v)
            setEditing(null)
          }}
          onCancel={() => setEditing(null)}
        />
      )}
      {editing === 'fuelCapacity' && (
        <NumberSheet
          label="سعة خزان الوقود"
          unit="لتر"
          initialValue={fuelTankCapacityL}
          color={vColor}
          onSave={(v) => {
            setFuelTankCapacityL(v)
            setEditing(null)
          }}
          onCancel={() => setEditing(null)}
        />
      )}
      <div className="qb-card-elevated qb-rise mb-4 p-5">
        {(
          <>
            <div className="mb-5 flex items-center gap-3">
              <IconBubble color={vColor} size={46}>
                <CarIcon />
              </IconBubble>
              <div className="min-w-0 flex-1">
                <div className="text-[16px] font-semibold">سيارتي</div>
                <div className="truncate text-[11.5px] text-[var(--color-text-3)]">الممشى، الزيت، واستهلاك الوقود</div>
              </div>
            </div>

            <button onClick={() => setEditing('odometer')} className="qb-press mb-5 block w-full text-right">
              <div className="mb-1 flex items-center gap-2 text-[12.5px] text-[var(--color-text-2)]">
                عداد السيارة
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/[0.08] text-[var(--color-text-2)]">
                  <EditIcon />
                </span>
              </div>
              {vehicleOdometerKm !== null ? (
                <div dir="ltr" className="num flex items-baseline justify-end gap-2">
                  <span className="text-[40px] font-bold leading-none tracking-tight">{vehicleOdometerKm.toLocaleString('en-US')}</span>
                  <span className="text-[15px] font-medium text-[var(--color-text-3)]">كم</span>
                </div>
              ) : (
                <div className="text-[18px] font-semibold text-[var(--color-text-3)]">اضغط لتحديد العداد</div>
              )}
            </button>

            <Segmented
              options={[
                ['oil', 'تغيير الزيت'],
                ['fuel', 'تعبئة وقود'],
              ]}
              value={activeType}
              onChange={setActiveType}
              color={vColor}
              className="mb-4"
            />

            {activeType === 'oil' ? (
              <>
                {!hasBaseline ? (
                  <div className="mb-4 rounded-[20px] bg-white/[0.04] p-4 text-[12.5px] leading-relaxed text-[var(--color-text-2)]">
                    {vehicleOdometerKm === null
                      ? 'حدّد عداد السيارة الحالي، ثم اضغط "تم تغيير الزيت" أول مرة عشان يبدأ التتبّع.'
                      : 'اضغط "تم تغيير الزيت" أول مرة عشان يبدأ حساب الممشى منذ آخر تغيير.'}
                  </div>
                ) : (
                  <div className="mb-4 flex items-center gap-4">
                    <RingProgress pct={pct} size={100} color={oilColor}>
                      <span className="num text-[20px] font-bold leading-none">{Math.round(100 - pct)}%</span>
                      <span className="mt-1 text-[9.5px] text-[var(--color-text-3)]">عمر الزيت</span>
                    </RingProgress>
                    <div className="min-w-0 flex-1">
                      <div className="num text-[20px] font-bold" style={{ color: oilColor }}>
                        {Math.round(oil!.drivenSinceLastChange).toLocaleString('en-US')} كم
                      </div>
                      <div className="text-[11.5px] text-[var(--color-text-3)]">منذ آخر تغيير</div>
                      <div className="mt-2 text-[11.5px] font-medium" style={{ color: oil!.overdue ? 'var(--color-expense)' : 'var(--color-text-2)' }}>
                        {oil!.overdue
                          ? `تجاوزت الفاصل بـ ${Math.round(-oil!.remainingKm).toLocaleString('en-US')} كم`
                          : `متبقي ${Math.round(oil!.remainingKm).toLocaleString('en-US')} كم`}
                      </div>
                      <div className="num text-[11px] text-[var(--color-text-3)]">التغيير القادم عند {nextChangeKm!.toLocaleString('en-US')} كم</div>
                    </div>
                  </div>
                )}

                <button onClick={() => setEditing('interval')} className="qb-press mb-4 flex w-full items-center justify-between rounded-[18px] bg-white/[0.04] px-4 py-3">
                  <span className="text-[12px] text-[var(--color-text-3)]">فاصل تغيير الزيت</span>
                  <span className="num text-[13px] font-semibold">{vehicleOilIntervalKm.toLocaleString('en-US')} كم</span>
                </button>

                <button
                  onClick={() => navigate('/vehicle/log/oil')}
                  disabled={vehicleOdometerKm === null}
                  className="qb-press w-full rounded-full py-3.5 text-[14px] font-semibold text-[#0a0a0c] disabled:opacity-35"
                  style={{ background: vColor, boxShadow: '0 14px 30px -14px var(--color-vehicle)' }}
                >
                  تم تغيير الزيت
                </button>
              </>
            ) : (
              <>
                {fuelStats.avgKmPerLiter === null ? (
                  <div className="mb-4 rounded-[20px] bg-white/[0.04] p-4 text-[12.5px] leading-relaxed text-[var(--color-text-2)]">
                    سجّل تعبئتين كاملتين على الأقل (لين آخر الخزان) عشان يبدأ حساب معدل الاستهلاك والمدى المتوقع.
                  </div>
                ) : (
                  <div className="mb-4 grid grid-cols-2 gap-2.5">
                    <div className="rounded-[18px] bg-white/[0.04] p-3.5">
                      <div className="mb-1 text-[11px] text-[var(--color-text-3)]">معدل الاستهلاك</div>
                      <div className="num text-[17px] font-bold" style={{ color: vColor }}>
                        {fuelStats.avgKmPerLiter.toLocaleString('en-US', { maximumFractionDigits: 1 })}
                        <span className="text-[11px] font-medium text-[var(--color-text-3)]"> كم/لتر</span>
                      </div>
                    </div>
                    <div className="rounded-[18px] bg-white/[0.04] p-3.5">
                      <div className="mb-1 text-[11px] text-[var(--color-text-3)]">لكل 100 كم</div>
                      <div className="num text-[17px] font-bold" style={{ color: vColor }}>
                        {fuelStats.avgLitersPer100Km!.toLocaleString('en-US', { maximumFractionDigits: 1 })}
                        <span className="text-[11px] font-medium text-[var(--color-text-3)]"> لتر</span>
                      </div>
                    </div>
                    {fuelStats.estimatedRangeKm !== null && (
                      <div className="col-span-2 flex items-center justify-between rounded-[18px] bg-white/[0.04] px-3.5 py-3">
                        <span className="text-[11.5px] text-[var(--color-text-3)]">المدى التقديري بخزان كامل</span>
                        <span className="num text-[15px] font-bold" style={{ color: vColor }}>
                          {Math.round(fuelStats.estimatedRangeKm).toLocaleString('en-US')} كم
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <button onClick={() => setEditing('fuelCapacity')} className="qb-press mb-4 flex w-full items-center justify-between rounded-[18px] bg-white/[0.04] px-4 py-3">
                  <span className="text-[12px] text-[var(--color-text-3)]">سعة خزان الوقود</span>
                  <span className="num text-[13px] font-semibold">{fuelTankCapacityL !== null ? `${fuelTankCapacityL.toLocaleString('en-US')} لتر` : 'ما تحدد بعد'}</span>
                </button>

                <button
                  onClick={() => navigate('/vehicle/log/fuel')}
                  className="qb-press w-full rounded-full py-3.5 text-[14px] font-semibold text-[#0a0a0c]"
                  style={{ background: vColor, boxShadow: '0 14px 30px -14px var(--color-vehicle)' }}
                >
                  تسجيل تعبئة وقود
                </button>
              </>
            )}
          </>
        )}
      </div>

      {costStats.costPerKm !== null && (
        <div className="qb-rise mb-6 grid grid-cols-2 gap-3" style={rise(1)}>
          {costStats.paidByOthers > 0 && costStats.ownCostPerKm !== null ? (
            // فيه مساهمات: رقمان — اللي دفعته أنت، والتكلفة الحقيقية للسيارة.
            <>
              <StatTile
                label={`اللي دفعته أنت (آخر ${Math.round(costStats.drivenKm).toLocaleString('en-US')} كم)`}
                value={`${costStats.ownCostPerKm.toLocaleString('en-US', { maximumFractionDigits: 2 })} ر.س/كم`}
                color={vColor}
              />
              <StatTile
                label="التكلفة الحقيقية للسيارة"
                value={`${costStats.costPerKm.toLocaleString('en-US', { maximumFractionDigits: 2 })} ر.س/كم`}
                color={vColor}
                sub={`منها ${formatMoney(costStats.paidByOthers)} دفعها غيرك`}
              />
            </>
          ) : (
            <StatTile
              className="col-span-2"
              label={`تكلفة الكيلومتر (آخر ${Math.round(costStats.drivenKm).toLocaleString('en-US')} كم)`}
              value={`${costStats.costPerKm.toLocaleString('en-US', { maximumFractionDigits: 2 })} ر.س/كم`}
              color={vColor}
            />
          )}
          <StatTile label="الوقود" value={formatMoney(costStats.fuelCostTotal)} color="var(--color-fuel)" icon={<FuelIcon size={17} />} />
          <StatTile label="الزيت" value={formatMoney(costStats.oilCostTotal)} color={vColor} icon={<CarIcon size={17} />} sub={`الإجمالي ${formatMoney(costStats.totalCost)}`} />
        </div>
      )}

      <TripCostSection key={`${freshPlaceId ?? 'trips'}-${sectionKey}`} onOpen={setTripSheet} onExpandMap={setMapFull} freshPlaceId={freshPlaceId} selectedPlace={sectionSel} />

      <VehicleLogSection onContextChange={setLogCtx} />
    </ScreenScroll>
  )
}
