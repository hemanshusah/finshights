import { createBrowserClient } from '@supabase/ssr'

// ============================================================
// Supabase browser client
// Use in Client Components only.
// Uses the publishable (anon) key — safe for the browser.
// ============================================================

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  )
}
