import React from 'react';
import styles from './Button.module.css';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'danger'
  | 'outline'
  | 'ghost'
  | 'successOutline'
  | 'dangerOutline'
  | 'infoOutline'
  | 'neutral';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  isLoading?: boolean;
  loadingText?: string;
  href?: string;
  target?: string;
  rel?: string;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  loadingText = 'Saving…',
  disabled,
  className = '',
  href,
  target,
  rel,
  ...props
}) => {
  const sizeClass = size === 'sm' ? styles.sizeSm : '';
  const cls = `${styles.button} ${styles[variant]} ${sizeClass} ${className}`.replace(/\s+/g, ' ').trim();
  if (href) {
    const anchorProps = props as unknown as React.AnchorHTMLAttributes<HTMLAnchorElement>;
    return (
      <a href={href} target={target} rel={rel} className={cls} {...anchorProps}>
        {children}
      </a>
    );
  }
  return (
    <button className={cls} disabled={disabled || isLoading} {...props}>
      {isLoading ? loadingText : children}
    </button>
  );
};
