import React from 'react';
import { ScheduleItem } from './registrationTypes';
import { Button } from '../../components/buttons/Button';
import formStyles from '../../components/forms/forms.module.css';
import { formatTimeTo12Hour } from '../../lib/time12Format';
import { TimePicker12 } from '../../components/forms/TimePicker12';
import modalStyles from './studentForms.module.css';

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

export interface ScheduleItemRowProps {
  entry: ScheduleItem;
  idx: number;
  errors?: Record<string, string>;
  onChange: (id: string, field: 'day_of_week' | 'start_time' | 'end_time', value: string) => void;
  onRemove: (id: string) => void;
  disabled?: boolean;
}

export const ScheduleItemRow: React.FC<ScheduleItemRowProps> = ({
  entry,
  idx,
  errors = {},
  onChange,
  onRemove,
  disabled = false,
}) => {
  const dayErr = errors[`entry_${entry.id}_day`];
  const startErr = errors[`entry_${entry.id}_start`];
  const endErr = errors[`entry_${entry.id}_end`];
  const timeErr = errors[`entry_${entry.id}_time`];

  return (
    <div className={modalStyles.slotRow}>
      <div className={modalStyles.slotDayCol}>
        <select
          className={`${formStyles.select} ${modalStyles.selectArrowPad}`}
          value={entry.day_of_week}
          onChange={(e) => onChange(entry.id, 'day_of_week', e.target.value)}
          disabled={disabled}
          aria-label={`Schedule entry ${idx + 1} day`}
        >
          {DAYS.map((d) => (
            <option key={d} value={d}>
              {d.charAt(0) + d.slice(1).toLowerCase()}
            </option>
          ))}
        </select>
        {dayErr && <span className={modalStyles.schedErrPlain}>{dayErr}</span>}
      </div>

      <div className={modalStyles.slotTimeCol}>
        <TimePicker12
          value={entry.start_time}
          onChange={(val) => onChange(entry.id, 'start_time', val)}
          disabled={disabled}
          aria-label={`Schedule entry ${idx + 1} start time`}
        />
        {startErr && <span className={modalStyles.schedErrPlain}>{startErr}</span>}
      </div>

      <div className={modalStyles.slotEndCol}>
        <div
          className={`${modalStyles.slotEndBox} ${!entry.end_time ? modalStyles.slotEndEmpty : ''}`.trim()}
          title="End time is automatically calculated from duration"
        >
          {entry.end_time ? `End: ${formatTimeTo12Hour(entry.end_time)}` : 'End: --:--'}
        </div>
        {endErr && <span className={modalStyles.schedErrPlain}>{endErr}</span>}
      </div>

      <Button
        variant="ghost"
        size="sm"
        type="button"
        onClick={() => onRemove(entry.id)}
        disabled={disabled}
        aria-label={`Remove schedule entry ${idx + 1}`}
      >
        ✕ Remove
      </Button>

      {timeErr && (
        <div className={modalStyles.schedErrPlain}>
          {timeErr}
        </div>
      )}
    </div>
  );
};
