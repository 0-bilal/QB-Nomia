import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../state/AuthContext'
import { backgroundUpdateCheck, dismissUpdateDone, peekUpdateDone } from '../lib/appUpdate'
import { recentMoreRoutes, recordMoreVisit, topUsedRoutes } from '../lib/moreUsage'
import { ProfileAvatar } from '../components/ProfileAvatar'
import { useProfile } from '../hooks/useProfile'
import { ageLabel, ageOf, type UserProfile } from '../lib/profile'
import { getLastSyncedAt, isSheetsSyncConfigured } from '../lib/sheetsSync'
import { formatDate } from '../lib/format'
import { APP_VERSION } from '../lib/version'
import { AppUpdateSheet } from '../components/AppUpdateSheet'
import { TabHeader, HeaderIconButton, FLOATING_ROW_OFFSET } from '../components/TabHeader'
import { useScrolledPast } from '../hooks/useScrolledPast'
import { ListGroup, ListItem, SearchField } from '../components/ui'
import { rise } from '../lib/motion'
import { ALL_ITEMS, SECTIONS, type MoreItem } from '../components/moreItems'
import { useData } from '../state/DataContext'
import { clientViews } from '../lib/business'
import { localIso } from '../lib/homeFeed'

function RefreshIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 11A8 8 0 0 0 6.3 6.3L4 8.6" />
      <path d="M4 4v4.6h4.6" />
      <path d="M4 13a8 8 0 0 0 13.7 4.7L20 15.4" />
      <path d="M20 20v-4.6h-4.6" />
    </svg>
  )
}
function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4.5" y="11" width="15" height="9" rx="2.5" />
      <path d="M7.5 11V7.5a4.5 4.5 0 0 1 9 0V11" />
    </svg>
  )
}


/** أيقونة تطبيق بشبكة "المزيد" — دائرة/مربع ناعم أحادي اللون بنمط شاشة تطبيقات الهاتف، والتسمية تحتها بسطرين كحد أقصى. */
function AppTile({
  label,
  icon,
  onClick,
  highlight = false,
  badge = false,
  badgeColor = 'var(--color-income)',
  badgeLabel = 'يتوفر تحديث',
}: {
  label: string
  icon: ReactElement
  onClick: () => void
  highlight?: boolean
  badge?: boolean
  badgeColor?: string
  badgeLabel?: string
}) {
  return (
    <button onClick={onClick} className="qb-press flex flex-col items-center gap-2 text-center">
      <span
        className="relative flex items-center justify-center rounded-[20px] border"
        style={{
          width: 60,
          height: 60,
          background: highlight ? 'var(--color-accent)' : 'linear-gradient(160deg, var(--color-surface-high), var(--color-surface))',
          borderColor: highlight ? 'transparent' : 'var(--color-border)',
          color: highlight ? 'var(--color-on-accent)' : 'var(--color-text)',
          boxShadow: highlight ? '0 12px 26px -12px rgba(255,255,255,0.4)' : 'inset 0 1px 0 rgba(255,255,255,0.06)',
        }}
      >
        {icon}
        {badge && (
          <span
            aria-label={badgeLabel}
            className="absolute rounded-full"
            style={{ top: -3, left: -3, width: 13, height: 13, background: badgeColor, border: '2.5px solid var(--color-bg)' }}
          />
        )}
      </span>
      <span className="line-clamp-2 min-h-[30px] text-[11.5px] font-medium leading-tight text-[var(--color-text-2)]">{label}</span>
    </button>
  )
}


/** «تجديدين متأخرين» — تمييز العدد بالعربي. */
function lateLabel(n: number): string {
  if (n === 1) return 'تجديد متأخر'
  if (n === 2) return 'تجديدين متأخرين'
  return `${n} ${n <= 10 ? 'تجديدات متأخرة' : 'تجديد متأخر'}`
}

function LateChip({ count }: { count: number }) {
  return (
    <span
      className="mt-1 inline-flex h-[22px] items-center gap-1.5 rounded-full px-2 text-[11px] font-bold"
      style={{ background: 'color-mix(in srgb, var(--color-expense) 15%, transparent)', color: 'var(--color-expense)' }}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-expense)]" />
      <span className="num">{lateLabel(count)}</span>
    </span>
  )
}

function UpdateChip() {
  return (
    <span
      className="mt-1 inline-flex h-[22px] items-center gap-1.5 rounded-full px-2 text-[11px] font-bold"
      style={{ background: 'color-mix(in srgb, var(--color-income) 15%, transparent)', color: 'var(--color-income)' }}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-income)]" />
      يتوفر تحديث
    </span>
  )
}

/** أقسام تعلّمها جولة التعريف (CoachTour). */
const MORE_TOUR: Record<string, string | undefined> = { المالية: 'more-finance', التقارير: 'more-reports', النظام: 'more-system' }


function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  )
}

/**
 * كبسولة "آخر الشاشات" (أسلوب الكبسولة الذكية): تظهر لاصقة تحت صف الأزرار بعد تمرير البحث،
 * وفيها آخر الشاشات المفتوحة من "المزيد" للرجوع لها بضغطة.
 */
function RecentCapsule({ visible, items, onOpen }: { visible: boolean; items: MoreItem[]; onOpen: (item: MoreItem) => void }) {
  return (
    <div className="pointer-events-none sticky z-[3] h-0" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 60px)' }}>
      <div
        className="absolute inset-x-0 top-0 flex justify-center"
        aria-hidden={!visible}
        style={{
          opacity: visible ? 1 : 0,
          transform: visible ? 'none' : 'translateY(-8px) scale(0.6)',
          transition: 'opacity 220ms ease, transform 420ms cubic-bezier(0.34,1.56,0.64,1)',
        }}
      >
        <div
          className="relative flex max-w-full items-center gap-1 rounded-full border p-1"
          style={{
            pointerEvents: visible ? 'auto' : 'none',
            background: 'rgba(28,28,33,0.9)',
            borderColor: 'var(--color-border-strong)',
            backdropFilter: 'blur(20px) saturate(1.6)',
            WebkitBackdropFilter: 'blur(20px) saturate(1.6)',
            boxShadow: '0 12px 30px -12px rgba(0,0,0,0.8)',
          }}
        >
          <span
            className="pointer-events-none absolute rounded-full"
            style={{
              inset: '-12px -16px',
              zIndex: -1,
              background: 'rgba(5,5,6,0.35)',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
              maskImage: 'radial-gradient(closest-side, #000 60%, transparent 100%)',
              WebkitMaskImage: 'radial-gradient(closest-side, #000 60%, transparent 100%)',
            }}
          />
          <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center text-[var(--color-text-3)]" aria-label="آخر الشاشات">
            <ClockIcon />
          </span>
          {items.map((item, i) => (
            <button
              key={item.to}
              onClick={() => onOpen(item)}
              tabIndex={visible ? 0 : -1}
              className="qb-press flex h-8 min-w-0 items-center gap-1.5 rounded-full pe-3 ps-2 text-[12px] font-semibold"
              style={
                i === 0
                  ? { background: 'var(--color-accent)', color: 'var(--color-on-accent)' }
                  : { background: 'rgba(255,255,255,0.07)', color: 'var(--color-text)' }
              }
            >
              <span className="flex flex-shrink-0 scale-[0.8] items-center">{item.icon}</span>
              <span className="truncate whitespace-nowrap">{item.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/** بطاقة الملف الشخصي أعلى "المزيد": الصورة والاسم والعمر — أو دعوة لإضافة المعلومات. */
function ProfileCard({ profile, onOpen }: { profile: UserProfile | null; onOpen: () => void }) {
  const age = profile ? ageOf(profile.birthDate, new Date()) : null
  return (
    <button
      onClick={onOpen}
      className="qb-press mb-4 flex w-full items-center gap-3 rounded-[24px] border border-white/10 p-3.5 text-right"
      style={{ background: 'radial-gradient(120% 100% at 100% 0%, rgba(139,123,255,0.16), transparent 60%), linear-gradient(160deg, var(--color-surface-elevated), var(--color-bg))' }}
    >
      {profile ? (
        <ProfileAvatar profile={profile} size={54} />
      ) : (
        <span className="flex h-[54px] w-[54px] flex-shrink-0 items-center justify-center rounded-full border border-dashed border-[var(--color-border-strong)] text-[var(--color-text-2)]">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
          </svg>
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-bold">{profile ? profile.name : 'أضف اسمك'}</span>
        <span className="block text-[11.5px] text-[var(--color-text-3)]">
          {profile ? [age !== null ? ageLabel(age) : null, 'الملف الشخصي'].filter(Boolean).join(' · ') : 'حتى نرحّب بك باسمك'}
        </span>
      </span>
      <span className="flex-shrink-0 text-[var(--color-text-3)]">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m15 6-6 6 6 6" />
        </svg>
      </span>
    </button>
  )
}

export function MoreScreen() {
  const navigate = useNavigate()
  const profile = useProfile()
  const auth = useAuth()
  // بعد إعادة تشغيل ناتجة عن التحديث، تفتح الورقة مباشرة على "تم التحديث" بالإصدار السابق والحالي.
  const [updateDone, setUpdateDone] = useState(peekUpdateDone)
  const [updateOpen, setUpdateOpen] = useState(updateDone !== null)
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    let alive = true
    backgroundUpdateCheck().then((res) => {
      if (alive && res?.available) setUpdateAvailable(true)
    })
    return () => {
      alive = false
    }
  }, [])

  function closeUpdateSheet() {
    setUpdateOpen(false)
    setUpdateDone(null)
    dismissUpdateDone()
  }

  function goTo(item: MoreItem) {
    recordMoreVisit(item.to)
    navigate(item.to)
  }

  const topItems = useMemo(() => {
    const routes = topUsedRoutes(4)
    return routes.map((r) => ALL_ITEMS.find((i) => i.to === r)).filter((i): i is MoreItem => Boolean(i))
  }, [])

  // آخر 3 شاشات مفتوحة — تُحسب عند فتح "المزيد" (الرجوع من أي شاشة يعيد تركيبها فتتحدّث).
  const recentItems = useMemo(
    () => recentMoreRoutes(3).map((r) => ALL_ITEMS.find((i) => i.to === r)).filter((i): i is MoreItem => Boolean(i)),
    [],
  )
  const [searchEndRef, pastSearch] = useScrolledPast<HTMLDivElement>(FLOATING_ROW_OFFSET)

  const trimmedQuery = query.trim()
  const { businessClients, transactions } = useData()
  const businessLate = useMemo(() => {
    const today = localIso(new Date())
    return clientViews(businessClients, transactions, today).filter((v) => v.status.key === 'late').length
  }, [businessClients, transactions])
  const searchResults = trimmedQuery ? ALL_ITEMS.filter((i) => i.full.includes(trimmedQuery) || i.desc.includes(trimmedQuery)) : null

  const lastSynced = isSheetsSyncConfigured() ? getLastSyncedAt() : null
  const statusLine = lastSynced ? `آخر مزامنة: ${formatDate(lastSynced)} · الإصدار ${APP_VERSION}` : `الإصدار ${APP_VERSION}`

  return (
    <div dir="rtl" className="px-5 pb-6">

      {updateOpen && <AppUpdateSheet open done={updateDone} onClose={closeUpdateSheet} />}

      <TabHeader
        title="المزيد"
        subtitle={statusLine}
        actions={
          <HeaderIconButton
            label="قفل التطبيق"
            onClick={() => {
              auth.lock()
              navigate('/login', { replace: true })
            }}
          >
            <LockIcon />
          </HeaderIconButton>
        }
      />

      <ProfileCard profile={profile} onOpen={() => navigate(profile ? '/profile' : '/welcome')} />

      <div data-tour="more-search">
        <SearchField value={query} onChange={setQuery} placeholder="ابحث عن أداة أو إعداد..." className="mb-6" />
      </div>
      <div ref={searchEndRef} aria-hidden="true" />
      {recentItems.length > 0 && <RecentCapsule visible={pastSearch && !trimmedQuery} items={recentItems} onOpen={goTo} />}

      {searchResults ? (
        searchResults.length === 0 ? (
          <div className="qb-card px-6 py-10 text-center text-[13px] text-[var(--color-text-3)]">لا توجد نتائج مطابقة</div>
        ) : (
          <ListGroup className="qb-rise">
            {searchResults.map((item, i) => (
              <ListItem
                key={item.to}
                divider={i > 0}
                onClick={() => goTo(item)}
                leading={
                  <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[14px] bg-[var(--color-surface-high)] text-[var(--color-text)]">{item.icon}</span>
                }
                title={item.full}
                subtitle={item.desc}
                chevron
              />
            ))}
          </ListGroup>
        )
      ) : (
        <>
          {topItems.length > 0 && (
            <section className="qb-card qb-rise mb-6 p-4" style={rise(0)}>
              <div className="mb-4 text-[12.5px] font-medium text-[var(--color-text-3)]">الأكثر استخدامًا</div>
              <div className="grid grid-cols-4 gap-x-2 gap-y-4">
                {topItems.map((item) => (
                  <AppTile key={item.to} label={item.label} icon={item.icon} onClick={() => goTo(item)} highlight />
                ))}
              </div>
            </section>
          )}

          {SECTIONS.map((section, si) => (
            <section key={section.title} data-tour={MORE_TOUR[section.title]} className="qb-rise mb-6" style={rise(si + 1)}>
              <div className="qb-section-title mb-3.5 px-1">{section.title}</div>
              {section.items.length === 1 && section.title !== 'النظام' ? (
                // قسم بزر واحد (مثل «شجرة العلاقات» حاليًا): صف بعرض الشاشة بدل خانة وحيدة وثلاث فاضية — يرجع شبكة لما تنضاف شاشات.
                <ListGroup>
                  {section.items.map((item) => (
                    <ListItem
                      key={item.to}
                      onClick={() => goTo(item)}
                      leading={
                        <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[14px] bg-[var(--color-surface-high)] text-[var(--color-text)]">{item.icon}</span>
                      }
                      title={item.full}
                      subtitle={
                        // تجديدات متأخرة: كبسولة حمراء مكان الوصف (design/more-business-section.html).
                        item.to === '/business' && businessLate > 0 ? <LateChip count={businessLate} /> : item.desc
                      }
                      chevron
                    />
                  ))}
                </ListGroup>
              ) : (
                <div className="grid grid-cols-4 gap-x-2 gap-y-4">
                  {section.items.map((item) => (
                    <AppTile key={item.to} label={item.label} icon={item.icon} onClick={() => goTo(item)} badge={item.to === '/business' && businessLate > 0} badgeColor="var(--color-expense)" badgeLabel={`${businessLate} تجديد متأخر`} />
                  ))}
                </div>
              )}
              {section.title === 'النظام' && (
                // «تحديث» صف بعرض الشاشة تحت الشبكة (design/shortcut-position-update-row.html).
                <ListGroup className="mt-4">
                  <ListItem
                    onClick={() => setUpdateOpen(true)}
                    leading={
                      <span className="relative flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[14px] bg-[var(--color-surface-high)] text-[var(--color-text)]">
                        <RefreshIcon />
                        {updateAvailable && (
                          <span aria-hidden="true" className="absolute rounded-full" style={{ top: -3, left: -3, width: 12, height: 12, background: 'var(--color-income)', border: '2.5px solid var(--color-surface)' }} />
                        )}
                      </span>
                    }
                    title="تحديث التطبيق"
                    subtitle={updateAvailable ? <UpdateChip /> : <>الإصدار <span className="num">{APP_VERSION}</span></>}
                    chevron
                  />
                </ListGroup>
              )}
            </section>
          ))}
        </>
      )}
    </div>
  )
}
