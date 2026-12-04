import { useData } from '../../state/DataContext'
import { projectGoalCompletion } from '../../lib/goalProjection'
import { HAWL_DAYS } from '../../lib/zakat'
import { isSavingsType } from '../../lib/monthLedger'
import { formatDate } from '../../lib/format'
import { ACCOUNT_ICON_COLOR, AccountTypeIcon } from '../../components/AccountVisuals'
import { CardHead, Empty, Icon, Money, Ring, Signed, soft } from '../ui'
import type { Dash } from '../useDash'

function monthsUntil(dateStr: string, now: Date): number {
  const t = new Date(dateStr)
  return Math.max(1, (t.getFullYear() - now.getFullYear()) * 12 + (t.getMonth() - now.getMonth()))
}

export function Goals({ dash }: { dash: Dash }) {
  const { accounts, transactions, zakatPayments } = useData()
  const goals = accounts.filter((a) => a.goalAmount && a.goalAmount > 0)
  const saved = goals.reduce((s, a) => s + a.balance, 0)
  const target = goals.reduce((s, a) => s + (a.goalAmount ?? 0), 0)
  const reached = goals.filter((a) => a.balance >= (a.goalAmount ?? 0)).length
  const zakatAccounts = accounts.filter((a) => isSavingsType(a.type) && a.zakatHawlStartDate)

  return (
    <div className="d-grid">
      <div className="hero c12" style={{ padding: '22px 24px', display: 'flex', gap: 40, alignItems: 'center' }}>
        <div>
          <div className="k">إجمالي المدّخر للأهداف</div>
          <div style={{ fontSize: 38, fontWeight: 700 }}>
            <Money v={saved} />
          </div>
        </div>
        <div>
          <div className="k">الهدف الكلي</div>
          <b style={{ fontSize: 20 }}>
            <Money v={target} />
          </b>
        </div>
        <div>
          <div className="k">تحققت</div>
          <b className="num" style={{ fontSize: 20 }}>
            {reached} من {goals.length}
          </b>
        </div>
      </div>

      {!goals.length && (
        <div className="card c7">
          <Empty>ما حددت أهداف ادخار بعد. تضيف هدف لأي حساب ادخار من جوالك.</Empty>
        </div>
      )}

      {goals.map((a) => {
        const goal = a.goalAmount!
        const pct = Math.min(1, a.balance / goal)
        const remaining = Math.max(0, goal - a.balance)
        const done = remaining <= 0
        const months = a.goalTargetDate ? monthsUntil(a.goalTargetDate, dash.now) : null
        const needed = months && remaining > 0 ? remaining / months : null
        const proj = done ? null : projectGoalCompletion(a.id, remaining, transactions, dash.todayIso)
        const ahead = proj?.projectedDate && a.goalTargetDate ? proj.projectedDate <= a.goalTargetDate : null
        const c = done ? 'var(--color-income)' : 'var(--color-subscription)'
        return (
          <div key={a.id} className="card c7">
            <CardHead
              title={a.goalLabel || a.name}
              sub={`${a.name}${a.goalTargetDate ? ` · الهدف بحلول ${formatDate(a.goalTargetDate)}` : ''}`}
              icon={
                <div className="ib" style={{ background: soft(ACCOUNT_ICON_COLOR[a.type]), color: ACCOUNT_ICON_COLOR[a.type] }}>
                  <AccountTypeIcon type={a.type} size={18} />
                </div>
              }
            />
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <b style={{ fontSize: 28 }}>
                <Money v={a.balance} />
              </b>
              <span className="muted">
                من <Money v={goal} cur={false} />
              </span>
              <span style={{ flex: 1 }} />
              <b className="num" style={{ color: c }}>
                {Math.round(pct * 100)}%
              </b>
            </div>
            <div className="track" style={{ height: 10, marginTop: 10 }}>
              <span style={{ width: `${pct * 100}%`, background: c }} />
            </div>
            {!done && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 16 }}>
                <div className="tile" style={{ background: 'rgba(255,255,255,.03)' }}>
                  <div className="k">{needed !== null ? 'تحتاج شهريًا' : 'المتبقي'}</div>
                  <b style={{ fontSize: 18, color: needed !== null ? 'var(--color-subscription)' : undefined }}>
                    <Money v={needed ?? remaining} />
                  </b>
                </div>
                <div className="tile" style={{ background: 'rgba(255,255,255,.03)' }}>
                  <div className="k">معدّلك الحالي · آخر 3 أشهر</div>
                  <b style={{ fontSize: 18 }}>
                    <Signed v={proj?.avgMonthlyContribution ?? 0} />
                    <span className="cur">/شهر</span>
                  </b>
                </div>
              </div>
            )}
            {done ? (
              <div className="callout info" style={{ marginTop: 14, color: 'var(--color-income)' }}>
                <Icon k="check" small />
                <span>وصلت لهدفك</span>
              </div>
            ) : proj?.projectedDate ? (
              <div className={`callout ${ahead === false ? 'warn' : 'info'}`} style={{ marginTop: 14 }}>
                <Icon k={ahead === false ? 'alert' : 'target'} small />
                <span>
                  بمعدّلك تصل بحلول <b className="num">{formatDate(proj.projectedDate)}</b>
                  {ahead === null ? '' : ahead ? ' · قبل الموعد المحدد أو بحدوده، استمر' : ' · بعد الموعد المحدد، ارفع معدّل الإيداع'}
                </span>
              </div>
            ) : (
              <div className="callout warn" style={{ marginTop: 14 }}>
                <Icon k="alert" small />
                <span>ما أضفت لهذا الحساب شيء صافي آخر 3 أشهر، فبمعدّلك الحالي ما توصل.</span>
              </div>
            )}
          </div>
        )
      })}

      <div className="card c5">
        <CardHead title="الزكاة" sub="الحول على حسابات الادخار" />
        {zakatAccounts.length ? (
          zakatAccounts.map((a) => {
            const elapsed = Math.max(0, Math.floor((dash.now.getTime() - new Date(a.zakatHawlStartDate!).getTime()) / 864e5))
            const left = Math.max(0, HAWL_DAYS - elapsed)
            const lastPaid = zakatPayments.filter((z) => z.accountId === a.id).sort((x, y) => y.date.localeCompare(x.date))[0]
            return (
              <div key={a.id} style={{ display: 'flex', gap: 16, alignItems: 'center', padding: '10px 0' }}>
                <div style={{ position: 'relative' }}>
                  <Ring pct={elapsed / HAWL_DAYS} size={96} color={left === 0 ? 'var(--color-income)' : 'var(--color-subscription)'} stroke={8} />
                  <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
                    <div>
                      <b className="num" style={{ fontSize: 20 }}>
                        {left}
                      </b>
                      <div className="muted" style={{ fontSize: 10.5 }}>
                        يومًا
                      </div>
                    </div>
                  </div>
                </div>
                <div>
                  <b>{a.goalLabel || a.name}</b>
                  <p className="t2" style={{ fontSize: 12, lineHeight: 1.7, marginTop: 4 }}>
                    {left === 0 ? 'تم الحول. ' : `يتبقى ${left} يومًا على تمام الحول. `}بدأ <span className="num">{formatDate(a.zakatHawlStartDate!)}</span>.
                    {lastPaid && (
                      <>
                        {' '}
                        آخر زكاة دفعتها <Money v={lastPaid.amount} /> في <span className="num">{formatDate(lastPaid.date)}</span>.
                      </>
                    )}
                  </p>
                </div>
              </div>
            )
          })
        ) : (
          <Empty>ما فيه حسابات ادخار بحول زكاة</Empty>
        )}
        <p className="empty-note" style={{ marginTop: 10 }}>
          النصاب ومبلغ الزكاة يحتاجان سعر جرام الذهب، وهو محفوظ في جوالك فقط وما ينرفع مع النسخة. تشوف الحالة كاملة من «الأهداف» بجوالك.
        </p>
      </div>
    </div>
  )
}
