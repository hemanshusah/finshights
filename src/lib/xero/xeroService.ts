import { XeroClient } from 'xero-node'
import { encrypt, decrypt } from '@/lib/crypto/encryption'
import { createServerClient } from '@/lib/supabase/server'
import type { XeroConnection, XeroTenant, SyncCounts } from '@/types/xero'
import { XeroTokenError, XeroRateLimitError } from '@/types/xero'

// ============================================================
// XeroService
//
// THE ONLY place in the codebase that makes calls to Xero APIs.
// No fetch() or axios calls to api.xero.com outside this module.
//
// Responsibilities:
//  - Token validation and transparent refresh
//  - All Xero API calls (accounts, contacts, invoices, etc.)
//  - Pagination handling
//  - Rate limit backoff
//  - Upsert of raw data into Supabase
// ============================================================

// Token is refreshed proactively if expiring within this many seconds
const REFRESH_BUFFER_SECONDS = 300 // 5 minutes

// Rate limit retry config (exponential backoff)
const MAX_RETRIES = 3
const RETRY_BASE_MS = 1000

export class XeroService {
  private getXeroClient(): XeroClient {
    const clientId = process.env.XERO_CLIENT_ID
    const clientSecret = process.env.XERO_CLIENT_SECRET
    const redirectUri = process.env.XERO_REDIRECT_URI

    if (!clientId || !clientSecret || !redirectUri) {
      throw new Error(
        'Missing Xero environment variables: XERO_CLIENT_ID, XERO_CLIENT_SECRET, or XERO_REDIRECT_URI',
      )
    }

    return new XeroClient({
      clientId,
      clientSecret,
      redirectUris: [redirectUri],
      scopes: [
        'openid',
        'profile',
        'email',
        'accounting.transactions.read',
        'accounting.contacts.read',
        'accounting.settings.read',
        'offline_access',
      ],
    })
  }

  // ----------------------------------------------------------
  // Build the Xero OAuth authorization URL
  // ----------------------------------------------------------
  async buildAuthUrl(state: string): Promise<string> {
    const xero = this.getXeroClient()
    const consentUrl = await xero.buildConsentUrl()
    // Append state parameter
    const url = new URL(consentUrl)
    url.searchParams.set('state', state)
    return url.toString()
  }

  // ----------------------------------------------------------
  // Exchange authorization code for tokens
  // ----------------------------------------------------------
  async exchangeCode(
    callbackUrl: string,
  ): Promise<{ tokenSet: XeroClient['openIdClient'] extends undefined ? never : object; tenants: XeroTenant[] }> {
    const xero = this.getXeroClient()
    const tokenSet = await xero.apiCallback(callbackUrl)
    await xero.updateTenants()

    const tenants: XeroTenant[] = xero.tenants.map((t) => ({
      tenantId: t.tenantId,
      tenantName: t.tenantName,
      tenantType: t.tenantType,
    }))

    return { tokenSet, tenants }
  }

  // ----------------------------------------------------------
  // Get the raw token set from a code exchange
  // Returns the raw tokenSet object from xero-node
  // ----------------------------------------------------------
  async exchangeCodeRaw(callbackUrl: string): Promise<{
    tokenSet: {
      access_token: string
      refresh_token: string
      expires_in: number
      token_type: string
    }
    tenants: XeroTenant[]
  }> {
    const xero = this.getXeroClient()
    const tokenSet = await xero.apiCallback(callbackUrl) as {
      access_token: string
      refresh_token: string
      expires_in: number
      token_type: string
    }
    await xero.updateTenants()

    const tenants: XeroTenant[] = xero.tenants.map((t) => ({
      tenantId: t.tenantId,
      tenantName: t.tenantName,
      tenantType: t.tenantType,
    }))

    return { tokenSet, tenants }
  }

  // ----------------------------------------------------------
  // Get a valid (non-expired) access token for a user.
  // Transparently refreshes if needed.
  // Throws XeroTokenError if refresh fails (connection revoked).
  // ----------------------------------------------------------
  async getValidAccessToken(userId: string): Promise<{
    accessToken: string
    connection: XeroConnection
  }> {
    const supabase = createServerClient()

    const { data: connection, error } = await supabase
      .from('xero_connections')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'active')
      .single()

    if (error || !connection) {
      throw new XeroTokenError(
        'No active Xero connection found for this user',
        'INVALID',
      )
    }

    const expiresAt = new Date(connection.token_expires_at).getTime()
    const nowPlusBuffer = Date.now() + REFRESH_BUFFER_SECONDS * 1000

    // Token is still valid and not near expiry — decrypt and return
    if (expiresAt > nowPlusBuffer) {
      const accessToken = decrypt(connection.access_token_encrypted)
      return { accessToken, connection }
    }

    // Token is expired or near expiry — refresh it
    return this.refreshConnection(connection)
  }

  // ----------------------------------------------------------
  // Refresh access + refresh token pair.
  // Updates the connection in Supabase with new encrypted tokens.
  // ----------------------------------------------------------
  async refreshConnection(
    connection: XeroConnection,
  ): Promise<{ accessToken: string; connection: XeroConnection }> {
    const supabase = createServerClient()

    let refreshToken: string
    try {
      refreshToken = decrypt(connection.refresh_token_encrypted)
    } catch {
      await this.markNeedsReconnect(connection.id)
      throw new XeroTokenError('Failed to decrypt refresh token', 'INVALID')
    }

    const xero = this.getXeroClient()

    let newTokenSet: {
      access_token: string
      refresh_token: string
      expires_in: number
    }

    try {
      // xero-node uses openid-client under the hood — call refresh directly
      const params = new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: process.env.XERO_CLIENT_ID!,
        client_secret: process.env.XERO_CLIENT_SECRET!,
      })

      const response = await fetch('https://identity.xero.com/connect/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      })

      if (!response.ok) {
        const errorBody = await response.text()
        // Xero returns 400 for expired/revoked refresh tokens
        if (response.status === 400 || response.status === 401) {
          await this.markNeedsReconnect(connection.id)
          throw new XeroTokenError(
            `Refresh token rejected by Xero (${response.status}): ${errorBody}`,
            'REVOKED',
          )
        }
        throw new Error(`Token refresh failed: ${response.status} ${errorBody}`)
      }

      newTokenSet = await response.json() as {
        access_token: string
        refresh_token: string
        expires_in: number
      }
    } catch (err) {
      if (err instanceof XeroTokenError) throw err
      await this.markNeedsReconnect(connection.id)
      throw new XeroTokenError(
        `Token refresh network error: ${err instanceof Error ? err.message : String(err)}`,
        'INVALID',
      )
    }

    // Encrypt new tokens
    const newAccessEncrypted = encrypt(newTokenSet.access_token)
    const newRefreshEncrypted = encrypt(newTokenSet.refresh_token)
    const newExpiresAt = new Date(
      Date.now() + newTokenSet.expires_in * 1000,
    ).toISOString()

    const { data: updatedConnection, error: updateError } = await supabase
      .from('xero_connections')
      .update({
        access_token_encrypted: newAccessEncrypted,
        refresh_token_encrypted: newRefreshEncrypted,
        token_expires_at: newExpiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', connection.id)
      .select()
      .single()

    if (updateError || !updatedConnection) {
      throw new Error(`Failed to persist refreshed tokens: ${updateError?.message}`)
    }

    // Log token refresh (ID only — no token values)
    console.log(`[XeroService] Token refreshed for connection ${connection.id}`)

    return {
      accessToken: newTokenSet.access_token,
      connection: updatedConnection as XeroConnection,
    }
  }

  // ----------------------------------------------------------
  // Mark a connection as needing reconnection
  // ----------------------------------------------------------
  private async markNeedsReconnect(connectionId: string): Promise<void> {
    const supabase = createServerClient()
    await supabase
      .from('xero_connections')
      .update({
        status: 'needs_reconnect',
        updated_at: new Date().toISOString(),
      })
      .eq('id', connectionId)

    console.log(`[XeroService] Connection ${connectionId} marked as needs_reconnect`)
  }

  // ----------------------------------------------------------
  // Revoke tokens and disconnect
  // ----------------------------------------------------------
  async revokeConnection(userId: string): Promise<void> {
    const supabase = createServerClient()

    const { data: connection } = await supabase
      .from('xero_connections')
      .select('*')
      .eq('user_id', userId)
      .neq('status', 'disconnected')
      .single()

    if (!connection) {
      throw new Error('No active connection found')
    }

    // Call Xero to revoke on their side
    try {
      const accessToken = decrypt(connection.access_token_encrypted)
      const response = await fetch(
        `https://api.xero.com/connections/${connection.tenant_id}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
        },
      )

      // Log revocation attempt (don't fail if Xero is unreachable)
      if (!response.ok) {
        console.warn(
          `[XeroService] Xero revocation returned ${response.status} for connection ${connection.id}`,
        )
      } else {
        console.log(
          `[XeroService] Connection ${connection.id} revoked at Xero`,
        )
      }
    } catch (err) {
      // Log but don't block disconnection if Xero call fails
      console.warn(
        `[XeroService] Could not call Xero revocation endpoint: ${err instanceof Error ? err.message : String(err)}`,
      )
    }

    // Clear tokens from DB regardless of Xero call result
    await supabase
      .from('xero_connections')
      .update({
        access_token_encrypted: '',
        refresh_token_encrypted: '',
        status: 'disconnected',
        updated_at: new Date().toISOString(),
      })
      .eq('id', connection.id)
  }

  // ----------------------------------------------------------
  // Generic paginated Xero API fetcher with retry/backoff
  // ----------------------------------------------------------
  private async fetchAllPages<T>(
    accessToken: string,
    tenantId: string,
    endpoint: string,
    pageParam = 'page',
  ): Promise<T[]> {
    const results: T[] = []
    let page = 1
    let hasMore = true

    while (hasMore) {
      const url = new URL(`https://api.xero.com/api.xro/2.0/${endpoint}`)
      url.searchParams.set(pageParam, String(page))

      const data = await this.fetchWithRetry<{ [key: string]: T[] }>(
        url.toString(),
        accessToken,
        tenantId,
      )

      // Xero returns paginated data under different keys per endpoint
      const keys = Object.keys(data).filter((k) => Array.isArray(data[k]))
      const items = keys.length > 0 ? data[keys[0]] : []

      results.push(...items)

      // Xero returns empty array or fewer than 100 items on last page
      hasMore = items.length === 100
      page++
    }

    return results
  }

  private async fetchWithRetry<T>(
    url: string,
    accessToken: string,
    tenantId: string,
    retryCount = 0,
  ): Promise<T> {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Xero-tenant-id': tenantId,
        Accept: 'application/json',
      },
    })

    if (response.status === 429) {
      // Rate limited — exponential backoff
      const retryAfterMs =
        parseInt(response.headers.get('retry-after') ?? '1', 10) * 1000 ||
        RETRY_BASE_MS * Math.pow(2, retryCount)

      if (retryCount >= MAX_RETRIES) {
        throw new XeroRateLimitError(retryAfterMs)
      }

      console.warn(
        `[XeroService] Rate limited. Retrying in ${retryAfterMs}ms (attempt ${retryCount + 1}/${MAX_RETRIES})`,
      )

      await new Promise((resolve) => setTimeout(resolve, retryAfterMs))
      return this.fetchWithRetry<T>(url, accessToken, tenantId, retryCount + 1)
    }

    if (!response.ok) {
      const body = await response.text()
      throw new Error(`Xero API error ${response.status}: ${body}`)
    }

    return response.json() as Promise<T>
  }

  // ----------------------------------------------------------
  // Sync: Accounts (Chart of Accounts)
  // ----------------------------------------------------------
  async syncAccounts(
    userId: string,
    connectionId: string,
    accessToken: string,
    tenantId: string,
  ): Promise<number> {
    const supabase = createServerClient()

    type XeroAccountsResponse = {
      Accounts: Array<{ AccountID: string; [key: string]: unknown }>
    }

    const data = await this.fetchWithRetry<XeroAccountsResponse>(
      'https://api.xero.com/api.xro/2.0/Accounts',
      accessToken,
      tenantId,
    )

    const accounts = data.Accounts ?? []
    const now = new Date().toISOString()

    for (const account of accounts) {
      await supabase
        .from('raw_accounts')
        .upsert(
          {
            user_id: userId,
            connection_id: connectionId,
            xero_id: account.AccountID,
            raw_data: account,
            synced_at: now,
          },
          { onConflict: 'user_id,xero_id' },
        )
    }

    console.log(`[XeroService] Synced ${accounts.length} accounts for user ${userId}`)
    return accounts.length
  }

  // ----------------------------------------------------------
  // Sync: Contacts
  // ----------------------------------------------------------
  async syncContacts(
    userId: string,
    connectionId: string,
    accessToken: string,
    tenantId: string,
  ): Promise<number> {
    const supabase = createServerClient()

    type XeroContact = { ContactID: string; [key: string]: unknown }
    const contacts = await this.fetchAllPages<XeroContact>(
      accessToken,
      tenantId,
      'Contacts',
    )

    const now = new Date().toISOString()

    for (const contact of contacts) {
      await supabase
        .from('raw_contacts')
        .upsert(
          {
            user_id: userId,
            connection_id: connectionId,
            xero_id: contact.ContactID,
            raw_data: contact,
            synced_at: now,
          },
          { onConflict: 'user_id,xero_id' },
        )
    }

    console.log(`[XeroService] Synced ${contacts.length} contacts for user ${userId}`)
    return contacts.length
  }

  // ----------------------------------------------------------
  // Sync: Invoices (AR — amounts owed TO the org)
  // ----------------------------------------------------------
  async syncInvoices(
    userId: string,
    connectionId: string,
    accessToken: string,
    tenantId: string,
  ): Promise<number> {
    const supabase = createServerClient()

    type XeroInvoice = { InvoiceID: string; [key: string]: unknown }
    // Filter to ACCREC (Accounts Receivable) type
    const invoices = await this.fetchAllPages<XeroInvoice>(
      accessToken,
      tenantId,
      'Invoices?Type=ACCREC',
    )

    const now = new Date().toISOString()

    for (const invoice of invoices) {
      await supabase
        .from('raw_invoices')
        .upsert(
          {
            user_id: userId,
            connection_id: connectionId,
            xero_id: invoice.InvoiceID,
            raw_data: invoice,
            synced_at: now,
          },
          { onConflict: 'user_id,xero_id' },
        )
    }

    console.log(`[XeroService] Synced ${invoices.length} invoices for user ${userId}`)
    return invoices.length
  }

  // ----------------------------------------------------------
  // Sync: Bills (AP — amounts owed BY the org)
  // ----------------------------------------------------------
  async syncBills(
    userId: string,
    connectionId: string,
    accessToken: string,
    tenantId: string,
  ): Promise<number> {
    const supabase = createServerClient()

    type XeroBill = { InvoiceID: string; [key: string]: unknown }
    // Bills are Invoices with Type=ACCPAY (Accounts Payable)
    const bills = await this.fetchAllPages<XeroBill>(
      accessToken,
      tenantId,
      'Invoices?Type=ACCPAY',
    )

    const now = new Date().toISOString()

    for (const bill of bills) {
      await supabase
        .from('raw_bills')
        .upsert(
          {
            user_id: userId,
            connection_id: connectionId,
            xero_id: bill.InvoiceID,
            raw_data: bill,
            synced_at: now,
          },
          { onConflict: 'user_id,xero_id' },
        )
    }

    console.log(`[XeroService] Synced ${bills.length} bills for user ${userId}`)
    return bills.length
  }

  // ----------------------------------------------------------
  // Sync: Bank Transactions
  // ----------------------------------------------------------
  async syncBankTransactions(
    userId: string,
    connectionId: string,
    accessToken: string,
    tenantId: string,
  ): Promise<number> {
    const supabase = createServerClient()

    type XeroBankTransaction = {
      BankTransactionID: string
      [key: string]: unknown
    }
    const transactions = await this.fetchAllPages<XeroBankTransaction>(
      accessToken,
      tenantId,
      'BankTransactions',
    )

    const now = new Date().toISOString()

    for (const tx of transactions) {
      await supabase
        .from('raw_bank_transactions')
        .upsert(
          {
            user_id: userId,
            connection_id: connectionId,
            xero_id: tx.BankTransactionID,
            raw_data: tx,
            synced_at: now,
          },
          { onConflict: 'user_id,xero_id' },
        )
    }

    console.log(
      `[XeroService] Synced ${transactions.length} bank transactions for user ${userId}`,
    )
    return transactions.length
  }

  // ----------------------------------------------------------
  // Full sync orchestrator
  // ----------------------------------------------------------
  async runFullSync(userId: string): Promise<SyncCounts> {
    const { accessToken, connection } = await this.getValidAccessToken(userId)
    const { tenant_id: tenantId, id: connectionId } = connection

    const [accounts, contacts, invoices, bills, bank_transactions] =
      await Promise.all([
        this.syncAccounts(userId, connectionId, accessToken, tenantId),
        this.syncContacts(userId, connectionId, accessToken, tenantId),
        this.syncInvoices(userId, connectionId, accessToken, tenantId),
        this.syncBills(userId, connectionId, accessToken, tenantId),
        this.syncBankTransactions(userId, connectionId, accessToken, tenantId),
      ])

    return { accounts, contacts, invoices, bills, bank_transactions }
  }
}

// Singleton export — don't create a new instance per request
export const xeroService = new XeroService()
