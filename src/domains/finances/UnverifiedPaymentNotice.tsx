import React, { useState } from 'react';
import { Button } from '../../components/buttons/Button';
import { formatCurrency } from '../../lib/currencyFormat';
import { ErrorPersistenceClass } from './paymentIdempotency';
import { formatPaymentAge } from './paymentAge';
import styles from './financesPage.module.css';

export interface UnverifiedPaymentNoticeProps {
  amount: number;
  currency: string;
  studentName: string;
  persistenceClass?: ErrorPersistenceClass;
  dispatchedAt?: number;
  onRetry: () => void;
  onDismiss: () => void;
  isRetrying?: boolean;
}

export const UnverifiedPaymentNotice: React.FC<UnverifiedPaymentNoticeProps> = ({
  amount, currency, studentName, persistenceClass = 'AMBIGUOUS_OUTCOME',
  dispatchedAt, onRetry, onDismiss, isRetrying = false,
}) => {
  const [acknowledged, setAcknowledged] = useState(false);
  const formatted = formatCurrency(amount, true, currency);
  const isAlreadyPersisted = persistenceClass === 'ALREADY_PERSISTED';
  const ageInfo = formatPaymentAge(dispatchedAt || Date.now());

  return (
    <div className={styles.unverifiedBox} role="alert" aria-live="assertive">
      <div className={styles.unverifiedTitle}>
        {isAlreadyPersisted ? '✓ Payment Recorded in Sheet (Completion Interrupted)' : '⚠️ Ambiguous Payment Status (Network Timeout)'}
      </div>
      <p className={styles.unverifiedDesc}>
        {isAlreadyPersisted ? (
          <>A payment of <strong>{formatted}</strong> for <strong>{studentName}</strong> was already inserted into Google Sheets. Durable completion persistence failed (<code>DURABLE_PERSIST_FAILED</code>). <strong>Do not re-dispatch.</strong></>
        ) : (
          <>A payment of <strong>{formatted}</strong> for <strong>{studentName}</strong> was dispatched {ageInfo.formatted}, but server confirmation was not received. It <strong>may or may not</strong> be recorded in Google Sheets.</>
        )}
      </p>
      {ageInfo.isOld && !isAlreadyPersisted && (
        <div className={styles.unverifiedOld}>
          ⚠️ This attempt was dispatched <strong>{ageInfo.formatted}</strong>. Server-side outcome remains unconfirmed. Before re-dispatching, inspect Google Sheets manually, as server intent may have expired or been evicted.
        </div>
      )}
      <div className={isAlreadyPersisted ? styles.unverifiedSuccess : styles.unverifiedDetail}>
        {isAlreadyPersisted ? (
          <>This transaction is already committed to Google Sheets. Re-submitting or re-dispatching will append a duplicate row. Clear this alert once verified.</>
        ) : (
          <><strong>Re-dispatch is a write operation, not a verification query.</strong> If backend intent was lost, re-dispatching will append a duplicate row. <strong>Dismissal only removes local tracking</strong>; it does not cancel or reverse any server transaction.</>
        )}
      </div>
      {!isAlreadyPersisted && (
        <label className={styles.unverifiedCheck}>
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
            style={{ cursor: 'pointer', marginTop: '2px' }}
          />
          <span>
            I have checked the Google Sheet payment ledger, understand that dismissal only removes local browser tracking and does not cancel server transactions, and accept duplicate risks.
          </span>
        </label>
      )}
      <div className={styles.unverifiedBtns}>
        {isAlreadyPersisted ? (
          <Button variant="primary" size="sm" type="button" onClick={onDismiss}>
            Acknowledge &amp; Clear Alert
          </Button>
        ) : (
          <>
            <Button variant="primary" size="sm" type="button" onClick={onRetry} isLoading={isRetrying}>
              Re-dispatch Original Request (Same Key)
            </Button>
            <Button variant="danger" size="sm" type="button" onClick={onDismiss} disabled={!acknowledged || isRetrying}>
              Dismiss Local Alert (Tracking Only)
            </Button>
          </>
        )}
      </div>
    </div>
  );
};
