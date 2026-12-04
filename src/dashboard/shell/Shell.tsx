import { useEffect, useMemo, useRef, useState } from 'react'
import { useData, type AppNotification } from '../../state/DataContext'
import type { DashPage } from '../../lib/dashInsights'
import type { DashCreds } from '../../lib/dashVault'
import { budgetState } from '../../lib/categoryStats'
import { MONTHS_AR } from '../../lib/txFilters'
import { APP_VERSION } from '../../lib/version'
import { HideContext, Icon, NavContext, soft, type IconKey } from '../ui'
import { useDash } from '../useDash'
import type { DashSettings } from '../settings'
import { relTime } from './relTime'
import { Overview } from '../pages/Overview'
import { Transactions } from '../pages/Transactions'
import { Accounts } from '../pages/Accounts'
import { Categories } from '../pages/Categories'
import { Debts } from '../pages/Debts'
import { Reports } from '../pages/Reports'
import { Trail } from '../pages/Trail'
import { Periodic } from '../pages/Periodic'
import { Goals } from '../pages/Goals'
import { Vehicle } from '../pages/Vehicle'
import { Business } from '../pages/Business'
import { Settings } from '../pages/Settings'

type NavItem = [DashPage, string, IconKey]
const NAV: { g: string | null; items: NavItem[] }[] = [
  { g: null, items: [['overview', 'نظرة عامة', 'home']] },
  {
    g: 'المالية',
    items: [
      ['transactions', 'الحركات', 'list'],
      ['accounts', 'الحسابات', 'card'],
      ['categories', 'الفئات والميزانيات', 'grid'],
      ['debts', 'السلف والديون', 'people'],
    ],
  },
  {
    g: 'التحليل',
    items: [
      ['reports', 'التقارير والمقارنة', 'chart'],
      ['trail', 'شجرة المصاريف', 'tree'],
    ],
  },
  {
    g: 'الدوري والأهداف',
    items: [
      ['periodic', 'الاشتراكات والالتزامات', 'repeat'],
      ['goals', 'الأهداف والزكاة', 'target'],
    ],
  },
  {
    g: 'المزيد',
    items: [
      ['vehicle', 'السيارة والمشاوير', 'car'],
      ['business', 'برمجيات QB', 'brief'],
      ['settings', 'إعدادات اللوحة', 'gear'],
    ],
  },
]

const NOTIF_PAGE: Record<AppNotification['kind'], DashPage> = {
  subscription: 'periodic',
  commitment: 'periodic',
  recurring: 'periodic',
  budget: 'categories',
  loan: 'debts',
  'salary-advance': 'debts',
  'store-debt': 'debts',
  zakat: 'goals',
  backup: 'settings',
  vehicle: 'vehicle',
  business: 'business',
}

export type SyncStatus = 'ok' | 'syncing' | 'error'

interface Props {
  settings: DashSettings
  onSettings: (patch: Partial<DashSettings>) => void
  creds: DashCreds
  sync: SyncStatus
  onRefresh: () => void
  onLock: () => void
  onChangePin: (current: string, next: string) => Promise<void>
  onDisconnect: () => void
}

export function Shell({ settings, onSettings, creds, sync, onRefresh, onLock, onChangePin, onDisconnect }: Props) {
  const data = useData()
  const dash = useDash()
  const [page, setPage] = useState<DashPage>('overview')
  const [query, setQuery] = useState('')
  const [hide, setHide] = useState(settings.hideByDefault)
  const [bell, setBell] = useState(false)
  const [, tick] = useState(0)
  const mainRef = useRef<HTMLElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const go = (p: DashPage, opts?: { query?: string }) => {
    if (opts?.query !== undefined) setQuery(opts.query)
    setPage(p)
    setBell(false)
    mainRef.current?.scrollTo({ top: 0 })
  }

  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000)
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      const typing = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'
      if (e.key === '/' && !typing) {
        e.preventDefault()
        searchRef.current?.focus()
      } else if (e.key === 'Escape') setBell(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      clearInterval(t)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  const badges = useMemo(() => {
    const spent = new Map<string, number>()
    for (const t of data.transactions) {
      if (t.type !== 'expense' || !t.date.startsWith(dash.month) || !t.categoryId) continue
      spent.set(t.categoryId, (spent.get(t.categoryId) ?? 0) + t.amount)
    }
    const over = data.categories.filter((c) => budgetState(spent.get(c.id) ?? 0, c.budgetLimit) === 'over').length
    const soon = dash.upcoming(3).filter((u) => u.kind !== 'renewal').length
    const late = dash.views.filter((v) => v.status.key === 'late').length
    const b: Partial<Record<DashPage, { t: number; c: string }>> = {}
    if (over) b.categories = { t: over, c: 'var(--color-expense)' }
    if (soon) b.periodic = { t: soon, c: 'var(--color-subscription)' }
    if (late) b.business = { t: late, c: 'var(--color-expense)' }
    return b
  }, [data.transactions, data.categories, dash])

  const monthName = `${MONTHS_AR[dash.now.getMonth()]} ${dash.now.getFullYear()}`
  const visibleAccounts = data.accounts.length
  const titles: Record<DashPage, [string, string]> = {
    overview: ['نظرة عامة', `${monthName} · حتى اليوم`],
    transactions: ['الحركات', 'كل حركاتك · بحث وفلترة'],
    accounts: ['الحسابات', `${visibleAccounts} ${visibleAccounts <= 10 && visibleAccounts > 2 ? 'حسابات' : 'حساب'}`],
    categories: ['الفئات والميزانيات', 'الشهر الحالي · السقف الشهري'],
    debts: ['السلف والديون', 'موقفك من كل الأنواع'],
    reports: ['التقارير والمقارنة', 'شهر بشهر'],
    trail: ['شجرة المصاريف', 'كل شهر: اللي دخل ووين راح'],
    periodic: ['الاشتراكات والالتزامات', 'والحركات المتكررة · 30 يوم القادمة'],
    goals: ['الأهداف والزكاة', 'أهداف الادخار والحول'],
    vehicle: ['السيارة والمشاوير', 'الممشى والزيت والوقود والمسارات'],
    business: ['برمجيات QB', 'العملاء والتحصيل والتجديدات'],
    settings: ['إعدادات اللوحة', 'هذا الكمبيوتر'],
  }
  const notifs = data.notifications

  const body = (() => {
    switch (page) {
      case 'overview':
        return <Overview dash={dash} />
      case 'transactions':
        return <Transactions dash={dash} query={query} setQuery={setQuery} />
      case 'accounts':
        return <Accounts dash={dash} />
      case 'categories':
        return <Categories dash={dash} />
      case 'debts':
        return <Debts dash={dash} />
      case 'reports':
        return <Reports dash={dash} />
      case 'trail':
        return <Trail dash={dash} />
      case 'periodic':
        return <Periodic dash={dash} />
      case 'goals':
        return <Goals dash={dash} />
      case 'vehicle':
        return <Vehicle dash={dash} />
      case 'business':
        return <Business dash={dash} />
      case 'settings':
        return <Settings settings={settings} onSettings={onSettings} creds={creds} records={settings.lastRecords ?? 0} onChangePin={onChangePin} onDisconnect={onDisconnect} />
    }
  })()

  return (
    <HideContext.Provider value={hide}>
      <NavContext.Provider value={go}>
        <div className="dash">
          <aside className="side mono-scroll">
            <div className="brand">
              <div className="logo">QB</div>
              <div>
                <b>QB-Nomia</b>
                <small>لوحة سطح المكتب</small>
              </div>
            </div>
            <nav className="nav">
              {NAV.map((g, gi) => (
                <div key={gi}>
                  {g.g && <div className="nav-g">{g.g}</div>}
                  {g.items.map(([k, l, ic]) => {
                    const b = badges[k]
                    return (
                      <a
                        key={k}
                        href={`#${k}`}
                        className={k === page ? 'on' : ''}
                        title={l}
                        onClick={(e) => {
                          e.preventDefault()
                          go(k)
                        }}
                      >
                        <Icon k={ic} />
                        <span className="nl">{l}</span>
                        {b && (
                          <span className="badge" style={{ background: soft(b.c, 18), color: b.c }}>
                            {b.t}
                          </span>
                        )}
                      </a>
                    )
                  })}
                </div>
              ))}
            </nav>
            <div className="side-foot">
              <div className="device">
                <div className="ic">
                  <Icon k="phone" small />
                </div>
                <div>
                  <b>مربوط بجوالك</b>
                  <small>
                    اللوحة <span className="num">{APP_VERSION}</span> · مشفّرة {creds.scheme}
                  </small>
                </div>
              </div>
            </div>
          </aside>
          <main className="main mono-scroll" ref={mainRef}>
            <div className="topbar">
              <div>
                <h1>{titles[page][0]}</h1>
                <div className="crumb">{titles[page][1]}</div>
              </div>
              <div className="tb-sp" />
              <div className="ro">
                <Icon k="eye" small />
                للعرض فقط
              </div>
              <label className="search">
                <Icon k="search" small />
                <input
                  ref={searchRef}
                  placeholder="ابحث في الحركات…"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    if (page !== 'transactions') go('transactions')
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setQuery('')
                      e.currentTarget.blur()
                    }
                  }}
                />
                <kbd>/</kbd>
              </label>
              <div className="syncpill">
                <button className="b press" title="تحديث" onClick={onRefresh} disabled={sync === 'syncing'}>
                  <span style={sync === 'syncing' ? { display: 'grid', animation: 'spin .8s linear infinite' } : { display: 'grid' }}>
                    <Icon k="refresh" small />
                  </span>
                </button>
                <span className="dot" style={{ background: sync === 'error' ? 'var(--color-expense)' : sync === 'syncing' ? 'var(--color-subscription)' : 'var(--color-income)' }} />
                {sync === 'syncing' ? 'نسحب…' : sync === 'error' ? 'تعذّر التحديث' : settings.lastPullAt ? `محدّث · ${relTime(settings.lastPullAt)}` : 'محدّث'}
              </div>
              <button className="gc press" title={hide ? 'إظهار الأرصدة' : 'إخفاء الأرصدة'} aria-pressed={hide} onClick={() => setHide((h) => !h)} style={hide ? { color: 'var(--color-text)' } : undefined}>
                <Icon k="eye" />
              </button>
              <button className="gc press" title="التنبيهات" onClick={() => setBell((b) => !b)}>
                <Icon k="bell" />
                {notifs.length > 0 && <span className="d" />}
              </button>
              <button className="gc press" title="قفل" onClick={onLock}>
                <Icon k="lock" />
              </button>
              {bell && (
                <div className="notif-pop mono-scroll">
                  {notifs.length ? (
                    notifs.map((n) => (
                      <div key={n.id} className="d-row" style={{ cursor: 'pointer', alignItems: 'flex-start' }} onClick={() => go(NOTIF_PAGE[n.kind])}>
                        <span style={{ width: 8, height: 8, borderRadius: 99, background: n.severity === 'critical' ? 'var(--color-expense)' : 'var(--color-subscription)', marginTop: 7, flexShrink: 0 }} />
                        <div className="tt">
                          <b style={{ whiteSpace: 'normal' }}>{n.title}</b>
                          <small style={{ display: 'block', lineHeight: 1.7 }}>{hide ? n.message.replace(/\d[\d,]{2,}(\.\d+)?/g, '•••') : n.message}</small>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="empty">ما فيه تنبيهات الحين</div>
                  )}
                </div>
              )}
            </div>
            <div className="page" key={page}>
              {body}
            </div>
          </main>
        </div>
      </NavContext.Provider>
    </HideContext.Provider>
  )
}
