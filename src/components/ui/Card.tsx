import { twMerge } from 'tailwind-merge'

// ============================================================
// Card — Untitled UI design system card component
// ============================================================

interface CardProps {
  children: React.ReactNode
  className?: string
  padding?: 'sm' | 'md' | 'lg'
}

interface CardHeaderProps {
  title: string
  description?: string
  action?: React.ReactNode
}

interface CardContentProps {
  children: React.ReactNode
  className?: string
}

const paddingClasses = {
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
}

export function Card({ children, className, padding = 'md' }: CardProps) {
  return (
    <div
      className={twMerge(
        'bg-white rounded-xl border border-gray-200 shadow-sm',
        paddingClasses[padding],
        className,
      )}
    >
      {children}
    </div>
  )
}

export function CardHeader({ title, description, action }: CardHeaderProps) {
  return (
    <div className="flex items-start justify-between mb-5">
      <div>
        <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
        {description && (
          <p className="mt-1 text-sm text-gray-500">{description}</p>
        )}
      </div>
      {action && <div className="ml-4 flex-shrink-0">{action}</div>}
    </div>
  )
}

export function CardContent({ children, className }: CardContentProps) {
  return <div className={twMerge('', className)}>{children}</div>
}

export function CardDivider() {
  return <hr className="border-gray-200 my-5" />
}
