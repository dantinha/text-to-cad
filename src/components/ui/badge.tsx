import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] leading-none font-medium tracking-tight',
  {
    variants: {
      variant: {
        default: 'border-[#2A2E37] bg-[#1C1F26] text-[#D1D5DB]',
        accent: 'border-[#F97316]/45 bg-[#F97316]/15 text-[#FDBA74]',
        success: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
        muted: 'border-[#2A2E37] bg-[#14161A] text-[#9CA3AF]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
