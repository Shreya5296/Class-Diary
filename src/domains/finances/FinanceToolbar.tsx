import React from 'react';
import { FinanceFilter } from './financeTypes';
import { Button } from '../../components/buttons/Button';
import formStyles from '../../components/forms/forms.module.css';
import styles from './financesPage.module.css';

interface FinanceToolbarProps {
  filter: FinanceFilter;
  onFilterChange: (newFilter: FinanceFilter) => void;
  onExportCsv?: () => void;
  onAddPayment?: () => void;
  onRecordPayment?: () => void;
  isExporting?: boolean;
}

export const FinanceToolbar: React.FC<FinanceToolbarProps> = ({
  filter,
  onFilterChange,
  onAddPayment,
  onRecordPayment,
}) => {
  return (
    <div className={styles.toolbar}>
      <div className={styles.toolbarLeft}>
        <input
          type="search"
          placeholder="Search by student name or reference…"
          value={filter.search || ''}
          onChange={(e) => onFilterChange({ ...filter, search: e.target.value })}
          className={`${formStyles.input} ${styles.searchInput}`}
        />

        <div className={styles.rangeGroup}>
          <label htmlFor="finance-period-filter" className={styles.rangeLabel}>
            Payment period
          </label>
          <select
            id="finance-period-filter"
            aria-label="Payment period"
            value={filter.rangeType ?? 'all_time'}
            onChange={(e) => onFilterChange({ ...filter, rangeType: e.target.value as any })}
            className={`${formStyles.select} ${styles.monthInput}`}
          >
            <option value="month">Month</option>
            <option value="financial_year">Financial year</option>
            <option value="last_3_months">Last 3 months</option>
            <option value="all_time">All time</option>
          </select>
          {(filter.rangeType ?? 'all_time') === 'month' && (
            <label className={styles.monthLabel}>
              <input
                type="month"
                aria-label="Filter payments by month"
                value={filter.selectedMonth || ''}
                onChange={(e) => onFilterChange({ ...filter, selectedMonth: e.target.value })}
                className={`${formStyles.input} ${styles.monthInput}`}
              />
            </label>
          )}
        </div>
      </div>

      <div className={styles.toolbarActions}>
        {(onAddPayment || onRecordPayment) && (
          <Button variant="primary" onClick={onAddPayment || onRecordPayment}>
            + Add Payment
          </Button>
        )}
      </div>
    </div>
  );
};
