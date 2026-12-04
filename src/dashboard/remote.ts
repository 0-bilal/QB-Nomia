import { clearSheetsSyncCredentials, setSheetsSyncCredentials } from '../config/sheetsSync'
import { fetchRemoteCopy, SyncAuthError, type RemoteCopy } from '../lib/sheetsSync'
import { clearTokenChanged } from '../lib/syncAuth'
import type { DashCreds } from '../lib/dashVault'
import type { DataSnapshot } from '../state/DataContext'

/** عدد السجلات الأساسية بالنسخة — نفس العدّ بشاشة المزامنة في الجوال. */
export function recordsCount(s: DataSnapshot): number {
  return (
    s.accounts.length +
    s.transactions.length +
    s.people.length +
    s.loanTransactions.length +
    s.subscriptions.length +
    (s.commitments?.length ?? 0) +
    (s.recurringTransactions?.length ?? 0) +
    (s.businessClients?.length ?? 0) +
    s.categories.length +
    s.incomeSources.length
  )
}

export class NoCopyError extends Error {
  constructor() {
    super('ما فيه نسخة مرفوعة بجدولك بعد. افتح التطبيق بجوالك وارفع نسخة من «المزامنة»')
  }
}

/** يسحب نسخة الجدول ويفكها (بذاكرة الصفحة فقط) — الرمز ما يبقى محفوظ بعدها. */
export async function pullCopy(creds: DashCreds): Promise<RemoteCopy> {
  setSheetsSyncCredentials(creds.url, creds.token, creds.scheme)
  clearTokenChanged()
  try {
    const copy = await fetchRemoteCopy()
    if (!copy) throw new NoCopyError()
    return copy
  } catch (err) {
    if (err instanceof SyncAuthError) throw new Error('جدولك رفض الرمز. غالبًا غيّرت رمز المزامنة من جوالك: اربط هذا الكمبيوتر من جديد')
    throw err
  } finally {
    clearSheetsSyncCredentials()
  }
}
