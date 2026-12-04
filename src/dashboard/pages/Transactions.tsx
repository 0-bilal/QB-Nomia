import { useMemo, useState } from 'react'
import { useData } from '../../state/DataContext'
import { EMPTY_TX_FILTERS, filterActivity, monthLabel, shiftMonth, totalsOf, type PeriodKey, type TxType } from '../../lib/txFilters'
import { categoryColor } from '../../lib/categoryStats'
import { CategoryIcon } from '../../components/CategoryIcons'
import { Chips, Empty, Icon, Money, Signed, soft, TxTable } from '../ui'
import type { Dash } from '../useDash'

const PAGE = 60

export function Transactions({ dash, query, setQuery }: { dash: Dash; query: string; setQuery: (q: string) => void }) {
  const { categories } = useData()
  const [type, setType] = useState<TxType | 'all'>('all')
  // جاي من البحث العام: كل الأشهر، وإلا الشهر الحالي.
  const [month, setMonth] = useState<string | null>(() => (query ? null : dash.month))
  const [cat, setCat] = useState<string | null>(null)
  const [shown, setShown] = useState(PAGE)

  const period: PeriodKey = month ? `m:${month}` : 'all'
  const filters = { ...EMPTY_TX_FILTERS, type: type === 'all' ? null : type, period, categories: cat ? [cat] : [] }
  const rows = useMemo(() => filterActivity(dash.activity, filters, query, dash.todayIso), [dash, type, period, cat, query]) // eslint-disable-line react-hooks/exhaustive-deps
  const forCats = useMemo(() => filterActivity(dash.activity, { ...filters, type: null }, query, dash.todayIso, { ignoreCategory: true }), [dash, period, query]) // eslint-disable-line react-hooks/exhaustive-deps
  const totals = totalsOf(rows)

  const catTotals = new Map<string, number>()
  for (const r of forCats) if (r.kind === 'expense') catTotals.set(r.title, (catTotals.get(r.title) ?? 0) - r.amount)
  const catChips = [...catTotals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)

  return (
    <div className="d-grid">
      <div className="c12" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <label className="search" style={{ width: 340 }}>
          <Icon k="search" small />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setShown(PAGE)
            }}
            placeholder="ابحث بالاسم، الملاحظة، أو المبلغ..."
          />
        </label>
        <Chips<TxType | 'all'>
          options={[
            ['all', 'الكل'],
            ['expense', 'مصروف'],
            ['income', 'دخل'],
            ['transfer', 'تحويل'],
            ['loan', 'سلف'],
          ]}
          value={type}
          onChange={(k) => {
            setType(k)
            setShown(PAGE)
          }}
        />
        <div className="chips">
          <button title="الشهر السابق" onClick={() => setMonth(shiftMonth(month ?? dash.month, -1))}>
            <Icon k="chevR" small />
          </button>
          <button className={month ? 'on' : ''} onClick={() => setMonth(month ?? dash.month)}>
            {monthLabel(month ?? dash.month)}
          </button>
          <button title="الشهر التالي" disabled={!month || month >= dash.month} style={!month || month >= dash.month ? { opacity: 0.3 } : undefined} onClick={() => month && setMonth(shiftMonth(month, 1))}>
            <Icon k="chev" small />
          </button>
          <button className={month ? '' : 'on'} onClick={() => setMonth(null)}>
            الكل
          </button>
        </div>
      </div>

      <div className="tile c3">
        <div className="k">عدد الحركات</div>
        <div className="v num">{rows.length.toLocaleString('en-US')}</div>
      </div>
      <div className="tile c3">
        <div className="k">
          <i style={{ background: 'var(--color-income)' }} />
          الدخل
        </div>
        <div className="v" style={{ color: 'var(--color-income)' }}>
          <Money v={totals.income} />
        </div>
      </div>
      <div className="tile c3">
        <div className="k">
          <i style={{ background: 'var(--color-expense)' }} />
          المصروف
        </div>
        <div className="v">
          <Money v={totals.expense} />
        </div>
      </div>
      <div className="tile c3">
        <div className="k">
          الصافي <span className="muted">· بدون التحويلات والتسويات</span>
        </div>
        <div className="v">
          <Signed v={totals.net} />
        </div>
      </div>

      {catChips.length > 0 && (
        <div className="c12 mono-scroll" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
          {catChips.map(([name, total]) => {
            const c = categories.find((x) => x.name === name)
            const col = c ? categoryColor(c) : 'var(--color-text-2)'
            const on = cat === name
            return (
              <button
                key={name}
                className="tile press"
                onClick={() => {
                  setCat(on ? null : name)
                  setShown(PAGE)
                }}
                style={{ padding: '10px 12px', display: 'flex', gap: 10, alignItems: 'center', flexShrink: 0, borderColor: on ? 'var(--color-accent-line)' : undefined, background: on ? 'var(--color-surface-elevated)' : undefined }}
              >
                <div className="ib" style={{ width: 30, height: 30, borderRadius: 10, background: soft(col), color: col }}>
                  {c?.icon ? <CategoryIcon iconKey={c.icon} size={15} /> : <b style={{ fontSize: 12 }}>{name.charAt(0)}</b>}
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 12 }}>{name}</div>
                  <b style={{ fontSize: 12.5 }}>
                    <Money v={total} />
                  </b>
                </div>
              </button>
            )
          })}
        </div>
      )}

      <div className="card c12" style={{ padding: '6px 10px' }}>
        {rows.length ? (
          <TxTable items={rows.slice(0, shown)} query={query.trim()} categories={categories} savingsIds={dash.savingsIds} todayIso={dash.todayIso} />
        ) : (
          <Empty>ما فيه حركات تطابق البحث والفلاتر</Empty>
        )}
        {rows.length > shown && (
          <button className="link press more-btn" onClick={() => setShown((s) => s + PAGE)}>
            عرض المزيد · باقي <span className="num">{rows.length - shown}</span>
          </button>
        )}
      </div>
      <p className="empty-note c12">اللوحة للعرض فقط: التعديل والحذف من جوالك.</p>
    </div>
  )
}
