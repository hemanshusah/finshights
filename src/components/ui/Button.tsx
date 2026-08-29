import { twMerge } from 'tailwind-merge'
import {
  Button as AriaButton,
  type ButtonProps as AriaButtonProps,
} from 'react-aria-components'

// ============================================================
// Button — Untitled UI design system button component
// Built on react-aria-components for full accessibility.
// ============================================================

type Variant = 'primary' | 'secondary' | 'ghost' | 'destructive'
type Size = 'sm' | 'md' | 'lg' | 'xl'

interface ButtonProps extends AriaButtonProps {
  variant?: Variant
  size?: Size
  loading?: boolean
  children?: React.ReactNode
  className?: string
}

const variantClasses: Record<Variant, string> = {
  primary:
    'bg-brand-600 text-white shadow-xs hover:bg-brand-700 pressed:bg-brand-800 disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none',
  secondary:
    'bg-white text-gray-700 shadow-xs ring-1 ring-inset ring-gray-300 hover:bg-gray-50 pressed:bg-gray-100 disabled:bg-white disabled:text-gray-400',
  ghost:
    'bg-transparent text-gray-600 hover:bg-gray-50 hover:text-gray-700 pressed:bg-gray-100 disabled:text-gray-400',
  destructive:
    'bg-error-600 text-white shadow-xs hover:bg-error-700 pressed:bg-error-800 disabled:bg-gray-100 disabled:text-gray-400',
}

const sizeClasses: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-sm gap-1.5',
  md: 'h-10 px-4 text-sm gap-1.5',
  lg: 'h-11 px-4.5 text-base gap-2',
  xl: 'h-12 px-5 text-base gap-2',
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  children,
  className,
  isDisabled,
  ...props
}: ButtonProps) {
  return (
    <AriaButton
      isDisabled={isDisabled || loading}
      className={twMerge(
        // Base styles
        'inline-flex items-center justify-center rounded-lg font-semibold',
        'transition-colors duration-100',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
        'cursor-pointer disabled:cursor-not-allowed',
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    >
      {loading ? (
        <>
          <svg
            className="animate-spin -ml-1 mr-2 h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
            />
          </svg>
          Loading…
        </>
      ) : (
        children
      )}
    </AriaButton>
  )
}
