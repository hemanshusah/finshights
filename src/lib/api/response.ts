import { NextResponse } from 'next/server'
import type { ApiError, ApiSuccess, ErrorCode } from '@/types/api'

// ============================================================
// Standard API response helpers
// All routes use these — never return raw NextResponse.json().
// ============================================================

export function ok<T>(data: T, status = 200): NextResponse<ApiSuccess<T>> {
  return NextResponse.json({ data, error: null }, { status })
}

export function created<T>(data: T): NextResponse<ApiSuccess<T>> {
  return NextResponse.json({ data, error: null }, { status: 201 })
}

export function err(
  message: string,
  code: ErrorCode,
  status: number,
): NextResponse<ApiError> {
  return NextResponse.json(
    { data: null, error: { message, code } },
    { status },
  )
}

export function unauthorized(
  message = 'Authentication required',
): NextResponse<ApiError> {
  return err(message, 'UNAUTHORIZED', 401)
}

export function forbidden(
  message = 'Access denied',
): NextResponse<ApiError> {
  return err(message, 'FORBIDDEN', 403)
}

export function notFound(
  message = 'Resource not found',
): NextResponse<ApiError> {
  return err(message, 'NOT_FOUND', 404)
}

export function badRequest(
  message: string,
): NextResponse<ApiError> {
  return err(message, 'BAD_REQUEST', 400)
}

export function internalError(
  message = 'An unexpected error occurred',
): NextResponse<ApiError> {
  return err(message, 'INTERNAL_ERROR', 500)
}
