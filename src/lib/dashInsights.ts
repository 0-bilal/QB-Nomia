/**
 * نصائح وملاحظات لوحة الكمبيوتر — قواعد محلية فوق منطق التطبيق نفسه (ما فيه ذكاء اصطناعي ولا
 * تطلع البيانات من المتصفح): ملاحظات الشهر (monthNotes)، المسموح يوميًا على السقف، توقّع الأهداف،
 * الميزانيات المتجاوزة، وعمر الزيت. كل نصيحة تقول مصدرها والصفحة اللي تفصّلها.
 */
import type { Account, Category, Transaction } from '../types'
import { monthNotes } from './reportInsights'
import { projectGoalCompletion } from './goalProjection'
import { computeOilChangeStatus } from './vehicleMaintenance'
import { budgetState } from './categoryStats'
import { localIso } from './homeFeed'
import { MONTHS_AR } from './txFilters'

export type TipTone = 'expense' | 'income' | 'subscription' | 'vehicle' | 'neutral'
export type TipIcon = 'alert' | 'bulb' | 'up' | 'down' | 'target' | 'car' | 'check'
export type DashPage = 'overview' | 'transactions' | 'accounts' | 'categories' | 'debts' | 'reports' | 'trail' | 'periodic' | 'goals' | 'vehicle' | 'business' | 'settings'

export interface DashTip {
  id: string
  tone: TipTone
  icon: TipIcon
  title: string
  detail: string
  source: string
  page: DashPage
  /** الأعلى أولًا. */
  weight: number
}

export interface InsightInput {
  today: Date
  accounts: Account[]
  transactions: Transaction[]
  categories: Category[]
  monthlyBudgetLimit: number | null
  /** مصروف الشهر من الحسابات اليومية (monthLedgerNow().spent) — السقف عليه. */
  spentDaily: number
  /** مصروف الشهر من المدخرات. */
  fromSavings: number
  vehicleOdometerKm: number | null
  vehicleOilBaselineKm: number | null
  vehicleOilIntervalKm: number
}

const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

function monthYear(iso: string): string {
  return `${MONTHS_AR[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
}

/** يخفي المبالغ (3 خانات فأكثر) بوضع الإخفاء — النسب والأيام تبقى. */
export function maskAmounts(text: string): string {
  return text.replace(/\d[\d,]{2,}(\.\d+)?(?!\s*%)/g, '•••')
}

export function buildTips(input: InsightInput): DashTip[] {
  const { today } = input
  const tips: DashTip[] = []
  const monthValue = localIso(today).slice(0, 7)
  const days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  const daysLeft = days - today.getDate() + 1

  for (const n of monthNotes({ monthValue, transactions: input.transactions, categories: input.categories, monthlyBudgetLimit: input.monthlyBudgetLimit, today, fromSavings: input.fromSavings })) {
    const map = {
      up: { tone: 'expense', icon: 'up', weight: 70 },
      down: { tone: 'income', icon: 'down', weight: 40 },
      warn: { tone: 'expense', icon: 'alert', weight: 95 },
      ok: { tone: 'income', icon: 'check', weight: 30 },
    } as const
    const m = map[n.kind]
    tips.push({ id: `note-${n.id}`, tone: m.tone, icon: m.icon, title: n.title, detail: `${n.detail}.`, source: 'ملاحظات الشهر · التقارير', page: n.id === 'proj' ? 'categories' : 'reports', weight: m.weight })
  }

  const cap = input.monthlyBudgetLimit
  if (cap && cap > 0) {
    const left = cap - input.spentDaily
    if (left > 0) {
      tips.push({
        id: 'daily',
        tone: 'subscription',
        icon: 'bulb',
        title: `تقدر تصرف ${fmt(Math.floor(left / daysLeft))} ر.س يوميًا`,
        detail: `لتبقى ضمن سقفك الشهري حتى نهاية الشهر (${daysLeft} ${daysLeft <= 10 ? 'أيام' : 'يوم'}).`,
        source: 'المسموح يوميًا · الفئات',
        page: 'categories',
        weight: 60,
      })
    } else {
      tips.push({
        id: 'daily',
        tone: 'expense',
        icon: 'alert',
        title: left === 0 ? 'وصلت لسقفك الشهري' : `تجاوزت سقفك الشهري بـ ${fmt(-left)} ر.س`,
        detail: `سقفك ${fmt(cap)} ر.س، وصرفت ${fmt(input.spentDaily)} ر.س من حساباتك اليومية.`,
        source: 'السقف الشهري · الفئات',
        page: 'categories',
        weight: 98,
      })
    }
  }

  const spentByCat = new Map<string, number>()
  for (const t of input.transactions) {
    if (t.type !== 'expense' || !t.date.startsWith(monthValue) || !t.categoryId) continue
    spentByCat.set(t.categoryId, (spentByCat.get(t.categoryId) ?? 0) + t.amount)
  }
  const overs = input.categories
    .map((c) => ({ c, spent: spentByCat.get(c.id) ?? 0 }))
    .filter(({ c, spent }) => budgetState(spent, c.budgetLimit) === 'over')
    .sort((a, b) => b.spent - b.c.budgetLimit! - (a.spent - a.c.budgetLimit!))
  if (overs[0]) {
    const { c, spent } = overs[0]
    tips.push({
      id: `over-${c.id}`,
      tone: 'expense',
      icon: 'alert',
      title: `تجاوزت ميزانية «${c.name}» بـ ${fmt(spent - c.budgetLimit!)} ر.س`,
      detail: overs.length > 1 ? `ومعها ${overs.length - 1} ${overs.length - 1 === 1 ? 'فئة ثانية' : 'فئات ثانية'} فوق ميزانيتها.` : `صرفت ${fmt(spent)} من ${fmt(c.budgetLimit!)} ر.س.`,
      source: 'ميزانيات الفئات',
      page: 'categories',
      weight: 80,
    })
  }

  const todayIso = localIso(today)
  for (const a of input.accounts) {
    if (!a.goalAmount || a.goalAmount <= 0) continue
    const remaining = a.goalAmount - a.balance
    if (remaining <= 0) continue
    const label = a.goalLabel || a.name
    const proj = projectGoalCompletion(a.id, remaining, input.transactions, todayIso)
    if (!proj.projectedDate) {
      tips.push({
        id: `goal-${a.id}`,
        tone: 'subscription',
        icon: 'target',
        title: `هدف «${label}»: معدّلك الحالي ما يوصلك`,
        detail: `ما أضفت له شيء صافي آخر 3 أشهر. باقي ${fmt(remaining)} ر.س.`,
        source: 'توقّع الأهداف',
        page: 'goals',
        weight: 50,
      })
      continue
    }
    const late = Boolean(a.goalTargetDate && proj.projectedDate > a.goalTargetDate)
    tips.push({
      id: `goal-${a.id}`,
      tone: late ? 'subscription' : 'income',
      icon: 'target',
      title: `هدف «${label}»: بمعدّلك تصل بحلول ${monthYear(proj.projectedDate)}`,
      detail: late ? `بعد الموعد المحدد (${monthYear(a.goalTargetDate!)}). ارفع معدّل الإيداع.` : `معدّلك ${fmt(proj.avgMonthlyContribution)} ر.س شهريًا.`,
      source: 'توقّع الأهداف',
      page: 'goals',
      weight: late ? 55 : 20,
    })
  }

  if (input.vehicleOdometerKm !== null && input.vehicleOilBaselineKm !== null) {
    const oil = computeOilChangeStatus(input.vehicleOdometerKm, input.vehicleOilBaselineKm, input.vehicleOilIntervalKm)
    if (oil.overdue || oil.dueSoon) {
      tips.push({
        id: 'oil',
        tone: oil.overdue ? 'expense' : 'vehicle',
        icon: 'car',
        title: oil.overdue ? `تأخر تغيير الزيت ${fmt(-oil.remainingKm)} كم` : `يتبقى ${fmt(oil.remainingKm)} كم فقط على تغيير الزيت`,
        detail: `التغيير القادم عند ${fmt(input.vehicleOilBaselineKm + input.vehicleOilIntervalKm)} كم.`,
        source: 'تنبيه السيارة',
        page: 'vehicle',
        weight: oil.overdue ? 90 : 45,
      })
    }
  }

  return tips.sort((a, b) => b.weight - a.weight)
}
