import React from 'react';
import { Button } from '../../components/buttons/Button';
import { StudentTabs } from './StudentTabs';
import { StudentStatusTab } from './studentStatusClassifier';
import formStyles from '../../components/forms/forms.module.css';
import styles from './studentToolbar.module.css';
import pageStyles from './studentsPage.module.css';

interface StudentToolbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  activeTab: StudentStatusTab;
  onTabChange: (tab: StudentStatusTab) => void;
  activeCount: number;
  inactiveCount: number;
  allCount: number;
  statusFilter: string;
  onStatusFilterChange: (status: string) => void;
  onRenew: () => void;
  onAddStudent: () => void;
  hasMissingPasswords?: boolean;
  onGenerateMissingPasswords?: () => void;
  generatingMissingPasswords?: boolean;
}

export const StudentToolbar: React.FC<StudentToolbarProps> = ({
  searchQuery,
  onSearchChange,
  activeTab,
  onTabChange,
  activeCount,
  inactiveCount,
  allCount,
  statusFilter,
  onStatusFilterChange,
  onRenew,
  onAddStudent,
  hasMissingPasswords = false,
  onGenerateMissingPasswords,
  generatingMissingPasswords = false,
}) => {
  return (
    <div className={styles.toolbar}>
      <div className={styles.leftGroup}>
        <StudentTabs
          activeTab={activeTab}
          activeCount={activeCount}
          inactiveCount={inactiveCount}
          allCount={allCount}
          onTabChange={onTabChange}
        />
      </div>

      <div className={styles.rightGroup}>
        <div className={styles.searchWrapper}>
          <input
            type="text"
            placeholder="Search by student name"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className={`${formStyles.input} ${styles.searchInput} ${pageStyles.toolbarInput}`}
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
          aria-label="Filter students by status"
          className={`${formStyles.select} ${pageStyles.toolbarSelect}`}
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active Only</option>
          <option value="HOLD">On Hold</option>
          <option value="INACTIVE">Inactive Only</option>
        </select>

        <div className={styles.actions}>
          {hasMissingPasswords && onGenerateMissingPasswords && (
            <Button variant="outline" onClick={onGenerateMissingPasswords} isLoading={generatingMissingPasswords} disabled={generatingMissingPasswords}>
              Generate Missing Passwords
            </Button>
          )}
          <Button variant="secondary" onClick={onRenew}>
            Renew Package
          </Button>
          <Button variant="primary" onClick={onAddStudent}>
            + Add Student
          </Button>
        </div>
      </div>
    </div>
  );
};
