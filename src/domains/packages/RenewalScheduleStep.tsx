import React from 'react';
import { WeeklyScheduleEntry } from '../classes/scheduleApi';
import { calculateEndTime } from '../classes/scheduleDurationCalculator';
import { Button } from '../../components/buttons/Button';
import { formatTimeTo12Hour } from '../../lib/time12Format';
import { TimePicker12 } from '../../components/forms/TimePicker12';
import { DateField } from '../../components/forms/DateField';
import formStyles from '../../components/forms/forms.module.css';
import styles from './renewalModal.module.css';

interface RenewalScheduleStepProps {
  schedules: WeeklyScheduleEntry[];
  classDuration: string;
  startDate: string;
  onChangeSchedules: (schedules: WeeklyScheduleEntry[]) => void;
  onStartDateChange: (date: string) => void;
}

const WEEKDAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

export const RenewalScheduleStep: React.FC<RenewalScheduleStepProps> = ({
  schedules, classDuration, startDate, onChangeSchedules, onStartDateChange,
}) => {
  const dur = Number(classDuration) || 60;

  const handleAddSlot = () => {
    const defaultDay = WEEKDAYS.find((d) => !schedules.some((s) => s.day_of_week === d)) || 'MONDAY';
    onChangeSchedules([
      ...schedules,
      { day_of_week: defaultDay, start_time: '16:00', end_time: calculateEndTime('16:00', dur) || '17:00' },
    ]);
  };

  const handleRemoveSlot = (index: number) => {
    onChangeSchedules(schedules.filter((_, i) => i !== index));
  };

  const handleSlotChange = (index: number, field: 'day_of_week' | 'start_time', value: string) => {
    const updated = schedules.map((slot, i) => {
      if (i !== index) return slot;
      if (field === 'start_time') {
        return { ...slot, start_time: value, end_time: calculateEndTime(value, dur) || slot.end_time };
      }
      return { ...slot, [field]: value };
    });
    onChangeSchedules(updated);
  };

  return (
    <div className={styles.stepWrap}>
      <div className={styles.stepHeaderRow}>
        <h4 className={styles.stepHeading}>Step 4: Configure New Weekly Schedule ({dur} min duration)</h4>
        <Button variant="outline" size="sm" type="button" onClick={handleAddSlot}>+ Add Day/Slot</Button>
      </div>

      <div>
        <label className={styles.fieldLabel}>Effective Schedule Start Date *</label>
        <DateField value={startDate} onChange={onStartDateChange} aria-label="Effective Schedule Start Date" />
        <span className={styles.hintText}>New recurring sessions will be generated starting from this date.</span>
      </div>

      <div className={styles.stepWrap}>
        {schedules.length === 0 ? (
          <div className={styles.slotEmpty}>
            No schedule slots added yet. Click &ldquo;+ Add Day/Slot&rdquo; to configure days &amp; times (e.g. Tue and Fri at 4:00 PM).
          </div>
        ) : (
          schedules.map((slot, idx) => (
            <div key={idx} className={styles.slotRow}>
              <select
                value={slot.day_of_week}
                onChange={(e) => handleSlotChange(idx, 'day_of_week', e.target.value)}
                className={`${formStyles.select} ${styles.slotSelect}`}
              >
                {WEEKDAYS.map((w) => (
                  <option key={w} value={w}>{w.charAt(0) + w.slice(1).toLowerCase()}</option>
                ))}
              </select>

              <div className={`${styles.footerActions} ${styles.footerCenter}`}>
                <span className={styles.hintText}>Time:</span>
                <TimePicker12 value={slot.start_time} onChange={(val) => handleSlotChange(idx, 'start_time', val)} />
                <span className={styles.hintText}>– {formatTimeTo12Hour(slot.end_time || calculateEndTime(slot.start_time, dur))}</span>
              </div>

              <button type="button" onClick={() => handleRemoveSlot(idx)} className={styles.slotRemove} title="Remove slot">
                ✕
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
