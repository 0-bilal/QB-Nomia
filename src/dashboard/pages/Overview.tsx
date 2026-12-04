import { useMemo, useRef, useState } from 'react'
import { useData } from '../../state/DataContext'
import { balanceSeries } from '../../lib/balanceHistory'
import { categoryShares } from '../../lib/monthFlow'
import { categoryColor } from '../../lib/categoryStats'
import { MIN_DAYS_ELAPSED_FOR_PROJECTION, projectedMonthEndPct } from '../../lib/budgetPace'
import { inComparison } from '../../lib/categoryPeriod'
import { pctChange } from '../../lib/reportInsights'
import { formatDate } from '../../lib/format'
import { Area, CardHead, Chips, Delta, Donut, Empty, fmt, Icon, Money, soft, TipCard, TxTable, UpRow, useGo, useHide } from '../ui'
import type { Dash } from '../useDash'

type Period = 7 | 30 | 90 | 365
const PERIOD_LABEL: Record<Period, string> = { 7: 'آخر أسبوع', 30: 'آخر 30 يوم', 90: 'آخر 3 أشهر', 365: 'آخر سنة' }

function BalanceHero({ dash }: { dash: Dash }) {
  const { accounts, homeTotalBalance } = useData()
  const hide = useHide()
  const [period, setPeriod] = useState<Period>(30)
  const [scrub, setScrub] = useState<{ x: number; w: number; i: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const included = useMemo(() => accounts.filter((a) => a.includeInTotal !== false), [accounts])
  const series = useMemo(() => balanceSeries(dash.activity, new Set(included.map((a) => a.id)), homeTotalBalance, period, dash.now), [dash, included, homeTotalBalance, period])
  const values = series.map((p) => p.balance)
  const chg = values.length > 1 ? values[values.length - 1] - values[0] : 0
  const pct = values[0] > 0 ? (Math.abs(chg) / values[0]) * 100 : null
  const point = scrub ? series[scrub.i] : null

  return (
    <div className="hero bal c8">
      <div className="bal-top">
        <div style={{ flex: 1 }}>
          <div className="k">
            إجمالي رصيدك <span className="muted">· {included.length === accounts.length ? `كل الحسابات (${accounts.length})` : `${included.length} من ${accounts.length} حسابات`}</span>
          </div>
          <div className="big">
            <Money v={homeTotalBalance} />
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
            <span className={`delta ${chg >= 0 ? 'up' : 'dn'}`}>
              {chg >= 0 ? '▲' : '▼'} {hide ? '•••' : fmt(chg)}
              {pct !== null && ` · ${pct.toFixed(1)}%`}
            </span>
            <span className="muted" style={{ fontSize: 12 }}>
              {PERIOD_LABEL[period]}
            </span>
          </div>
        </div>
        <Chips<string>
          options={[
            ['7', 'أسبوع'],
            ['30', 'شهر'],
            ['90', '3 أشهر'],
            ['365', 'سنة'],
          ]}
          value={String(period)}
          onChange={(k) => setPeriod(Number(k) as Period)}
        />
      </div>
      <div
        className="bal-chart"
        ref={box}
        onMouseMove={(e) => {
          if (hide || !box.current || series.length < 2) return
          const r = box.current.getBoundingClientRect()
          const x = e.clientX - r.left
          // الرسم من اليسار (الأقدم) لليمين (اليوم) مثل الجوال.
          const i = Math.max(0, Math.min(series.length - 1, Math.round((x / r.width) * (series.length - 1))))
          setScrub({ x, w: r.width, i })
        }}
        onMouseLeave={() => setScrub(null)}
      >
        <svg viewBox="0 0 1000 240" preserveAspectRatio="none">
          {!hide && <Area values={values} w={1000} h={240} color={chg >= 0 ? 'var(--color-income)' : 'var(--color-expense)'} id="gbal" pad={30} />}
        </svg>
        {scrub && point && (
          <>
            <div className="scrub" style={{ display: 'block', left: scrub.x }} />
            <div className="scrub-tip" style={{ display: 'block', right: scrub.w - scrub.x }}>
              <div className="capsule">
                رصيدك في <b className="num">{formatDate(point.date)}</b> · <b className="num">{fmt(point.balance)}</b>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export function Overview({ dash }: { dash: Dash }) {
  const data = useData()
  const go = useGo()
  const hide = useHide()
  const { ledger, month, todayIso, day, days } = dash
  const { income } = data.monthTotals()
  const spent = ledger.spent

  // مقارنة عادلة: نفس الأيام من الشهر الماضي.
  const prevSame = useMemo(() => {
    let inc = 0
    let exp = 0
    for (const t of data.transactions) {
      if (!inComparison(t.date, 'cur', dash.now)) continue
      if (t.type === 'income') inc += t.amount
      else if (t.type === 'expense' && !dash.savingsIds.has(t.accountId)) exp += t.amount
    }
    return { inc, exp }
  }, [data.transactions, dash])

  const cats = data.categories.filter((c) => c.kind === 'expense').map((c) => ({ ...c, spent: data.categorySpentThisMonth(c.id) }))
  const monthExpense = data.transactions.filter((t) => t.type === 'expense' && t.date.startsWith(month)).reduce((s, t) => s + t.amount, 0)
  const shares = categoryShares(cats, monthExpense)

  const attention = cats
    .filter((c) => c.budgetLimit)
    .map((c) => {
      const pct = (c.spent / c.budgetLimit!) * 100
      const projected = day >= MIN_DAYS_ELAPSED_FOR_PROJECTION ? projectedMonthEndPct(c.spent, c.budgetLimit!, day, days) : pct
      return { c, pct, projected }
    })
    .filter((x) => x.pct >= 80 || x.projected >= 100)
    .sort((a, b) => Math.max(b.pct, b.projected) - Math.max(a.pct, a.projected))
    .slice(0, 3)
  const lateDebts = data.storeDebts
    .map((d) => ({ d, left: d.amount - data.storeDebtPayments.filter((p) => p.debtId === d.id).reduce((s, p) => s + p.amount, 0) }))
    .filter(({ d, left }) => left > 0 && d.dueDate && d.dueDate < todayIso)

  const upcoming = dash.upcoming(14).slice(0, 5)
  const recent = dash.activity.slice(0, 8)

  return (
    <div className="d-grid">
      <BalanceHero dash={dash} />

      <div className="card c4" style={{ display: 'flex', flexDirection: 'column' }}>
        <CardHead title="تدفّق هذا الشهر" sub="دخل مقابل صرف" />
        <div style={{ display: 'flex', gap: 16 }}>
          <div style={{ flex: 1 }}>
            <div className="k">
              <i style={{ background: 'var(--color-income)' }} />
              دخل الشهر
            </div>
            <div className="v">
              <Money v={income} />
            </div>
          </div>
          <div style={{ flex: 1 }}>
            <div className="k">
              <i style={{ background: 'var(--color-expense)' }} />
              صرفت
            </div>
            <div className="v">
              <Money v={spent} />
            </div>
          </div>
        </div>
        <div className="flow-cols">
          <div style={{ height: `${income >= spent ? 100 : income > 0 ? (income / spent) * 100 : 4}%`, background: `linear-gradient(180deg,var(--color-income),${soft('var(--color-income)', 30)})` }} />
          <div style={{ height: `${spent >= income ? 100 : (spent / income) * 100}%`, background: `linear-gradient(180deg,var(--color-expense),${soft('var(--color-expense)', 30)})` }} />
        </div>
        {dash.fromSavings > 0 && (
          <div style={{ marginTop: 12, fontSize: 11.5, color: 'var(--color-text-3)', display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className="stripes" style={{ width: 14, height: 10, borderRadius: 3 }} />
            ومن مدخراتك · ما ينحسب على الشهر: <Money v={dash.fromSavings} />
          </div>
        )}
        <div className="net-bar" style={{ marginTop: 'auto' }}>
          <span className="t2" style={{ fontSize: 12.5 }}>
            باقي لين الآن
          </span>
          <b style={{ fontSize: 17 }}>
            <Money v={ledger.left} />
          </b>
        </div>
      </div>

      {(
        [
          ['دخل الشهر', income, 'var(--color-income)', pctChange(income, prevSame.inc), true, `مقارنة بأول ${day} يوم من الشهر الماضي`],
          ['صرفت', spent, 'var(--color-expense)', pctChange(spent, prevSame.exp), false, 'من حساباتك اليومية'],
          ['ادّخرت', ledger.saved, 'var(--color-transfer)', null, true, 'للادخار والطوارئ'],
          ['مرحّل من الشهر الماضي', ledger.carried, 'var(--color-text-2)', null, true, 'باقي الشهر الماضي في حساباتك اليومية'],
        ] as const
      ).map(([l, v, c, d, good, s]) => (
        <div key={l} className="tile c3">
          <div className="k">
            <i style={{ background: c }} />
            {l}
          </div>
          <div className="v">
            <Money v={v} />
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
            <Delta pct={d} goodWhenUp={good} />
            <span className="muted" style={{ fontSize: 11 }}>
              {s}
            </span>
          </div>
        </div>
      ))}

      <div className="card c5">
        <CardHead title="نصائح وملاحظات" icon={<Icon k="bulb" color="var(--color-subscription)" />}>
          <small>تُحسب من بياناتك داخل المتصفح</small>
        </CardHead>
        {dash.tips.length ? dash.tips.slice(0, 4).map((t) => <TipCard key={t.id} tip={t} />) : <Empty>ما فيه ملاحظات بعد. تظهر هنا مع تراكم حركاتك.</Empty>}
        {dash.tips.length > 4 && (
          <button className="link press" style={{ marginTop: 12 }} onClick={() => go('reports')}>
            كل الملاحظات <Icon k="chev" small />
          </button>
        )}
      </div>

      <div className="card c4">
        <CardHead title="أين ذهبت أموالك">
          <button className="link" onClick={() => go('categories')}>
            الفئات
          </button>
        </CardHead>
        {shares.length ? (
          <div style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
            <div style={{ position: 'relative', flexShrink: 0 }}>
              <Donut items={shares.map((s) => ({ v: s.spent, col: s.item ? categoryColor(s.item) : '#3a3a42' }))} />
              <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
                <div>
                  <div className="muted" style={{ fontSize: 11 }}>
                    صرفت
                  </div>
                  <b style={{ fontSize: 17 }}>
                    <Money v={monthExpense} />
                  </b>
                </div>
              </div>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              {shares.map((s) => (
                <div key={s.item?.id ?? 'other'} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', fontSize: 12.5 }}>
                  <i style={{ width: 8, height: 8, borderRadius: '50%', background: s.item ? categoryColor(s.item) : '#3a3a42' }} />
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.item?.name ?? 'أخرى'}</span>
                  <span className="muted num">{Math.round(s.share * 100)}%</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <Empty>ما فيه مصاريف هذا الشهر بعد</Empty>
        )}
      </div>

      <div className="card c3">
        <CardHead title="يحتاج انتباهك" />
        {attention.map(({ c, pct, projected }) => {
          const over = pct >= 100
          const color = over || pct < 80 ? 'var(--color-expense)' : 'var(--color-subscription)'
          return (
            <div key={c.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--color-border)' }}>
              <b style={{ fontWeight: 600, fontSize: 12.5 }}>{over ? `تجاوزت ميزانية «${c.name}»` : pct >= 80 ? `قاربت ميزانية «${c.name}»` : `بمعدلك ستتجاوز «${c.name}»`}</b>
              <div className="muted num" style={{ fontSize: 11, margin: '3px 0 7px' }}>
                {hide ? '•••' : fmt(c.spent)} من {fmt(c.budgetLimit!)}
                {pct < 80 && ` · المتوقع ${Math.round(projected)}%`}
              </div>
              <div className="track" style={{ height: 5 }}>
                <span style={{ width: `${Math.min(pct, 100)}%`, background: color }} />
              </div>
            </div>
          )
        })}
        {lateDebts.map(({ d, left }) => (
          <div key={d.id} className="d-row" style={{ padding: '10px 0' }}>
            <div className="ib" style={{ width: 34, height: 34, background: soft('var(--color-expense)'), color: 'var(--color-expense)' }}>
              <Icon k="store" small />
            </div>
            <div className="tt">
              <b style={{ fontSize: 12.5 }}>دَين «{d.storeName}» متأخر</b>
              <small>
                متبقي {hide ? '•••' : fmt(left)} · كان مستحقًا <span className="num">{formatDate(d.dueDate!)}</span>
              </small>
            </div>
          </div>
        ))}
        {!attention.length && !lateDebts.length && <Empty>كل شيء تحت السيطرة</Empty>}
      </div>

      <div className="card c4">
        <CardHead title="القادم خلال 14 يوم" />
        {upcoming.length ? upcoming.map((u) => <UpRow key={u.id} u={u} />) : <Empty>ما فيه شيء مستحق قريبًا</Empty>}
      </div>

      <div className="card c8" style={{ paddingBottom: 6 }}>
        <CardHead title="آخر الحركات">
          <button className="link" onClick={() => go('transactions')}>
            عرض الكل <Icon k="chev" small />
          </button>
        </CardHead>
        {recent.length ? <TxTable items={recent} categories={data.categories} savingsIds={dash.savingsIds} todayIso={todayIso} /> : <Empty>ما فيه حركات بعد</Empty>}
      </div>
    </div>
  )
}
