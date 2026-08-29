import { randomBytes } from 'crypto'
import { withAuth } from '@/lib/api/withAuth'
import { ok, internalError } from '@/lib/api/response'
import { createServerClient } from '@/lib/supabase/server'
import { xeroService } from '@/lib/xero/xeroService'

// GET /api/v1/xero/connect
// Requires auth. Generates a secure state token, stores it,
// returns the Xero authorization URL for the frontend to redirect to.
//
// The "Connect Xero" button calls this endpoint, then redirects
// the browser to the returned authUrl.
export const GET = withAuth(async (_req, { user }) => {
  try {
    const supabase = createServerClient()

    // Generate cryptographically random state (32 bytes = 64 hex chars)
    const state = randomBytes(32).toString('hex')

    // Store state server-side with 10-minute expiry for CSRF validation
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()

    const { error: stateError } = await supabase
      .from('xero_oauth_states')
      .insert({
        state,
        user_id: user.id,
        expires_at: expiresAt,
        used: false,
      })

    if (stateError) {
      console.error('[xero/connect] Failed to store OAuth state:', stateError.message)
      return internalError('Failed to initiate Xero connection')
    }

    // Build the Xero authorization URL
    const authUrl = await xeroService.buildAuthUrl(state)

    console.log(`[xero/connect] Initiated OAuth for user ${user.id}`)

    return ok({ authUrl })
  } catch (err) {
    console.error('[xero/connect] Error:', err instanceof Error ? err.message : String(err))
    return internalError('Failed to initiate Xero connection')
  }
})
