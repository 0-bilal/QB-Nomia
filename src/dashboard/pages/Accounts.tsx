import { useMemo, useState } from 'react'
import { useData } from '../../state/DataContext'
import type { AccountType } from '../../types'
import { accountsBalanceValues, trendColor } from '../../lib/balanceHistory'
import { ACCOUNT_ICON_COLOR, ACCOUNT_TYPE_LABELS, AccountTypeIcon } from '../../components/AccountVisuals'
import { daysBetween } from '../../lib/homeFeed'
import { formatDate } from '../../lib/format'
import { CardHead, Chips, Empty, fmt, Money, Signed, soft, Spark, useHide } from '../ui'
import type { Dash } from '../useDash'

const GROUPS: { title: string; types: AccountType[] }[] = [
  { title: 'الاستخدام اليومي', types: ['cash', 'bank', 'wallet'] },
  { title: 'الادخار والطوارئ', types: ['savings', 'emergency', 'coins'] },
  { title: 'بطاقات مسبقة الدفع', types: ['fuel', 'steam'] },
]

export function Accounts({ dash }: { dash: Dash }) {
  const { accounts, totalBalance, reconciliations, accountActivity } = useData()
  const hide = useHide()
  const [selId, setSelId] = useState<string | null>(accounts[0]?.id ?? null)
  const [days, setDays] = useState(30)
  const sel = accounts.find((a) => a.id === selId) ?? accounts[0]

  const totalSeries = useMemo(() => accountsBalanceValues(dash.activity, accounts.map((a) => a.id), totalBalance, 30, dash.now), [dash, accounts, totalBalance])
  const totalChg = totalSeries.length ? totalSeries[totalSeries.length - 1] - totalSeries[0] : 0
  const selSeries = useMemo(() => (sel ? accountsBalanceValues(dash.activity, [sel.id], sel.balance, days, dash.now) : []), [dash, sel, days])
  const selChg = selSeries.length ? selSeries[selSeries.length - 1] - selSeries[0] : 0
  const lastRec = sel ? reconciliations.filter((r) => r.accountId === sel.id).sort((a, b) => b.date.localeCompare(a.date))[0] : undefined
  const positive = accounts.filter((a) => a.balance > 0)
  const posTotal = positive.reduce((s, a) => s + a.balance, 0)

  if (!accounts.length) return <Empty>ما فيه حسابات بعد</Empty>

  return (
    <div className="d-grid">
      <div className="hero c12" style={{ padding: '22px 24px', display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: 30, alignItems: 'center' }}>
        <div>
          <div className="k">إجمالي الأرصدة · {accounts.length} حسابات</div>
          <div style={{ fontSize: 40, fontWeight: 700, marginTop: 4 }}>
            <Money v={totalBalance} />
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <span className={`delta ${totalChg >= 0 ? 'up' : 'dn'}`}>
              {totalChg >= 0 ? '▲' : '▼'} {hide ? '•••' : fmt(totalChg)}
              {totalSeries[0] > 0 && ` · ${((Math.abs(totalChg) / totalSeries[0]) * 100).toFixed(1)}%`}
            </span>
            <span className="muted" style={{ fontSize: 12 }}>
              آخر 30 يوم
            </span>
          </div>
          {posTotal > 0 && (
            <>
              <div style={{ display: 'flex', height: 12, borderRadius: 99, overflow: 'hidden', gap: 3, marginTop: 22 }}>
                {[...positive].sort((a, b) => b.balance - a.balance).map((a) => (
                  <span key={a.id} title={a.name} style={{ flex: a.balance, background: ACCOUNT_ICON_COLOR[a.type] }} />
                ))}
              </div>
              <div style={{ display: 'flex', gap: 16, marginTop: 10, fontSize: 11.5, color: 'var(--color-text-2)', flexWrap: 'wrap' }}>
                {GROUPS.map((g) => {
                  const v = positive.filter((a) => g.types.includes(a.type)).reduce((s, a) => s + a.balance, 0)
                  return v > 0 ? (
                    <span key={g.title}>
                      {g.title} <b className="num">{Math.round((v / posTotal) * 100)}%</b>
                    </span>
                  ) : null
                })}
              </div>
            </>
          )}
        </div>
        <div style={{ height: 150 }}>{!hide && <Spark values={totalSeries} h={150} color={trendColor(totalSeries)} />}</div>
      </div>

      {GROUPS.map((g) => {
        const list = accounts.filter((a) => g.types.includes(a.type))
        if (!list.length) return null
        return [
          <div key={`h-${g.title}`} className="c12" style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 8 }}>
            <h3 style={{ fontSize: 14.5 }}>{g.title}</h3>
            <span className="muted" style={{ fontSize: 12 }}>
              <Money v={list.reduce((s, a) => s + a.balance, 0)} />
            </span>
          </div>,
          ...list.map((a) => {
            const c = ACCOUNT_ICON_COLOR[a.type]
            return (
              <div key={a.id} className="c3">
                <div
                  className={`bankcard ${a.id === sel?.id ? 'sel' : ''}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelId(a.id)}
                  onKeyDown={(e) => e.key === 'Enter' && setSelId(a.id)}
                  style={{ background: `linear-gradient(150deg,${soft(c, 38)},${soft(c, 8)} 60%,var(--color-surface))` }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="lg">QB-Nomia</span>
                    <span style={{ color: c }}>
                      <AccountTypeIcon type={a.type} size={18} />
                    </span>
                  </div>
                  <div style={{ marginTop: 14, fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.name}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--color-text-2)' }}>{a.goalLabel ? `هدف: ${a.goalLabel}` : ACCOUNT_TYPE_LABELS[a.type]}</div>
                  <div className="bb">
                    <Money v={a.balance} />
                  </div>
                  {a.goalAmount ? (
                    <div className="track" style={{ height: 5, marginTop: 6 }}>
                      <span style={{ width: `${Math.min(100, Math.max(0, (a.balance / a.goalAmount) * 100))}%`, background: c }} />
                    </div>
                  ) : null}
                </div>
              </div>
            )
          }),
        ]
      })}

      {sel && (
        <div className="card c12">
          <CardHead
            title={sel.name}
            sub={`${ACCOUNT_TYPE_LABELS[sel.type]} · ${lastRec ? (daysBetween(lastRec.date, dash.todayIso) === 0 ? 'طابقته اليوم' : `آخر مطابقة ${formatDate(lastRec.date)}`) : 'لم يُطابق بعد'}`}
            icon={
              <div className="ib" style={{ background: soft(ACCOUNT_ICON_COLOR[sel.type]), color: ACCOUNT_ICON_COLOR[sel.type] }}>
                <AccountTypeIcon type={sel.type} size={18} />
              </div>
            }
          >
            <Chips<string>
              options={[
                ['7', 'أسبوع'],
                ['30', 'شهر'],
                ['90', '3 أشهر'],
                ['365', 'سنة'],
              ]}
              value={String(days)}
              onChange={(k) => setDays(Number(k))}
            />
          </CardHead>
          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 24 }}>
            <div>
              <div style={{ fontSize: 30, fontWeight: 700 }}>
                <Money v={sel.balance} />
              </div>
              <div style={{ marginTop: 4 }}>
                <Signed v={selChg} />{' '}
                <span className="muted" style={{ fontSize: 12 }}>
                  · {days === 7 ? 'أسبوع' : days === 30 ? '30 يوم' : days === 90 ? '3 أشهر' : 'سنة'}
                </span>
              </div>
              <div style={{ height: 130, marginTop: 12 }}>{!hide && <Spark values={selSeries} h={130} color={trendColor(selSeries)} />}</div>
            </div>
            <div>
              <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>
                آخر الحركات على الحساب
              </div>
              {accountActivity(sel.id, 6).map((t) => (
                <div key={t.id} className="d-row">
                  <div className="tt">
                    <b>{t.title}</b>
                    <small className="num">{formatDate(t.date)}</small>
                  </div>
                  <b className="amt" style={t.amount > 0 ? { color: 'var(--color-income)' } : undefined}>
                    <Signed v={t.kind === 'contribution' ? 0 : t.amount} />
                  </b>
                </div>
              ))}
              {!accountActivity(sel.id, 1).length && <p className="empty-note" style={{ padding: '12px 0' }}>لا توجد حركات على هذا الحساب بعد</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
