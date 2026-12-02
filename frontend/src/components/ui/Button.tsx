import React from 'react';

export type ButtonVariant = 'primary' | 'signal' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-ink text-paper border border-ink hover:opacity-90 active:translate-y-px',
  signal:
    'bg-signal text-signal-ink border border-signal hover:opacity-90 active:translate-y-px',
  secondary:
    'bg-paper-elevated text-ink border border-rule-strong hover:bg-paper-sunken active:translate-y-px',
  ghost:
    'bg-transparent text-ink-muted border border-transparent hover:text-ink hover:bg-paper-sunken',
  danger:
    'bg-crimson-soft text-crimson border border-crimson/40 hover:bg-crimson hover:text-paper',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-2.5 py-1 text-xs gap-1.5',
  md: 'px-3.5 py-2 text-xs gap-2',
  lg: 'px-5 py-2.5 text-sm gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center font-medium tracking-tight rounded-sm transition-all disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
