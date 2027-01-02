import React, { useEffect, useRef, useState } from 'react';
import { DashboardIcon, ClassesIcon, StudentsIcon, SettingsIcon } from '../../components/icons/NavIcons';
import { LogOutIcon } from '../../components/icons/ActionIcons';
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
  const [menuOpen, setMenuOpen] = useState(false);
  const footerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (footerRef.current && !footerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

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

      <div className={styles.sidebarFooter} ref={footerRef}>
        {menuOpen && (
          <div className={styles.settingsMenu} role="menu" aria-label="Settings menu">
            <button
              type="button"
              role="menuitem"
              className={`${styles.settingsMenuItem} ${activeSection === 'profile' ? styles.settingsMenuItemActive : ''}`.trim()}
              onClick={() => {
                setMenuOpen(false);
                onNavigate('profile');
              }}
            >
              <StudentsIcon size={15} />
              <span>Profile</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={`${styles.settingsMenuItem} ${styles.settingsMenuItemDanger}`}
              onClick={() => {
                setMenuOpen(false);
                onSignOut();
              }}
            >
              <LogOutIcon size={15} />
              <span>Sign Out</span>
            </button>
          </div>
        )}
        <button
          type="button"
          className={`${styles.settingsBtn} ${activeSection === 'profile' ? styles.settingsBtnActive : ''}`.trim()}
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          title={`Settings (${studentName})`}
        >
          <SettingsIcon size={16} />
          <span className={styles.settingsLabel}>Settings</span>
          <span className={styles.settingsStudentName}>{studentName}</span>
        </button>
      </div>
    </aside>
  );
};
