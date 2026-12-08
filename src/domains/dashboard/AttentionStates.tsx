import React from 'react';
import styles from './thingsThatNeedAttention.module.css';
import { SkeletonText } from '../../components/feedback/Skeleton';
import { CheckIcon } from '../../components/icons/ActionIcons';

/**
 * Loading and zero states for the Things That Need Attention card.
 * While loading, a small skeleton is shown instead of "all caught up",
 * and the summary chips are not rendered as zero.
 */
export const AttentionLoading: React.FC = () => (
  <div className={styles.loadingState} role="status" aria-label="Loading attention items">
    <SkeletonText width="72%" height="16px" />
    <SkeletonText width="55%" height="16px" />
    <SkeletonText width="64%" height="16px" />
  </div>
);

export const AttentionZeroState: React.FC = () => (
  <div className={styles.zeroState}>
    <div className={styles.zeroIcon}><CheckIcon size={16} /></div>
    <div>
      <h4 className={styles.zeroTitle}>You&apos;re all caught up!</h4>
      <p className={styles.zeroSubtitle}>No pending administrative actions.</p>
    </div>
  </div>
);
