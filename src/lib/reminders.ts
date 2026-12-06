/**
 * تذكيرات المواعيد المجدولة على الجهاز (تطبيق الأندرويد فقط) — تُجدول مسبقًا
 * عبر إشعارات أندرويد المحلية، فتوصل حتى لو التطبيق مقفول. الموقع ما يقدر
 * عليها (بلا خادم Push)، فهو يكتفي بإشعار التنبيهات الحرجة وقت الفتح.
 */
import type { BusinessClient, Commitment, RecurringTransaction, StoreDebt, StoreDebtPayment, Subscription, Transaction } from '../types'
import { clientSchedule } from './business'
import { formatMoney } from './format'

export type ReminderLead = 0 | 1 | 3
export type ReminderHour = 7 | 9 | 12 | 16 | 20 | 22
/** auto: ينبّه أول ما يحين الموعد (بداية يوم الاستحقاق). custom: المستخدم يختار اليوم والساعة. */
export type ReminderMode = 'auto' | 'custom'

export interface ReminderPrefs {
  enabled: boolean
  mode: ReminderMode
  lead: ReminderLead
  hour: ReminderHour
}

export const REMINDER_MODE_OPTIONS: [ReminderMode, string][] = [
  ['auto', 'تلقائي'],
  ['custom', 'أختار بنفسي'],
]

export const REMINDER_LEAD_OPTIONS: [ReminderLead, string][] = [
  [0, 'يوم الموعد فقط'],
  [1, 'قبله بيوم'],
  [3, 'قبله بـ 3 أيام'],
]

export const REMINDER_HOUR_OPTIONS: [ReminderHour, string][] = [
  [7, '7:00 ص'],
  [9, '9:00 ص'],
  [12, '12:00 م'],
  [16, '4:00 م'],
  [20, '8:00 م'],
  [22, '10:00 م'],
]

const PREFS_KEY = 'qbnomia.reminders.prefs'
export const REMINDER_PREFS_EVENT = 'qb-reminder-prefs'
const DEFAULT_PREFS: ReminderPrefs = { enabled: true, mode: 'auto', lead: 1, hour: 9 }

export function getReminderPrefs(): ReminderPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') as Partial<ReminderPrefs> | null
    if (!raw) return DEFAULT_PREFS
    return {
      enabled: raw.enabled !== false,
      mode: raw.mode === 'custom' ? 'custom' : 'auto',
      lead: REMINDER_LEAD_OPTIONS.some(([v]) => v === raw.lead) ? (raw.lead as ReminderLead) : DEFAULT_PREFS.lead,
      hour: REMINDER_HOUR_OPTIONS.some(([v]) => v === raw.hour) ? (raw.hour as ReminderHour) : DEFAULT_PREFS.hour,
    }
  } catch {
    return DEFAULT_PREFS
  }
}

export function setReminderPrefs(prefs: ReminderPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // تفضيل عرض فقط — تجاهل فشل التخزين.
  }
  window.dispatchEvent(new Event(REMINDER_PREFS_EVENT))
}

/** موعد قادم واحد قابل للتذكير. */
export interface DueItem {
  key: string
  name: string
  verb: string
  label: string
  amount?: number
  dueDate: string
  to: string
}

export interface ReminderSources {
  subscriptions: Subscription[]
  commitments: Commitment[]
  recurringTransactions: RecurringTransaction[]
  businessClients: BusinessClient[]
  storeDebts: StoreDebt[]
  storeDebtPayments: StoreDebtPayment[]
  transactions: Transaction[]
}

export function collectDueItems(src: ReminderSources): DueItem[] {
  const items: DueItem[] = []
  for (const s of src.subscriptions) {
    if (s.status !== 'active') continue
    items.push({ key: `sub-${s.id}-${s.nextRenewalDate}`, name: s.name, verb: 'يتجدد', label: 'تجديد الاشتراك', amount: s.cost, dueDate: s.nextRenewalDate, to: '/subscriptions' })
  }
  for (const c of src.commitments) {
    if (c.status !== 'active') continue
    items.push({ key: `com-${c.id}-${c.nextDueDate}`, name: c.name, verb: 'يستحق', label: 'التزام', amount: c.cost, dueDate: c.nextDueDate, to: '/commitments' })
  }
  for (const r of src.recurringTransactions) {
    if (r.status !== 'active') continue
    items.push({ key: `rec-${r.id}-${r.nextDueDate}`, name: r.name, verb: 'تستحق', label: 'عملية متكررة تحتاج تأكيد', amount: r.amount, dueDate: r.nextDueDate, to: `/recurring/${r.id}/confirm` })
  }
  for (const bc of src.businessClients) {
    if (bc.status !== 'active') continue
    const due = clientSchedule(bc, src.transactions).nextDueDate
    items.push({ key: `biz-${bc.id}-${due}`, name: bc.name, verb: 'يتجدد', label: `تجديد ${bc.service}`, amount: bc.amount, dueDate: due, to: `/business/${bc.id}` })
  }
  for (const d of src.storeDebts) {
    if (!d.dueDate) continue
    const paid = src.storeDebtPayments.filter((p) => p.debtId === d.id).reduce((s, p) => s + p.amount, 0)
    const remaining = d.amount - paid
    if (remaining <= 0) continue
    items.push({ key: `store-debt-${d.id}-${d.dueDate}`, name: d.storeName, verb: 'يستحق سداد دَينه', label: 'دَين متبقٍ', amount: remaining, dueDate: d.dueDate, to: '/loans?tab=stores' })
  }
  return items
}

export interface PlannedReminder {
  id: number
  at: Date
  title: string
  body: string
  to: string
}

/** معرّف رقمي ثابت (32-bit موجب) من نص — إشعارات أندرويد تحتاج id رقمي. */
export function notificationId(key: string): number {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 1) || 1
}

function whenWord(daysBefore: number): string {
  if (daysBefore === 0) return 'اليوم'
  if (daysBefore === 1) return 'بكرة'
  return `بعد ${daysBefore} أيام`
}

const HORIZON_DAYS = 60
const MAX_REMINDERS = 60

/**
 * يحوّل المواعيد القادمة لقائمة إشعارات مجدولة. التلقائي: إشعار واحد أول ما يحين
 * الموعد (12:00 ص بيوم الاستحقاق). المخصّص: تذكير قبل الموعد (حسب الاختيار) وتذكير
 * يوم الموعد نفسه، بالساعة المختارة. يتجاهل الأوقات اللي فاتت، والمواعيد الأبعد من
 * 60 يوم (تُجدول لاحقًا مع أي فتح للتطبيق).
 */
export function buildReminderPlan(items: DueItem[], prefs: ReminderPrefs, now: Date = new Date()): PlannedReminder[] {
  if (!prefs.enabled) return []
  const horizon = now.getTime() + HORIZON_DAYS * 864e5
  const auto = prefs.mode === 'auto'
  const stages = auto || prefs.lead === 0 ? [0] : [prefs.lead, 0]
  const hour = auto ? 0 : prefs.hour
  const plan: PlannedReminder[] = []
  for (const item of items) {
    const [y, m, d] = item.dueDate.split('-').map(Number)
    if (!y || !m || !d) continue
    for (const before of stages) {
      const at = new Date(y, m - 1, d - before, hour, 0, 0, 0)
      const t = at.getTime()
      if (t <= now.getTime() || t > horizon) continue
      const amount = item.amount ? ` · ${formatMoney(item.amount)}` : ''
      plan.push({
        id: notificationId(`rem:${item.key}:${before}`),
        at,
        title: `${item.name} ${item.verb} ${whenWord(before)}`,
        body: `${item.label}${amount}`,
        to: item.to,
      })
    }
  }
  return plan.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX_REMINDERS)
}
