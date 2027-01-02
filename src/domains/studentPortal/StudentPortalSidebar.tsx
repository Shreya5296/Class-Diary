import React from 'react';
import { DashboardIcon, ClassesIcon } from '../../components/icons/NavIcons';
import { extractInitials } from '../../auth/userProfileStorage';
import { SidebarFooter } from '../../layout/SidebarFooter';
import styles from './studentPortalSidebar.module.css';

export type StudentPortalSection = 'home' | 'classes' | 'profile';

interface StudentPortalSidebarProps {
  activeSection: StudentPortalSection;
  onNavigate: (section: StudentPortalSection) => void;
  studentName: string;
  onSignOut: () => void;
}

const STUDENT_NAV_ITEMS: Array<{ id: StudentPortalSection; label: string; Icon: React.FC<{ size?: number }> }> = [
  { id: 'home', label: 'Home', Icon: DashboardIcon },
  { id: 'classes', label: 'Classes', Icon: ClassesIcon },
];

export const StudentPortalSidebar: React.FC<StudentPortalSidebarProps> = ({
  activeSection,
  onNavigate,
  studentName,
  onSignOut,
}) => {
  return (
    <aside className={styles.sidebar} aria-label="Student Portal Navigation">
      <div className={styles.sidebarHeader}>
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
              <Icon size={18} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <div className={styles.footerWrap}>
        <SidebarFooter
          user={{ email: '', name: studentName, role: 'student', isAdmin: false }}
          displayName={studentName}
          initials={extractInitials(studentName)}
          activeSection={activeSection === 'profile' ? 'settings' : null}
          onNavigate={() => onNavigate('profile')}
          onSignOut={onSignOut}
        />
      </div>
    </aside>
  );
};
