import { cva, type VariantProps } from 'class-variance-authority'

export { default as Badge } from './Badge.vue'

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        default:
          'border-primary/25 bg-primary/15 text-primary',
        secondary:
          'border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80',
        destructive:
          'border-rose-500/25 bg-rose-500/15 text-rose-600 dark:text-rose-400',
        success:
          'border-emerald-500/25 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
        warning:
          'border-amber-500/25 bg-amber-500/15 text-amber-600 dark:text-amber-400',
        outline:
          'border-border bg-background/60 text-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export type BadgeVariants = VariantProps<typeof badgeVariants>
