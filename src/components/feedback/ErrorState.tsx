import React from 'react';
import styles from './feedback.module.css';
import { Button } from '../buttons/Button';

export interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'An error occurred',
  message = 'Failed to load data. Please check your connection and try again.',
  onRetry,
}) => {
  return (
    <div className={styles.centerContainer} role="alert">
      <h3 className={styles.errorTitle}>{title}</h3>
      <p className={onRetry ? styles.errorDescWithAction : styles.errorDesc}>{message}</p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          Try Again
        </Button>
      )}
    </div>
  );
};
