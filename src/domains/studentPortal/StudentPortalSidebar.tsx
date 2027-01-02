import React, { useState } from 'react';
import { DashboardIcon, ClassesIcon, FeesIcon } from '../../components/icons/NavIcons';
import styles from './studentPortalSidebar.module.css';

export type StudentPortalSection = 'home' | 'classes' | 'payments';

interface StudentPortalSidebarProps {
  activeSection: StudentPortalSection;
  onNavigate: (section: StudentPortalSection) => void;
  studentName: string;
  studentId: string;
  onOpenChangePassword: () => void;
  onSignOut: () => void;
}

const STUDENT_NAV_ITEMS: Array<{ id: StudentPortalSection; label: string; Icon: React.FC<{ size?: number }> }> = [
  { id: 'home', label: 'Home', Icon: DashboardIcon },
  { id: 'classes', label: 'Classes', Icon: ClassesIcon },
  { id: 'payments', label: 'Payments', Icon: FeesIcon },
];

export const StudentPortalSidebar: React.FC<StudentPortalSidebarProps> = ({
  activeSection,
  onNavigate,
  studentName,
  studentId,
  onOpenChangePassword,
  onSignOut,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <aside className={styles.sidebar} aria-label="Student Portal Navigation">
      <div className={styles.sidebarHeader}>
        <img src="/icons/wordmark-96.png" alt="Class Diary" className={styles.brandLogo} />
        <div className={styles.profileWrap}>
          <button
            type="button"
            className={styles.profileBtn}
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
          >
            <div className={styles.profileNameRow}>
              <span className={styles.profileName}>{studentName}</span>
              <span aria-hidden="true">▾</span>
            </div>
            {studentId && <span className={styles.profileId}>{studentId}</span>}
          </button>
          {menuOpen && (
            <div className={styles.profileMenu} role="menu" aria-label="Student account menu">
              <button
                type="button"
                role="menuitem"
                className={styles.profileMenuItem}
                onClick={() => {
                  setMenuOpen(false);
                  onOpenChangePassword();
                }}
              >
                Change Password
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.profileMenuItem}
                onClick={() => {
                  setMenuOpen(false);
                  onSignOut();
                }}
              >
                Sign Out
              </button>
            </div>
          )}
        </div>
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
              <Icon size={18} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
};
