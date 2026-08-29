import { createCipheriv, createDecipheriv, randomBytes } from 'crypto'

// ============================================================
// AES-256-GCM Encryption
//
// Used to encrypt Xero access and refresh tokens before storing
// in Supabase. Tokens stored in DB are never plaintext.
//
// Key: 32-byte secret from ENCRYPTION_KEY env var (hex-encoded,
//      64 hex chars). Generate with: openssl rand -hex 32
//
// Storage format: base64(iv[12] + authTag[16] + ciphertext)
//
// IMPORTANT: If the ENCRYPTION_KEY is rotated, all existing
// tokens become unreadable and affected users must reconnect.
// ============================================================

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 12 // 96-bit IV for GCM (recommended)
const AUTH_TAG_LENGTH = 16 // 128-bit auth tag

function getKey(): Buffer {
  const keyHex = process.env.ENCRYPTION_KEY

  if (!keyHex) {
    throw new Error(
      'ENCRYPTION_KEY environment variable is not set. ' +
        'Generate one with: openssl rand -hex 32',
    )
  }

  if (keyHex.length !== 64) {
    throw new Error(
      `ENCRYPTION_KEY must be 64 hex characters (32 bytes). ` +
        `Got ${keyHex.length} characters.`,
    )
  }

  return Buffer.from(keyHex, 'hex')
}

/**
 * Encrypts a plaintext string using AES-256-GCM.
 * Returns a base64-encoded string containing the IV, auth tag, and ciphertext.
 */
export function encrypt(plaintext: string): string {
  const key = getKey()
  const iv = randomBytes(IV_LENGTH)

  const cipher = createCipheriv(ALGORITHM, key, iv)
  cipher.setAAD(Buffer.from('finsights-xero-token', 'utf8')) // Additional Authenticated Data

  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ])

  const authTag = cipher.getAuthTag()

  // Combine: iv (12) + authTag (16) + ciphertext (variable)
  const combined = Buffer.concat([iv, authTag, encrypted])

  return combined.toString('base64')
}

/**
 * Decrypts a base64-encoded string produced by encrypt().
 * Throws if the data has been tampered with (auth tag mismatch).
 */
export function decrypt(encryptedBase64: string): string {
  const key = getKey()
  const combined = Buffer.from(encryptedBase64, 'base64')

  if (combined.length < IV_LENGTH + AUTH_TAG_LENGTH + 1) {
    throw new Error('Invalid encrypted data: too short')
  }

  const iv = combined.subarray(0, IV_LENGTH)
  const authTag = combined.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH)
  const ciphertext = combined.subarray(IV_LENGTH + AUTH_TAG_LENGTH)

  const decipher = createDecipheriv(ALGORITHM, key, iv)
  decipher.setAAD(Buffer.from('finsights-xero-token', 'utf8'))
  decipher.setAuthTag(authTag)

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ])

  return decrypted.toString('utf8')
}
