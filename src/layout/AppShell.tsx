import React, { useEffect, useRef, useState } from 'react';
import styles from './layout.module.css';
import { Sidebar, NavSection } from './Sidebar';
import { MenuIcon } from '../components/icons/ActionIcons';
import { SchedulingProgressToast } from '../components/feedback/SchedulingProgressToast';
import { UpdatingBadge } from '../components/feedback/UpdatingBadge';
import { ActionErrorToast } from '../components/feedback/ActionErrorToast';
import { GlowOrbs } from '../components/decor/GlowOrbs';
import { useAuth } from '../auth/AuthProvider';
import { getUserProfileIdentity } from '../auth/userProfileStorage';
import { useProfileImage } from '../domains/dashboard/useProfileImage';

interface AppShellProps {
  activeSection: NavSection | null;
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
  const mainRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    mainRef.current?.scrollTo?.({ top: 0 });
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo(0, 0);
  }, [activeSection]);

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
        <div className={styles.mobileTopBar}>
          <button
            type="button"
            className={styles.mobileMenuToggle}
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            title="Toggle navigation menu"
          >
            <MenuIcon size={18} />
            <span>Menu</span>
          </button>
        </div>
        <main ref={mainRef} className={styles.content}>
          <GlowOrbs activeKey={activeSection || 'not-found'} />
          <div className={styles.contentInner}>{children}</div>
        </main>
        <UpdatingBadge />
        <ActionErrorToast />
        <SchedulingProgressToast />
      </div>
    </div>
  );
};
