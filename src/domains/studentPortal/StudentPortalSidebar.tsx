import React from 'react';
import { DashboardIcon, ClassesIcon, StudentsIcon } from '../../components/icons/NavIcons';
import styles from './studentPortalSidebar.module.css';

export type StudentPortalSection = 'home' | 'classes' | 'profile';

interface StudentPortalSidebarProps {
  activeSection: StudentPortalSection;
  onNavigate: (section: StudentPortalSection) => void;
  studentName: string;
  studentId: string;
  onSignOut: () => void;
}

const STUDENT_NAV_ITEMS: Array<{ id: StudentPortalSection; label: string; Icon: React.FC<{ size?: number }> }> = [
  { id: 'home', label: 'Home', Icon: DashboardIcon },
  { id: 'classes', label: 'Classes', Icon: ClassesIcon },
  { id: 'profile', label: 'Profile', Icon: StudentsIcon },
];

export const StudentPortalSidebar: React.FC<StudentPortalSidebarProps> = ({
  activeSection,
  onNavigate,
  studentName,
  studentId,
  onSignOut,
}) => {
  return (
    <aside className={styles.sidebar} aria-label="Student Portal Navigation">
      <div className={styles.sidebarHeader}>
        <img src="/icons/wordmark-96.png" alt="Class Diary" className={styles.brandLogo} />
        <div className={styles.studentInfo}>
          <div className={styles.studentName}>{studentName}</div>
          {studentId && <div className={styles.studentId}>{studentId}</div>}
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

      <div className={styles.sidebarFooter}>
        <button type="button" className={styles.signOutBtn} onClick={onSignOut}>
          Sign Out
        </button>
      </div>
    </aside>
  );
};
