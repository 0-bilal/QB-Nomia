import { useMemo, useState } from 'react'
import { useData } from '../../state/DataContext'
import { avgTransactionByCategoryForMonth, categoryBreakdownForMonth, incomeBreakdownForMonth, monthlyTrendEndingAt, netWorthTrendEndingAt, upcomingObligations } from '../../lib/reportData'
import { busiestWeekday, dailyExpenseForMonth, monthIncomeExpense, monthName, monthNotes, pctChange, shiftMonth } from '../../lib/reportInsights'
import { savingsSpentInMonth } from '../../lib/monthLedger'
import { categoryColor } from '../../lib/categoryStats'
import { monthLabel } from '../../lib/txFilters'
import { formatDate } from '../../lib/format'
import type { DashTip } from '../../lib/dashInsights'
import { Area, CardHead, Delta, Empty, fmt, Icon, Money, Ring, soft, TipCard, useHide } from '../ui'
import type { Dash } from '../useDash'

function healthLabel(score: number): { text: string; color: string } {
  if (score >= 80) return { text: 'ممتازة', color: 'var(--color-income)' }
  if (score >= 50) return { text: 'جيدة', color: 'var(--color-subscription)' }
  return { text: 'تحتاج تحسين', color: 'var(--color-expense)' }
}

const WEEK_SAT_FIRST = ['سبت', 'أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة']
const SOURCE_COLORS = ['var(--color-commitment)', 'var(--color-income)', 'var(--color-subscription)', 'var(--color-owed-to)', 'var(--color-text-2)']

export function Reports({ dash }: { dash: Dash }) {
  const { transactions, categories, incomeSources, accounts, loanTransactions, zakatPayments, monthlyBudgetLimit, subscriptions, commitments, recurringTransactions, financialHealthScore } = useData()
  const hide = useHide()
  const [month, setMonth] = useState(dash.month)
  const isCur = month === dash.month
  const prevMonth = shiftMonth(month, -1)

  const r = useMemo(() => {
    const fromSav = savingsSpentInMonth(transactions, dash.savingsIds, month)
    const cur = monthIncomeExpense(month, transactions)
    const prev = monthIncomeExpense(prevMonth, transactions)
    const prevSav = savingsSpentInMonth(transactions, dash.savingsIds, prevMonth)
    const expense = cur.expense - fromSav
    const prevExpense = prev.expense - prevSav
    const trend = monthlyTrendEndingAt(month, transactions, 6, dash.savingsIds)
    const worth = netWorthTrendEndingAt(month, accounts, transactions, loanTransactions, zakatPayments, 6)
    const cats = categoryBreakdownForMonth(month, transactions, categories)
    const prevCats = new Map(categoryBreakdownForMonth(prevMonth, transactions, categories).map((c) => [c.id, c.spent]))
    const avgs = new Map(avgTransactionByCategoryForMonth(month, transactions, categories).map((a) => [a.name, a]))
    const daily = dailyExpenseForMonth(month, transactions)
    const elapsed = isCur ? dash.day : daily.length
    const busiest = busiestWeekday(month, daily, elapsed)
    const notes = monthNotes({ monthValue: month, transactions, categories, monthlyBudgetLimit, today: dash.now, fromSavings: fromSav })
    const months = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5))
    const sources = months.map((m) => incomeBreakdownForMonth(m, transactions, incomeSources))
    return { fromSav, cur, prev, expense, prevExpense, trend, worth, cats, prevCats, avgs, daily, elapsed, busiest, notes, months, sources }
  }, [transactions, categories, incomeSources, accounts, loanTransactions, zakatPayments, monthlyBudgetLimit, month, prevMonth, isCur, dash])

  const net = r.cur.income - r.expense
  const prevNet = r.prev.income - r.prevExpense
  const rate = r.cur.income > 0 ? net / r.cur.income : null
  const score = isCur ? financialHealthScore() : null
  const obligations = upcomingObligations(subscriptions, commitments, recurringTransactions, 30, dash.todayIso)
  const maxBar = Math.max(1, ...r.trend.flatMap((t) => [t.income, t.expense - t.fromSavings]))
  const maxDay = Math.max(1, ...r.daily)
  const [y, m] = month.split('-').map(Number)
  const firstCol = (new Date(y, m - 1, 1).getDay() + 1) % 7

  // مصادر الدخل: أعلى 4 مصادر على الستة أشهر، والباقي «أخرى».
  const srcTotals = new Map<string, { name: string; v: number }>()
  for (const rows of r.sources) for (const s of rows) srcTotals.set(s.id, { name: s.name, v: (srcTotals.get(s.id)?.v ?? 0) + s.amount })
  const topSrc = [...srcTotals.entries()].sort((a, b) => b[1].v - a[1].v).slice(0, 4)
  const srcMonthTotal = r.sources.map((rows) => rows.reduce((s, x) => s + x.amount, 0))
  const maxSrc = Math.max(1, ...srcMonthTotal)
  const allIncome = srcMonthTotal.reduce((s, v) => s + v, 0)

  const noteTips: DashTip[] = r.notes.map((n) => ({
    id: n.id,
    tone: n.kind === 'up' || n.kind === 'warn' ? 'expense' : 'income',
    icon: n.kind === 'warn' ? 'alert' : n.kind === 'ok' ? 'check' : n.kind,
    title: n.title,
    detail: `${n.detail}.`,
    source: 'تُكتب تلقائيًا من حركاتك',
    page: n.id === 'proj' ? 'categories' : 'transactions',
    weight: 0,
  }))

  return (
    <div className="d-grid">
      <div className="c12" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div className="chips">
          <button title="الشهر السابق" onClick={() => setMonth(shiftMonth(month, -1))}>
            <Icon k="chevR" small />
          </button>
          <button className="on">{monthLabel(month)}</button>
          <button title="الشهر التالي" disabled={isCur} style={isCur ? { opacity: 0.3 } : undefined} onClick={() => setMonth(shiftMonth(month, 1))}>
            <Icon k="chev" small />
          </button>
        </div>
        <span className="muted" style={{ fontSize: 12 }}>
          {isCur ? 'حتى اليوم' : 'شهر مكتمل'} · مقارنة بـ{monthName(prevMonth)}
        </span>
      </div>

      <div className="hero c5" style={{ padding: 22 }}>
        <div className="k">صافي التوفير</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <div style={{ fontSize: 36, fontWeight: 700, color: net < 0 ? 'var(--color-expense)' : undefined }}>
            <Money v={net} />
          </div>
          <Delta pct={pctChange(net, prevNet)} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 16 }}>
          <div className="tile" style={{ background: 'rgba(255,255,255,.04)' }}>
            <div className="k">
              <i style={{ background: 'var(--color-income)' }} />
              الدخل
            </div>
            <b style={{ fontSize: 18 }}>
              <Money v={r.cur.income} />
            </b>{' '}
            <Delta pct={pctChange(r.cur.income, r.prev.income)} />
          </div>
          <div className="tile" style={{ background: 'rgba(255,255,255,.04)' }}>
            <div className="k">
              <i style={{ background: 'var(--color-expense)' }} />
              المصروف
            </div>
            <b style={{ fontSize: 18 }}>
              <Money v={r.expense} />
            </b>{' '}
            <Delta pct={pctChange(r.expense, r.prevExpense)} goodWhenUp={false} />
            {r.fromSav > 0 && (
              <div className="muted" style={{ fontSize: 10.5, marginTop: 4 }}>
                ومن مدخراتك <Money v={r.fromSav} />
              </div>
            )}
          </div>
        </div>
        {rate !== null && (
          <div style={{ marginTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--color-text-2)', marginBottom: 6 }}>
              <span>نسبة الادخار</span>
              <b className="num">{Math.round(rate * 100)}%</b>
            </div>
            <div className="track">
              <span style={{ width: `${Math.max(0, Math.min(1, rate)) * 100}%`, background: 'var(--color-income)' }} />
            </div>
          </div>
        )}
      </div>

      <div className="card c3" style={{ textAlign: 'center' }}>
        <div className="ch" style={{ justifyContent: 'center' }}>
          <h3>الصحة المالية</h3>
        </div>
        {score !== null ? (
          <>
            <div style={{ position: 'relative', display: 'inline-block' }}>
              <Ring pct={score / 100} size={150} color={healthLabel(score).color} stroke={12} />
              <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
                <div>
                  <b className="num" style={{ fontSize: 34, color: healthLabel(score).color }}>
                    {score}
                  </b>
                  <div className="muted" style={{ fontSize: 11 }}>
                    من 100
                  </div>
                </div>
              </div>
            </div>
            <div style={{ fontWeight: 600, marginTop: 8, color: healthLabel(score).color }}>{healthLabel(score).text}</div>
            <p className="empty-note" style={{ marginTop: 6 }}>
              نسبة الادخار (70%) + خفّة عبء الاشتراكات (30%)
            </p>
          </>
        ) : (
          <Empty>{isCur ? 'تظهر بعد تسجيل دخل هذا الشهر' : 'للشهر الحالي فقط'}</Empty>
        )}
      </div>

      <div className="card c4">
        <CardHead title="ملاحظات الشهر" sub="تُكتب تلقائيًا" />
        {noteTips.length ? noteTips.map((t) => <TipCard key={t.id} tip={t} />) : <Empty>ما فيه ملاحظات لهذا الشهر</Empty>}
      </div>

      <div className="card c7">
        <CardHead title="الدخل والمصروف" sub="آخر 6 أشهر · مرّر على أي شهر">
          <span className="k">
            <i style={{ background: 'var(--color-income)' }} />
            دخل
          </span>
          <span className="k">
            <i style={{ background: 'var(--color-expense)' }} />
            مصروف
          </span>
        </CardHead>
        <div style={{ display: 'flex', gap: 18, alignItems: 'flex-end', height: 200, padding: '0 6px', direction: 'ltr' }}>
          {r.trend.map((t, k) => {
            const exp = t.expense - t.fromSavings
            const last = k === r.trend.length - 1
            return (
              <div key={k} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, height: '100%' }} title={hide ? undefined : `دخل ${fmt(t.income)} · مصروف ${fmt(exp)} · صافي ${fmt(t.income - exp)}`}>
                <div style={{ flex: 1, display: 'flex', gap: 4, alignItems: 'flex-end', width: '100%' }}>
                  <div style={{ flex: 1, height: `${(t.income / maxBar) * 100}%`, minHeight: 3, borderRadius: '8px 8px 4px 4px', background: last ? 'var(--color-income)' : soft('var(--color-income)', 45), animation: 'grow 1s var(--ease-out-expo) both', transformOrigin: 'bottom' }} />
                  <div style={{ flex: 1, height: `${(exp / maxBar) * 100}%`, minHeight: 3, borderRadius: '8px 8px 4px 4px', background: last ? 'var(--color-expense)' : soft('var(--color-expense)', 45), animation: 'grow 1s var(--ease-out-expo) both', transformOrigin: 'bottom' }} />
                </div>
                <span style={{ fontSize: 11, color: last ? 'var(--color-text)' : 'var(--color-text-3)' }}>{t.label}</span>
              </div>
            )
          })}
        </div>
      </div>

      <div className="card c5">
        <CardHead title="صافي الثروة" sub="إجمالي كل الحسابات بنهاية كل شهر" />
        <div style={{ height: 150 }}>
          <svg viewBox="0 0 500 150" width="100%" height="150" preserveAspectRatio="none">
            {!hide && <Area values={r.worth.map((w) => w.total)} w={500} h={150} color={r.worth[r.worth.length - 1]?.total >= (r.worth[0]?.total ?? 0) ? 'var(--color-income)' : 'var(--color-expense)'} id="gnw" pad={12} />}
          </svg>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--color-text-3)', marginTop: 6, direction: 'ltr' }}>
          {r.worth.map((w, i) => (
            <span key={i}>{w.label}</span>
          ))}
        </div>
        <div className="k" style={{ marginTop: 8 }}>
          بنهاية {monthName(month)} <Money v={r.worth[r.worth.length - 1]?.total ?? 0} />
        </div>
      </div>

      <div className="card c7">
        <CardHead title="المصاريف حسب الفئة" />
        {r.cats.length ? (
          <table>
            <thead>
              <tr>
                <th>الفئة</th>
                <th>المبلغ</th>
                <th>من الميزانية</th>
                <th>عن {monthName(prevMonth)}</th>
                <th className="l">متوسط الحركة</th>
              </tr>
            </thead>
            <tbody>
              {r.cats.slice(0, 10).map((c) => {
                const cat = categories.find((x) => x.id === c.id)
                const ch = pctChange(c.spent, r.prevCats.get(c.id) ?? 0)
                const avg = r.avgs.get(c.name)
                return (
                  <tr key={c.id}>
                    <td>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                        <i style={{ width: 8, height: 8, borderRadius: '50%', background: cat ? categoryColor(cat) : 'var(--color-text-3)' }} />
                        {c.name}
                      </div>
                    </td>
                    <td>
                      <Money v={c.spent} />
                    </td>
                    <td className="t2">
                      {c.budgetLimit ? (
                        <>
                          <span className="num">{c.pctOfBudget}%</span> من <span className="num">{fmt(c.budgetLimit)}</span>
                        </>
                      ) : (
                        'بدون ميزانية'
                      )}
                    </td>
                    <td>{ch === null ? <span className="muted">جديدة</span> : <Delta pct={ch} goodWhenUp={false} />}</td>
                    <td className="l">
                      {avg && (
                        <>
                          <Money v={avg.avg} />{' '}
                          <span className="muted" style={{ fontSize: 11 }}>
                            · <span className="num">{avg.count}</span> حركة
                          </span>
                        </>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <Empty>ما فيه مصاريف هذا الشهر</Empty>
        )}
      </div>

      <div className="card c5">
        <CardHead title="خريطة الإنفاق اليومي" />
        <div className="heat">
          {WEEK_SAT_FIRST.map((d) => (
            <div key={d} className="h">
              {d}
            </div>
          ))}
          {Array.from({ length: firstCol }, (_, i) => (
            <div key={`e${i}`} />
          ))}
          {r.daily.map((v, i) => {
            const future = i + 1 > r.elapsed
            const f = v / maxDay
            return (
              <div
                key={i}
                title={hide || future ? undefined : `${i + 1} ${monthName(month)} · ${fmt(v)} ر.س`}
                style={{ background: future ? 'rgba(255,255,255,.02)' : v === 0 ? 'rgba(255,255,255,.04)' : `color-mix(in srgb,var(--color-expense) ${Math.round(12 + f * 66)}%,transparent)`, color: f > 0.6 ? '#fff' : undefined }}
              >
                {i + 1}
              </div>
            )
          })}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, fontSize: 11.5, color: 'var(--color-text-2)' }}>
          <span>
            {r.busiest ? (
              <>
                أعلى إنفاقك يوم <b>{r.busiest.label}</b> · متوسط <Money v={r.busiest.avg} />
              </>
            ) : (
              'ما فيه مصاريف بعد'
            )}
          </span>
          <span className="muted">أقل ← أكثر</span>
        </div>
      </div>

      <div className="card c6">
        <CardHead title="مصادر الدخل" sub="آخر 6 أشهر">
          {topSrc.map(([id, s], i) => (
            <span key={id} className="k">
              <i style={{ background: SOURCE_COLORS[i] }} />
              {s.name}
            </span>
          ))}
        </CardHead>
        {allIncome > 0 ? (
          <>
            <div style={{ display: 'flex', gap: 14, alignItems: 'flex-end', height: 120, direction: 'ltr' }}>
              {r.sources.map((rows, k) => (
                <div key={k} style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'flex-end', gap: 3 }} title={monthName(r.months[k])}>
                  {topSrc.map(([id], i) => {
                    const v = rows.find((x) => x.id === id)?.amount ?? 0
                    return v > 0 ? <div key={id} style={{ height: `${(v / maxSrc) * 100}%`, background: SOURCE_COLORS[i], borderRadius: 4, opacity: 0.9 }} /> : null
                  })}
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 14, marginTop: 6, direction: 'ltr' }}>
              {r.months.map((mm) => (
                <span key={mm} style={{ flex: 1, textAlign: 'center', fontSize: 11, color: 'var(--color-text-3)' }}>
                  {monthName(mm)}
                </span>
              ))}
            </div>
            {topSrc.length > 1 && (
              <p className="t2" style={{ fontSize: 12, marginTop: 12 }}>
                «{topSrc[1][1].name}» شكّل <b className="num">{Math.round((topSrc[1][1].v / allIncome) * 100)}%</b> من دخلك خلال 6 أشهر، ومتوسطه <Money v={topSrc[1][1].v / 6} /> شهريًا.
              </p>
            )}
          </>
        ) : (
          <Empty>ما فيه دخل مسجّل</Empty>
        )}
      </div>

      <div className="card c6">
        <CardHead title="الالتزامات القادمة" sub="خلال 30 يوم" />
        {obligations.items.length ? (
          <>
            {obligations.items.map((o, i) => (
              <div key={i} className="d-row">
                <i style={{ width: 8, height: 8, borderRadius: '50%', background: o.kind === 'subscription' ? 'var(--color-subscription)' : o.kind === 'commitment' ? 'var(--color-commitment)' : 'var(--color-transfer)', flexShrink: 0 }} />
                <div className="tt">
                  <b>{o.name}</b>
                  <small>
                    {o.kind === 'subscription' ? 'اشتراك' : o.kind === 'commitment' ? 'التزام' : 'حركة متكررة'} · <span className="num">{formatDate(o.dueDate)}</span>
                  </small>
                </div>
                <b className="amt">
                  <Money v={o.amount} />
                </b>
              </div>
            ))}
            <div className="net-bar" style={{ marginTop: 8 }}>
              <span className="t2" style={{ fontSize: 12.5 }}>
                الإجمالي
              </span>
              <b>
                <Money v={obligations.total} />
              </b>
            </div>
          </>
        ) : (
          <Empty>ما فيه مدفوعات مستحقة خلال 30 يوم</Empty>
        )}
      </div>
    </div>
  )
}
