import { useState } from 'react'
import { useData } from '../../state/DataContext'
import { BUSINESS_NAME, businessMonth, cycleLabel, kindLabel, lastMonths, monthlyCollected, monthlyValue, type ClientStatusKey } from '../../lib/business'
import { formatDate } from '../../lib/format'
import { MONTHS_AR } from '../../lib/txFilters'
import { CardHead, Chips, Empty, Money, Spark, soft } from '../ui'
import type { Dash } from '../useDash'

type Filter = 'all' | ClientStatusKey

const STATUS_COLOR: Record<ClientStatusKey, string> = {
  late: 'var(--color-expense)',
  soon: 'var(--color-subscription)',
  active: 'var(--color-text-2)',
  paused: 'var(--color-text-3)',
}

export function Business({ dash }: { dash: Dash }) {
  const { transactions } = useData()
  const [filter, setFilter] = useState<Filter>('all')
  const views = dash.views
  const m = businessMonth(views, transactions, dash.month, dash.todayIso)
  const months = lastMonths(dash.todayIso, 6)
  const series = monthlyCollected(transactions, months)
  const recurring = views.reduce((s, v) => s + monthlyValue(v.client), 0)
  const active = views.filter((v) => v.client.status === 'active').length
  const late = views.filter((v) => v.status.key === 'late').length
  const shown = filter === 'all' ? views : views.filter((v) => v.status.key === filter)
  const total = m.collected + m.late + m.upcoming

  if (!views.length) {
    return (
      <div className="d-grid">
        <div className="card c7">
          <Empty>ما أضفت عملاء لـ{BUSINESS_NAME} بعد.</Empty>
        </div>
      </div>
    )
  }

  return (
    <div className="d-grid">
      <div className="hero c8" style={{ padding: '22px 24px' }}>
        <div className="k">دخلك من النشاط · {MONTHS_AR[Number(dash.month.slice(5, 7)) - 1]}</div>
        <div style={{ fontSize: 38, fontWeight: 700 }}>
          <Money v={m.collected} />
        </div>
        {total > 0 && (
          <div style={{ display: 'flex', height: 10, borderRadius: 99, overflow: 'hidden', gap: 2, marginTop: 16 }}>
            <span style={{ flex: m.collected, background: 'var(--color-income)' }} />
            <span style={{ flex: m.late, background: 'var(--color-expense)' }} />
            <span style={{ flex: m.upcoming, background: 'var(--color-surface-high)' }} />
          </div>
        )}
        <div style={{ display: 'flex', gap: 24, marginTop: 10 }}>
          {(
            [
              ['محصّل', m.collected, 'var(--color-income)'],
              ['متأخر', m.late, 'var(--color-expense)'],
              ['باقي هالشهر', m.upcoming, 'var(--color-text-3)'],
            ] as const
          ).map(([l, v, c]) => (
            <div key={l}>
              <div className="k">
                <i style={{ background: c }} />
                {l}
              </div>
              <b>
                <Money v={v} />
              </b>
            </div>
          ))}
        </div>
        <div style={{ height: 70, marginTop: 10 }}>
          <Spark values={series} h={70} color="var(--color-income)" />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, direction: 'ltr' }} className="muted">
          {months.map((k) => (
            <span key={k}>{MONTHS_AR[Number(k.slice(5, 7)) - 1]}</span>
          ))}
        </div>
      </div>

      <div className="c4" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="tile" style={{ flex: 1 }}>
          <div className="k">متكرر شهريًا</div>
          <b style={{ fontSize: 22 }}>
            <Money v={recurring} />
          </b>
        </div>
        <div className="tile" style={{ flex: 1 }}>
          <div className="k">عميل نشط</div>
          <b style={{ fontSize: 22 }} className="num">
            {active}
          </b>
        </div>
        <div className="tile" style={{ flex: 1, ...(late ? { borderColor: soft('var(--color-expense)', 40) } : {}) }}>
          <div className="k">متأخر</div>
          <b style={{ fontSize: 22, color: late ? 'var(--color-expense)' : undefined }} className="num">
            {late}
          </b>
        </div>
      </div>

      <div className="card c12">
        <CardHead title="العملاء">
          <Chips<Filter>
            options={[
              ['all', 'الكل'],
              ['late', 'متأخر'],
              ['soon', 'قريب'],
              ['active', 'نشط'],
              ['paused', 'موقوف'],
            ]}
            value={filter}
            onChange={setFilter}
          />
        </CardHead>
        {shown.length ? (
          <table>
            <thead>
              <tr>
                <th>العميل</th>
                <th>الخدمة</th>
                <th>الدورة</th>
                <th>الحالة</th>
                <th>محصّل من الدورة</th>
                <th className="l">القيمة</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ client: c, schedule: s, status: st }) => {
                const color = STATUS_COLOR[st.key]
                const label = st.label || `يتجدد ${formatDate(s.nextDueDate)}`
                return (
                  <tr key={c.id}>
                    <td>
                      <b style={{ fontWeight: 600 }}>{c.name}</b>{' '}
                      <span className="muted" style={{ fontSize: 11 }}>
                        {kindLabel(c.kind)}
                      </span>
                    </td>
                    <td className="t2">{c.service}</td>
                    <td className="t2">{cycleLabel(c.cycleMonths)}</td>
                    <td>
                      <span className="tag" style={{ background: soft(color), color }}>
                        {label}
                      </span>
                    </td>
                    <td>
                      <div className="track" style={{ width: 120, height: 5, display: 'inline-block', verticalAlign: 'middle' }}>
                        <span style={{ width: `${c.amount > 0 ? Math.min(1, s.credit / c.amount) * 100 : 0}%`, background: 'var(--color-income)' }} />
                      </div>
                      {s.credit > 0 && (
                        <span className="muted" style={{ fontSize: 11, marginInlineStart: 8 }}>
                          <Money v={s.credit} />
                        </span>
                      )}
                    </td>
                    <td className="l">
                      <b>
                        <Money v={c.amount} />
                      </b>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <Empty>ما فيه عملاء بهذه الحالة</Empty>
        )}
      </div>
    </div>
  )
}
