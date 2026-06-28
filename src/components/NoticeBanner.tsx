import type { ReactNode } from 'react';

interface NoticeBannerProps {
  title?: string;
  children: ReactNode;
  variant?: 'info' | 'warning' | 'error' | 'success';
}

export default function NoticeBanner({ title, children, variant = 'info' }: NoticeBannerProps) {
  return (
    <section className={['notice-banner', `notice-${variant}`].join(' ')}>
      {title && <strong>{title}</strong>}
      <div>{children}</div>
    </section>
  );
}
