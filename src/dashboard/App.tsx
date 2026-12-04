import { useCallback, useEffect, useRef, useState } from 'react'
import { useData } from '../state/DataContext'
import { clearVault, hasVault, openVault, sealVault, type DashCreds } from '../lib/dashVault'
import { getProfile } from '../lib/profile'
import { notify } from '../lib/notify'
import type { RemoteCopy } from '../lib/sheetsSync'
import { realStorage, wipeMemory } from './bootstrap'
import { clearSettings, loadSettings, saveSettings, type DashSettings } from './settings'
import { pullCopy, recordsCount } from './remote'
import { PairFlow, type Linked } from './shell/PairFlow'
import { LockScreen } from './shell/LockScreen'
import { Shell, type SyncStatus } from './shell/Shell'

type Phase = 'pair' | 'lock' | 'open'

/** القفل = إعادة تحميل الصفحة: تنمسح كل البيانات المفكوكة من الذاكرة. */
function hardLock() {
  wipeMemory()
  window.location.reload()
}

function disconnect() {
  clearVault(realStorage)
  clearSettings()
  hardLock()
}

export default function App() {
  const { importSnapshot } = useData()
  const [phase, setPhase] = useState<Phase>(() => (hasVault(realStorage) ? 'lock' : 'pair'))
  const [settings, setSettings] = useState<DashSettings>(loadSettings)
  const [creds, setCreds] = useState<DashCreds | null>(null)
  const [sync, setSync] = useState<SyncStatus>('ok')
  const lastActive = useRef(Date.now())

  const patchSettings = useCallback((patch: Partial<DashSettings>) => setSettings(saveSettings(patch)), [])

  /** يستورد النسخة بذاكرة الصفحة ويحفظ معلومات السحب (بدون أي بيانات مالية). */
  const apply = useCallback(
    (copy: RemoteCopy) => {
      importSnapshot(copy.snapshot)
      const p = getProfile()
      const named = p?.prefs.nameOnLock && p.name.trim()
      patchSettings({ lastPullAt: new Date().toISOString(), lastRecords: recordsCount(copy.snapshot), lockName: named ? p.name.trim() : undefined, lockColor: named ? p.color : undefined })
    },
    [importSnapshot, patchSettings],
  )

  const onLinked = async ({ creds: c, copy, pin, autoLockMin }: Linked) => {
    await sealVault(realStorage, c, pin)
    patchSettings({ autoLockMin, pinLength: pin.length })
    apply(copy)
    setCreds(c)
    setPhase('open')
    notify('success', 'انربط هذا الكمبيوتر')
  }

  const onUnlock = async (pin: string) => {
    const c = await openVault(realStorage, pin)
    if (settings.pinLength !== pin.length) patchSettings({ pinLength: pin.length })
    const copy = await pullCopy(c)
    apply(copy)
    setCreds(c)
    setPhase('open')
  }

  const refresh = useCallback(async () => {
    if (!creds) return
    setSync('syncing')
    try {
      apply(await pullCopy(creds))
      setSync('ok')
    } catch (e) {
      setSync('error')
      notify('error', e instanceof Error ? e.message : 'تعذّر سحب أحدث نسخة')
    }
  }, [creds, apply])

  const changePin = async (current: string, next: string) => {
    const c = await openVault(realStorage, current)
    await sealVault(realStorage, c, next)
    patchSettings({ pinLength: next.length })
    notify('success', 'تغيّر الرقم السري لهذا الكمبيوتر')
  }

  // تحديث تلقائي.
  useEffect(() => {
    if (phase !== 'open' || settings.refreshMin <= 0) return
    const t = setInterval(() => void refresh(), settings.refreshMin * 60_000)
    return () => clearInterval(t)
  }, [phase, settings.refreshMin, refresh])

  // قفل تلقائي بعد الخمول.
  useEffect(() => {
    if (phase !== 'open') return
    const mark = () => {
      lastActive.current = Date.now()
    }
    const check = () => {
      if (Date.now() - lastActive.current > settings.autoLockMin * 60_000) hardLock()
    }
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }))
    document.addEventListener('visibilitychange', check)
    const t = setInterval(check, 15_000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, mark))
      document.removeEventListener('visibilitychange', check)
      clearInterval(t)
    }
  }, [phase, settings.autoLockMin])

  return (
    <div className="qd qd-view">
      {phase === 'pair' && <PairFlow onLinked={onLinked} />}
      {phase === 'lock' && <LockScreen settings={settings} onUnlock={onUnlock} onForget={disconnect} />}
      {phase === 'open' && creds && (
        <Shell settings={settings} onSettings={patchSettings} creds={creds} sync={sync} onRefresh={() => void refresh()} onLock={hardLock} onChangePin={changePin} onDisconnect={disconnect} />
      )}
    </div>
  )
}
