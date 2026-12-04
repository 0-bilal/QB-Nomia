import { useMemo, useState } from 'react'
import { useData } from '../../state/DataContext'
import { allTimeStats, CATEGORY_PERIOD_LABEL, changePct, inComparison, inPeriod, periodMonthNumber, spentByCategory, type CategoryPeriod } from '../../lib/categoryPeriod'
import { budgetState, categoryColor } from '../../lib/categoryStats'
import { CategoryIcon } from '../../components/CategoryIcons'
import { monthLabel } from '../../lib/txFilters'
import { Chips, Delta, Empty, fmt, Money, soft, useHide } from '../ui'
import type { Dash } from '../useDash'

type Filter = 'all' | 'over' | 'near' | 'none'

export function Categories({ dash }: { dash: Dash }) {
  const { categories, transactions, monthlyBudgetLimit } = useData()
  const hide = useHide()
  const [period, setPeriod] = useState<CategoryPeriod>('cur')
  const [filter, setFilter] = useState<Filter>('all')

  const spent = useMemo(() => spentByCategory(transactions, (d) => inPeriod(d, period, dash.now)), [transactions, period, dash])
  const prev = useMemo(() => spentByCategory(transactions, (d) => inComparison(d, period, dash.now)), [transactions, period, dash])
  const count = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of transactions) if (t.type === 'expense' && inPeriod(t.date, period, dash.now)) m.set(t.categoryId ?? '', (m.get(t.categoryId ?? '') ?? 0) + 1)
    return m
  }, [transactions, period, dash])
  const total = [...spent.values()].reduce((s, v) => s + v, 0)
  const prevTotal = [...prev.values()].reduce((s, v) => s + v, 0)
  const stats = period === 'all' ? allTimeStats(transactions, dash.now) : null

  const rows = categories
    .filter((c) => c.kind === 'expense')
    .map((c) => {
      const v = spent.get(c.id) ?? 0
      const state = period === 'all' ? 'none' : budgetState(v, c.budgetLimit)
      return { c, v, state, ch: period === 'all' ? null : changePct(v, prev.get(c.id) ?? 0) }
    })
    .filter((r) => r.v > 0 || r.c.budgetLimit)
    .sort((a, b) => b.v - a.v)
  const counts = {
    over: rows.filter((r) => r.state === 'over' || r.state === 'reached').length,
    near: rows.filter((r) => r.state === 'near').length,
    none: rows.filter((r) => r.state === 'none').length,
  }
  const shown = rows.filter((r) => filter === 'all' || (filter === 'over' ? r.state === 'over' || r.state === 'reached' : r.state === filter))

  // السقف على مصروف الحسابات اليومية (ledger.spent) — مصروف المدخرات ما ينحسب عليه.
  const cap = period === 'cur' ? monthlyBudgetLimit : null
  const capSpent = dash.ledger.spent
  const pct = cap ? capSpent / cap : 0
  const expected = dash.day / dash.days
  const remaining = cap ? cap - capSpent : 0

  return (
    <div className="d-grid">
      <div className="hero c12" style={{ padding: '22px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Chips<CategoryPeriod>
            options={[
              ['last', CATEGORY_PERIOD_LABEL.last],
              ['cur', CATEGORY_PERIOD_LABEL.cur],
              ['all', CATEGORY_PERIOD_LABEL.all],
            ]}
            value={period}
            onChange={setPeriod}
          />
          <span className="muted num" style={{ fontSize: 12 }}>
            {periodMonthNumber(period, dash.now)}
          </span>
          <span style={{ flex: 1 }} />
          {period !== 'all' && (
            <>
              <Delta pct={changePct(total, prevTotal)} goodWhenUp={false} />
              <span className="muted" style={{ fontSize: 11.5 }}>
                {period === 'cur' ? `مقارنة بأول ${dash.day} يوم من الشهر الماضي` : 'مقارنة بالشهر الذي قبله'}
              </span>
            </>
          )}
        </div>

        {cap ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr 1fr 1fr', gap: 24, marginTop: 20, alignItems: 'end' }}>
            <div>
              <div className="k">مصروف الشهر</div>
              <div style={{ fontSize: 36, fontWeight: 700 }}>
                <Money v={capSpent} />{' '}
                <span className="muted num" style={{ fontSize: 15 }}>
                  / {hide ? '•••' : fmt(cap)}
                </span>
              </div>
              <div className="track" style={{ height: 10, marginTop: 14, overflow: 'visible' }}>
                <span style={{ width: `${Math.min(pct, 1) * 100}%`, background: pct >= 1 ? 'var(--color-expense)' : pct >= expected ? 'linear-gradient(90deg,var(--color-subscription),var(--color-expense))' : 'var(--color-income)' }} />
                <i style={{ position: 'absolute', top: -5, bottom: -5, right: `${expected * 100}%`, width: 2, background: '#fff', borderRadius: 2 }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--color-text-3)', marginTop: 8 }}>
                <span>
                  <b className="num" style={{ color: 'var(--color-text)' }}>
                    {Math.round(pct * 100)}%
                  </b>{' '}
                  من السقف
                </span>
                <span>العلامة: المتوقع حتى اليوم {Math.round(expected * 100)}%</span>
              </div>
            </div>
            <div className="tile">
              <div className="k">{remaining >= 0 ? 'متبقي' : 'تجاوزت بـ'}</div>
              <div className="v" style={remaining < 0 ? { color: 'var(--color-expense)' } : undefined}>
                <Money v={Math.abs(remaining)} />
              </div>
            </div>
            <div className="tile">
              <div className="k">مسموح يوميًا</div>
              <div className="v">
                <Money v={Math.max(0, Math.floor(remaining / dash.daysLeft))} />
              </div>
            </div>
            <div className="tile">
              <div className="k">يوم متبقي</div>
              <div className="v num">{dash.daysLeft}</div>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 40, marginTop: 20, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div>
              <div className="k">{period === 'all' ? 'كل المصاريف' : period === 'cur' ? 'مصروف الشهر' : 'مصروف الشهر الماضي'}</div>
              <div style={{ fontSize: 36, fontWeight: 700 }}>
                <Money v={total} />
              </div>
            </div>
            {stats && stats.months > 0 && (
              <>
                <div>
                  <div className="k">المتوسط الشهري</div>
                  <b style={{ fontSize: 20 }}>
                    <Money v={stats.monthlyAverage} />
                  </b>
                </div>
                {stats.topMonth && (
                  <div>
                    <div className="k">أعلى شهر · {monthLabel(stats.topMonth.key)}</div>
                    <b style={{ fontSize: 20 }}>
                      <Money v={stats.topMonth.total} />
                    </b>
                  </div>
                )}
              </>
            )}
            {period === 'cur' && !monthlyBudgetLimit && <p className="empty-note">ما حددت سقف شهري. تحدده من جوالك في «الفئات».</p>}
          </div>
        )}
        {period === 'cur' && dash.fromSavings > 0 && (
          <div style={{ marginTop: 14, fontSize: 11.5, color: 'var(--color-text-3)', display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className="stripes" style={{ width: 14, height: 10, borderRadius: 3 }} />
            منها <Money v={dash.fromSavings} /> من مدخراتك · ما تنحسب على السقف
          </div>
        )}
      </div>

      <div className="c12" style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
        <h3 style={{ fontSize: 14.5 }}>الفئات</h3>
        <span style={{ flex: 1 }} />
        {period !== 'all' && (
          <Chips<Filter>
            options={[
              ['all', `الكل ${rows.length}`],
              ['over', `تجاوزت ${counts.over}`],
              ['near', `قاربت ${counts.near}`],
              ['none', `بدون ميزانية ${counts.none}`],
            ]}
            value={filter}
            onChange={setFilter}
          />
        )}
      </div>
      {shown.length === 0 && (
        <div className="c12">
          <Empty>ما فيه فئات هنا</Empty>
        </div>
      )}
      {shown.map(({ c, v, state, ch }) => {
        const col = categoryColor(c)
        const p = c.budgetLimit && period !== 'all' ? v / c.budgetLimit : null
        const bc = state === 'over' || state === 'reached' ? 'var(--color-expense)' : state === 'near' ? 'var(--color-subscription)' : col
        return (
          <div key={c.id} className="tile c3">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="ib" style={{ background: soft(col), color: col }}>
                {c.icon ? <CategoryIcon iconKey={c.icon} size={18} /> : <b>{c.name.charAt(0)}</b>}
              </div>
              <b style={{ flex: 1, fontSize: 13.5 }}>{c.name}</b>
              {ch !== null && ch !== 0 && <Delta pct={ch} goodWhenUp={false} />}
            </div>
            <div style={{ fontSize: 20, fontWeight: 700, marginTop: 12 }}>
              <Money v={v} />
            </div>
            {p !== null ? (
              <>
                <div className="track" style={{ height: 6, marginTop: 10 }}>
                  <span style={{ width: `${Math.min(p, 1) * 100}%`, background: bc }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginTop: 6 }}>
                  <span style={{ color: state === 'over' ? 'var(--color-expense)' : 'var(--color-text-3)' }}>
                    {state === 'over' ? (
                      <>تجاوز {hide ? '•••' : fmt(v - c.budgetLimit!)}</>
                    ) : state === 'reached' ? (
                      'وصلت للحد'
                    ) : (
                      <>متبقي {hide ? '•••' : fmt(c.budgetLimit! - v)}</>
                    )}
                  </span>
                  <span className="muted num">{fmt(c.budgetLimit!)}</span>
                </div>
              </>
            ) : (
              <div className="muted" style={{ fontSize: 11, marginTop: 14 }}>
                {c.budgetLimit && period === 'all' ? 'الميزانية شهرية' : 'بدون ميزانية'} · <span className="num">{count.get(c.id) ?? 0}</span> حركة
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
