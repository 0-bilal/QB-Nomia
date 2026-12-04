/**
 * خزنة لوحة الكمبيوتر: رابط السكربت ورمز المزامنة محفوظين على الكمبيوتر مشفّرين بمفتاح
 * مشتق من الرقم السري للوحة (PBKDF2). بدون الرقم ما ينقرأ شيء. بعد محاولات خاطئة كثيرة
 * يتأخر الفتح، وبعد الحد الأعلى تنمسح الخزنة ويلزم ربط جديد من الجوال.
 */
import type { SyncScheme } from './cryptoUtil'

export interface DashCreds {
  url: string
  token: string
  scheme: SyncScheme
  /** ISO: متى انربط هذا الكمبيوتر. */
  linkedAt: string
}

export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export const VAULT_KEY = 'qbdash.vault'
export const ATTEMPTS_KEY = 'qbdash.attempts'
export const VAULT_ITERATIONS = 310_000
/** بعد كل 5 محاولات خاطئة: انتظار 30 ثانية، ثم يتضاعف. */
export const ATTEMPTS_PER_STEP = 5
export const BASE_LOCK_MS = 30_000
/** عند هذا العدد تنمسح الخزنة. */
export const MAX_ATTEMPTS = 15

interface Sealed {
  v: 1
  salt: string
  iv: string
  data: string
  iter: number
}

interface Attempts {
  count: number
  until: number
}

export type VaultErrorKind = 'none' | 'wrong-pin' | 'locked' | 'wiped'

export class VaultError extends Error {
  readonly kind: VaultErrorKind
  /** للـ locked: متى ينفتح (ms). للـ wrong-pin: المحاولات الباقية قبل التأخير. */
  readonly until: number
  readonly left: number
  constructor(kind: VaultErrorKind, message: string, until = 0, left = 0) {
    super(message)
    this.kind = kind
    this.until = until
    this.left = left
  }
}

const b64 = (bytes: Uint8Array) => {
  let s = ''
  bytes.forEach((b) => {
    s += String.fromCharCode(b)
  })
  return btoa(s)
}
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function keyFrom(pin: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export function isValidDashPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin)
}

export function hasVault(store: KeyValueStore): boolean {
  return store.getItem(VAULT_KEY) !== null
}

export function clearVault(store: KeyValueStore): void {
  store.removeItem(VAULT_KEY)
  store.removeItem(ATTEMPTS_KEY)
}

export async function sealVault(store: KeyValueStore, creds: DashCreds, pin: string, iterations = VAULT_ITERATIONS): Promise<void> {
  if (!isValidDashPin(pin)) throw new Error('الرقم السري من 4 إلى 6 أرقام')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await keyFrom(pin, salt, iterations)
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(creds))))
  const sealed: Sealed = { v: 1, salt: b64(salt), iv: b64(iv), data: b64(data), iter: iterations }
  store.setItem(VAULT_KEY, JSON.stringify(sealed))
  store.removeItem(ATTEMPTS_KEY)
}

function readAttempts(store: KeyValueStore): Attempts {
  try {
    const a = JSON.parse(store.getItem(ATTEMPTS_KEY) ?? '') as Attempts
    return { count: Number(a.count) || 0, until: Number(a.until) || 0 }
  } catch {
    return { count: 0, until: 0 }
  }
}

/** متى ينفتح القفل المؤقت (ms) — 0 لو ما فيه قفل. */
export function lockedUntil(store: KeyValueStore, now = Date.now()): number {
  const { until } = readAttempts(store)
  return until > now ? until : 0
}

export async function openVault(store: KeyValueStore, pin: string, now = Date.now()): Promise<DashCreds> {
  const raw = store.getItem(VAULT_KEY)
  if (!raw) throw new VaultError('none', 'هذا الكمبيوتر غير مربوط')
  const attempts = readAttempts(store)
  if (attempts.until > now) throw new VaultError('locked', 'محاولات كثيرة. انتظر قليلًا', attempts.until)
  let sealed: Sealed
  try {
    sealed = JSON.parse(raw) as Sealed
  } catch {
    clearVault(store)
    throw new VaultError('none', 'هذا الكمبيوتر غير مربوط')
  }
  try {
    const key = await keyFrom(pin, unb64(sealed.salt), sealed.iter)
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(sealed.iv) as BufferSource }, key, unb64(sealed.data) as BufferSource)
    store.removeItem(ATTEMPTS_KEY)
    return JSON.parse(new TextDecoder().decode(plain)) as DashCreds
  } catch {
    const count = attempts.count + 1
    if (count >= MAX_ATTEMPTS) {
      clearVault(store)
      throw new VaultError('wiped', 'تجاوزت عدد المحاولات، وانفصل هذا الكمبيوتر. اربطه من جديد من الجوال')
    }
    const step = Math.floor(count / ATTEMPTS_PER_STEP)
    const until = count % ATTEMPTS_PER_STEP === 0 ? now + BASE_LOCK_MS * 2 ** (step - 1) : 0
    store.setItem(ATTEMPTS_KEY, JSON.stringify({ count, until }))
    if (until) throw new VaultError('locked', 'محاولات كثيرة. انتظر قليلًا', until)
    throw new VaultError('wrong-pin', 'الرقم السري غير صحيح', 0, ATTEMPTS_PER_STEP - (count % ATTEMPTS_PER_STEP))
  }
}
