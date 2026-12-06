import { useEffect, useState } from 'react'
import { haptic } from '../lib/haptics'
import { getNotificationPermission, isNotificationSupported, notificationPermission, requestNotificationPermission } from '../lib/deviceNotify'
import { isNativeApp } from '../lib/nativeNotifications'
import {
  REMINDER_HOUR_OPTIONS,
  REMINDER_LEAD_OPTIONS,
  REMINDER_MODE_OPTIONS,
  REMINDER_PREFS_EVENT,
  getReminderPrefs,
  setReminderPrefs,
  type ReminderPrefs,
} from '../lib/reminders'
import { Segmented } from './ui'

function Glyph({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  )
}

function IconTile({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-shrink-0 items-center justify-center rounded-full" style={{ width: 38, height: 38, background: 'var(--color-accent-soft)', color: 'var(--color-accent)' }}>
      {children}
    </div>
  )
}

function Switch({ on }: { on: boolean }) {
  return (
    <div className="flex h-[30px] w-[52px] flex-shrink-0 items-center rounded-full p-[3px] transition-colors duration-300" style={{ background: on ? 'var(--color-accent)' : 'rgba(255,255,255,0.14)' }}>
      <div
        className="h-6 w-6 rounded-full shadow-[0_2px_6px_rgba(0,0,0,0.35)] transition-transform duration-300"
        style={{ background: on ? '#0A0A0C' : '#fff', transform: on ? 'translateX(-22px)' : 'translateX(0)' }}
      />
    </div>
  )
}

function Chips<T extends number>({ options, value, onPick }: { options: [T, string][]; value: T; onPick: (v: T) => void }) {
  return (
    <div data-own-gesture className="mt-2 flex flex-wrap gap-1.5">
      {options.map(([v, label]) => (
        <button
          key={v}
          onClick={() => onPick(v)}
          className="qb-press num h-8 rounded-full border px-3.5 text-[12px] font-semibold"
          style={
            value === v
              ? { background: 'var(--color-accent)', color: 'var(--color-on-accent)', borderColor: 'transparent' }
              : { background: 'rgba(255,255,255,0.05)', color: 'var(--color-text-2)', borderColor: 'var(--color-border)' }
          }
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/**
 * قسم «الإشعارات» في الإعدادات: إذن تنبيهات الجهاز، وتذكيرات المواعيد المجدولة
 * (تطبيق الأندرويد فقط) بوضعين: تلقائي (أول ما يحين الموعد) أو يختار المستخدم اليوم والساعة.
 */
export function NotificationSettingsSection() {
  const [permission, setPermission] = useState(notificationPermission)
  const [prefs, setPrefs] = useState(getReminderPrefs)
  const native = isNativeApp()

  useEffect(() => {
    getNotificationPermission().then(setPermission)
  }, [])

  if (!isNotificationSupported()) return null

  async function enable() {
    haptic('tick')
    const result = await requestNotificationPermission()
    setPermission(result)
    if (result === 'granted') window.dispatchEvent(new Event(REMINDER_PREFS_EVENT))
  }

  function update(next: ReminderPrefs) {
    setPrefs(next)
    setReminderPrefs(next)
  }

  const granted = permission === 'granted'

  return (
    <>
      <div className="qb-section-title mb-3 mt-4 px-1">الإشعارات</div>
      <div className="qb-card mb-3.5 flex items-center gap-3 p-4">
        <IconTile>
          <Glyph>
            <rect x="6" y="2.5" width="12" height="19" rx="3" />
            <path d="M10.5 18.5h3" />
          </Glyph>
        </IconTile>
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-medium">تنبيهات الجهاز</div>
          <div className="text-[11.5px] leading-relaxed text-[var(--color-text-3)]">
            {granted
              ? 'مفعّلة: التنبيهات المهمة توصلك كإشعار على الجهاز'
              : permission === 'denied'
                ? `موقوفة من إعدادات ${native ? 'الجوال' : 'المتصفح'}، فعّلها يدويًا من هناك`
                : 'فعّلها عشان توصلك إشعارات حقيقية بالجهاز'}
          </div>
        </div>
        {granted ? (
          <span className="flex-shrink-0" style={{ color: 'var(--color-income)' }}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5 10 17 19 7" />
            </svg>
          </span>
        ) : (
          permission !== 'denied' && (
            <button onClick={enable} className="qb-press flex-shrink-0 rounded-full px-3.5 py-1.75 text-[11.5px] font-semibold" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
              تفعيل
            </button>
          )
        )}
      </div>

      {native && granted && (
        <div className="qb-card mb-3.5 p-4">
          <button
            type="button"
            onClick={() => {
              haptic('tick')
              update({ ...prefs, enabled: !prefs.enabled })
            }}
            className="qb-press flex w-full items-center gap-3 text-right"
          >
            <IconTile>
              <Glyph>
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
                <path d="M10.3 20a1.9 1.9 0 0 0 3.4 0" />
              </Glyph>
            </IconTile>
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-medium">تذكيرات المواعيد</div>
              <div className="text-[11.5px] leading-relaxed text-[var(--color-text-3)]">توصلك حتى لو التطبيق مقفول: اشتراكات، التزامات، عمليات متكررة، ديون</div>
            </div>
            <Switch on={prefs.enabled} />
          </button>
          {prefs.enabled && (
            <>
              <div className="mt-4 text-[11.5px] font-semibold text-[var(--color-text-2)]">وقت التنبيه</div>
              <Segmented options={REMINDER_MODE_OPTIONS} value={prefs.mode} onChange={(mode) => update({ ...prefs, mode })} className="mt-2" />
              {prefs.mode === 'auto' ? (
                <div className="mt-2.5 text-[11px] leading-relaxed text-[var(--color-text-3)]">ينبّهك أول ما يحين الموعد، بدون وقت محدد.</div>
              ) : (
                <>
                  <div className="mt-3.5 text-[11.5px] font-semibold text-[var(--color-text-2)]">اليوم</div>
                  <Chips
                    options={REMINDER_LEAD_OPTIONS}
                    value={prefs.lead}
                    onPick={(lead) => {
                      haptic('tick')
                      update({ ...prefs, lead })
                    }}
                  />
                  <div className="mt-3 text-[11.5px] font-semibold text-[var(--color-text-2)]">الساعة</div>
                  <Chips
                    options={REMINDER_HOUR_OPTIONS}
                    value={prefs.hour}
                    onPick={(hour) => {
                      haptic('tick')
                      update({ ...prefs, hour })
                    }}
                  />
                </>
              )}
            </>
          )}
        </div>
      )}
    </>
  )
}
