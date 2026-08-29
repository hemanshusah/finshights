import { NextRequest, NextResponse } from 'next/server'
import type { User } from '@supabase/supabase-js'
import { createServerClient } from '@/lib/supabase/server'
import { unauthorized } from '@/lib/api/response'

// ============================================================
// Auth middleware for API routes
//
// Usage:
//   export const GET = withAuth(async (req, ctx) => {
//     const { user, supabase } = ctx
//     // user.id is guaranteed valid
//   })
//
// Returns 401 { data: null, error: { code: 'UNAUTHORIZED' } }
// if no valid Supabase session is present.
// ============================================================

type AuthContext = {
  user: User
  supabase: ReturnType<typeof createServerClient>
}

type AuthenticatedHandler = (
  req: NextRequest,
  ctx: AuthContext,
) => Promise<NextResponse>

export function withAuth(handler: AuthenticatedHandler) {
  return async (req: NextRequest): Promise<NextResponse> => {
    const supabase = createServerClient()

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser()

    if (error || !user) {
      return unauthorized()
    }

    return handler(req, { user, supabase })
  }
}
