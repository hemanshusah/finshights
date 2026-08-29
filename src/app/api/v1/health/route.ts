import { NextResponse } from 'next/server'

// GET /api/v1/health
// Public — no auth required.
// Used to verify the API layer is reachable and the correct shape
// is returned. Test with: curl http://localhost:3000/api/v1/health
export async function GET() {
  return NextResponse.json({
    data: {
      status: 'ok',
      version: 'v1',
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV ?? 'unknown',
    },
    error: null,
  })
}
