import { Component, ErrorInfo, ReactNode } from 'react';
import { Button } from '../buttons/Button';
import styles from './feedback.module.css';

export interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Unhandled application error caught by ErrorBoundary:', error, errorInfo);
  }

  handleReset = (): void => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <div className={styles.errorBoundaryPage}>
          <div className={styles.errorBoundaryCard}>
            <div className={styles.errorBoundaryIcon}>⚠️</div>
            <h2 className={styles.errorBoundaryTitle}>Something went wrong</h2>
            <p className={styles.errorBoundaryMessage}>
              {this.state.error?.message || 'An unexpected rendering error occurred.'}
            </p>
            <Button variant="primary" onClick={this.handleReset}>
              Reload Application
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
