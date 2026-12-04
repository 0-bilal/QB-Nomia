import { useState } from 'react'
import { useData } from '../../state/DataContext'
import { useDebtHistory } from '../../screens/loans/useDebtHistory'
import { DEBT_META } from '../../screens/loans/debtTypes'
import { colorFor } from '../../components/Avatar'
import { formatDate } from '../../lib/format'
import { CardHead, Chips, Empty, Icon, Money, Signed, soft, Spark, useHide, type IconKey } from '../ui'
import type { Dash } from '../useDash'

type Kind = 'all' | 'people' | 'advance' | 'violations' | 'stores'
type PeopleFilter = 'all' | 'owed' | 'owe'

export function Debts({ dash }: { dash: Dash }) {
  const { people, personBalance, totalOwedToMe, totalIOwe, salaryAdvances, storeDebts, storeDebtPayments, salaryViolations, loanTransactions } = useData()
  const h = useDebtHistory()
  const hide = useHide()
  const [kind, setKind] = useState<Kind>('all')
  const [pf, setPf] = useState<PeopleFilter>('all')

  const paidOf = (id: string) => storeDebtPayments.filter((p) => p.debtId === id).reduce((s, p) => s + p.amount, 0)
  const openStores = storeDebts.filter((d) => d.amount - paidOf(d.id) > 0)
  const storeOutstanding = openStores.reduce((s, d) => s + d.amount - paidOf(d.id), 0)
  const overdueStores = openStores.filter((d) => d.dueDate && d.dueDate < dash.todayIso).length
  const advanceOutstanding = salaryAdvances.filter((a) => !a.settled).reduce((s, a) => s + a.amount, 0)
  const year = dash.todayIso.slice(0, 4)
  const violationsYear = salaryViolations.filter((v) => v.date.startsWith(year)).reduce((s, v) => s + v.amount, 0)
  const lastViolation = [...salaryViolations].sort((a, b) => b.date.localeCompare(a.date))[0]
  const iOweAll = totalIOwe + advanceOutstanding + storeOutstanding
  const net = totalOwedToMe - iOweAll
  const openPeople = people.filter((p) => personBalance(p.id) !== 0).length

  const tiles: [Kind, IconKey, string, React.ReactNode, string][] = [
    [
      'people',
      'people',
      DEBT_META.people.color,
      <>
        <span style={{ color: 'var(--color-owed-to)' }}>
          <Signed v={totalOwedToMe} />
        </span>{' '}
        /{' '}
        <span style={{ color: 'var(--color-owed-by)' }}>
          <Signed v={-totalIOwe} />
        </span>
      </>,
      `${people.length} أشخاص · ${openPeople} بحساب مفتوح`,
    ],
    ['advance', 'cash', DEBT_META.advance.color, <Money key="v" v={advanceOutstanding} />, advanceOutstanding > 0 ? 'تُخصم من راتبك القادم' : 'لا توجد سلفة قائمة'],
    ['violations', 'alert', DEBT_META.violations.color, <Money key="v" v={violationsYear} />, lastViolation ? `آخر خصم · ${formatDate(lastViolation.date)}` : 'لا توجد خصومات'],
    ['stores', 'store', DEBT_META.stores.color, <Money key="v" v={storeOutstanding} />, openStores.length ? `${openStores.length} دين قائم${overdueStores ? ` · ${overdueStores} متأخر` : ''}` : 'لا توجد ديون'],
  ]

  const peopleRows = people
    .map((p) => ({ p, b: personBalance(p.id) }))
    .filter(({ b }) => pf === 'all' || (pf === 'owed' ? b > 0 : b < 0))
    .sort((a, b) => Math.abs(b.b) - Math.abs(a.b))

  type T = { id: string; k: Exclude<Kind, 'all'>; title: string; hint: string; date: string; v: number; color: string }
  const timeline: T[] = [
    ...loanTransactions.map((l): T => {
      const given = l.direction === 'given'
      return { id: `l-${l.id}`, k: 'people', title: `${people.find((p) => p.id === l.personId)?.name ?? 'شخص'} — ${given ? 'أعطيته' : 'أخذت منه'}`, hint: given ? 'لك عنده' : 'عليك له', date: l.date, v: given ? -l.amount : l.amount, color: given ? 'var(--color-owed-to)' : 'var(--color-owed-by)' }
    }),
    ...salaryAdvances.map((a): T => ({ id: `a-${a.id}`, k: 'advance', title: 'سلفة راتب', hint: a.settled ? 'مسدَّدة' : 'تُخصم من الراتب', date: a.date, v: a.amount, color: a.settled ? 'var(--color-text-2)' : DEBT_META.advance.color })),
    ...salaryViolations.map((v): T => ({ id: `v-${v.id}`, k: 'violations', title: v.note?.trim() ? `خصم مخالفة · ${v.note.trim()}` : 'خصم مخالفة', hint: 'من الراتب', date: v.date, v: -v.amount, color: DEBT_META.violations.color })),
    ...storeDebts.map((d): T => ({ id: `d-${d.id}`, k: 'stores', title: `دَين ${d.storeName}`, hint: 'شراء بالآجل', date: d.date, v: d.amount, color: DEBT_META.stores.color })),
    ...storeDebtPayments.map((p): T => ({ id: `p-${p.id}`, k: 'stores', title: `سداد ${storeDebts.find((d) => d.id === p.debtId)?.storeName ?? 'متجر'}`, hint: 'سداد', date: p.date, v: -p.amount, color: DEBT_META.stores.color })),
  ]
    .filter((t) => kind === 'all' || t.k === kind)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 12)

  return (
    <div className="d-grid">
      <div className="c12">
        <Chips<Kind>
          style={{ display: 'inline-flex' }}
          options={[
            ['all', 'الكل'],
            ['people', DEBT_META.people.label],
            ['advance', DEBT_META.advance.label],
            ['violations', DEBT_META.violations.label],
            ['stores', DEBT_META.stores.label],
          ]}
          value={kind}
          onChange={setKind}
        />
      </div>

      <div className="hero c7" style={{ padding: '22px 24px', minHeight: 250 }}>
        <div className="k">صافي موقفك</div>
        <div style={{ fontSize: 40, fontWeight: 700, color: net >= 0 ? 'var(--color-income)' : 'var(--color-expense)' }}>
          <Signed v={net} />
          {!hide && <span className="cur">ر.س</span>}
        </div>
        <div className="t2" style={{ fontSize: 12.5, marginTop: 4 }}>
          {net > 0 ? 'لك أكثر مما عليك' : net < 0 ? 'عليك أكثر مما لك' : 'متعادل'}
        </div>
        {!hide && (
          <div style={{ height: 90, marginTop: 10, position: 'relative' }}>
            <Spark values={h.owedToMe} h={90} color="var(--color-income)" />
            <div style={{ position: 'absolute', inset: 0 }}>
              <Spark values={h.iOweAll} h={90} color="var(--color-expense)" />
            </div>
          </div>
        )}
        <div style={{ display: 'flex', gap: 30, marginTop: 8 }}>
          <div>
            <div className="k">
              <i style={{ background: 'var(--color-income)' }} />
              مستحق لك
            </div>
            <b style={{ fontSize: 18 }}>
              <Money v={totalOwedToMe} />
            </b>
          </div>
          <div>
            <div className="k">
              <i style={{ background: 'var(--color-expense)' }} />
              إجمالي عليك
            </div>
            <b style={{ fontSize: 18 }}>
              <Money v={iOweAll} />
            </b>
          </div>
        </div>
        <p className="empty-note" style={{ marginTop: 8 }}>
          آخر 26 أسبوع
        </p>
      </div>

      <div className="c5" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {tiles.map(([k, ic, c, v, s]) => (
          <button key={k} className="tile press" style={{ textAlign: 'right', borderColor: kind === k ? 'var(--color-accent-line)' : undefined }} onClick={() => setKind(kind === k ? 'all' : k)}>
            <div className="ib" style={{ width: 34, height: 34, background: soft(c), color: c }}>
              <Icon k={ic} small />
            </div>
            <div style={{ fontSize: 12, color: 'var(--color-text-2)', marginTop: 10 }}>{DEBT_META[k as Exclude<Kind, 'all'>].title}</div>
            <b style={{ fontSize: 16, display: 'block', marginTop: 4 }}>{v}</b>
            <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
              {s}
            </div>
          </button>
        ))}
      </div>

      <div className="card c7">
        <CardHead title="الأشخاص">
          <Chips<PeopleFilter>
            options={[
              ['all', 'الكل'],
              ['owed', 'لك عندهم'],
              ['owe', 'عليك لهم'],
            ]}
            value={pf}
            onChange={setPf}
          />
        </CardHead>
        {peopleRows.length ? (
          peopleRows.map(({ p, b }) => {
            const c = colorFor(p.name)
            return (
              <div key={p.id} className="d-row">
                <div className="ib" style={{ borderRadius: '50%', background: soft(c, 18), color: c, fontWeight: 700 }}>
                  {p.name.trim().charAt(0)}
                </div>
                <div className="tt">
                  <b>{p.name}</b>
                  <small className="num">{p.phone ? `${p.phone.slice(0, 4)}…${p.phone.slice(-2)}` : 'بدون رقم جوال'}</small>
                </div>
                <div style={{ textAlign: 'left' }}>
                  <b className="amt" style={{ color: b > 0 ? 'var(--color-owed-to)' : b < 0 ? 'var(--color-owed-by)' : 'var(--color-text-2)' }}>
                    <Money v={Math.abs(b)} />
                  </b>
                  <div className="muted" style={{ fontSize: 11 }}>
                    {b > 0 ? 'لك عنده' : b < 0 ? 'عليك له' : 'متعادل'}
                  </div>
                </div>
              </div>
            )
          })
        ) : (
          <Empty>ما فيه أشخاص هنا</Empty>
        )}
      </div>

      <div className="card c5">
        <CardHead title={kind === 'all' ? 'آخر الحركات · كل الأنواع' : `آخر الحركات · ${DEBT_META[kind].label}`} />
        {timeline.length ? (
          timeline.map((t) => (
            <div key={t.id} className="d-row">
              <i style={{ width: 8, height: 8, borderRadius: '50%', background: t.color, flexShrink: 0 }} />
              <div className="tt">
                <b>{t.title}</b>
                <small>
                  {t.hint} · <span className="num">{formatDate(t.date)}</span>
                </small>
              </div>
              <b className="amt">
                <Signed v={t.v} />
              </b>
            </div>
          ))
        ) : (
          <Empty>ما فيه حركات</Empty>
        )}
      </div>
    </div>
  )
}
