import { beforeEach, describe, expect, it, vi } from 'vitest'

const native = vi.hoisted(() => ({ value: true }))
const current = vi.hoisted(() => ({ id: 'builtin' }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native.value } }))
vi.mock('@capgo/capacitor-updater', () => ({
  CapacitorUpdater: {
    notifyAppReady: vi.fn(async () => ({})),
    current: vi.fn(async () => ({ bundle: { id: current.id }, native: '6.6.0' })),
    list: vi.fn(async () => ({ bundles: [{ id: 'b1', version: '6.7.0-abc', status: 'success' }] })),
    download: vi.fn(async () => ({ id: 'new' })),
  },
}))

import { canLiveUpdate, downloadLiveBundle, initLiveUpdate, installedNativeHash } from './liveUpdate'

const bundle = { url: 'https://example.test/b.zip', checksum: 'x' }

describe('liveUpdate', () => {
  beforeEach(() => {
    localStorage.clear()
    native.value = true
    current.id = 'builtin'
  })

  it('يسجّل بصمة الـAPK فقط لما تشتغل الحزمة المدمجة', async () => {
    current.id = 'live-1'
    await initLiveUpdate()
    expect(installedNativeHash()).toBeNull()
    current.id = 'builtin'
    await initLiveUpdate()
    expect(installedNativeHash()).toBe('test')
  })

  it('التحديث المباشر فقط لو البصمة تطابق والحزمة موجودة وبالأندرويد', async () => {
    expect(canLiveUpdate('test', bundle)).toBe(false) // البصمة ما سُجّلت بعد
    await initLiveUpdate()
    expect(canLiveUpdate('test', bundle)).toBe(true)
    expect(canLiveUpdate('other', bundle)).toBe(false)
    expect(canLiveUpdate('test', undefined)).toBe(false)
    expect(canLiveUpdate(undefined, bundle)).toBe(false)
    native.value = false
    expect(canLiveUpdate('test', bundle)).toBe(false)
  })

  it('يعيد استخدام حزمة نزلت قبل بدل تنزيلها مرة ثانية', async () => {
    expect(await downloadLiveBundle('6.7.0', 'abc', bundle)).toBe('b1')
    expect(await downloadLiveBundle('6.8.0', 'def', bundle)).toBe('new')
  })
})
