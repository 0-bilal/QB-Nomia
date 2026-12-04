import { describe, expect, it } from 'vitest'
import { decodePairing, encodePairing, extractPairingString, generatePairingCode, isValidPairingCode, PairingError, PAIRING_PREFIX } from './pairing'

const IT = 1000
const URL = 'https://script.google.com/macros/s/AKfycbz_abc-DEF123/exec'
const payload = { url: URL, token: 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefgh', scheme: 'v2' as const, exp: 2_000_000_000 }

describe('pairing', () => {
  it('يشفّر ويفك بنفس الأرقام', async () => {
    const s = await encodePairing(payload, '481906', IT)
    expect(s.startsWith(PAIRING_PREFIX)).toBe(true)
    expect(s).not.toContain('script.google')
    expect(await decodePairing(s, '481906', 1_900_000_000, IT)).toEqual(payload)
  })

  it('يحفظ الرابط الكامل لو مو رابط Apps Script المعتاد', async () => {
    const p = { ...payload, url: 'https://example.com/hook' }
    const s = await encodePairing(p, '000123', IT)
    expect((await decodePairing(s, '000123', 0, IT)).url).toBe('https://example.com/hook')
  })

  it('يرفض الأرقام الخاطئة', async () => {
    const s = await encodePairing(payload, '481906', IT)
    await expect(decodePairing(s, '481907', 0, IT)).rejects.toMatchObject({ kind: 'wrong-code' })
  })

  it('يرفض الرمز المنتهي', async () => {
    const s = await encodePairing(payload, '481906', IT)
    await expect(decodePairing(s, '481906', payload.exp + 1, IT)).rejects.toMatchObject({ kind: 'expired' })
  })

  it('يرفض النص اللي مو رمز ربط', async () => {
    await expect(decodePairing('hello', '481906', 0, IT)).rejects.toBeInstanceOf(PairingError)
    await expect(decodePairing('QBN1.abc', '481906', 0, IT)).rejects.toMatchObject({ kind: 'malformed' })
  })

  it('يقبل الرمز الملصوق مع مسافات وأسطر', async () => {
    const s = await encodePairing(payload, '481906', IT)
    const messy = `  ${s.slice(0, 30)}\n${s.slice(30)}  `
    expect(extractPairingString(messy)).toBe(s)
    expect((await decodePairing(messy, '481906', 0, IT)).token).toBe(payload.token)
  })

  it('يولّد 6 أرقام', () => {
    for (let i = 0; i < 20; i++) expect(isValidPairingCode(generatePairingCode())).toBe(true)
    expect(isValidPairingCode('12345')).toBe(false)
    expect(isValidPairingCode('12a456')).toBe(false)
  })
})
