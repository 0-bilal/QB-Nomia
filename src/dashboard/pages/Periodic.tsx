import { useData } from '../../state/DataContext'
import type { CommitmentIntervalUnit } from '../../types'
import { daysBetween, daysLeftLabel } from '../../lib/homeFeed'
import { CardHead, Empty, Icon, Money, soft, type IconKey } from '../ui'
import type { Dash } from '../useDash'

function intervalLabel(unit: CommitmentIntervalUnit, count: number): string {
  const one = { day: 'يوم', week: 'أسبوع', month: 'شهر', year: 'سنة' }[unit]
  const two = { day: 'يومين', week: 'أسبوعين', month: 'شهرين', year: 'سنتين' }[unit]
  const many = { day: 'أيام', week: 'أسابيع', month: 'أشهر', year: 'سنوات' }[unit]
  if (count <= 1) return `كل ${one}`
  if (count === 2) return `كل ${two}`
  return `كل ${count} ${count <= 10 ? many : one}`
}

/** «يتجدد خلال يوم» بلون مميز لو قريب (أسبوع أو أقل). */
function dueTone(days: number): string {
  return days < 0 ? 'var(--color-expense)' : days <= 7 ? 'var(--color-subscription)' : 'var(--color-text-2)'
}

function Column({ title, sub, icon, color, total, totalNote, children }: { title: string; sub: string; icon: IconKey; color: string; total: number; totalNote: string; children: React.ReactNode }) {
  return (
    <div className="card c4">
      <CardHead
        title={title}
        sub={sub}
        icon={
          <div className="ib" style={{ width: 34, height: 34, background: soft(color), color }}>
            <Icon k={icon} small />
          </div>
        }
      />
      <div style={{ fontSize: 24, fontWeight: 700 }}>
        <Money v={total} />
      </div>
      <div className="muted" style={{ fontSize: 11.5, marginBottom: 6 }}>
        {totalNote}
      </div>
      {children}
    </div>
  )
}

export function Periodic({ dash }: { dash: Dash }) {
  const { subscriptions, commitments, recurringTransactions, accounts, totalMonthlySubscriptions } = useData()
  const acc = (id?: string) => accounts.find((a) => a.id === id)?.name ?? ''
  const next30 = dash.upcoming(30)

  const subs = [...subscriptions].sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) || a.nextRenewalDate.localeCompare(b.nextRenewalDate))
  const activeSubs = subscriptions.filter((s) => s.status === 'active')
  const coms = [...commitments].sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) || a.nextDueDate.localeCompare(b.nextDueDate))
  const activeComs = commitments.filter((c) => c.status === 'active')
  const nextMonthComs = activeComs.filter((c) => c.cost && daysBetween(dash.todayIso, c.nextDueDate) <= 30).reduce((s, c) => s + (c.cost ?? 0), 0)
  const recs = [...recurringTransactions].sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
  const activeRecs = recurringTransactions.filter((r) => r.status === 'active')
  const perMonth = (unit: CommitmentIntervalUnit, count: number, amount: number) => amount * ({ day: 30, week: 30 / 7, month: 1, year: 1 / 12 }[unit] / Math.max(1, count))
  const recOut = activeRecs.filter((r) => r.type === 'expense').reduce((s, r) => s + perMonth(r.intervalUnit, r.intervalCount, r.amount), 0)
  const recIn = activeRecs.filter((r) => r.type === 'income').reduce((s, r) => s + perMonth(r.intervalUnit, r.intervalCount, r.amount), 0)
  const due = activeRecs.filter((r) => r.nextDueDate <= dash.todayIso).length

  const wallets = accounts.filter((a) => a.type === 'wallet' || a.type === 'steam')

  return (
    <div className="d-grid">
      <div className="card c12">
        <CardHead title="الـ30 يوم القادمة" sub="اشتراكات والتزامات وحركات متكررة وتجديدات عملاء" />
        {next30.length ? (
          <div style={{ position: 'relative', height: 96, margin: '10px 24px 0' }}>
            <div style={{ position: 'absolute', top: 44, left: 0, right: 0, height: 2, background: 'var(--color-surface-high)', borderRadius: 2 }} />
            {next30.map((u, k) => {
              const d = Math.max(0, Math.min(30, u.daysLeft))
              const c = u.daysLeft < 0 ? 'var(--color-expense)' : u.kind === 'subscription' ? 'var(--color-subscription)' : u.kind === 'commitment' ? 'var(--color-commitment)' : u.kind === 'renewal' ? 'var(--color-income)' : 'var(--color-transfer)'
              const below = k % 2 === 1
              return (
                <div key={u.id} title={`${u.name} · ${daysLeftLabel(u.daysLeft)}`} style={{ position: 'absolute', right: `${(d / 30) * 100}%`, top: below ? 38 : 0, transform: 'translateX(50%)', textAlign: 'center', display: 'flex', flexDirection: below ? 'column-reverse' : 'column', alignItems: 'center', gap: 6 }}>
                  <div style={{ fontSize: 11, color: c, whiteSpace: 'nowrap', maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.name}</div>
                  <div style={{ width: 12, height: 12, borderRadius: '50%', background: c, boxShadow: '0 0 0 4px var(--color-surface)', marginTop: below ? 0 : 20 }} />
                </div>
              )
            })}
            <div style={{ position: 'absolute', right: 0, bottom: -4, fontSize: 10.5, color: 'var(--color-text-3)' }}>اليوم</div>
            <div style={{ position: 'absolute', left: 0, bottom: -4, fontSize: 10.5, color: 'var(--color-text-3)' }}>بعد 30 يوم</div>
          </div>
        ) : (
          <Empty>ما فيه شيء مستحق خلال 30 يوم</Empty>
        )}
      </div>

      <Column title="الاشتراكات" sub={`${activeSubs.length} نشطة من ${subscriptions.length}`} icon="play" color="var(--color-subscription)" total={totalMonthlySubscriptions} totalNote="إجمالي شهري">
        {subs.length ? (
          subs.map((s) => {
            const days = daysBetween(dash.todayIso, s.nextRenewalDate)
            return (
              <div key={s.id} className="d-row" style={s.status !== 'active' ? { opacity: 0.5 } : undefined}>
                <div className="tt">
                  <b>{s.name}</b>
                  <small>
                    {s.provider ? `${s.provider} · ` : ''}
                    {s.billingCycle === 'monthly' ? 'شهري' : 'سنوي'}
                    {acc(s.accountId) ? ` · ${acc(s.accountId)}` : ''}
                  </small>
                </div>
                <div style={{ textAlign: 'left' }}>
                  <b className="amt">
                    <Money v={s.cost} />
                  </b>
                  <div style={{ fontSize: 11, color: s.status === 'active' ? dueTone(days) : 'var(--color-text-3)' }}>{s.status === 'active' ? (days <= 1 && days >= 0 ? 'يتجدد خلال يوم' : days < 0 ? 'فات موعد التجديد' : `التجديد ${daysLeftLabel(days)}`) : s.status === 'paused' ? 'موقوف' : 'ملغي'}</div>
                </div>
              </div>
            )
          })
        ) : (
          <Empty>ما فيه اشتراكات</Empty>
        )}
      </Column>

      <Column title="الالتزامات" sub={`${activeComs.length} نشط · ${commitments.length - activeComs.length} غير نشط`} icon="doc" color="var(--color-commitment)" total={nextMonthComs} totalNote="تكاليف الـ30 يوم القادمة">
        {coms.length ? (
          coms.map((c) => {
            const days = daysBetween(dash.todayIso, c.nextDueDate)
            return (
              <div key={c.id} className="d-row" style={c.status !== 'active' ? { opacity: 0.5 } : undefined}>
                <div className="tt">
                  <b>{c.name}</b>
                  <small>
                    {intervalLabel(c.intervalUnit, c.intervalCount)}
                    {c.accountId && acc(c.accountId) ? ` · يُخصم من: ${acc(c.accountId)}` : c.note ? ` · ${c.note}` : ''}
                  </small>
                </div>
                <div style={{ textAlign: 'left' }}>
                  {c.cost ? (
                    <b className="amt">
                      <Money v={c.cost} />
                    </b>
                  ) : null}
                  <div style={{ fontSize: 11, color: c.status === 'active' ? dueTone(days) : 'var(--color-text-3)' }}>{c.status === 'active' ? `الاستحقاق ${daysLeftLabel(days)}` : c.status === 'paused' ? 'موقوف' : 'ملغي'}</div>
                </div>
              </div>
            )
          })
        ) : (
          <Empty>ما فيه التزامات</Empty>
        )}
      </Column>

      <Column title="الحركات المتكررة" sub={`${activeRecs.length} نشطة · ${due} تحتاج تأكيد`} icon="repeat" color="var(--color-transfer)" total={recOut} totalNote={recIn > 0 ? `تقدير شهري للمصروف · دخل متوقع ${Math.round(recIn).toLocaleString('en-US')}` : 'تقدير شهري للمصروف'}>
        {recs.length ? (
          recs.map((r) => {
            const days = daysBetween(dash.todayIso, r.nextDueDate)
            const typeL = r.type === 'income' ? 'دخل' : r.type === 'expense' ? 'مصروف' : 'تحويل'
            return (
              <div key={r.id} className="d-row" style={r.status !== 'active' ? { opacity: 0.5 } : undefined}>
                <div className="tt">
                  <b>{r.name}</b>
                  <small>
                    {typeL} · {r.type === 'transfer' ? `${acc(r.accountId)} ← ${acc(r.transferToAccountId)}` : acc(r.accountId)} · {intervalLabel(r.intervalUnit, r.intervalCount)}
                  </small>
                </div>
                <div style={{ textAlign: 'left' }}>
                  <b className="amt" style={r.type === 'income' ? { color: 'var(--color-income)' } : undefined}>
                    <Money v={r.amount} />
                  </b>
                  <div style={{ fontSize: 11, color: r.status === 'active' ? (days <= 0 ? 'var(--color-subscription)' : dueTone(days)) : 'var(--color-text-3)' }}>{r.status !== 'active' ? 'موقوفة' : days <= 0 ? 'تحتاج تأكيد من جوالك' : `القادمة ${daysLeftLabel(days)}`}</div>
                </div>
              </div>
            )
          })
        ) : (
          <Empty>ما فيه حركات متكررة</Empty>
        )}
      </Column>

      {wallets.length > 0 && (
        <div className="card c12">
          <CardHead title="المحافظ الرقمية" sub="الاشتراكات اللي تنخصم منها" />
          {wallets.map((w) => {
            const linked = activeSubs.filter((s) => s.accountId === w.id)
            const monthly = linked.reduce((s, x) => s + (x.billingCycle === 'monthly' ? x.cost : x.cost / 12), 0)
            const months = monthly > 0 ? Math.floor(w.balance / monthly) : null
            return (
              <div key={w.id} className="d-row">
                <div className="ib" style={{ background: 'rgba(255,255,255,.08)' }}>
                  <Icon k={w.type === 'steam' ? 'game' : 'wallet'} />
                </div>
                <div className="tt">
                  <b>{w.name}</b>
                  <small>{linked.length ? linked.map((s) => s.name).join(' · ') : 'ما فيه اشتراكات مربوطة'}</small>
                </div>
                <div style={{ textAlign: 'left' }}>
                  <b className="amt">
                    <Money v={w.balance} />
                  </b>
                  {months !== null && (
                    <div style={{ fontSize: 11, color: months < 1 ? 'var(--color-expense)' : 'var(--color-text-3)' }}>{months < 1 ? 'ما يكفي تجديد الشهر' : `يكفي الاشتراكات لـ ${months} ${months === 1 ? 'شهر' : months === 2 ? 'شهرين' : 'أشهر'} تقريبًا`}</div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
