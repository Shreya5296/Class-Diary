import React from 'react';
import styles from './pageCard.module.css';

export type PageCardPadding = 'none' | 'sm' | 'md' | 'lg';

export interface PageCardProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'section' | 'div' | 'article';
  padding?: PageCardPadding;
  children: React.ReactNode;
}

const PADDING_CLASS: Record<PageCardPadding, string> = {
  none: styles.padNone,
  sm: styles.padSm,
  md: styles.padMd,
  lg: styles.padLg,
};

export const PageCard: React.FC<PageCardProps> = ({
  as = 'section',
  padding = 'md',
  className = '',
  children,
  ...rest
}) => {
  const Tag = as;
  return (
    <Tag data-glass-card="true" data-doodle-avoid="true" className={`${styles.card} ${PADDING_CLASS[padding]} ${className}`.trim()} {...rest}>
      {children}
    </Tag>
  );
};
