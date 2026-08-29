import { withAuth } from '@/lib/api/withAuth'
import { ok, internalError, err } from '@/lib/api/response'
import { xeroService } from '@/lib/xero/xeroService'

// POST /api/v1/xero/disconnect
// Requires auth. Revokes Xero tokens and marks connection as disconnected.
export const POST = withAuth(async (_req, { user }) => {
  try {
    await xeroService.revokeConnection(user.id)

    console.log(`[xero/disconnect] User ${user.id} disconnected Xero`)

    return ok({ success: true, message: 'Xero account disconnected successfully' })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)

    if (message.includes('No active connection')) {
      return err('No active Xero connection found', 'XERO_NOT_CONNECTED', 404)
    }

    console.error('[xero/disconnect] Error:', message)
    return internalError('Failed to disconnect Xero account')
  }
})
