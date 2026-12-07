import React, { useState } from 'react';
import styles from './layout.module.css';
import { Sidebar, NavSection } from './Sidebar';
import { MenuIcon } from '../components/icons/ActionIcons';
import { SchedulingProgressToast } from '../components/feedback/SchedulingProgressToast';
import { GlowOrbs } from '../components/decor/GlowOrbs';
import { useAuth } from '../auth/AuthProvider';
import { getUserProfileIdentity } from '../auth/userProfileStorage';
import { useProfileImage } from '../domains/dashboard/useProfileImage';

export interface AppShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeSection,
  onNavigate,
  children,
}) => {
  const { user } = useAuth();
  const profileImage = useProfileImage();
  const { displayName, initials } = getUserProfileIdentity(user?.name, user?.email);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className={styles.shell}>
      <Sidebar
        activeSection={activeSection}
        onNavigate={onNavigate}
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        profileImage={profileImage}
        initials={initials}
        displayName={displayName}
      />
      <div className={styles.mainArea}>
        <button
          type="button"
          className={styles.mobileMenuToggle}
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Toggle navigation menu"
        >
          <MenuIcon size={20} />
        </button>
        <main className={styles.content}>
          <GlowOrbs activeKey={activeSection} />
          <div className={styles.contentInner}>{children}</div>
        </main>
        <SchedulingProgressToast />
      </div>
    </div>
  );
};
