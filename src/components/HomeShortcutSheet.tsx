import { useState } from 'react'
import { SheetHandle } from './SheetHandle'
import { SECTIONS } from './moreItems'
import { haptic } from '../lib/haptics'

/** ورقة اختيار شاشة زر الوصول السريع: نفس شاشات «المزيد» بأقسامها وأيقوناتها، ثم «اعتماد» أو «إيقاف الزر». */
export function HomeShortcutSheet({ current, onSave, onClose }: { current: string | null; onSave: (route: string | null) => void; onClose: () => void }) {
  const [pending, setPending] = useState<string | null>(current)

  return (
    <div dir="rtl" className="fixed inset-0 z-[60] flex items-end justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[6px]" style={{ animation: 'fade-in 180ms ease-out both' }} onClick={onClose} aria-hidden="true" />
      <div
        className="relative flex max-h-[88vh] w-full max-w-[480px] flex-col rounded-t-[32px] border-x border-t border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] shadow-[0_-24px_60px_-20px_rgba(0,0,0,0.85)]"
        style={{ animation: 'sheet-in 420ms var(--ease-out-expo) both' }}
      >
        <SheetHandle onDismiss={onClose} />
        <div className="flex-shrink-0 px-5 pb-3 pt-1">
          <div className="text-[17px] font-semibold">زر الوصول السريع</div>
          <div className="mt-0.5 text-[11.5px] text-[var(--color-text-3)]">اختر الشاشة اللي يفتحها الزر من الرئيسية</div>
        </div>

        <div data-own-gesture className="flex-1 overflow-y-auto px-5 pb-2">
          {SECTIONS.map((section) => (
            <div key={section.title}>
              <div className="mb-2.5 mt-2.5 px-0.5 text-[12px] font-semibold text-[var(--color-text-3)]">{section.title}</div>
              <div className="grid grid-cols-4 gap-x-2 gap-y-3.5">
                {section.items.map((item) => {
                  const on = pending === item.to
                  return (
                    <button
                      key={item.to}
                      onClick={() => {
                        haptic('tick')
                        setPending(item.to)
                      }}
                      aria-pressed={on}
                      className="qb-press flex flex-col items-center gap-[7px] text-center"
                    >
                      <span
                        className="flex items-center justify-center rounded-[19px] border"
                        style={{
                          width: 56,
                          height: 56,
                          background: on ? 'var(--color-accent)' : 'linear-gradient(160deg, var(--color-surface-high), var(--color-surface))',
                          borderColor: on ? 'transparent' : 'var(--color-border)',
                          color: on ? 'var(--color-on-accent)' : 'var(--color-text)',
                          boxShadow: on ? '0 12px 26px -12px rgba(255,255,255,0.4)' : 'inset 0 1px 0 rgba(255,255,255,0.06)',
                          transform: on ? 'scale(1.04)' : 'none',
                          transition: 'background 250ms ease, color 250ms ease, transform 420ms var(--ease-spring)',
                        }}
                      >
                        {item.icon}
                      </span>
                      <span className="line-clamp-2 min-h-[28px] text-[11px] leading-tight" style={{ color: on ? 'var(--color-text)' : 'var(--color-text-2)', fontWeight: on ? 600 : 500 }}>
                        {item.label}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="safe-bottom flex flex-shrink-0 flex-col gap-2 border-t border-[var(--color-border)] px-5 pb-4 pt-3">
          <button
            disabled={!pending}
            onClick={() => {
              haptic('success')
              onSave(pending)
            }}
            className="qb-press h-[50px] rounded-[17px] text-[14.5px] font-semibold disabled:opacity-40"
            style={{ background: 'linear-gradient(150deg, var(--color-accent-a), var(--color-accent-b))', color: 'var(--color-on-accent)' }}
          >
            اعتماد
          </button>
          {current && (
            <button
              onClick={() => {
                haptic('tick')
                onSave(null)
              }}
              className="qb-press h-10 text-[13px] font-semibold text-[var(--color-expense)]"
            >
              إيقاف الزر
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
