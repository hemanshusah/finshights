import { withAuth } from '@/lib/api/withAuth'
import { ok, internalError } from '@/lib/api/response'
import { createServerClient } from '@/lib/supabase/server'

// GET /api/v1/xero/sync-runs
// Requires auth. Returns sync history for the authenticated user.
// Ordered newest first.
//
// Queryable independently:
//   curl http://localhost:3000/api/v1/xero/sync-runs \
//     -H "Cookie: <session_cookie>"
export const GET = withAuth(async (_req, { user }) => {
  const supabase = createServerClient()

  const { data: syncRuns, error } = await supabase
    .from('xero_sync_runs')
    .select(
      'id, started_at, completed_at, status, records_synced, error_message, connection_id',
    )
    .eq('user_id', user.id)
    .order('started_at', { ascending: false })
    .limit(50)

  if (error) {
    console.error('[xero/sync-runs] Query failed:', error.message)
    return internalError('Failed to retrieve sync runs')
  }

  return ok({ syncRuns: syncRuns ?? [] })
})
