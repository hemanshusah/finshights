import { withAuth } from '@/lib/api/withAuth'
import { ok, created, internalError, err } from '@/lib/api/response'
import { createServerClient } from '@/lib/supabase/server'
import { xeroService } from '@/lib/xero/xeroService'
import { XeroTokenError } from '@/types/xero'

// POST /api/v1/xero/sync
// Requires auth. Triggers a full raw data sync from Xero.
// Creates a xero_sync_runs audit row for every attempt.
// Upserts all records — re-running is safe, no duplicates.
//
// Callable independently of the UI:
//   curl -X POST http://localhost:3000/api/v1/xero/sync \
//     -H "Cookie: <session_cookie>"
export const POST = withAuth(async (_req, { user }) => {
  const supabase = createServerClient()

  // Check there is an active connection first
  const { data: connection, error: connError } = await supabase
    .from('xero_connections')
    .select('id, status, tenant_name')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .single()

  if (connError || !connection) {
    return err(
      'No active Xero connection. Please connect Xero first.',
      'XERO_NOT_CONNECTED',
      400,
    )
  }

  // Create sync run row
  const { data: syncRun, error: runError } = await supabase
    .from('xero_sync_runs')
    .insert({
      user_id: user.id,
      connection_id: connection.id,
      started_at: new Date().toISOString(),
      status: 'running',
    })
    .select()
    .single()

  if (runError || !syncRun) {
    console.error('[xero/sync] Failed to create sync run:', runError?.message)
    return internalError('Failed to start sync')
  }

  const syncRunId = syncRun.id
  console.log(`[xero/sync] Sync run ${syncRunId} started for user ${user.id}`)

  try {
    // Run the full sync
    const counts = await xeroService.runFullSync(user.id)

    // Update sync run to completed
    await supabase
      .from('xero_sync_runs')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString(),
        records_synced: counts,
      })
      .eq('id', syncRunId)

    console.log(`[xero/sync] Sync run ${syncRunId} completed:`, counts)

    return ok({
      syncRunId,
      status: 'completed',
      counts,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)

    // Update sync run to failed
    await supabase
      .from('xero_sync_runs')
      .update({
        status: 'failed',
        completed_at: new Date().toISOString(),
        error_message: message,
      })
      .eq('id', syncRunId)

    console.error(`[xero/sync] Sync run ${syncRunId} failed:`, message)

    // Surface the right error code to the client
    if (error instanceof XeroTokenError) {
      if (error.code === 'REVOKED' || error.code === 'EXPIRED') {
        return err(
          'Your Xero connection has expired. Please reconnect.',
          'XERO_NEEDS_RECONNECT',
          401,
        )
      }
      return err(
        'Xero authentication error. Please reconnect.',
        'XERO_AUTH_ERROR',
        401,
      )
    }

    return internalError('Sync failed. Check sync runs for details.')
  }
})
