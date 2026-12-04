import { useMemo } from 'react'
import { useData } from '../state/DataContext'
import { localIso, upcomingItems, type UpcomingItem } from '../lib/homeFeed'
import { savingsAccountIds, savingsSpentInMonth } from '../lib/monthLedger'
import { buildTips } from '../lib/dashInsights'
import { clientViews } from '../lib/business'

/** قيم مشتركة بين صفحات اللوحة — تُحسب مرة لكل نسخة بيانات. */
export function useDash() {
  const d = useData()
  const { accounts, transactions, categories, monthlyBudgetLimit, recentActivity, monthLedgerNow, subscriptions, commitments, recurringTransactions, businessClients } = d
  return useMemo(() => {
    const now = new Date()
    const todayIso = localIso(now)
    const month = todayIso.slice(0, 7)
    const savingsIds = savingsAccountIds(accounts)
    const ledger = monthLedgerNow()
    const activity = recentActivity(1_000_000)
    const fromSavings = savingsSpentInMonth(transactions, savingsIds, month)
    const tips = buildTips({
      today: now,
      accounts,
      transactions,
      categories,
      monthlyBudgetLimit,
      spentDaily: ledger.spent,
      fromSavings,
      vehicleOdometerKm: d.vehicleOdometerKm,
      vehicleOilBaselineKm: d.vehicleOilBaselineKm,
      vehicleOilIntervalKm: d.vehicleOilIntervalKm,
    })
    const views = clientViews(businessClients, transactions, todayIso)
    const upcoming = (days: number): UpcomingItem[] => {
      const renewals: UpcomingItem[] = views
        .filter((v) => v.client.status === 'active' && v.status.days <= days)
        .map((v) => ({ id: `b-${v.client.id}`, kind: 'renewal', name: `تجديد ${v.client.name}`, date: v.schedule.nextDueDate, amount: v.schedule.remaining, daysLeft: v.status.days, refId: v.client.id }))
      return [...upcomingItems(subscriptions, commitments, recurringTransactions, todayIso, days), ...renewals].sort((a, b) => a.daysLeft - b.daysLeft)
    }
    const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
    return { now, todayIso, month, savingsIds, ledger, activity, fromSavings, tips, views, upcoming, day: now.getDate(), days, daysLeft: days - now.getDate() + 1 }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d])
}

export type Dash = ReturnType<typeof useDash>
