import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ScreenScroll } from '../components/ScreenScroll'
import { ScreenHeader } from '../components/ScreenHeader'
import { ToggleRow } from '../components/ToggleRow'
import { NotificationSettingsSection } from '../components/NotificationSettingsSection'
import { LockBackground } from '../components/LockBackground'
import { HomeShortcutSheet } from '../components/HomeShortcutSheet'
import { ALL_ITEMS } from '../components/moreItems'
import { HOME_SHORTCUT_POSITIONS, getHomeShortcut, getHomeShortcutPosition, resolveHomeShortcut, setHomeShortcut, setHomeShortcutPosition, type HomeShortcutPosition } from '../lib/homeShortcut'
import { Segmented } from '../components/ui'
import { haptic } from '../lib/haptics'
import { LOCK_BACKGROUNDS, getLockBackground, getLockClock, setLockBackground, setLockClock, type LockBackground as LockBg } from '../lib/lockPrefs'

function Glyph({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  )
}

/** دائرة زجاجية صغيرة لمعاينة رأس الرئيسية. */
function MiniCircle({ children, highlight = false, dashed = false }: { children: ReactNode; highlight?: boolean; dashed?: boolean }) {
  return (
    <span
      className="qb-glass-circle flex flex-shrink-0 items-center justify-center rounded-full border"
      style={{
        width: 34,
        height: 34,
        color: highlight ? 'var(--color-text)' : 'var(--color-text-2)',
        borderStyle: dashed ? 'dashed' : undefined,
        boxShadow: highlight ? '0 0 0 1.5px var(--color-accent), inset 0 1px 0 rgba(255,255,255,0.08)' : undefined,
      }}
    >
      <span className="flex scale-[0.85] items-center">{children}</span>
    </span>
  )
}

export function SettingsScreen() {
  const navigate = useNavigate()
  const [shortcut, setShortcut] = useState(getHomeShortcut)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [position, setPosition] = useState<HomeShortcutPosition>(getHomeShortcutPosition)
  const [lockBg, setLockBg] = useState<LockBg>(getLockBackground)
  const [lockClock, setLockClockState] = useState(getLockClock)
  const chosen = resolveHomeShortcut(shortcut, ALL_ITEMS)
  const mini = chosen && <MiniCircle highlight>{chosen.icon}</MiniCircle>

  return (
    <ScreenScroll header={<ScreenHeader title="الإعدادات" onBack={() => navigate(-1)} className="pt-8 pb-6" />}>
      {sheetOpen && (
        <HomeShortcutSheet
          current={chosen?.to ?? null}
          onClose={() => setSheetOpen(false)}
          onSave={(route) => {
            setHomeShortcut(route)
            setShortcut(route)
            setSheetOpen(false)
          }}
        />
      )}

      <div className="qb-section-title mb-3 px-1">الشاشة الرئيسية</div>
      <div className="qb-card mb-3.5 p-4">
        <div className="flex items-center gap-3">
          <div className="flex flex-shrink-0 items-center justify-center rounded-full" style={{ width: 38, height: 38, background: 'var(--color-accent-soft)', color: 'var(--color-accent)' }}>
            <Glyph>
              <path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z" />
            </Glyph>
          </div>
          <div className="min-w-0">
            <div className="text-[14px] font-medium">زر الوصول السريع</div>
            <div className="text-[11.5px] leading-relaxed text-[var(--color-text-3)]">زر بأعلى الرئيسية يفتح الشاشة اللي تختارها من «المزيد» بضغطة</div>
          </div>
        </div>

        <div className="mt-3.5 px-0.5 text-[11px] font-semibold text-[var(--color-text-3)]">معاينة أعلى الرئيسية</div>
        <div className="mt-1.5 flex h-[58px] items-center justify-between rounded-[16px] border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5" aria-hidden="true">
          <span className="flex">{position === 'right' && mini}</span>
          <span className="flex gap-1.5">
            {position !== 'right' && mini}
            {chosen && position === 'apart' && <span className="w-2 flex-shrink-0" />}
            <MiniCircle>
              <Glyph size={18}>
                <path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4" />
                <path d="M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4" />
              </Glyph>
            </MiniCircle>
            <MiniCircle>
              <Glyph size={17}>
                <path d="M6 9a6 6 0 0 1 12 0c0 4 1.5 5.5 2 6.5H4c.5-1 2-2.5 2-6.5Z" />
                <path d="M10 19a2 2 0 0 0 4 0" />
              </Glyph>
            </MiniCircle>
            <MiniCircle>
              <Glyph size={16}>
                <path d="M2 12c1-3 5-7 10-7s9 4 10 7c-1 3-5 7-10 7s-9-4-10-7Z" />
                <circle cx="12" cy="12" r="3" />
              </Glyph>
            </MiniCircle>
          </span>
        </div>

        {chosen && (
          <>
            <div className="mt-3.5 px-0.5 text-[11px] font-semibold text-[var(--color-text-3)]">مكان الزر</div>
            <Segmented
              options={HOME_SHORTCUT_POSITIONS}
              value={position}
              onChange={(v) => {
                setPosition(v)
                setHomeShortcutPosition(v)
              }}
              className="mt-1.5"
            />
          </>
        )}

        <button
          onClick={() => {
            haptic('tick')
            setSheetOpen(true)
          }}
          className="qb-press mt-3 flex w-full items-center gap-2.5 rounded-[16px] border border-[var(--color-border)] px-3 py-2.5 text-right"
          style={{ background: 'rgba(255,255,255,0.04)' }}
        >
          <span
            className="flex flex-shrink-0 items-center justify-center rounded-[12px]"
            style={
              chosen
                ? { width: 36, height: 36, background: 'var(--color-accent)', color: 'var(--color-on-accent)' }
                : { width: 36, height: 36, border: '1.5px dashed var(--color-border-strong)', color: 'var(--color-text-3)' }
            }
          >
            {chosen ? (
              chosen.icon
            ) : (
              <Glyph size={16}>
                <path d="M12 5v14M5 12h14" />
              </Glyph>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-semibold">{chosen ? chosen.full : 'غير مفعّل'}</span>
            <span className="block text-[11px] text-[var(--color-text-3)]">{chosen ? 'يفتح بضغطة من الرئيسية' : 'ما يظهر شيء بالرئيسية'}</span>
          </span>
          <span className="flex flex-shrink-0 items-center gap-0.5 text-[12px] font-semibold text-[var(--color-accent)]">
            {chosen ? 'تغيير' : 'اختيار'}
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15,6 9,12 15,18" />
            </svg>
          </span>
        </button>
      </div>

      <NotificationSettingsSection />

      <div className="qb-section-title mb-3 mt-4 px-1">شاشة القفل</div>
      <div className="qb-card mb-3.5 p-4">
        <div className="text-[13px] font-medium">الخلفية</div>
        <div data-own-gesture className="mt-3 grid grid-cols-4 gap-2">
          {LOCK_BACKGROUNDS.map(([key, label]) => {
            const on = lockBg === key
            return (
              <button
                key={key}
                onClick={() => {
                  haptic('tick')
                  setLockBg(key)
                  setLockBackground(key)
                }}
                className="qb-press flex flex-col items-center gap-1.5"
              >
                <span
                  className="relative block w-full overflow-hidden rounded-[14px] border-[1.5px] bg-[var(--color-bg)]"
                  style={{ aspectRatio: '9 / 14', borderColor: on ? 'var(--color-accent)' : 'var(--color-border)', transition: 'border-color 200ms ease' }}
                >
                  <LockBackground variant={key} mini ringsAt={0.4} />
                </span>
                <span className="text-[10.5px] font-semibold" style={{ color: on ? 'var(--color-text)' : 'var(--color-text-2)' }}>
                  {label}
                </span>
              </button>
            )
          })}
        </div>
      </div>
      <ToggleRow
        icon={
          <Glyph>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5" />
          </Glyph>
        }
        label="ساعة كبيرة"
        desc="الوقت والتاريخ في شاشة القفل بدل الشعار والترحيب"
        enabled={lockClock}
        onToggle={() => {
          haptic('tick')
          setLockClockState(!lockClock)
          setLockClock(!lockClock)
        }}
      />

    </ScreenScroll>
  )
}
