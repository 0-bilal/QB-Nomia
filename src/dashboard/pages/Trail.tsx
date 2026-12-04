import { useMemo, useState } from 'react'
import { SALARY_INCOME_SOURCE_ID, useData } from '../../state/DataContext'
import { ledgerMonths, monthLedger } from '../../lib/monthLedger'
import { categoryColor } from '../../lib/categoryStats'
import { monthLabel, shiftMonth } from '../../lib/txFilters'
import { monthName } from '../../lib/reportInsights'
import { CardHead, Money, useHide, fmt } from '../ui'
import type { Dash } from '../useDash'

interface Bar {
  key: string
  label: string
  amount: number
  color: string
  stripes?: boolean
  note?: string
}

function BarRow({ b, base }: { b: Bar; base: number }) {
  return (
    <div className="tree-row">
      <span style={{ width: 170, fontSize: 12.5, color: 'var(--color-text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={b.note}>
        {b.label}
      </span>
      <div style={{ flex: 1 }}>
        <div className={`bar ${b.stripes ? 'stripes' : ''}`} style={{ width: `${Math.max(0.6, (b.amount / base) * 100)}%`, background: b.stripes ? undefined : b.color }} />
      </div>
      <b style={{ width: 120, textAlign: 'left', fontSize: 13 }}>
        <Money v={b.amount} />
      </b>
    </div>
  )
}

export function Trail({ dash }: { dash: Dash }) {
  const { accounts, transactions, loanTransactions, reconciliations, categories, incomeSources, people } = useData()
  const hide = useHide()
  const ledgers = useMemo(() => {
    const input = { accounts, transactions, loanTransactions, reconciliations }
    return ledgerMonths(input, dash.todayIso).map((m) => monthLedger(input, m))
  }, [accounts, transactions, loanTransactions, reconciliations, dash])
  const [sel, setSel] = useState(dash.month)
  const l = ledgers.find((x) => x.month === sel) ?? ledgers[0]
  if (!l) return null

  const isCur = l.month === dash.month
  const prevName = monthName(shiftMonth(l.month, -1))
  const nextName = monthName(shiftMonth(l.month, 1))
  const catName = (id?: string) => (id ? (categories.find((c) => c.id === id)?.name ?? 'فئة محذوفة') : 'بدون فئة')
  const catCol = (id?: string) => {
    const c = categories.find((x) => x.id === id)
    return c ? categoryColor(c) : 'var(--color-text-3)'
  }
  const personName = (id: string) => people.find((p) => p.id === id)?.name ?? 'شخص'
  const fromPeople = l.fromPeople.reduce((s, p) => s + p.amount, 0)
  const withPeople = l.withPeople.reduce((s, p) => s + p.amount, 0)

  const ins: Bar[] = [
    ...(l.carried > 0 ? [{ key: 'carried', label: `مرحّل من ${prevName}`, amount: l.carried, color: '', stripes: true }] : []),
    ...l.income.map((i) => ({
      key: i.sourceId,
      label: `${incomeSources.find((s) => s.id === i.sourceId)?.name ?? 'دخل'}${i.count > 1 ? ` · ${i.count} دفعات` : ''}`,
      amount: i.amount,
      color: i.sourceId === SALARY_INCOME_SOURCE_ID ? 'var(--color-commitment)' : 'var(--color-income)',
    })),
    ...(fromPeople > 0 ? [{ key: 'fp', label: 'من الناس', amount: fromPeople, color: 'var(--color-owed-to)', note: l.fromPeople.map((p) => personName(p.personId)).join(' · ') }] : []),
    ...(l.withdrawn > 0 ? [{ key: 'wd', label: 'سحبت من مدخراتك', amount: l.withdrawn, color: 'var(--color-transfer)' }] : []),
    ...(l.adjustIn > 0 ? [{ key: 'ai', label: 'تسوية مطابقة', amount: l.adjustIn, color: 'var(--color-text-3)' }] : []),
  ]
  const top = l.byCategory.slice(0, 5)
  const rest = l.byCategory.slice(5)
  const outs: Bar[] = [
    ...top.map((c) => ({ key: `c-${c.categoryId}`, label: catName(c.categoryId), amount: c.amount, color: catCol(c.categoryId) })),
    ...(rest.length ? [{ key: 'rest', label: `فئات أخرى (${rest.length})`, amount: rest.reduce((s, c) => s + c.amount, 0), color: 'var(--color-text-3)' }] : []),
    ...(l.saved > 0 ? [{ key: 'saved', label: 'ادّخرت', amount: l.saved, color: 'var(--color-transfer)' }] : []),
    ...(withPeople > 0 ? [{ key: 'wp', label: `عند الناس · ${l.withPeople.map((p) => personName(p.personId)).join('، ')}`, amount: withPeople, color: 'var(--color-owed-to)' }] : []),
    ...(l.adjustOut > 0 ? [{ key: 'ao', label: 'فرق مطابقة', amount: l.adjustOut, color: 'var(--color-text-3)' }] : []),
    l.left >= 0 ? { key: 'left', label: isCur ? 'باقي لين الآن' : `ترحّل لـ${nextName}`, amount: l.left, color: 'var(--color-accent)' } : { key: 'left', label: 'عجز', amount: -l.left, color: 'var(--color-expense)' },
  ]
  const base = Math.max(l.inTotal, 1)
  const sv = l.savings
  const savTiles: [string, number][] = [
    ['أول الشهر', sv.start],
    ['دخلها هذا الشهر', sv.added],
    ...sv.spent.map((x): [string, number] => [`صرفت منها · ${catName(x.categoryId)}`, -x.amount]),
    ...sv.lent.map((x): [string, number] => [`أعطيت ${personName(x.personId)} منها`, -x.amount]),
    ['سحبت لحساباتك اليومية', -sv.withdrawn],
    [isCur ? 'الآن' : 'آخر الشهر', sv.end],
  ]

  return (
    <div className="d-grid">
      <div className="c4 mono-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: 'calc(100vh - 140px)', overflowY: 'auto', paddingInlineEnd: 4 }}>
        {ledgers.map((m) => {
          const wp = m.withPeople.reduce((s, p) => s + p.amount, 0)
          const parts = [
            [m.spent, 'var(--color-expense)', 'صرفت'],
            [m.saved, 'var(--color-transfer)', 'ادّخرت'],
            [wp, 'var(--color-owed-to)', 'عند الناس'],
            [Math.max(0, m.left), 'var(--color-accent)', m.month === dash.month ? 'باقي' : 'ترحّل'],
          ].filter((p) => (p[0] as number) > 0) as [number, string, string][]
          return (
            <button key={m.month} className="card press" style={{ textAlign: 'right', borderColor: m.month === l.month ? 'var(--color-accent-line)' : undefined }} onClick={() => setSel(m.month)}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <b>{monthLabel(m.month)}</b>
                <span className="muted" style={{ fontSize: 11.5 }}>
                  {m.month === dash.month ? 'حتى اليوم' : 'شهر مكتمل'}
                </span>
              </div>
              <div className="k" style={{ marginTop: 10 }}>
                دخل الشهر
              </div>
              <b style={{ fontSize: 20, color: 'var(--color-income)' }}>
                <Money v={m.incomeTotal} />
              </b>
              {parts.length > 0 && (
                <div style={{ display: 'flex', height: 10, borderRadius: 99, overflow: 'hidden', gap: 2, marginTop: 12 }}>
                  {parts.map(([v, c], i) => (
                    <span key={i} style={{ flex: v, background: c }} />
                  ))}
                </div>
              )}
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 8, fontSize: 11, color: 'var(--color-text-3)' }}>
                {parts.map(([v, c, lb], i) => (
                  <span key={i}>
                    <i style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: c, marginInlineEnd: 4 }} />
                    {lb} <span className="num">{hide ? '•••' : fmt(v)}</span>
                  </span>
                ))}
              </div>
            </button>
          )
        })}
        <p className="empty-note">الأشهر تقويمية، ومصادر الدخل تظهر داخل الشهر كتصنيف. الشجرة على الحسابات اليومية؛ الادخار والطوارئ خارجها.</p>
      </div>

      <div className="c8" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="hero" style={{ padding: '22px 24px', display: 'flex', gap: 40, alignItems: 'center' }}>
          <div>
            <div className="k">{isCur ? `حتى اليوم · ${dash.day} يوم` : 'شهر مكتمل'} · حساباتك اليومية</div>
            <div className="t2" style={{ fontSize: 12.5, marginTop: 10 }}>
              {l.left < 0 ? 'عجز' : isCur ? 'باقي لين الآن' : `ترحّل لـ${nextName}`}
            </div>
            <div style={{ fontSize: 40, fontWeight: 700, color: l.left < 0 ? 'var(--color-expense)' : undefined }}>
              <Money v={Math.abs(l.left)} />
            </div>
          </div>
          <div>
            <div className="k">دخل الشهر</div>
            <b style={{ fontSize: 22, color: 'var(--color-income)' }}>
              <Money v={l.incomeTotal} />
            </b>
          </div>
        </div>
        <div className="card">
          <CardHead title="اللي دخل">
            <b>
              <Money v={l.inTotal} />
            </b>
          </CardHead>
          {ins.map((b) => (
            <BarRow key={b.key} b={b} base={base} />
          ))}
        </div>
        <div className="card">
          <CardHead title="وين راح">
            <b>
              <Money v={l.outTotal} />
            </b>
          </CardHead>
          {outs.map((b) => (
            <BarRow key={b.key} b={b} base={base} />
          ))}
        </div>
        <div className="card">
          <CardHead title="مدخراتك" sub="الادخار والطوارئ · ما تنحسب على دخل الشهر" />
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(savTiles.length, 5)},1fr)`, gap: 10 }}>
            {savTiles.map(([lb, v]) => (
              <div key={lb} className="tile" style={{ background: 'rgba(255,255,255,.03)' }}>
                <div className="k" style={{ fontSize: 11 }}>
                  {lb}
                </div>
                <b style={{ fontSize: 16 }}>
                  <Money v={v} />
                </b>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
