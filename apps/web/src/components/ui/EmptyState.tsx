import React from 'react';

export const Skeleton: React.FC<{ className?: string }> = ({ className = 'h-12 w-full' }) => {
  return <div aria-hidden="true" className={`animate-pulse rounded-xl bg-elevated ${className}`} />;
};

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ icon, title, description, action }) => {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-subtle bg-surface/80 px-6 py-12 text-center shadow-card">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-tint text-[#256b4c] dark:text-[#98d8b7]">
        {icon}
      </div>
      <h3 className="mt-4 text-base font-semibold text-ink-primary">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-ink-secondary">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
};
