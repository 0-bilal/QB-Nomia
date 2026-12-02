import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ScreenScroll } from '../components/ScreenScroll'
import { ScreenHeader } from '../components/ScreenHeader'
import { EmptyState } from '../components/ui'
import { RouteRow } from '../components/trips/TripCostSection'
import { n1, n2, timesCount, useTripData } from '../components/trips/useTripData'
import { haptic } from '../lib/haptics'
import { localIso } from '../lib/homeFeed'
import { rise } from '../lib/motion'
import { routePeriod } from '../lib/trips'

type Period = 'month' | 'prev' | 'all'

function prevMonth(prefix: string): string {
  const [y, m] = prefix.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

/** «مساراتي»: كل مسار بين مكانين بسجل واحد للاتجاهين، مرتبة بالأعلى تكلفة بالفترة. */
export function TripRoutesScreen() {
  const navigate = useNavigate()
  const { routes, perKmFor } = useTripData()
  const [period, setPeriod] = useState<Period>('month')
  const month = localIso(new Date()).slice(0, 7)
  const prefix = period === 'month' ? month : period === 'prev' ? prevMonth(month) : null

  const list = routes
    .map((r) => {
      const p = routePeriod(r, prefix)
      const pk = perKmFor(r)
      return { r, ...p, cost: pk ? p.km * pk.total : null }
    })
    .filter((x) => x.trips > 0)
    .sort((a, b) => (b.cost ?? b.km) - (a.cost ?? a.km))
  const totalCost = list.reduce((s, x) => s + (x.cost ?? 0), 0)
  const totalKm = list.reduce((s, x) => s + x.km, 0)
  const trips = list.reduce((s, x) => s + x.trips, 0)
  const hasCost = list.some((x) => x.cost !== null)
  const top = list[0] ? (list[0].cost ?? list[0].km) : 1

  return (
    <ScreenScroll header={<ScreenHeader title="مساراتي" onBack={() => navigate(-1)} />}>
      <div className="-mt-3 mb-4 text-[12px] text-[var(--color-text-3)]">كل مسار بين مكانين له سجله وتكلفته</div>

      <div className="qb-card-elevated qb-rise mb-4 p-4" style={rise(0)}>
        <div className="text-[11.5px] text-[var(--color-text-3)]">مشاوير {period === 'month' ? 'هالشهر' : period === 'prev' ? 'الشهر الماضي' : 'كل الفترة'}</div>
        <div className="num mt-1 text-[36px] font-bold leading-tight tracking-tight">
          {hasCost ? n2(totalCost) : n1(totalKm)}
          <span className="ms-1 font-sans text-[14px] font-medium text-[var(--color-text-3)]">{hasCost ? 'ر.س' : 'كم'}</span>
        </div>
        <div className="mt-1.5 flex gap-3.5 text-[11.5px] text-[var(--color-text-2)]">
          <span>
            <b className="num text-[var(--color-text)]">{n1(totalKm)}</b> كم
          </span>
          <span>{timesCount(trips)}</span>
          <span>
            <b className="num text-[var(--color-text)]">{list.length}</b> مسارات
          </span>
        </div>
      </div>

      <div className="qb-rise -mx-5 mb-3 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none]" style={rise(1)} data-own-gesture>
        {(
          [
            ['month', 'هالشهر'],
            ['prev', 'الشهر الماضي'],
            ['all', 'الكل'],
          ] as [Period, string][]
        ).map(([k, t]) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              haptic('tick')
              setPeriod(k)
            }}
            className="qb-press h-8 flex-none rounded-full border px-3.5 text-[12px] font-semibold transition-colors"
            style={period === k ? { background: 'var(--color-accent)', color: 'var(--color-on-accent)', borderColor: 'var(--color-accent)' } : { background: 'var(--color-surface)', color: 'var(--color-text-2)', borderColor: 'var(--color-border)' }}
          >
            {t}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <EmptyState title="ما فيه مشاوير بهالفترة" desc="ابدأ مشوار من «صيانة السيارة»، وكل جزء بين مكانين ينزل هنا بمساره." />
      ) : (
        <div className="qb-card qb-rise overflow-hidden" style={rise(2)}>
          {list.map((x, i) => (
            <RouteRow
              key={x.r.key}
              a={x.r.a}
              b={x.r.b}
              badge={x.r.isWork}
              divider={i > 0}
              cost={x.cost}
              km={x.km}
              share={(x.cost ?? x.km) / top}
              pct={hasCost && totalCost ? (x.cost ?? 0) / totalCost : totalKm ? x.km / totalKm : 0}
              sub={`${timesCount(x.trips)} · ${n1(x.r.oneWay)} كم${x.r.go && x.r.back ? ` · ذهاب ${n1(x.r.go.mean)} / عودة ${n1(x.r.back.mean)}` : ''}`}
            />
          ))}
        </div>
      )}
      <div className="h-4" />
    </ScreenScroll>
  )
}
