import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--color-terracotta)] text-[#fffdf9] hover:bg-[var(--color-terracotta-dark)] border border-transparent shadow-sm',
  secondary:
    'bg-[#fffdf9] text-[var(--color-ink)] hover:bg-[var(--color-parchment)] border border-[var(--color-linen)]',
  ghost:
    'bg-transparent text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-parchment)] border border-transparent',
  danger:
    'bg-[#fffdf9] text-[var(--color-danger)] hover:bg-[#fbefee] border border-[#e3c3c1]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] px-3 py-1.5 text-sm rounded-[8px]',
  md: 'min-h-[44px] px-4 py-2 text-[15px] rounded-[8px]',
  lg: 'min-h-[50px] px-6 py-3 text-base rounded-[10px]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
