import React from 'react';
import { SearchIcon } from '../../components/icons/ActionIcons';
import formStyles from '../../components/forms/forms.module.css';
import styles from './studentControls.module.css';

export interface StudentSearchProps {
  query: string;
  statusFilter: string;
  onQueryChange: (query: string) => void;
  onStatusFilterChange: (status: string) => void;
}

export const StudentSearch: React.FC<StudentSearchProps> = ({
  query,
  statusFilter,
  onQueryChange,
  onStatusFilterChange,
}) => {
  return (
    <div className={styles.searchGroup}>
      <div className={styles.searchInputWrap}>
        <div className={styles.searchIcon}>
          <SearchIcon size={16} />
        </div>
        <input
          type="text"
          placeholder="Search by student name"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          className={`${formStyles.input} ${styles.searchInput}`}
        />
      </div>

      <select
        value={statusFilter}
        onChange={(e) => onStatusFilterChange(e.target.value)}
        aria-label="Filter students by status"
        className={`${formStyles.select} ${styles.statusSelect}`}
      >
        <option value="">All Statuses</option>
        <option value="ACTIVE">Active Only</option>
        <option value="INACTIVE">Inactive Only</option>
      </select>
    </div>
  );
};
