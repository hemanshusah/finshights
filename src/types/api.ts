// ============================================================
// Standard API Response Shape
// Every /api/v1/* endpoint returns this shape.
// ============================================================

export type ApiSuccess<T> = {
  data: T
  error: null
}

export type ApiError = {
  data: null
  error: {
    message: string
    code: string
  }
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError

// Common error codes
export const ErrorCodes = {
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  BAD_REQUEST: 'BAD_REQUEST',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  XERO_NOT_CONNECTED: 'XERO_NOT_CONNECTED',
  XERO_NEEDS_RECONNECT: 'XERO_NEEDS_RECONNECT',
  XERO_AUTH_ERROR: 'XERO_AUTH_ERROR',
  XERO_RATE_LIMITED: 'XERO_RATE_LIMITED',
  SYNC_IN_PROGRESS: 'SYNC_IN_PROGRESS',
  INVALID_STATE: 'INVALID_STATE',
  STATE_EXPIRED: 'STATE_EXPIRED',
} as const

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes]
