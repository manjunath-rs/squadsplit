import { cva, type VariantProps } from 'class-variance-authority'

export { default as Button } from './Button.vue'

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all active:translate-y-[0.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 cursor-pointer [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground border border-black/10 dark:border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-primary-strong',
        destructive:
          'bg-destructive text-destructive-foreground border border-black/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-destructive/90',
        outline:
          'border border-border bg-card text-foreground matte-card hover:bg-accent hover:text-accent-foreground',
        secondary:
          'bg-secondary text-secondary-foreground border border-border/70 hover:bg-accent',
        soft:
          'bg-primary/10 text-primary border border-primary/20 hover:bg-primary/18',
        subtle:
          'bg-muted text-foreground border border-border hover:bg-accent',
        success:
          'bg-[#1e7a48] text-white border border-black/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] hover:bg-[#17643a] dark:bg-[#34a867] dark:text-[#072417] dark:hover:bg-[#44ba78]',
        ghost:
          'hover:bg-accent hover:text-accent-foreground',
        link:
          'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2',
        xs: 'h-7 rounded-md px-2.5 text-xs gap-1.5',
        sm: 'h-8 rounded-lg px-3 text-xs gap-1.5',
        md: 'h-9 px-4 py-2 text-sm',
        lg: 'h-10 rounded-lg px-5 text-sm',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export type ButtonVariants = VariantProps<typeof buttonVariants>
