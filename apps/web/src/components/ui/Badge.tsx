import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
  className?: string;
}

const variantMap: Record<NonNullable<BadgeProps['variant']>, string> = {
  neutral: 'bg-elevated text-ink-secondary border-subtle',
  accent:
    'bg-accent-tint text-[#256b4c] dark:text-[#98d8b7] border-accent/25',
  success:
    'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30',
  warning:
    'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
  danger:
    'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
};

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'neutral',
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-xs font-medium ${variantMap[variant]} ${className}`}
    >
      {children}
    </span>
  );
};
