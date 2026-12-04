import { describe, expect, it } from 'vitest'
import { ATTEMPTS_PER_STEP, BASE_LOCK_MS, clearVault, hasVault, isValidDashPin, lockedUntil, MAX_ATTEMPTS, openVault, sealVault, type KeyValueStore } from './dashVault'

function memStore(): KeyValueStore {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }
}

const creds = { url: 'https://script.google.com/macros/s/x/exec', token: 'tok', scheme: 'v2' as const, linkedAt: '2026-12-01T10:00:00.000Z' }

describe('dashVault', () => {
  it('يحفظ ويفتح بالرقم الصحيح، والمحفوظ مشفّر', async () => {
    const s = memStore()
    await sealVault(s, creds, '1234', 1000)
    expect(hasVault(s)).toBe(true)
    expect(s.getItem('qbdash.vault')).not.toContain('tok')
    expect(await openVault(s, '1234')).toEqual(creds)
  })

  it('الرقم الخاطئ يقلل المحاولات ثم يقفل مؤقتًا', async () => {
    const s = memStore()
    await sealVault(s, creds, '1234', 1000)
    const now = 1_000_000
    for (let i = 1; i < ATTEMPTS_PER_STEP; i++) await expect(openVault(s, '0000', now)).rejects.toMatchObject({ kind: 'wrong-pin', left: ATTEMPTS_PER_STEP - i })
    await expect(openVault(s, '0000', now)).rejects.toMatchObject({ kind: 'locked', until: now + BASE_LOCK_MS })
    expect(lockedUntil(s, now)).toBe(now + BASE_LOCK_MS)
    await expect(openVault(s, '1234', now + 1)).rejects.toMatchObject({ kind: 'locked' })
    expect(await openVault(s, '1234', now + BASE_LOCK_MS + 1)).toEqual(creds)
    expect(lockedUntil(s, now)).toBe(0)
  })

  it('تنمسح الخزنة عند الحد الأعلى', async () => {
    const s = memStore()
    await sealVault(s, creds, '1234', 1000)
    let t = 0
    for (let i = 1; i < MAX_ATTEMPTS; i++) {
      t += 10 * 60_000
      await openVault(s, '9999', t).catch(() => undefined)
    }
    await expect(openVault(s, '9999', t + 10 * 60_000)).rejects.toMatchObject({ kind: 'wiped' })
    expect(hasVault(s)).toBe(false)
  })

  it('بدون خزنة', async () => {
    const s = memStore()
    await expect(openVault(s, '1234')).rejects.toMatchObject({ kind: 'none' })
    await sealVault(s, creds, '123456', 1000)
    clearVault(s)
    expect(hasVault(s)).toBe(false)
  })

  it('يتحقق من طول الرقم', () => {
    expect(isValidDashPin('123')).toBe(false)
    expect(isValidDashPin('1234')).toBe(true)
    expect(isValidDashPin('123456')).toBe(true)
    expect(isValidDashPin('1234567')).toBe(false)
  })
})
