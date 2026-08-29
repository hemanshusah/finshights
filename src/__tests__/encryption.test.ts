/**
 * Encryption unit tests
 *
 * Tests AES-256-GCM encrypt/decrypt round-trip,
 * tamper detection, and key validation.
 */

// Set a valid test key (64 hex chars = 32 bytes)
process.env.ENCRYPTION_KEY =
  'a'.repeat(64) // 64 hex 'a' chars — valid test key

import { encrypt, decrypt } from '@/lib/crypto/encryption'

describe('encryption', () => {
  test('encrypts and decrypts a string round-trip', () => {
    const plaintext = 'super-secret-xero-token-abc123'
    const encrypted = encrypt(plaintext)
    const decrypted = decrypt(encrypted)
    expect(decrypted).toBe(plaintext)
  })

  test('produces different ciphertext for same input (random IV)', () => {
    const plaintext = 'same-token'
    const encrypted1 = encrypt(plaintext)
    const encrypted2 = encrypt(plaintext)
    expect(encrypted1).not.toBe(encrypted2)
    // But both decrypt correctly
    expect(decrypt(encrypted1)).toBe(plaintext)
    expect(decrypt(encrypted2)).toBe(plaintext)
  })

  test('encrypted output is base64 (not plaintext)', () => {
    const plaintext = 'my-access-token'
    const encrypted = encrypt(plaintext)
    // Should be base64-encoded, not the original string
    expect(encrypted).not.toContain(plaintext)
    expect(encrypted).toMatch(/^[A-Za-z0-9+/]+=*$/)
  })

  test('throws on tampered ciphertext (auth tag fails)', () => {
    const encrypted = encrypt('original-value')
    // Flip some bytes in the middle of the ciphertext
    const bytes = Buffer.from(encrypted, 'base64')
    bytes[20] = bytes[20] ^ 0xff // flip all bits in byte 20
    const tampered = bytes.toString('base64')

    expect(() => decrypt(tampered)).toThrow()
  })

  test('throws on too-short input', () => {
    expect(() => decrypt('dG9vc2hvcnQ=')).toThrow('Invalid encrypted data')
  })

  test('throws when ENCRYPTION_KEY is missing', () => {
    const original = process.env.ENCRYPTION_KEY
    delete process.env.ENCRYPTION_KEY

    expect(() => encrypt('anything')).toThrow('ENCRYPTION_KEY')

    process.env.ENCRYPTION_KEY = original
  })

  test('throws when ENCRYPTION_KEY is wrong length', () => {
    const original = process.env.ENCRYPTION_KEY
    process.env.ENCRYPTION_KEY = 'tooshort'

    expect(() => encrypt('anything')).toThrow('64 hex characters')

    process.env.ENCRYPTION_KEY = original
  })
})
