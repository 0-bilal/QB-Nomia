/**
 * رمز ربط الكمبيوتر: الجوال يشفّر رابط السكربت ورمز المزامنة برمز مؤقت من 6 أرقام،
 * ويعرض الناتج كـ QR أو نص للنسخ. لوحة الكمبيوتر تفكّه بنفس الأرقام الستة.
 *
 * الصيغة: «QBN1.» + base64url(salt[16] | iv[12] | AES-GCM(JSON)).
 * المفتاح: PBKDF2-SHA256 للأرقام الستة مع الملح، بعدد تكرارات عالٍ حتى يبطّئ التخمين.
 * الأرقام الستة حاجز بسيط فقط: من عنده صورة الرمز ووقت كافٍ يقدر يجرّب كل الاحتمالات،
 * لذلك الرمز ينتهي بعد دقائق وما يُعرض إلا والمستخدم فاتح الشاشة.
 */
import type { SyncScheme } from './cryptoUtil'

export const PAIRING_PREFIX = 'QBN1.'
export const PAIRING_TTL_SECONDS = 5 * 60
export const PAIRING_ITERATIONS = 250_000

const SCRIPT_URL = /^https:\/\/script\.google\.com\/macros\/s\/([\w-]+)\/exec$/

export interface PairingPayload {
  /** رابط Web App (/exec). */
  url: string
  /** رمز المزامنة نفسه (32 خانة). */
  token: string
  scheme: SyncScheme
  /** وقت الانتهاء (ثوانٍ منذ 1970). */
  exp: number
}

/** الحمولة كما تُشفَّر: معرّف النشر بدل الرابط الكامل لو أمكن، حتى يصغر الرمز. */
interface Wire {
  d?: string
  u?: string
  t: string
  s: SyncScheme
  e: number
}

export type PairingErrorKind = 'malformed' | 'wrong-code' | 'expired'

const MESSAGES: Record<PairingErrorKind, string> = {
  malformed: 'هذا مو رمز ربط من QB-Nomia. انسخه كامل من الجوال وجرّب مرة ثانية',
  'wrong-code': 'الأرقام ما تطابق. تأكد من الأرقام الستة الظاهرة على الجوال',
  expired: 'انتهت صلاحية الرمز. اضغط «رمز جديد» على الجوال',
}

export class PairingError extends Error {
  readonly kind: PairingErrorKind
  constructor(kind: PairingErrorKind) {
    super(MESSAGES[kind])
    this.kind = kind
  }
}

function toB64Url(bytes: Uint8Array): string {
  let bin = ''
  bytes.forEach((b) => {
    bin += String.fromCharCode(b)
  })
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

async function keyFrom(code: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

/** 6 أرقام عشوائية (قد تبدأ بصفر). */
export function generatePairingCode(): string {
  const buf = new Uint32Array(1)
  crypto.getRandomValues(buf)
  return String(buf[0] % 1_000_000).padStart(6, '0')
}

export function isValidPairingCode(code: string): boolean {
  return /^\d{6}$/.test(code)
}

/** يستخرج رمز الربط من نص ملصوق (قد يحوي مسافات أو أسطر). null لو ما فيه رمز. */
export function extractPairingString(text: string): string | null {
  const m = text.replace(/\s+/g, '').match(/QBN1\.[A-Za-z0-9_-]+/)
  return m ? m[0] : null
}

export async function encodePairing(p: PairingPayload, code: string, iterations = PAIRING_ITERATIONS): Promise<string> {
  if (!isValidPairingCode(code)) throw new Error('رمز الربط لازم 6 أرقام')
  const m = p.url.trim().match(SCRIPT_URL)
  const wire: Wire = { ...(m ? { d: m[1] } : { u: p.url.trim() }), t: p.token, s: p.scheme, e: p.exp }
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await keyFrom(code, salt, iterations)
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(wire))))
  const out = new Uint8Array(salt.length + iv.length + cipher.length)
  out.set(salt, 0)
  out.set(iv, salt.length)
  out.set(cipher, salt.length + iv.length)
  return PAIRING_PREFIX + toB64Url(out)
}

export async function decodePairing(text: string, code: string, nowSeconds = Math.floor(Date.now() / 1000), iterations = PAIRING_ITERATIONS): Promise<PairingPayload> {
  const str = extractPairingString(text)
  if (!str) throw new PairingError('malformed')
  let bytes: Uint8Array
  try {
    bytes = fromB64Url(str.slice(PAIRING_PREFIX.length))
  } catch {
    throw new PairingError('malformed')
  }
  // ملح + iv + وسم GCM (16) على الأقل.
  if (bytes.length < 16 + 12 + 16 + 2) throw new PairingError('malformed')
  if (!isValidPairingCode(code)) throw new PairingError('wrong-code')
  const key = await keyFrom(code, bytes.slice(0, 16), iterations)
  let plain: ArrayBuffer
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(16, 28) as BufferSource }, key, bytes.slice(28) as BufferSource)
  } catch {
    throw new PairingError('wrong-code')
  }
  let wire: Wire
  try {
    wire = JSON.parse(new TextDecoder().decode(plain)) as Wire
  } catch {
    throw new PairingError('malformed')
  }
  const url = wire.d ? `https://script.google.com/macros/s/${wire.d}/exec` : wire.u
  if (!url || typeof wire.t !== 'string' || (wire.s !== 'v1' && wire.s !== 'v2') || typeof wire.e !== 'number') throw new PairingError('malformed')
  if (nowSeconds > wire.e) throw new PairingError('expired')
  return { url, token: wire.t, scheme: wire.s, exp: wire.e }
}
