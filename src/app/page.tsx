import Link from 'next/link'
import { Button } from '@/components/ui'

export default function Home() {
  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="max-w-md w-full mx-auto px-6 text-center">
        {/* Logo / Brand mark */}
        <div className="mb-8">
          <div className="w-12 h-12 bg-brand-600 rounded-xl mx-auto mb-4 flex items-center justify-center">
            <span className="text-white text-xl font-bold">F</span>
          </div>
          <h1 className="text-3xl font-bold text-gray-900">Finsights</h1>
          <p className="mt-3 text-gray-500 text-base">
            Connect your Xero account to get clear, actionable financial insights.
          </p>
        </div>

        <div className="space-y-3">
          <Link href="/login" className="block">
            <Button size="lg" className="w-full">
              Get started
            </Button>
          </Link>
          <Link href="/login" className="block">
            <Button variant="secondary" size="lg" className="w-full">
              Sign in
            </Button>
          </Link>
        </div>

        <p className="mt-8 text-xs text-gray-400">
          Your financial data is encrypted at rest and never shared.
        </p>
      </div>
    </main>
  )
}
