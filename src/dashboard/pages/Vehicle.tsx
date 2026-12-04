import { useMemo, useState } from 'react'
import { useData } from '../../state/DataContext'
import { computeOilChangeStatus } from '../../lib/vehicleMaintenance'
import { computeFuelStats, computeVehicleCostStats } from '../../lib/fuelConsumption'
import { buildVehicleEntries, filterVehicleEntries, groupVehicleByMonth, quickToFilter, type QuickFilter } from '../../lib/vehicleLog'
import { allRoutes, perKmCost, routePeriod, tripRates } from '../../lib/trips'
import { formatDate } from '../../lib/format'
import { CardHead, Chips, Empty, Money, Ring, fmt, soft, useHide } from '../ui'
import type { Dash } from '../useDash'

const one = (n: number | null, d = 1) => (n === null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }))

const QUICK: [QuickFilter, string][] = [
  ['all', 'الكل'],
  ['fuel', 'وقود'],
  ['oil', 'زيت'],
  ['full', 'كاملة'],
  ['partial', 'جزئية'],
  ['others', 'دفعها غيري'],
]

export function Vehicle({ dash }: { dash: Dash }) {
  const { vehicleOdometerKm, vehicleOilBaselineKm, vehicleOilIntervalKm, fuelLogs, oilChanges, fuelTankCapacityL, tripJourneys, tripPlaces, tripSettings } = useData()
  const hide = useHide()
  const [quick, setQuick] = useState<QuickFilter>('all')
  const [months, setMonths] = useState(3)

  const oil = vehicleOdometerKm !== null && vehicleOilBaselineKm !== null ? computeOilChangeStatus(vehicleOdometerKm, vehicleOilBaselineKm, vehicleOilIntervalKm) : null
  const fuel = computeFuelStats(fuelLogs, fuelTankCapacityL)
  const cost = computeVehicleCostStats(fuelLogs, oilChanges)
  const entries = useMemo(() => buildVehicleEntries(fuelLogs, oilChanges, vehicleOilIntervalKm, vehicleOdometerKm), [fuelLogs, oilChanges, vehicleOilIntervalKm, vehicleOdometerKm])
  const groups = groupVehicleByMonth(filterVehicleEntries(entries, quickToFilter(quick, 'new'), dash.todayIso))
  const rates = tripRates(fuelLogs, oilChanges, vehicleOilIntervalKm, tripSettings.calibrationAfterKm)
  const name = (id: string) => tripPlaces.find((p) => p.id === id)?.name ?? '—'
  const routes = allRoutes(tripJourneys, tripPlaces)
    .map((r) => {
      const p = routePeriod(r, dash.month)
      const per = perKmCost(rates, r.isWork)
      return { r, ...p, cost: per ? p.km * per.total : null }
    })
    .filter((x) => x.trips > 0)
    .sort((a, b) => b.km - a.km)
  const routesTotal = routes.reduce((s, x) => s + (x.cost ?? 0), 0)
  const maxKm = Math.max(1, ...routes.map((x) => x.km))
  const oilColor = !oil ? 'var(--color-text-3)' : oil.overdue ? 'var(--color-expense)' : oil.dueSoon ? 'var(--color-subscription)' : 'var(--color-vehicle)'

  if (vehicleOdometerKm === null && !fuelLogs.length && !oilChanges.length) {
    return (
      <div className="d-grid">
        <div className="card c7">
          <Empty>ما سجلت بيانات للسيارة بعد. تبدأ من «السيارة» بجوالك بقراءة العداد وأول تعبئة.</Empty>
        </div>
      </div>
    )
  }

  return (
    <div className="d-grid">
      <div className="hero c4" style={{ padding: 20 }}>
        <div className="k">عداد السيارة</div>
        <div style={{ fontSize: 34, fontWeight: 700 }} className="num">
          {vehicleOdometerKm === null ? '—' : fmt(vehicleOdometerKm)} <span className="cur">كم</span>
        </div>
        {oil ? (
          <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginTop: 16 }}>
            <div style={{ position: 'relative' }}>
              <Ring pct={Math.min(1, oil.pct / 100)} size={96} color={oilColor} stroke={8} />
              <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
                <b className="num">{Math.round(oil.pct)}%</b>
              </div>
            </div>
            <div>
              <b style={{ fontSize: 13 }}>عمر الزيت</b>
              <div className="t2 num" style={{ fontSize: 12, marginTop: 4 }}>
                {fmt(oil.drivenSinceLastChange)} كم منذ آخر تغيير
              </div>
              <div className="num" style={{ fontSize: 12, color: oilColor, marginTop: 2 }}>
                {oil.overdue ? `متأخر ${fmt(-oil.remainingKm)} كم` : `متبقي ${fmt(oil.remainingKm)} كم`}
              </div>
              <div className="muted num" style={{ fontSize: 11 }}>
                التغيير القادم عند {fmt(vehicleOilBaselineKm! + vehicleOilIntervalKm)} كم
              </div>
            </div>
          </div>
        ) : (
          <p className="empty-note" style={{ marginTop: 14 }}>
            حدّد آخر تغيير زيت من جوالك عشان يظهر عمر الزيت هنا.
          </p>
        )}
      </div>

      <div className="card c4">
        <CardHead title="استهلاك الوقود" sub={fuel.segments.length ? `آخر ${fuel.segments.length} ${fuel.segments.length === 1 ? 'فترة' : 'فترات'} بين تعبئتين كاملتين` : undefined} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {(
            [
              ['معدل الاستهلاك', one(fuel.avgKmPerLiter), 'كم/لتر'],
              ['لكل 100 كم', one(fuel.avgLitersPer100Km), 'لتر'],
              ['المدى بخزان كامل', fuel.estimatedRangeKm === null ? '—' : fmt(fuel.estimatedRangeKm), 'كم'],
              ['سعة الخزان', fuelTankCapacityL === null ? '—' : fmt(fuelTankCapacityL), 'لتر'],
            ] as const
          ).map(([l, v, u]) => (
            <div key={l} className="tile" style={{ background: 'rgba(255,255,255,.03)' }}>
              <div className="k" style={{ fontSize: 11 }}>
                {l}
              </div>
              <b className="num" style={{ fontSize: 18 }}>
                {v} <span className="cur">{u}</span>
              </b>
            </div>
          ))}
        </div>
        {!fuel.segments.length && <p className="empty-note" style={{ marginTop: 10 }}>يحتاج تعبئتين كاملتين على الأقل.</p>}
      </div>

      <div className="card c4">
        <CardHead title="التكلفة" />
        <div className="k">تكلفة الكيلومتر{cost.drivenKm > 0 ? ` · آخر ${fmt(cost.drivenKm)} كم` : ''}</div>
        <b style={{ fontSize: 24 }} className="num">
          {cost.costPerKm === null ? '—' : hide ? '•••' : cost.costPerKm.toFixed(2)} <span className="cur">ر.س/كم</span>
        </b>
        <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
          <div className="tile" style={{ flex: 1, background: 'rgba(255,255,255,.03)' }}>
            <div className="k">
              <i style={{ background: 'var(--color-fuel)' }} />
              الوقود
            </div>
            <b>
              <Money v={cost.fuelCostTotal} />
            </b>
          </div>
          <div className="tile" style={{ flex: 1, background: 'rgba(255,255,255,.03)' }}>
            <div className="k">
              <i style={{ background: 'var(--color-vehicle)' }} />
              الزيت
            </div>
            <b>
              <Money v={cost.oilCostTotal} />
            </b>
          </div>
        </div>
        {cost.paidByOthers > 0 && (
          <p className="empty-note" style={{ marginTop: 8 }}>
            منها <Money v={cost.paidByOthers} /> دفعها غيرك
            {cost.ownCostPerKm !== null && (
              <>
                ، وتكلفتك أنت <span className="num">{hide ? '•••' : cost.ownCostPerKm.toFixed(2)}</span> ر.س/كم
              </>
            )}
          </p>
        )}
      </div>

      <div className="card c7">
        <CardHead title="سجل العمليات">
          <Chips options={QUICK} value={quick} onChange={setQuick} />
        </CardHead>
        {!groups.length && <Empty>ما فيه عمليات بهذا الفلتر</Empty>}
        {groups.slice(0, months).map((g) => (
          <div key={g.key} style={{ marginTop: 10 }}>
            <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', padding: '10px 12px', borderRadius: 14, background: 'rgba(255,255,255,.03)', fontSize: 12, color: 'var(--color-text-2)' }}>
              <b className="num" style={{ color: 'var(--color-text)' }}>
                {g.label}
              </b>
              <Money v={g.cost} />
              <span className="num">
                {g.items.length} {g.items.length === 1 ? 'عملية' : g.items.length <= 10 ? 'عمليات' : 'عملية'}
              </span>
              {g.liters > 0 && <span className="num">{one(g.liters, 0)} لتر</span>}
              {g.drivenKm > 0 && <span className="num">{fmt(g.drivenKm)} كم</span>}
              {g.avgKmPerLiter !== null && <span className="num">متوسط {one(g.avgKmPerLiter)} كم/لتر</span>}
            </div>
            <table>
              <tbody>
                {g.items.map((e) => {
                  const badge = e.kind === 'fuel' ? (e.log.paidByPersonId ? 'مساهمة' : e.log.isFullTank ? 'كاملة' : 'جزئية') : ''
                  const sub =
                    e.kind === 'fuel'
                      ? [formatDate(e.date), e.drivenKm !== null ? `${fmt(e.drivenKm)} كم` : null, e.kmPerLiter !== null ? `${one(e.kmPerLiter)} كم/ل` : null].filter(Boolean).join(' · ')
                      : `${formatDate(e.date)} · ${fmt(e.odometerKm)} كم`
                  return (
                    <tr key={e.id}>
                      <td>
                        <b style={{ fontWeight: 600 }}>{e.kind === 'fuel' ? 'تعبئة وقود' : 'تغيير زيت'}</b>{' '}
                        {badge && (
                          <span className="tag" style={{ background: badge === 'مساهمة' ? 'rgba(255,255,255,.08)' : soft('var(--color-vehicle)'), color: badge === 'مساهمة' ? 'var(--color-text-2)' : 'var(--color-vehicle)' }}>
                            {badge}
                          </span>
                        )}
                        <div className="muted num" style={{ fontSize: 11, marginTop: 2 }}>
                          {sub}
                        </div>
                      </td>
                      <td className="t2 num">{e.kind === 'fuel' ? `${one(e.log.liters, 0)} لتر` : ''}</td>
                      <td className="l">
                        <b>{e.cost ? <Money v={e.cost} /> : <span className="muted">—</span>}</b>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ))}
        {groups.length > months && (
          <button className="link more-btn" onClick={() => setMonths((m) => m + 3)}>
            أشهر أقدم
          </button>
        )}
      </div>

      <div className="card c5">
        <CardHead title="مساراتي" sub="هالشهر">
          {routes.length > 0 && (
            <b>
              <Money v={routesTotal} />
            </b>
          )}
        </CardHead>
        {routes.length ? (
          routes.map((x) => (
            <div key={x.r.key} className="d-row" style={{ flexWrap: 'wrap' }}>
              <div className="tt">
                <b>
                  {name(x.r.a)} ↔ {name(x.r.b)}
                </b>
                <small className="num">
                  {x.trips} {x.trips === 1 ? 'مرة' : x.trips <= 10 ? 'مرات' : 'مرة'} · {fmt(x.km)} كم
                </small>
              </div>
              <b className="amt">{x.cost === null ? <span className="muted">—</span> : <Money v={x.cost} />}</b>
              <div className="track" style={{ width: '100%', height: 5 }}>
                <span style={{ width: `${(x.km / maxKm) * 100}%`, background: 'var(--color-vehicle)' }} />
              </div>
            </div>
          ))
        ) : (
          <Empty>ما سجلت مشاوير هالشهر</Empty>
        )}
        <p className="empty-note" style={{ marginTop: 8 }}>
          {perKmCost(rates, false) ? 'التكلفة = المسافة × تكلفة الكيلو من آخر سعر لتر ومعدل استهلاكك، مع الزيت.' : 'تكلفة المسارات تظهر بعد تعبئتين كاملتين بسعر مسجّل.'}
        </p>
      </div>
    </div>
  )
}
