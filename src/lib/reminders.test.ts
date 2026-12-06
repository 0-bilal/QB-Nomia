import { beforeEach, describe, expect, it } from 'vitest'
import { buildReminderPlan, collectDueItems, getReminderPrefs, notificationId, setReminderPrefs, type DueItem } from './reminders'
import type { StoreDebt, Subscription } from '../types'

const item = (over: Partial<DueItem> = {}): DueItem => ({
  key: 'sub-1-2026-12-10',
  name: 'Netflix',
  verb: 'يتجدد',
  label: 'تجديد الاشتراك',
  amount: 45,
  dueDate: '2026-12-10',
  to: '/subscriptions',
  ...over,
})

describe('reminders', () => {
  beforeEach(() => localStorage.clear())

  it('التفضيلات الافتراضية والحفظ مع رفض القيم غير المعروفة', () => {
    expect(getReminderPrefs()).toEqual({ enabled: true, lead: 1, hour: 9 })
    setReminderPrefs({ enabled: false, lead: 3, hour: 20 })
    expect(getReminderPrefs()).toEqual({ enabled: false, lead: 3, hour: 20 })
    localStorage.setItem('qbnomia.reminders.prefs', JSON.stringify({ lead: 7, hour: 5 }))
    expect(getReminderPrefs()).toEqual({ enabled: true, lead: 1, hour: 9 })
  })

  it('تذكير قبل الموعد وتذكير يوم الموعد بالساعة المختارة', () => {
    const now = new Date(2026, 11, 6, 10, 0)
    const plan = buildReminderPlan([item()], { enabled: true, lead: 1, hour: 9 }, now)
    expect(plan.map((p) => [p.at.getDate(), p.at.getHours(), p.title])).toEqual([
      [9, 9, 'Netflix يتجدد بكرة'],
      [10, 9, 'Netflix يتجدد اليوم'],
    ])
    expect(plan[0].body).toBe('تجديد الاشتراك · 45 ر.س')
    expect(plan[0].to).toBe('/subscriptions')
  })

  it('يتجاهل الأوقات اللي فاتت والمواعيد البعيدة والإيقاف', () => {
    const now = new Date(2026, 11, 9, 10, 0)
    expect(buildReminderPlan([item()], { enabled: true, lead: 3, hour: 9 }, now).map((p) => p.title)).toEqual(['Netflix يتجدد اليوم'])
    expect(buildReminderPlan([item({ dueDate: '2027-06-01' })], { enabled: true, lead: 0, hour: 9 }, now)).toEqual([])
    expect(buildReminderPlan([item()], { enabled: false, lead: 1, hour: 9 }, new Date(2026, 11, 1))).toEqual([])
  })

  it('معرّفات ثابتة وموجبة ومختلفة لكل مرحلة', () => {
    const plan = buildReminderPlan([item()], { enabled: true, lead: 3, hour: 8 }, new Date(2026, 11, 1))
    expect(plan).toHaveLength(2)
    expect(plan[0].id).not.toBe(plan[1].id)
    expect(notificationId('x')).toBe(notificationId('x'))
    expect(notificationId('x')).toBeGreaterThan(0)
    expect(notificationId('x')).toBeLessThanOrEqual(0x7fffffff)
  })

  it('يجمع المواعيد النشطة فقط والديون المتبقية', () => {
    const subs = [
      { id: 'a', name: 'A', cost: 10, billingCycle: 'monthly', nextRenewalDate: '2026-12-10', accountId: 'x', status: 'active' },
      { id: 'b', name: 'B', cost: 10, billingCycle: 'monthly', nextRenewalDate: '2026-12-10', accountId: 'x', status: 'paused' },
    ] as Subscription[]
    const debts = [
      { id: 'd1', storeName: 'بقالة', amount: 100, dueDate: '2026-12-20' },
      { id: 'd2', storeName: 'مكتبة', amount: 50, dueDate: '2026-12-20' },
    ] as StoreDebt[]
    const items = collectDueItems({
      subscriptions: subs,
      commitments: [],
      recurringTransactions: [],
      businessClients: [],
      storeDebts: debts,
      storeDebtPayments: [{ id: 'p', debtId: 'd2', amount: 50 }] as never,
      transactions: [],
    })
    expect(items.map((i) => i.name)).toEqual(['A', 'بقالة'])
    expect(items[1].amount).toBe(100)
  })
})
