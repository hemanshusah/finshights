import { twMerge } from 'tailwind-merge'

// ============================================================
// Badge — Untitled UI design system badge component
// ============================================================

type BadgeVariant = 'gray' | 'brand' | 'success' | 'warning' | 'error'
type BadgeSize = 'sm' | 'md' | 'lg'

interface BadgeProps {
  variant?: BadgeVariant
  size?: BadgeSize
  dot?: boolean
  children: React.ReactNode
  className?: string
}

const variantClasses: Record<BadgeVariant, string> = {
  gray: 'bg-gray-50 text-gray-700 ring-1 ring-inset ring-gray-200',
  brand: 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200',
  success: 'bg-success-50 text-success-700 ring-1 ring-inset ring-success-200',
  warning: 'bg-warning-50 text-warning-700 ring-1 ring-inset ring-warning-200',
  error: 'bg-error-50 text-error-700 ring-1 ring-inset ring-error-200',
}

const dotClasses: Record<BadgeVariant, string> = {
  gray: 'bg-gray-400',
  brand: 'bg-brand-500',
  success: 'bg-success-500',
  warning: 'bg-warning-500',
  error: 'bg-error-500',
}

const sizeClasses: Record<BadgeSize, string> = {
  sm: 'px-1.5 py-0.5 text-xs',
  md: 'px-2 py-0.5 text-xs',
  lg: 'px-2.5 py-0.5 text-sm',
}

export function Badge({
  variant = 'gray',
  size = 'md',
  dot = false,
  children,
  className,
}: BadgeProps) {
  return (
    <span
      className={twMerge(
        'inline-flex items-center gap-1.5 rounded-full font-medium',
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
    >
      {dot && (
        <span
          className={twMerge('h-1.5 w-1.5 rounded-full', dotClasses[variant])}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  )
}
