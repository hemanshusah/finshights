'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button, Card, CardHeader, CardContent, Badge } from '@/components/ui'
import type { SyncRun, XeroConnectionStatus } from '@/types/xero'

// ============================================================
// Dashboard — Xero connection management
//
// Shows: connection status, Connect/Disconnect buttons,
// Sync Now button, sync run history.
//
// All actions call the /api/v1/... endpoints — no business
// logic lives in this component.
// ============================================================

interface XeroConnectionInfo {
  id: string
  tenant_name: string
  status: XeroConnectionStatus
  connected_at: string
  token_expires_at: string
}

export default function DashboardPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()

  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [connection, setConnection] = useState<XeroConnectionInfo | null>(null)
  const [syncRuns, setSyncRuns] = useState<SyncRun[]>([])
  const [loadingConnection, setLoadingConnection] = useState(true)
  const [connectingXero, setConnectingXero] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // Show toast from URL params (e.g., after OAuth callback redirect)
  useEffect(() => {
    const connected = searchParams.get('connected')
    const error = searchParams.get('error')

    if (connected === 'true') {
      showToast('success', 'Xero connected successfully!')
      // Clean up URL
      router.replace('/dashboard')
    } else if (error) {
      const errorMessages: Record<string, string> = {
        xero_denied: 'Xero authorization was cancelled.',
        invalid_state: 'Invalid OAuth state. Please try connecting again.',
        state_expired: 'Authorization session expired. Please try again.',
        token_exchange_failed: 'Failed to complete authorization. Please try again.',
        no_tenants: 'No Xero organisations found. Please check your Xero account.',
        storage_failed: 'Failed to save connection. Please try again.',
        missing_params: 'Authorization response was incomplete. Please try again.',
      }
      showToast('error', errorMessages[error] ?? 'An error occurred. Please try again.')
      router.replace('/dashboard')
    }
  }, [searchParams, router])

  // Load user + connection on mount
  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    setLoadingConnection(true)

    // Get current user
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      router.push('/login')
      return
    }
    setUserEmail(user.email ?? null)

    // Get connection status
    await refreshConnection()

    // Get sync runs
    await refreshSyncRuns()

    setLoadingConnection(false)
  }

  async function refreshConnection() {
    const res = await fetch('/api/v1/xero/sync-runs')
    // Get connection status from Supabase directly (it's our data)
    const { data: conn } = await supabase
      .from('xero_connections')
      .select('id, tenant_name, status, connected_at, token_expires_at')
      .neq('status', 'disconnected')
      .single()

    setConnection(conn ?? null)
  }

  async function refreshSyncRuns() {
    const res = await fetch('/api/v1/xero/sync-runs')
    if (res.ok) {
      const json = await res.json()
      setSyncRuns(json.data?.syncRuns ?? [])
    }
  }

  function showToast(type: 'success' | 'error', message: string) {
    setToast({ type, message })
    setTimeout(() => setToast(null), 5000)
  }

  async function handleConnect() {
    setConnectingXero(true)
    try {
      const res = await fetch('/api/v1/xero/connect')
      const json = await res.json()

      if (json.data?.authUrl) {
        // Redirect browser to Xero's OAuth consent screen
        window.location.href = json.data.authUrl
      } else {
        showToast('error', json.error?.message ?? 'Failed to initiate Xero connection')
        setConnectingXero(false)
      }
    } catch {
      showToast('error', 'Network error. Please try again.')
      setConnectingXero(false)
    }
  }

  async function handleDisconnect() {
    if (!confirm('Are you sure you want to disconnect Xero? Your synced data will be retained for 30 days.')) {
      return
    }

    setDisconnecting(true)
    try {
      const res = await fetch('/api/v1/xero/disconnect', { method: 'POST' })
      const json = await res.json()

      if (res.ok) {
        setConnection(null)
        setSyncRuns([])
        showToast('success', 'Xero disconnected successfully.')
      } else {
        showToast('error', json.error?.message ?? 'Failed to disconnect.')
      }
    } catch {
      showToast('error', 'Network error. Please try again.')
    } finally {
      setDisconnecting(false)
    }
  }

  async function handleSync() {
    setSyncing(true)
    try {
      const res = await fetch('/api/v1/xero/sync', { method: 'POST' })
      const json = await res.json()

      if (res.ok) {
        const counts = json.data?.counts
        showToast(
          'success',
          `Sync complete! Accounts: ${counts?.accounts ?? 0}, Contacts: ${counts?.contacts ?? 0}, Invoices: ${counts?.invoices ?? 0}, Bills: ${counts?.bills ?? 0}, Transactions: ${counts?.bank_transactions ?? 0}`,
        )
        await refreshSyncRuns()
      } else if (res.status === 401 && json.error?.code === 'XERO_NEEDS_RECONNECT') {
        showToast('error', 'Your Xero connection has expired. Please reconnect.')
        await refreshConnection()
      } else {
        showToast('error', json.error?.message ?? 'Sync failed. Check sync history for details.')
      }
    } catch {
      showToast('error', 'Network error. Please try again.')
    } finally {
      setSyncing(false)
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const connectionStatusBadge = () => {
    if (!connection) {
      return <Badge variant="gray" dot>Not connected</Badge>
    }
    if (connection.status === 'active') {
      return <Badge variant="success" dot>Connected</Badge>
    }
    if (connection.status === 'needs_reconnect') {
      return <Badge variant="warning" dot>Needs reconnect</Badge>
    }
    return <Badge variant="gray" dot>Disconnected</Badge>
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Nav */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-brand-600 rounded-lg flex items-center justify-center">
              <span className="text-white text-sm font-bold">F</span>
            </div>
            <span className="font-semibold text-gray-900">Finsights</span>
          </div>
          <div className="flex items-center gap-4">
            {userEmail && (
              <span className="text-sm text-gray-500">{userEmail}</span>
            )}
            <Button variant="ghost" size="sm" onPress={handleSignOut}>
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8 space-y-6">
        {/* Page title */}
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage your Xero connection and data sync.
          </p>
        </div>

        {/* Toast notification */}
        {toast && (
          <div
            className={`rounded-xl px-4 py-3 text-sm font-medium ${
              toast.type === 'success'
                ? 'bg-success-50 border border-success-200 text-success-700'
                : 'bg-error-50 border border-error-200 text-error-700'
            }`}
          >
            {toast.message}
          </div>
        )}

        {/* Xero connection card */}
        <Card>
          <CardHeader
            title="Xero Connection"
            description="Connect your Xero organisation to sync accounting data."
            action={connectionStatusBadge()}
          />
          <CardContent>
            {loadingConnection ? (
              <div className="text-sm text-gray-400">Loading…</div>
            ) : connection ? (
              <div className="space-y-4">
                <div className="rounded-lg bg-gray-50 border border-gray-200 px-4 py-3">
                  <p className="text-sm font-medium text-gray-900">{connection.tenant_name}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Connected {new Date(connection.connected_at).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex gap-3">
                  <Button
                    variant="primary"
                    size="md"
                    loading={syncing}
                    onPress={handleSync}
                    isDisabled={connection.status === 'needs_reconnect' || syncing || disconnecting}
                  >
                    {syncing ? 'Syncing…' : 'Sync now'}
                  </Button>

                  {connection.status === 'needs_reconnect' && (
                    <Button
                      variant="secondary"
                      size="md"
                      loading={connectingXero}
                      onPress={handleConnect}
                      isDisabled={connectingXero}
                    >
                      Reconnect Xero
                    </Button>
                  )}

                  <Button
                    variant="ghost"
                    size="md"
                    loading={disconnecting}
                    onPress={handleDisconnect}
                    isDisabled={syncing || disconnecting}
                    className="text-error-600 hover:text-error-700 hover:bg-error-50"
                  >
                    Disconnect
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                variant="primary"
                size="md"
                loading={connectingXero}
                onPress={handleConnect}
                isDisabled={connectingXero}
              >
                {connectingXero ? 'Redirecting to Xero…' : 'Connect Xero'}
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Sync history card */}
        {syncRuns.length > 0 && (
          <Card>
            <CardHeader
              title="Sync History"
              description="A record of every sync attempt."
            />
            <CardContent>
              <div className="space-y-2">
                {syncRuns.map((run) => (
                  <div
                    key={run.id}
                    className="flex items-center justify-between py-3 border-b border-gray-100 last:border-0"
                  >
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {run.status === 'completed' && run.records_synced
                          ? `${Object.values(run.records_synced as unknown as Record<string, number>).reduce((a, b) => a + b, 0)} records synced`
                          : run.status === 'running'
                          ? 'Syncing…'
                          : 'Sync failed'}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {new Date(run.started_at).toLocaleString()}
                      </p>
                      {run.error_message && (
                        <p className="text-xs text-error-600 mt-0.5">{run.error_message}</p>
                      )}
                    </div>
                    <Badge
                      variant={
                        run.status === 'completed'
                          ? 'success'
                          : run.status === 'running'
                          ? 'brand'
                          : 'error'
                      }
                    >
                      {run.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  )
}
