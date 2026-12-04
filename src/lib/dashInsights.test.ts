import { describe, expect, it } from 'vitest'
import { buildTips, maskAmounts, type InsightInput } from './dashInsights'
import type { Account, Category, Transaction } from '../types'

const cats: Category[] = [
  { id: 'food', name: 'مطاعم', kind: 'expense', budgetLimit: 1500 },
  { id: 'shop', name: 'تسوق', kind: 'expense', budgetLimit: 2500 },
]
const tx = (id: string, date: string, amount: number, categoryId = 'food', type: Transaction['type'] = 'expense', accountId = 'bank'): Transaction => ({ id, type, amount, date, accountId, categoryId })

function base(over: Partial<InsightInput> = {}): InsightInput {
  return {
    today: new Date(2026, 10, 26),
    accounts: [{ id: 'bank', name: 'الراتب', type: 'bank', balance: 5000 }],
    transactions: [],
    categories: cats,
    monthlyBudgetLimit: null,
    spentDaily: 0,
    fromSavings: 0,
    vehicleOdometerKm: null,
    vehicleOilBaselineKm: null,
    vehicleOilIntervalKm: 5000,
    ...over,
  }
}

describe('buildTips', () => {
  it('بدون بيانات ما فيه نصائح', () => {
    expect(buildTips(base())).toEqual([])
  })

  it('المسموح يوميًا على السقف', () => {
    const tips = buildTips(base({ monthlyBudgetLimit: 10500, spentDaily: 9900 }))
    const daily = tips.find((t) => t.id === 'daily')!
    // 600 متبقي ÷ 5 أيام (26 → 30 شامل اليوم)
    expect(daily.title).toBe('تقدر تصرف 120 ر.س يوميًا')
    expect(daily.page).toBe('categories')
  })

  it('تجاوز السقف يتصدّر', () => {
    const tips = buildTips(base({ monthlyBudgetLimit: 1000, spentDaily: 1300 }))
    expect(tips[0].id).toBe('daily')
    expect(tips[0].title).toBe('تجاوزت سقفك الشهري بـ 300 ر.س')
  })

  it('الفئة المتجاوزة لميزانيتها', () => {
    const tips = buildTips(base({ transactions: [tx('a', '2026-11-10', 1840)] }))
    expect(tips.find((t) => t.id === 'over-food')?.title).toBe('تجاوزت ميزانية «مطاعم» بـ 340 ر.س')
  })

  it('ملاحظة الزيادة عن الشهر الماضي من monthNotes', () => {
    const tips = buildTips(base({ transactions: [tx('a', '2026-10-05', 1000), tx('b', '2026-11-05', 1380)] }))
    expect(tips.some((t) => t.id === 'note-up' && t.title.includes('38%'))).toBe(true)
  })

  it('هدف متأخر عن موعده', () => {
    const acc: Account = { id: 'umrah', name: 'ادخار العمرة', type: 'savings', balance: 9000, goalAmount: 15000, goalLabel: 'رحلة عمرة', goalTargetDate: '2027-01-01' }
    const transfers = ['2026-09-10', '2026-10-10', '2026-11-10'].map((d, i): Transaction => ({ id: `t${i}`, type: 'transfer', amount: 500, date: d, accountId: 'bank', transferToAccountId: 'umrah' }))
    const tip = buildTips(base({ accounts: [acc], transactions: transfers })).find((t) => t.id === 'goal-umrah')!
    expect(tip.title).toContain('بمعدّلك تصل بحلول')
    expect(tip.detail).toContain('بعد الموعد المحدد')
  })

  it('هدف بدون إيداع', () => {
    const acc: Account = { id: 'g', name: 'سفر', type: 'savings', balance: 100, goalAmount: 1000 }
    expect(buildTips(base({ accounts: [acc] }))[0].title).toBe('هدف «سفر»: معدّلك الحالي ما يوصلك')
  })

  it('الزيت قارب أو تأخر', () => {
    expect(buildTips(base({ vehicleOdometerKm: 84080, vehicleOilBaselineKm: 79500 })).find((t) => t.id === 'oil')?.title).toBe('يتبقى 420 كم فقط على تغيير الزيت')
    expect(buildTips(base({ vehicleOdometerKm: 85000, vehicleOilBaselineKm: 79500 })).find((t) => t.id === 'oil')?.title).toBe('تأخر تغيير الزيت 500 كم')
    expect(buildTips(base({ vehicleOdometerKm: 80000, vehicleOilBaselineKm: 79500 })).find((t) => t.id === 'oil')).toBeUndefined()
  })
})

describe('maskAmounts', () => {
  it('يخفي المبالغ ويترك النسب والأيام', () => {
    expect(maskAmounts('صرفت 1,840 مقابل 1,333 ر.س')).toBe('صرفت ••• مقابل ••• ر.س')
    expect(maskAmounts('أكثر 38% وباقي 4 أيام')).toBe('أكثر 38% وباقي 4 أيام')
    expect(maskAmounts('120%')).toBe('120%')
  })
})
