/**
 * API response shape unit tests
 *
 * Validates that all response helpers produce
 * the correct { data, error } structure.
 */

// Mock Next.js NextResponse for node test environment
jest.mock('next/server', () => ({
  NextResponse: {
    json: (body: unknown, init?: { status?: number }) => ({
      _body: body,
      _status: init?.status ?? 200,
      json: async () => body,
    }),
  },
}))

import { ok, err, unauthorized, forbidden, notFound, badRequest, internalError } from '@/lib/api/response'

async function bodyOf(response: ReturnType<typeof ok | typeof err>) {
  // @ts-expect-error — mocked response
  return response._body
}

function statusOf(response: ReturnType<typeof ok | typeof err>) {
  // @ts-expect-error — mocked response
  return response._status
}

describe('API response helpers', () => {
  test('ok() returns { data: T, error: null } with 200', async () => {
    const res = ok({ foo: 'bar' })
    const body = await bodyOf(res)
    expect(body.data).toEqual({ foo: 'bar' })
    expect(body.error).toBeNull()
    expect(statusOf(res)).toBe(200)
  })

  test('ok() with custom status', async () => {
    const res = ok({ created: true }, 201)
    expect(statusOf(res)).toBe(201)
  })

  test('err() returns { data: null, error: { message, code } }', async () => {
    const res = err('Something went wrong', 'INTERNAL_ERROR', 500)
    const body = await bodyOf(res)
    expect(body.data).toBeNull()
    expect(body.error.message).toBe('Something went wrong')
    expect(body.error.code).toBe('INTERNAL_ERROR')
    expect(statusOf(res)).toBe(500)
  })

  test('unauthorized() returns 401 with UNAUTHORIZED code', async () => {
    const res = unauthorized()
    const body = await bodyOf(res)
    expect(body.error.code).toBe('UNAUTHORIZED')
    expect(statusOf(res)).toBe(401)
  })

  test('forbidden() returns 403', async () => {
    const res = forbidden()
    expect(statusOf(res)).toBe(403)
    const body = await bodyOf(res)
    expect(body.error.code).toBe('FORBIDDEN')
  })

  test('notFound() returns 404', async () => {
    const res = notFound()
    expect(statusOf(res)).toBe(404)
  })

  test('badRequest() returns 400', async () => {
    const res = badRequest('Missing required field')
    const body = await bodyOf(res)
    expect(body.error.message).toBe('Missing required field')
    expect(statusOf(res)).toBe(400)
  })

  test('internalError() returns 500', async () => {
    const res = internalError()
    expect(statusOf(res)).toBe(500)
  })
})
