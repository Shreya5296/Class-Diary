import React from 'react';
import { CalendarEventItem } from './calendarTypes';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';

export interface UntimedClassesStripProps {
  events: CalendarEventItem[];
  showDay?: boolean;
}

export const UntimedClassesStrip: React.FC<UntimedClassesStripProps> = ({ events, showDay = false }) => {
  if (!events || events.length === 0) return null;

  return (
    <div
      data-testid="untimed-classes-strip"
      style={{
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px',
        padding: '8px 12px', background: 'rgba(255, 251, 235, 0.92)',
        borderBottom: '1px solid #fde68a', fontSize: '12px', color: '#92400e',
      }}
    >
      <span style={{ fontWeight: 700, textTransform: 'uppercase', fontSize: '11px', letterSpacing: '0.03em' }}>
        No time set:
      </span>
      {events.map((evt) => (
        <span
          key={evt.id}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '6px',
            padding: '3px 8px', borderRadius: '6px',
            background: '#ffffff', border: '1px solid #fcd34d',
            color: '#78350f', fontWeight: 600,
          }}
        >
          <span>{evt.studentName}</span>
          {showDay && <span style={{ color: '#b45309', fontWeight: 500 }}>({formatDateDdMmYyyy(evt.dateKey)})</span>}
          <span style={{ color: '#b45309', fontSize: '11px', fontWeight: 500 }}>— No time set</span>
        </span>
      ))}
    </div>
  );
};
