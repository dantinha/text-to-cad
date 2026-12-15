import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes, Ref } from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F97316] disabled:pointer-events-none disabled:opacity-45 cursor-pointer',
  {
    variants: {
      variant: {
        primary:
          'bg-[#F97316] text-[#0B0C0E] font-semibold hover:bg-[#FB923C] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]',
        secondary:
          'border border-[#2A2E37] bg-[#1C1F26] text-[#F3F4F6] hover:border-[#3A404D] hover:bg-[#242832]',
        ghost: 'text-[#9CA3AF] hover:bg-[#1C1F26] hover:text-[#F3F4F6]',
        outline:
          'border border-[#2A2E37] bg-[#14161A] text-[#D1D5DB] hover:border-[#F97316]/60 hover:text-[#F3F4F6]',
        active: 'border border-[#F97316]/60 bg-[#F97316]/15 text-[#FDBA74]',
      },
      size: {
        sm: 'h-7 px-2.5 text-[11px]',
        md: 'h-8 px-3 text-xs',
        lg: 'h-9 px-4 text-xs',
        icon: 'h-8 w-8 p-0',
      },
    },
    defaultVariants: {
      variant: 'secondary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  ref?: Ref<HTMLButtonElement>;
}

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  );
}
