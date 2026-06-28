interface StatCardProps {
  label: string;
  value: string | number;
  helper?: string;
  tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger';
}

export default function StatCard({ label, value, helper, tone = 'neutral' }: StatCardProps) {
  return (
    <article className={['stat-card', tone !== 'neutral' ? `tone-${tone}` : ''].filter(Boolean).join(' ')}>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
      {helper && <span className="stat-helper">{helper}</span>}
    </article>
  );
}
