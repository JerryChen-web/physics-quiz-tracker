import type { ButtonHTMLAttributes } from 'react';

type PrimaryButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

export default function PrimaryButton({ className = '', type = 'button', ...props }: PrimaryButtonProps) {
  return <button className={['primary-button', className].filter(Boolean).join(' ')} type={type} {...props} />;
}
