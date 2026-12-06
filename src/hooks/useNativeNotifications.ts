import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../state/DataContext'
import { isNativeApp, onNotificationRoute, syncNativeReminders, takePendingNotificationRoute } from '../lib/nativeNotifications'
import { REMINDER_PREFS_EVENT, buildReminderPlan, collectDueItems, getReminderPrefs } from '../lib/reminders'

/**
 * تطبيق الأندرويد فقط: يعيد جدولة تذكيرات المواعيد مع كل تغيير بالبيانات أو
 * التفضيلات، ويفتح الشاشة المطلوبة لما يُضغط إشعار (بعد فتح القفل، لأن AppShell
 * ما يُعرض إلا والتطبيق مفتوح).
 */
export function useNativeNotifications() {
  const navigate = useNavigate()
  const { subscriptions, commitments, recurringTransactions, businessClients, storeDebts, storeDebtPayments, transactions } = useData()
  const [prefsVersion, setPrefsVersion] = useState(0)

  useEffect(() => {
    if (!isNativeApp()) return
    const open = () => {
      const to = takePendingNotificationRoute()
      if (to) navigate(to)
    }
    open()
    return onNotificationRoute(open)
  }, [navigate])

  useEffect(() => {
    if (!isNativeApp()) return
    const bump = () => setPrefsVersion((v) => v + 1)
    window.addEventListener(REMINDER_PREFS_EVENT, bump)
    return () => window.removeEventListener(REMINDER_PREFS_EVENT, bump)
  }, [])

  useEffect(() => {
    if (!isNativeApp()) return
    const timer = setTimeout(() => {
      const items = collectDueItems({ subscriptions, commitments, recurringTransactions, businessClients, storeDebts, storeDebtPayments, transactions })
      syncNativeReminders(buildReminderPlan(items, getReminderPrefs()))
    }, 800)
    return () => clearTimeout(timer)
  }, [subscriptions, commitments, recurringTransactions, businessClients, storeDebts, storeDebtPayments, transactions, prefsVersion])
}
