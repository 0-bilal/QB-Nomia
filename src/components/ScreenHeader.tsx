import { useContext, type ReactNode } from 'react'
import { FloatingTitle } from './FloatingTitle'
import { ScreenTitleContext } from '../hooks/useScrolledPast'

function ChevronBackIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9,5 16,12 9,19" />
    </svg>
  )
}

interface ScreenHeaderProps {
  title: string
  onBack?: () => void
  /** نص بدل الأيقونة الدائرية (لشاشات الإضافة اللي تتصرف كـ modal — "إلغاء" بدل "رجوع"). */
  cancelLabel?: string
  right?: ReactNode
  className?: string
  /** نص الكبسولة العائمة بعد التمرير (افتراضيًا العنوان) — مثلًا ملخص الفلتر الحالي. */
  capsuleTitle?: string
  /** نقطة لون اختيارية داخل الكبسولة. */
  capsuleDot?: string
  /** جزء ثانٍ في الكبسولة بعد العنوان (مثل الشهر الحالي في قائمة مقسّمة بالأشهر). */
  capsuleMeta?: string
  /** كبسولة سياقية بدل كبسولة العنوان (مثل «مشوار جاري») — ظاهرة دائمًا وقابلة للضغط. */
  capsule?: ReactNode
}

/**
 * رأس صفحة موحّد لكل الشاشات الفرعية بهوية 2026: زر رجوع دائري زجاجي، وعنوان
 * عريض بلا كبسولة بجانبه، وخانة إجراء اختيارية بالطرف المقابل. اسحب من حافة
 * الشاشة اليمنى للرجوع (ScreenScroll) كبديل للزر.
 */
export function ScreenHeader({ title, onBack, cancelLabel, right, className = 'pt-8 pb-5', capsuleTitle, capsuleDot, capsuleMeta, capsule }: ScreenHeaderProps) {
  // داخل ScreenScroll: العنوان الكبير بالمحتوى (يتمرر)، وهنا كبسولة تظهر بعد تمريره — النمط "ج".
  const { managed, scrolled } = useContext(ScreenTitleContext)
  return (
    <div
      data-floating-chrome={managed ? '' : undefined}
      className={`safe-top relative z-10 flex items-center justify-between gap-3 px-5 ${managed ? 'pb-3 pt-3' : className}`}
    >
      {managed && !capsule && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3" style={{ height: 40 }}>
          <FloatingTitle title={capsuleTitle ?? title} dot={capsuleDot} meta={capsuleMeta} visible={scrolled} />
        </div>
      )}
      {managed && capsule && <div className="pointer-events-none absolute inset-x-[64px] bottom-3 z-10 flex h-10 justify-center"><div className="pointer-events-auto max-w-full">{capsule}</div></div>}
      <div className="pointer-events-auto flex min-w-0 items-center gap-3">
        {onBack &&
          (cancelLabel ? (
            <button
              onClick={onBack}
              className="qb-glass-circle qb-press flex h-10 flex-shrink-0 items-center justify-center rounded-full border px-4 text-[13.5px] font-medium text-[var(--color-text-2)]"
            >
              {cancelLabel}
            </button>
          ) : (
            <button
              onClick={onBack}
              aria-label="رجوع"
              className="qb-glass-circle qb-press flex flex-shrink-0 items-center justify-center rounded-full border text-[var(--color-text)]"
              style={{ width: 40, height: 40 }}
            >
              <ChevronBackIcon />
            </button>
          ))}

        {!managed && <h1 className="min-w-0 truncate text-[21px] font-semibold tracking-tight">{title}</h1>}
      </div>

      {managed ? <div className="pointer-events-auto">{right}</div> : right}
    </div>
  )
}
