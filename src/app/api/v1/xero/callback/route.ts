import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'
import { createClient } from '@/lib/supabase/client'
import { encrypt } from '@/lib/crypto/encryption'
import { xeroService } from '@/lib/xero/xeroService'

// GET /api/v1/xero/callback
//
// Xero redirects the user here after they authorize.
// State-based protection (not withAuth) because the user's
// browser session cookie may not be present in a redirect.
// We validate the state to verify the request originated from our app.
//
// Flow:
//  1. Validate state (exists, not expired, not used)
//  2. Exchange code for tokens
//  3. Get tenants
//  4. Encrypt + store connection
//  5. Redirect to /dashboard
export async function GET(req: NextRequest) {
  const supabase = createServerClient()
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'

  const { searchParams } = new URL(req.url)
  const code = searchParams.get('code')
  const state = searchParams.get('state')
  const xeroError = searchParams.get('error')

  // Handle Xero rejections (user clicked "Cancel")
  if (xeroError) {
    console.warn(`[xero/callback] Xero returned error: ${xeroError}`)
    return NextResponse.redirect(`${appUrl}/dashboard?error=xero_denied`)
  }

  if (!code || !state) {
    return NextResponse.redirect(`${appUrl}/dashboard?error=missing_params`)
  }

  // ----------------------------------------------------------
  // 1. Validate state
  // ----------------------------------------------------------
  const { data: oauthState, error: stateError } = await supabase
    .from('xero_oauth_states')
    .select('*')
    .eq('state', state)
    .single()

  if (stateError || !oauthState) {
    console.error('[xero/callback] State not found:', stateError?.message)
    return NextResponse.redirect(`${appUrl}/dashboard?error=invalid_state`)
  }

  if (oauthState.used) {
    console.warn(`[xero/callback] State already used: ${state}`)
    return NextResponse.redirect(`${appUrl}/dashboard?error=state_already_used`)
  }

  if (new Date(oauthState.expires_at) < new Date()) {
    console.warn(`[xero/callback] State expired: ${state}`)
    return NextResponse.redirect(`${appUrl}/dashboard?error=state_expired`)
  }

  // Mark state as used immediately (before token exchange, to prevent replay)
  await supabase
    .from('xero_oauth_states')
    .update({ used: true })
    .eq('id', oauthState.id)

  const userId = oauthState.user_id

  // ----------------------------------------------------------
  // 2 & 3. Exchange code for tokens and get tenants
  // ----------------------------------------------------------
  let tokenSet: {
    access_token: string
    refresh_token: string
    expires_in: number
    token_type: string
  }
  let tenants: Array<{
    tenantId: string
    tenantName: string
    tenantType: string
  }>

  try {
    const result = await xeroService.exchangeCodeRaw(req.url)
    tokenSet = result.tokenSet
    tenants = result.tenants
  } catch (err) {
    console.error(
      '[xero/callback] Token exchange failed:',
      err instanceof Error ? err.message : String(err),
    )
    return NextResponse.redirect(`${appUrl}/dashboard?error=token_exchange_failed`)
  }

  if (!tenants || tenants.length === 0) {
    console.error('[xero/callback] No tenants returned after token exchange')
    return NextResponse.redirect(`${appUrl}/dashboard?error=no_tenants`)
  }

  // ----------------------------------------------------------
  // 4. Select tenant
  // For Phase 1: auto-select if one tenant; redirect to selection if multiple.
  // (Multi-tenant selection UI can be added later — for now,
  //  we take the first and document this as the current behaviour.)
  // ----------------------------------------------------------
  const selectedTenant = tenants[0]

  if (tenants.length > 1) {
    // TODO Phase 1.5: Implement tenant selection UI.
    // For now, auto-select the first tenant and log a warning.
    console.warn(
      `[xero/callback] User ${userId} has ${tenants.length} tenants. ` +
        `Auto-selecting first: ${selectedTenant.tenantName} (${selectedTenant.tenantId})`,
    )
  }

  // ----------------------------------------------------------
  // 5. Encrypt tokens + upsert connection in Supabase
  // ----------------------------------------------------------
  try {
    const accessTokenEncrypted = encrypt(tokenSet.access_token)
    const refreshTokenEncrypted = encrypt(tokenSet.refresh_token)
    const tokenExpiresAt = new Date(
      Date.now() + (tokenSet.expires_in ?? 1800) * 1000,
    ).toISOString()

    const { error: upsertError } = await supabase
      .from('xero_connections')
      .upsert(
        {
          user_id: userId,
          tenant_id: selectedTenant.tenantId,
          tenant_name: selectedTenant.tenantName,
          tenant_type: selectedTenant.tenantType,
          access_token_encrypted: accessTokenEncrypted,
          refresh_token_encrypted: refreshTokenEncrypted,
          token_expires_at: tokenExpiresAt,
          scopes: [
            'openid',
            'profile',
            'email',
            'accounting.transactions.read',
            'accounting.contacts.read',
            'accounting.settings.read',
            'offline_access',
          ],
          status: 'active',
          connected_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: 'user_id,tenant_id',
        },
      )

    if (upsertError) {
      console.error('[xero/callback] Failed to store connection:', upsertError.message)
      return NextResponse.redirect(`${appUrl}/dashboard?error=storage_failed`)
    }

    console.log(
      `[xero/callback] Connection stored for user ${userId}, tenant ${selectedTenant.tenantId}`,
    )
  } catch (err) {
    console.error(
      '[xero/callback] Encryption/storage error:',
      err instanceof Error ? err.message : String(err),
    )
    return NextResponse.redirect(`${appUrl}/dashboard?error=storage_failed`)
  }

  // Success — redirect to dashboard
  return NextResponse.redirect(`${appUrl}/dashboard?connected=true`)
}
