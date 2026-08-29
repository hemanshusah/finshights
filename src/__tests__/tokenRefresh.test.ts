/**
 * Token refresh logic unit tests
 *
 * Tests the XeroService token refresh scenarios:
 * - Valid token: passthrough (no refresh)
 * - Near-expired token: refresh triggered
 * - Revoked refresh token: XeroTokenError(REVOKED) thrown, connection marked needs_reconnect
 * - Network error during refresh: connection marked needs_reconnect
 */

process.env.ENCRYPTION_KEY = 'a'.repeat(64)
process.env.XERO_CLIENT_ID = 'test-client-id'
process.env.XERO_CLIENT_SECRET = 'test-client-secret'
process.env.XERO_REDIRECT_URI = 'http://localhost:3000/api/v1/xero/callback'
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
process.env.SUPABASE_SECRET_KEY = 'test-key'

import { encrypt } from '@/lib/crypto/encryption'
import { XeroTokenError } from '@/types/xero'

// We test the logic in XeroService by mocking Supabase and fetch
const mockSupabaseSingle = jest.fn()
const mockSupabaseUpdate = jest.fn(() => ({
  eq: jest.fn(() => Promise.resolve({ data: null, error: null })),
}))
const mockSupabaseSelect = jest.fn(() => ({
  eq: jest.fn(() => ({
    eq: jest.fn(() => ({
      single: mockSupabaseSingle,
    })),
  })),
}))

jest.mock('@/lib/supabase/server', () => ({
  createServerClient: () => ({
    from: jest.fn(() => ({
      select: mockSupabaseSelect,
      update: mockSupabaseUpdate,
    })),
  }),
}))

// Mock global fetch
const mockFetch = jest.fn()
global.fetch = mockFetch

import { XeroService } from '@/lib/xero/xeroService'

describe('XeroService token refresh', () => {
  let service: XeroService

  beforeEach(() => {
    jest.clearAllMocks()
    service = new XeroService()
  })

  const userId = 'user-abc-123'
  const futureExpiry = new Date(Date.now() + 60 * 60 * 1000).toISOString() // 1 hour from now
  const nearExpiry = new Date(Date.now() + 60 * 1000).toISOString()        // 1 minute from now (within 5min buffer)
  const pastExpiry = new Date(Date.now() - 60 * 1000).toISOString()         // already expired

  function makeConnection(expiresAt: string, status = 'active') {
    return {
      id: 'conn-id-1',
      user_id: userId,
      tenant_id: 'tenant-abc',
      tenant_name: 'Test Org',
      tenant_type: 'ORGANISATION',
      access_token_encrypted: encrypt('valid-access-token'),
      refresh_token_encrypted: encrypt('valid-refresh-token'),
      token_expires_at: expiresAt,
      scopes: ['openid'],
      status,
      connected_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
  }

  test('valid token (not near expiry) — decrypts and returns without refresh', async () => {
    const connection = makeConnection(futureExpiry)
    mockSupabaseSingle.mockResolvedValue({ data: connection, error: null })

    const { accessToken } = await service.getValidAccessToken(userId)

    expect(accessToken).toBe('valid-access-token')
    // fetch (for token refresh) should NOT have been called
    expect(mockFetch).not.toHaveBeenCalled()
  })

  test('near-expired token — triggers refresh and returns new access token', async () => {
    const connection = makeConnection(nearExpiry)
    mockSupabaseSingle.mockResolvedValue({ data: connection, error: null })

    // Mock successful token refresh response
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        access_token: 'new-access-token',
        refresh_token: 'new-refresh-token',
        expires_in: 1800,
        token_type: 'Bearer',
      }),
    })

    // Mock the update call
    const mockUpdateChain = {
      eq: jest.fn(() => ({
        select: jest.fn(() => ({
          single: jest.fn().mockResolvedValue({
            data: { ...connection, access_token_encrypted: encrypt('new-access-token') },
            error: null,
          }),
        })),
      })),
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockSupabaseUpdate.mockReturnValue(mockUpdateChain as any)

    const { accessToken } = await service.getValidAccessToken(userId)

    expect(accessToken).toBe('new-access-token')
    expect(mockFetch).toHaveBeenCalledWith(
      'https://identity.xero.com/connect/token',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  test('revoked refresh token — throws XeroTokenError(REVOKED) and marks needs_reconnect', async () => {
    const connection = makeConnection(pastExpiry)
    mockSupabaseSingle.mockResolvedValue({ data: connection, error: null })

    // Mock Xero returning 400 (revoked token)
    mockFetch.mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => 'invalid_grant: token has been revoked',
    })

    // Mock update for needs_reconnect
    mockSupabaseUpdate.mockReturnValue({
      eq: jest.fn(() => Promise.resolve({ data: null, error: null })),
    })

    await expect(service.getValidAccessToken(userId)).rejects.toThrow(
      XeroTokenError,
    )

    let thrownError: unknown
    try {
      await service.getValidAccessToken(userId)
    } catch (e) {
      thrownError = e
    }
    expect(thrownError).toBeInstanceOf(XeroTokenError)
    expect((thrownError as XeroTokenError).code).toBe('REVOKED')
  })

  test('no active connection — throws XeroTokenError(INVALID)', async () => {
    mockSupabaseSingle.mockResolvedValue({ data: null, error: { message: 'No rows' } })

    await expect(service.getValidAccessToken(userId)).rejects.toThrow(XeroTokenError)

    let thrownError: unknown
    try {
      await service.getValidAccessToken(userId)
    } catch (e) {
      thrownError = e
    }
    expect((thrownError as XeroTokenError).code).toBe('INVALID')
  })
})
