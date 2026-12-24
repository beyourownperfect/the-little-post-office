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
    'bg-[#8e1b22] text-[#fff7eb] hover:bg-[#6f1218] border border-[#c49a48]/55 shadow-sm',
  secondary:
    'bg-[#fbf4e4] text-[#1c1b18] hover:bg-[#eedfbe] border border-[#c49a48]/75 shadow-sm',
  ghost:
    'bg-transparent text-[#5c4e3c] hover:text-[#1c1b18] hover:bg-[#e8d7b6]/70 border border-transparent',
  danger:
    'bg-[#fbf4e4] text-[#9a1b21] hover:bg-[#f6dfdf] border border-[#d6989b]',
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
