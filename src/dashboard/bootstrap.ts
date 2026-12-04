/**
 * أول ما يشتغل في اللوحة (قبل أي وحدة من التطبيق):
 *
 * 1) التخزين بالذاكرة: كود التطبيق (DataProvider، المزامنة، الملف الشخصي) يقرأ ويكتب في
 *    localStorage مباشرة. باللوحة نخليه يكتب في ذاكرة الصفحة بس، فما ينحفظ على الكمبيوتر
 *    أي شيء من بياناتك المالية ولا رابط السكربت ولا الرمز بنص مقروء. تنمسح مع إغلاق الصفحة.
 *    مفاتيح اللوحة نفسها (qbdash.*: الخزنة المشفّرة والإعدادات) تروح للتخزين الحقيقي عبر `realStorage`.
 *
 * 2) قراءة فقط: أي طلب «push» للسكربت يُرفض قبل ما يطلع من المتصفح، حتى لو حاول كود التطبيق يرفع.
 */
import type { KeyValueStore } from '../lib/dashVault'

class MemoryStorage implements Storage {
  private map = new Map<string, string>()
  get length() {
    return this.map.size
  }
  clear() {
    this.map.clear()
  }
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null
  }
  removeItem(key: string) {
    this.map.delete(key)
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value))
  }
}

const native: Storage | null = (() => {
  try {
    return window.localStorage
  } catch {
    return null
  }
})()

const fallback = new MemoryStorage()

/** التخزين الحقيقي للمتصفح — لمفاتيح اللوحة فقط (qbdash.*). */
export const realStorage: KeyValueStore = {
  getItem: (k) => (native ? native.getItem(k) : fallback.getItem(k)),
  setItem: (k, v) => {
    if (!k.startsWith('qbdash.')) throw new Error('اللوحة ما تحفظ إلا مفاتيحها')
    if (native) native.setItem(k, v)
    else fallback.setItem(k, v)
  },
  removeItem: (k) => (native ? native.removeItem(k) : fallback.removeItem(k)),
}

const memory = new MemoryStorage()
Object.defineProperty(window, 'localStorage', { value: memory, configurable: true })
Object.defineProperty(window, 'sessionStorage', { value: new MemoryStorage(), configurable: true })

/** يمسح ذاكرة الصفحة (البيانات المفكوكة) — عند القفل والفصل. */
export function wipeMemory(): void {
  memory.clear()
}

export class ReadOnlyError extends Error {
  constructor() {
    super('اللوحة للعرض فقط ولا ترفع شيئًا')
  }
}

/** هل جسم الطلب «push» للسكربت؟ */
export function isPushBody(body: unknown): boolean {
  if (typeof body !== 'string') return false
  try {
    const parsed = JSON.parse(body) as { action?: unknown }
    return parsed?.action !== 'pull'
  } catch {
    return false
  }
}

const nativeFetch = window.fetch.bind(window)
window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (url.startsWith('https://script.google.com/') && (init?.method ?? 'GET').toUpperCase() === 'POST' && isPushBody(init?.body)) {
    return Promise.reject(new ReadOnlyError())
  }
  return nativeFetch(input, init)
}
