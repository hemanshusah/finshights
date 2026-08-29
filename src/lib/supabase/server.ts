import { createClient } from '@supabase/supabase-js'

// ============================================================
// Supabase server client
//
// Uses the service role (secret) key to bypass RLS where needed
// for trusted server-side operations (e.g. writing encrypted
// tokens, sync run management).
//
// NEVER expose this client or its key to the browser.
// NEVER pass this to Client Components.
//
// For user-scoped queries that should respect RLS, use the
// user's JWT instead (via createBrowserClient with the user
// session). But for internal API operations initiated by the
// server, the service client is correct — we enforce
// user scoping in the application layer on top of RLS.
// ============================================================

export function createServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY

  if (!url || !key) {
    throw new Error(
      'Missing Supabase environment variables: NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY',
    )
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}
