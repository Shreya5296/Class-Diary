import React from 'react';
import { PageCard } from '../../components/layout/PageCard';
import formStyles from '../../components/forms/forms.module.css';
import styles from './settingsPage.module.css';

export interface AdminProfileCardProps {
  name: string;
  onNameChange: (val: string) => void;
  email: string;
  profileImage: string | null;
  initials: string;
  onOpenPhotoModal: () => void;
  onRemovePhoto?: () => Promise<void>;
}

export const AdminProfileCard: React.FC<AdminProfileCardProps> = ({
  name,
  onNameChange,
  email,
  profileImage,
  initials,
  onOpenPhotoModal,
}) => {
  return (
    <PageCard padding="lg" className={styles.card}>
      <h3 className={styles.cardTitle}>
        Administrator Profile
      </h3>

      <div className={styles.profileBody}>
        <div
          role="button"
          tabIndex={0}
          onClick={onOpenPhotoModal}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpenPhotoModal(); } }}
          aria-label="Change profile picture"
          className={styles.avatarBtn}
        >
          {profileImage ? (
            <img src={profileImage} alt="Profile photo" className={styles.avatarImg} />
          ) : (
            <span className={styles.avatarInitials}>
              {initials}
            </span>
          )}

          <div className={styles.avatarOverlay}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
            </svg>
            <span className={styles.overlayText}>Edit</span>
          </div>
        </div>

        <div className={styles.profileFields}>
          <div className={styles.fieldRow}>
            <label htmlFor="displayNameInput" className={`${formStyles.label} ${styles.inlineLabel}`}>
              Display Name
            </label>
            <input
              id="displayNameInput"
              type="text"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="e.g. Ashreya"
              className={`${formStyles.input} ${styles.nameInput}`}
            />
          </div>

          <div className={styles.emailRow}>
            <span className={styles.emailLabel}>
              Email
            </span>
            <span className={styles.emailValue}>
              {email}
            </span>
          </div>
        </div>
      </div>
    </PageCard>
  );
};
