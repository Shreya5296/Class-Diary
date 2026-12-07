import React from 'react';
import { ScheduleItem } from './registrationTypes';
import { ScheduleItemRow } from './ScheduleItemRow';
import { Button } from '../../components/buttons/Button';
import formStyles from '../../components/forms/forms.module.css';
import styles from './studentsPage.module.css';
import modalStyles from './studentForms.module.css';

export interface ScheduleDetailsSectionProps {
  schedules: ScheduleItem[];
  classDuration?: number | string;
  firstClassDate?: string;
  firstClassDateError?: string;
  autoSchedule?: boolean;
  errors?: Record<string, string>;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onChange: (id: string, field: 'day_of_week' | 'start_time' | 'end_time', value: string) => void;
  onFirstClassDateChange?: (date: string) => void;
  onAutoScheduleChange?: (enabled: boolean) => void;
  disabled?: boolean;
}

export const ScheduleDetailsSection: React.FC<ScheduleDetailsSectionProps> = ({
  schedules,
  classDuration,
  firstClassDate = '',
  firstClassDateError,
  autoSchedule = false,
  errors = {},
  onAdd,
  onRemove,
  onChange,
  onFirstClassDateChange,
  onAutoScheduleChange,
  disabled = false,
}) => {
  const dur = Number(classDuration) || 0;
  const dateErr = firstClassDateError || errors.first_class_date;

  return (
    <div className={modalStyles.sectionCol}>
      <div className={modalStyles.sectionHeaderBetween}>
        <div>
          <h4 className={modalStyles.sectionHeading}>
            4. Class Schedule & Auto-Scheduling
          </h4>
          <span className={modalStyles.hintSm}>
            {dur > 0 ? `Duration: ${dur} min (end time calculated automatically)` : 'Duration: Not configured'}
          </span>
        </div>
        <Button variant="secondary" size="sm" type="button" onClick={onAdd} disabled={disabled}>
          + Add Schedule
        </Button>
      </div>

      {!dur && (
        <div className={styles.schedWarn}>
          Select a <strong>Class Duration</strong> (30, 40, or 60 minutes) in Package Details above to calculate schedule end times.
        </div>
      )}

      {onFirstClassDateChange && (
        <div className={styles.schedBox}>
          <div className={modalStyles.schedDateRow}>
            <label className={modalStyles.schedDateLabel}>
              First Class Date: <span className={modalStyles.reqMark}>*</span>
            </label>
            <input
              type="date"
              aria-label="First Class Date"
              className={`${formStyles.input} ${modalStyles.schedDateInput}`}
              value={firstClassDate}
              onChange={(e) => onFirstClassDateChange(e.target.value)}
              disabled={disabled}
            />
          </div>
          {dateErr && (
            <span className={modalStyles.schedErr}>
              {dateErr}
            </span>
          )}
          <span className={modalStyles.hintSm}>
            Date of the student's first scheduled class session (required).
          </span>

          {schedules.length > 0 && onAutoScheduleChange && (
            <label className={modalStyles.autoSchedLabel}>
              <input
                type="checkbox"
                checked={autoSchedule}
                onChange={(e) => onAutoScheduleChange(e.target.checked)}
                disabled={disabled || !firstClassDate}
              />
              <span className={modalStyles.autoSchedText}>
                Automatically schedule classes according to package
              </span>
            </label>
          )}
        </div>
      )}

      {schedules.length === 0 ? (
        <p className={modalStyles.italicMuted}>
          No recurring schedule entries configured yet. Click "+ Add Schedule" to add class days and times.
        </p>
      ) : (
        <div className={modalStyles.formStackSm}>
          {schedules.map((entry, idx) => (
            <ScheduleItemRow
              key={entry.id}
              entry={entry}
              idx={idx}
              errors={errors}
              onChange={onChange}
              onRemove={onRemove}
              disabled={disabled}
            />
          ))}
        </div>
      )}
    </div>
  );
};
