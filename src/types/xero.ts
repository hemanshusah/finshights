// ============================================================
// Xero Domain Types
// ============================================================

export type XeroConnectionStatus = 'active' | 'needs_reconnect' | 'disconnected'

export interface XeroConnection {
  id: string
  user_id: string
  tenant_id: string
  tenant_name: string
  tenant_type: string
  access_token_encrypted: string
  refresh_token_encrypted: string
  token_expires_at: string
  scopes: string[]
  status: XeroConnectionStatus
  connected_at: string
  updated_at: string
}

export interface XeroTenant {
  tenantId: string
  tenantName: string
  tenantType: string
}

export interface XeroTokenSet {
  access_token: string
  refresh_token: string
  expires_in: number
  token_type: string
}

export interface SyncCounts {
  accounts: number
  contacts: number
  invoices: number
  bills: number
  bank_transactions: number
}

export type SyncStatus = 'running' | 'completed' | 'failed'

export interface SyncRun {
  id: string
  user_id: string
  connection_id: string
  started_at: string
  completed_at: string | null
  status: SyncStatus
  records_synced: SyncCounts | null
  error_message: string | null
}

// Error thrown when Xero token is expired/revoked and cannot be refreshed
export class XeroTokenError extends Error {
  constructor(
    message: string,
    public readonly code: 'EXPIRED' | 'REVOKED' | 'INVALID',
  ) {
    super(message)
    this.name = 'XeroTokenError'
  }
}

// Error thrown when rate limited by Xero
export class XeroRateLimitError extends Error {
  constructor(public readonly retryAfterMs: number) {
    super(`Xero rate limit hit, retry after ${retryAfterMs}ms`)
    this.name = 'XeroRateLimitError'
  }
}
