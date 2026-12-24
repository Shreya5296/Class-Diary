import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { patchDashboardExternalCalendar, isExternalSyncOlderThanTtl } from '../../src/domains/externalCalendar/externalCalendarCachePatch';
import { StudentRow } from '../../src/domains/students/StudentRow';
import { DashboardCombinedData } from '../../src/api/combinedApi';
import { ExternalCalendarEvent } from '../../src/domains/externalCalendar/externalCalendarTypes';

vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({ token: null }) }));

const extEventToday: ExternalCalendarEvent = {
  calendar_id: 'ext_1',
  calendar_name: 'Bambinos',
  colour_key: 'purple',
  uid: 'u1',
  summary: 'Zaeemah',
  description: '',
  date_key: '2026-12-24',
  start_time: '15:00',
  end_time: '15:45',
  start_utc: '2026-12-24T09:30:00.000Z',
  end_utc: '2026-12-24T10:15:00.000Z',
  duration_minutes: 45,
  all_day: 0,
};

function makeDashData(lastSyncedAt: string, stale: boolean): DashboardCombinedData {
  return {
    overview: { activeStudentsCount: 1, classesUpcoming7Days: 1, outstandingFeesTotal: 0, currency: 'INR' },
    classes: [],
    schedules: [],
    students: [],
    packages: [],
    payments: [],
    fees: [],
    externalCalendar: {
      events: [],
      stale,
      last_synced_at: lastSyncedAt,
      sync_error: null,
    },
  };
}

describe('Final round fixes', () => {
  it('Item 1: patches Dashboard externalCalendar cache after manual or automatic sync so Dashboard and Calendar never disagree', () => {
    const oldTs = '2026-12-24T03:00:00.000Z';
    const freshTs = '2026-12-24T03:37:00.000Z';
    const prev = makeDashData(oldTs, true);

    // Sync from a Calendar range covering today updates timestamp, clears stale, and updates today events
    const updated = patchDashboardExternalCalendar(
      prev,
      { events: [extEventToday], stale: false, last_synced_at: freshTs, sync_error: null },
      { from: '2026-12-21', to: '2026-12-27', todayKey: '2026-12-24' }
    );
    expect(updated?.externalCalendar).toEqual({
      events: [extEventToday],
      stale: false,
      last_synced_at: freshTs,
      sync_error: null,
    });

    // Older response never overwrites a newer last_synced_at
    const afterOlder = patchDashboardExternalCalendar(
      updated,
      { events: [], stale: true, last_synced_at: oldTs, sync_error: null },
      { from: '2026-12-21', to: '2026-12-27', todayKey: '2026-12-24' }
    );
    expect(afterOlder?.externalCalendar?.last_synced_at).toBe(freshTs);
    expect(afterOlder?.externalCalendar?.stale).toBe(false);
    expect(afterOlder?.externalCalendar?.events).toEqual([extEventToday]);

    // preserveEvents keeps today's events when only metadata arrives
    const metaOnly = patchDashboardExternalCalendar(
      updated,
      { events: [], stale: false, last_synced_at: '2026-12-24T03:52:00.000Z', sync_error: null },
      { from: '2026-12-21', to: '2026-12-27', todayKey: '2026-12-24', preserveEvents: true }
    );
    expect(metaOnly?.externalCalendar?.last_synced_at).toBe('2026-12-24T03:52:00.000Z');
    expect(metaOnly?.externalCalendar?.events).toEqual([extEventToday]);

    // TTL helper detects stale vs fresh timestamps
    expect(isExternalSyncOlderThanTtl(oldTs, Date.parse(freshTs))).toBe(true);
    expect(isExternalSyncOlderThanTtl(freshTs, Date.parse(freshTs) + 5 * 60 * 1000)).toBe(false);
    expect(isExternalSyncOlderThanTtl(null, Date.parse(freshTs))).toBe(true);

    // Hook wires updateDashboardCache into readStored and syncNow
    const extHookSrc = fs.readFileSync(path.resolve('src/domains/externalCalendar/useExternalCalendar.ts'), 'utf8');
    expect(extHookSrc).toContain('patchDashboardExternalCalendar');
    expect(extHookSrc).toContain('updateDashCache');
  });

  it('Item 2: renders "No link configured" in full without italic right-edge clipping', () => {
    const css = fs.readFileSync(path.resolve('src/domains/students/studentsPage.module.css'), 'utf8');
    expect(css).toMatch(/\.mutedItalic\s*\{[^}]*white-space:\s*normal;[^}]*overflow:\s*visible;[^}]*padding-right:\s*2px;/);
    expect(css).not.toMatch(/\.mutedItalic\s*\{[^}]*overflow:\s*hidden;/);

    const html = renderToStaticMarkup(
      <table>
        <tbody>
          <StudentRow
            student={{ student_id: 'STU_NOLINK', student_name: 'Riya', status: 'ACTIVE', primary_meeting_link: '' }}
            isExpanded={false}
            onToggleExpand={() => {}}
            onSelectStudent={() => {}}
            onEditStudent={() => {}}
            schedule={[]}
            balance={{ totalPurchased: 10, totalConsumed: 2, packages: [] }}
            financials={{ totalInvoiced: 5000, totalPaid: 5000, outstanding: 0, currency: 'INR' }}
          />
        </tbody>
      </table>
    );
    expect(html).toContain('No link configured');
  });
});
