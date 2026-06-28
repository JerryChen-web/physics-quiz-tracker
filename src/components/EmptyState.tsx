import type { ReactNode } from 'react';

interface EmptyStateProps {
  title: string;
  message?: string;
  children?: ReactNode;
}

export default function EmptyState({ title, message, children }: EmptyStateProps) {
  return (
    <section className="empty-state">
      <div className="empty-state-mark">P</div>
      <h2>{title}</h2>
      {message && <p>{message}</p>}
      {children && <div className="empty-state-actions">{children}</div>}
    </section>
  );
}
