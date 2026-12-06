import { useState } from 'react'
import { haptic } from '../lib/haptics'
import { REMINDER_HOUR_OPTIONS, REMINDER_LEAD_OPTIONS, getReminderPrefs, setReminderPrefs, type ReminderPrefs } from '../lib/reminders'

function AlarmBellIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
      <path d="M10.3 20a1.9 1.9 0 0 0 3.4 0" />
    </svg>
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

/** تذكيرات المواعيد المجدولة (تطبيق الأندرويد بعد منح إذن الإشعارات) — النموذج: design/apk-notifications-privacy.html. */
export function ReminderSettingsCard() {
  const [prefs, setPrefs] = useState(getReminderPrefs)

  function update(next: ReminderPrefs) {
    haptic('tick')
    setPrefs(next)
    setReminderPrefs(next)
  }

  return (
    <div className="qb-card mb-3 p-3.5">
      <button type="button" onClick={() => update({ ...prefs, enabled: !prefs.enabled })} className="qb-press flex w-full items-center gap-3 text-right">
        <div className="flex flex-shrink-0 items-center justify-center rounded-full" style={{ width: 38, height: 38, background: 'var(--color-accent-soft)', color: 'var(--color-accent)' }}>
          <AlarmBellIcon />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-medium">تذكيرات المواعيد</div>
          <div className="text-[11px] leading-relaxed text-[var(--color-text-3)]">توصلك حتى لو التطبيق مقفول: اشتراكات، التزامات، عمليات متكررة، ديون</div>
        </div>
        <div
          className="flex h-[30px] w-[52px] flex-shrink-0 items-center rounded-full p-[3px] transition-colors duration-300"
          style={{ background: prefs.enabled ? 'var(--color-accent)' : 'rgba(255,255,255,0.14)' }}
        >
          <div
            className="h-6 w-6 rounded-full shadow-[0_2px_6px_rgba(0,0,0,0.35)] transition-transform duration-300"
            style={{ background: prefs.enabled ? '#0A0A0C' : '#fff', transform: prefs.enabled ? 'translateX(-22px)' : 'translateX(0)' }}
          />
        </div>
      </button>
      {prefs.enabled && (
        <>
          <div className="mt-3.5 text-[11.5px] font-semibold text-[var(--color-text-2)]">ذكّرني</div>
          <Chips options={REMINDER_LEAD_OPTIONS} value={prefs.lead} onPick={(lead) => update({ ...prefs, lead })} />
          <div className="mt-3 text-[11.5px] font-semibold text-[var(--color-text-2)]">الساعة</div>
          <Chips options={REMINDER_HOUR_OPTIONS} value={prefs.hour} onPick={(hour) => update({ ...prefs, hour })} />
        </>
      )}
    </div>
  )
}
