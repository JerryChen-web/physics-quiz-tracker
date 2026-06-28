import type { ButtonHTMLAttributes } from 'react';

interface SecondaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: 'normal' | 'small';
  tone?: 'neutral' | 'danger';
}

export default function SecondaryButton({
  className = '',
  size = 'normal',
  tone = 'neutral',
  type = 'button',
  ...props
}: SecondaryButtonProps) {
  return (
    <button
      className={[
        'secondary-button',
        size === 'small' ? 'small' : '',
        tone === 'danger' ? 'danger' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      type={type}
      {...props}
    />
  );
}
