import type { InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'h-8 w-full rounded-md border border-[#2A2E37] bg-[#0B0C0E] px-2.5 text-xs text-[#F3F4F6] placeholder:text-[#9CA3AF] transition-colors focus:border-[#F97316] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#F97316]',
        className,
      )}
      {...props}
    />
  );
}
