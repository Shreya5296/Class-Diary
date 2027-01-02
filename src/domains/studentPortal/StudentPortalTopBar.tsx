import React from 'react';
import { DashboardIcon, ClassesIcon, SettingsIcon } from '../../components/icons/NavIcons';
import { LogOutIcon } from '../../components/icons/ActionIcons';
import styles from './studentPortalTopBar.module.css';

export type StudentPortalSection = 'home' | 'classes' | 'profile';

interface StudentPortalTopBarProps {
  activeSection: StudentPortalSection;
  onNavigate: (section: StudentPortalSection) => void;
  onSignOut: () => void;
}

const STUDENT_NAV_ITEMS: Array<{ id: StudentPortalSection; label: string; Icon: React.FC<{ size?: number }> }> = [
  { id: 'home', label: 'Home', Icon: DashboardIcon },
  { id: 'classes', label: 'Classes', Icon: ClassesIcon },
  { id: 'profile', label: 'Profile', Icon: SettingsIcon },
];

export const StudentPortalTopBar: React.FC<StudentPortalTopBarProps> = ({
  activeSection,
  onNavigate,
  onSignOut,
}) => {
  return (
    <header className={styles.topBar} aria-label="Student Portal Navigation">
      <div className={styles.topBarInner}>
        <div className={styles.brand}>
          <img src="/icons/wordmark-96.png" alt="Class Diary" className={styles.brandLogo} />
        </div>

        <nav className={styles.nav} aria-label="Student Sections">
          {STUDENT_NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                className={`${styles.navItem} ${isActive ? styles.navItemActive : ''}`.trim()}
                onClick={() => onNavigate(id)}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon size={16} />
                <span>{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            className={`${styles.navItem} ${styles.logoutItem}`}
            onClick={onSignOut}
          >
            <LogOutIcon size={16} />
            <span>Logout</span>
          </button>
        </nav>
      </div>
    </header>
  );
};
