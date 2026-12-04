import type { ReactElement } from 'react'
import { TreeIcon } from './MonthTreeVisuals'

/** شاشات «المزيد» بأقسامها وأيقوناتها — مصدر واحد لشبكة المزيد وبحثها، ولاختيار زر الوصول السريع بالرئيسية. */

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="7" />
      <line x1="21" y1="21" x2="16.5" y2="16.5" />
    </svg>
  )
}
function BusinessIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 9l-4 3 4 3M16 9l4 3-4 3M13.5 6l-3 12" />
    </svg>
  )
}

function TagIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3h6a2 2 0 0 1 2 2v6L11 20l-8-8Z" />
      <circle cx="15.5" cy="8.5" r="1.3" fill="currentColor" stroke="none" />
    </svg>
  )
}
function IncomeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="19" x2="12" y2="5" />
      <polyline points="6,11 12,5 18,11" />
    </svg>
  )
}
function SubscriptionIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="8,6 18,12 8,18" />
    </svg>
  )
}
function CommitmentIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="3" width="16" height="18" rx="2.5" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </svg>
  )
}
function RecurringIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 11A8 8 0 0 0 6.3 6.3L4 8.6" />
      <path d="M4 4v4.6h4.6" />
      <path d="M4 13a8 8 0 0 0 13.7 4.7L20 15.4" />
      <path d="M20 20v-4.6h-4.6" />
    </svg>
  )
}
function GoalIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  )
}
function ChartIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 20V10M12 20V4M20 20v-7" />
    </svg>
  )
}
function CompareIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 3v14M8 17l-3.5-3.5M8 17l3.5-3.5" />
      <path d="M16 21V7M16 7l-3.5 3.5M16 7l3.5 3.5" />
    </svg>
  )
}
function ExportIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 15V4M12 4 8 8M12 4l4 4" />
      <path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />
    </svg>
  )
}
function CloudSyncIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.5 19a4.5 4.5 0 0 0 0-9 6 6 0 0 0-11.4-1.8A4 4 0 0 0 6.5 16" />
      <path d="M12 12v6M9.5 15.5 12 18l2.5-2.5" />
    </svg>
  )
}
function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <line x1="12" y1="11" x2="12" y2="16.5" />
      <circle cx="12" cy="7.7" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  )
}
function CalculatorIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="3" width="16" height="18" rx="2.5" />
      <path d="M7.5 7.5h9" />
      <circle cx="8" cy="12.3" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12.3" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="16" cy="12.3" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="8" cy="16.3" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="12" cy="16.3" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="16" cy="16.3" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  )
}
function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3 19 6v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3Z" />
      <path d="M9.3 12 11 13.7 15 9.5" />
    </svg>
  )
}
function CarIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 13.5 5 8a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 8l2 5.5" />
      <path d="M2.5 13.5h19v4a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1v-1h-11v1a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1v-4Z" />
      <circle cx="7" cy="15.5" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="17" cy="15.5" r="1.3" fill="currentColor" stroke="none" />
    </svg>
  )
}
function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </svg>
  )
}

export interface MoreItem {
  /** اسم قصير يظهر تحت الأيقونة بالشبكة. */
  label: string
  /** الاسم الكامل — يُستخدم بالبحث ونتائجه. */
  full: string
  desc: string
  to: string
  icon: ReactElement
}

export const SECTIONS: { title: string; items: MoreItem[] }[] = [
  {
    title: 'المالية',
    items: [
      { label: 'الحركات', full: 'كل الحركات', desc: 'بحث وتعديل بكل حركاتك', to: '/transactions', icon: <SearchIcon /> },
      { label: 'الفئات', full: 'فئات المصاريف', desc: 'الفئات والميزانيات', to: '/categories', icon: <TagIcon /> },
      { label: 'الدخل', full: 'مصادر الدخل', desc: 'مصادر دخلك المتعددة', to: '/income-sources', icon: <IncomeIcon /> },
      { label: 'الأهداف', full: 'أهداف الادخار', desc: 'تتبّع الأهداف والزكاة', to: '/goals', icon: <GoalIcon /> },
    ],
  },
  {
    // النشاط: الشغل الخاص (برمجيات QB) — قسم بزر واحد فيظهر صفًّا بعرض الشاشة مثل «شجرة العلاقات».
    title: 'النشاط',
    items: [{ label: 'برمجيات QB', full: 'برمجيات QB', desc: 'العملاء والاشتراكات والتحصيل', to: '/business', icon: <BusinessIcon /> }],
  },
  {
    // شجرة العلاقات: شاشات تربط الفلوس بما حدث لها — المساحة محجوزة لشاشات قادمة.
    title: 'شجرة العلاقات',
    items: [{ label: 'شجرة المصاريف', full: 'شجرة المصاريف', desc: 'كل شهر: اللي دخل ووين راح', to: '/trail', icon: <TreeIcon /> }],
  },
  {
    title: 'الدوري',
    items: [
      { label: 'اشتراكات', full: 'الاشتراكات', desc: 'يوتيوب، Google Play، وغيرها', to: '/subscriptions', icon: <SubscriptionIcon /> },
      { label: 'التزامات', full: 'الالتزامات', desc: 'هوية، عقود، رخص', to: '/commitments', icon: <CommitmentIcon /> },
      { label: 'متكررة', full: 'الحركات المتكررة', desc: 'راتب أو حركة تحتاج تأكيد', to: '/recurring', icon: <RecurringIcon /> },
      { label: 'السيارة', full: 'صيانة السيارة', desc: 'العداد، الزيت، والوقود', to: '/vehicle', icon: <CarIcon /> },
    ],
  },
  {
    title: 'التقارير',
    items: [
      { label: 'تقارير', full: 'التقارير', desc: 'الصحة المالية والاتجاهات', to: '/reports', icon: <ChartIcon /> },
      { label: 'مقارنة', full: 'المقارنة الشخصية', desc: 'شهري، ربع سنوي، سنوي', to: '/comparisons', icon: <CompareIcon /> },
      { label: 'تصدير', full: 'تصدير التقرير', desc: 'PDF أو Excel', to: '/export-report', icon: <ExportIcon /> },
      { label: 'حاسبة', full: 'الآلة الحاسبة', desc: 'حساب أو تقسيم فاتورة', to: '/calculator', icon: <CalculatorIcon /> },
    ],
  },
  {
    title: 'النظام',
    items: [
      { label: 'الإعدادات', full: 'الإعدادات', desc: 'زر الرئيسية وشكل شاشة القفل', to: '/settings', icon: <GearIcon /> },
      { label: 'الأمان', full: 'الأمان والخصوصية', desc: 'الرقم السري والبصمة', to: '/security', icon: <ShieldIcon /> },
      { label: 'مزامنة', full: 'المزامنة والنسخ الاحتياطي', desc: 'نسخة احتياطية مشفّرة', to: '/sync-settings', icon: <CloudSyncIcon /> },
      { label: 'حول', full: 'حول التطبيق', desc: 'الإصدار والمطوّر', to: '/about', icon: <InfoIcon /> },
    ],
  },
]


export const ALL_ITEMS: MoreItem[] = SECTIONS.flatMap((s) => s.items)
