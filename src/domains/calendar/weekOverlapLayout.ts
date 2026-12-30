import { CalendarEventItem } from './calendarTypes';

export const DEFAULT_START_HOUR = 9;
const END_HOUR = 22;

export function computeEffectiveStartHour(
  columns: Array<{ events: Array<{ startHour?: number; missingTime?: boolean }> }>,
  defaultStart = DEFAULT_START_HOUR
): number {
  let earliest: number | null = null;
  for (const col of columns) {
    for (const evt of col.events) {
      if (!evt.missingTime && typeof evt.startHour === 'number' && evt.startHour >= 0 && evt.startHour < defaultStart) {
        if (earliest === null || evt.startHour < earliest) earliest = evt.startHour;
      }
    }
  }
  return earliest !== null ? Math.max(0, earliest - 1) : defaultStart;
}

export function getCalendarHours(startHour = DEFAULT_START_HOUR): string[] {
  const hours: string[] = [];
  for (let h = startHour; h <= END_HOUR; h++) {
    hours.push(`${String(h).padStart(2, '0')}:00`);
  }
  return hours;
}

export interface PositionedWeekEvent {
  event: CalendarEventItem;
  colIndex: number;
  totalCols: number;
}

/**
 * Computes side-by-side column positions for overlapping timed events
 * within a single day column so every event remains clickable.
 */
export function layoutOverlappingWeekEvents(events: CalendarEventItem[]): PositionedWeekEvent[] {
  const timed = events
    .filter((e) => !e.missingTime && e.startHour >= 0)
    .map((event) => {
      const startMin = event.startHour * 60 + event.startMinute;
      const endMin = startMin + Math.max(15, event.durationMinutes || 60);
      return { event, startMin, endMin };
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const result: PositionedWeekEvent[] = [];
  let cluster: typeof timed = [];
  let clusterMaxEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const colEndTimes: number[] = [];
    const assignments: Array<{ event: CalendarEventItem; colIndex: number }> = [];
    for (const item of cluster) {
      let assignedCol = colEndTimes.findIndex((end) => end <= item.startMin);
      if (assignedCol === -1) {
        assignedCol = colEndTimes.length;
        colEndTimes.push(item.endMin);
      } else {
        colEndTimes[assignedCol] = item.endMin;
      }
      assignments.push({ event: item.event, colIndex: assignedCol });
    }
    const totalCols = Math.max(1, colEndTimes.length);
    for (const a of assignments) {
      result.push({ event: a.event, colIndex: a.colIndex, totalCols });
    }
    cluster = [];
    clusterMaxEnd = -1;
  };

  for (const item of timed) {
    if (cluster.length > 0 && item.startMin >= clusterMaxEnd) {
      flushCluster();
    }
    cluster.push(item);
    if (item.endMin > clusterMaxEnd) clusterMaxEnd = item.endMin;
  }
  flushCluster();
  return result;
}
