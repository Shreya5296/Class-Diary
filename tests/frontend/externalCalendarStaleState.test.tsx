import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { ExternalCalendarPanel } from '../../src/domains/calendar/ExternalCalendarPanel';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';
import {
  formatStaleExternalDataLabel,
  getExternalSyncStatus,
} from '../../src/domains/externalCalendar/externalCalendarPalette';
import { ExternalCalendarEvent } from '../../src/domains/externalCalendar/externalCalendarTypes';

vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({ token: null }) }));

const sampleExtEvent: ExternalCalendarEvent = {
  calendar_id: 'extcal_1',
  calendar_name: 'Bambinos',
  colour_key: 'purple',
  uid: 'uid-stale-1',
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

describe('Stale vs failed Bambinos external calendar states', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('formats stale age with exact minute count and separates fresh, stale, and error states', () => {
    const nowMs = Date.parse('2026-12-24T04:00:00.000Z');
    const twentyMinAgo = '2026-12-24T03:40:00.000Z';
    const oneMinAgo = '2026-12-24T03:59:00.000Z';

    expect(formatStaleExternalDataLabel(twentyMinAgo, nowMs)).toBe(
      'Bambinos data may be out of date - last synced 20 minutes ago'
    );
    expect(formatStaleExternalDataLabel(oneMinAgo, nowMs)).toBe(
      'Bambinos data may be out of date - last synced 1 minute ago'
    );
    expect(formatStaleExternalDataLabel(null, nowMs)).toBe(
      'Bambinos data may be out of date - not synced yet'
    );

    expect(getExternalSyncStatus({ stale: true, error: null, lastSyncedAt: twentyMinAgo, nowMs })).toEqual({
      kind: 'stale',
      message: 'Bambinos data may be out of date - last synced 20 minutes ago',
    });
    expect(getExternalSyncStatus({ stale: true, error: 'Timeout', lastSyncedAt: twentyMinAgo, nowMs, errorLabel: 'Sync failed - showing last synced data' })).toEqual({
      kind: 'error',
      message: 'Sync failed - showing last synced data',
    });
    expect(getExternalSyncStatus({ stale: false, error: null, lastSyncedAt: nowMs ? new Date(nowMs).toISOString() : null, nowMs })).toEqual({
      kind: 'fresh',
      message: 'Last synced just now',
    });
  });

  it('renders neutral stale note on Calendar panel when stale without error, error styling when syncError exists, and clears after sync', () => {
    vi.useFakeTimers();
    const now = new Date('2026-12-24T04:00:00.000Z');
    vi.setSystemTime(now);
    const cals = [{
      calendar_id: 'extcal_1', name: 'Bambinos', colour_key: 'purple' as const,
      enabled: true, last_synced_at: '2026-12-24T03:42:00.000Z', last_sync_status: 'OK', event_count: 1,
    }];

    const staleHtml = renderToStaticMarkup(
      <ExternalCalendarPanel
        calendars={cals}
        stale
        syncError={null}
        hasLoaded
        lastSyncedAt="2026-12-24T03:42:00.000Z"
        onToggleEnabled={async () => {}}
        onRemove={async () => {}}
      />
    );
    expect(staleHtml).toContain('Bambinos data may be out of date - last synced 18 minutes ago');
    expect(staleHtml).toContain('data-sync-state="stale"');
    expect(staleHtml).toContain('syncLineStale');
    expect(staleHtml).not.toContain('syncLineError');
    expect(staleHtml.toLowerCase()).not.toContain('failed');
    expect(staleHtml.toLowerCase()).not.toContain('could not load');

    const errorHtml = renderToStaticMarkup(
      <ExternalCalendarPanel
        calendars={cals}
        stale
        syncError="HTTP 502"
        hasLoaded
        lastSyncedAt="2026-12-24T03:42:00.000Z"
        onToggleEnabled={async () => {}}
        onRemove={async () => {}}
      />
    );
    expect(errorHtml).toContain('Sync failed - showing last synced data');
    expect(errorHtml).toContain('data-sync-state="error"');
    expect(errorHtml).toContain('syncLineError');
    expect(errorHtml).toContain('role="alert"');

    const freshHtml = renderToStaticMarkup(
      <ExternalCalendarPanel
        calendars={[{ ...cals[0], last_synced_at: now.toISOString() }]}
        stale={false}
        syncError={null}
        hasLoaded
        lastSyncedAt={now.toISOString()}
        onToggleEnabled={async () => {}}
        onRemove={async () => {}}
      />
    );
    expect(freshHtml).toContain('data-sync-state="fresh"');
    expect(freshHtml).toContain('Last synced just now');
    expect(freshHtml).not.toContain('out of date');
    expect(freshHtml.toLowerCase()).not.toContain('failed');
  });

  it('renders neutral stale note while keeping cached classes on Dashboard, error banner when error exists, and clears after sync', () => {
    vi.useFakeTimers();
    const now = new Date('2026-12-24T04:00:00.000Z');
    vi.setSystemTime(now);

    const staleHtml = renderToStaticMarkup(
      <TodayClassesSection
        classes={[]}
        selectedDateKey="2026-12-24"
        activeTz="Asia/Kolkata"
        externalEvents={[sampleExtEvent]}
        externalStale
        externalError={null}
        externalLastSyncedAt="2026-12-24T03:42:00.000Z"
      />
    );
    expect(staleHtml).toContain('Bambinos data may be out of date - last synced 18 minutes ago');
    expect(staleHtml).toContain('data-sync-state="stale"');
    expect(staleHtml).toContain('externalStaleNote');
    expect(staleHtml).not.toContain('externalErrorBanner');
    expect(staleHtml.toLowerCase()).not.toContain('failed');
    expect(staleHtml.toLowerCase()).not.toContain('could not load');
    expect(staleHtml).toContain('Zaeemah');

    const errorHtml = renderToStaticMarkup(
      <TodayClassesSection
        classes={[]}
        selectedDateKey="2026-12-24"
        activeTz="Asia/Kolkata"
        externalEvents={[sampleExtEvent]}
        externalStale
        externalError="Network down"
        externalLastSyncedAt="2026-12-24T03:42:00.000Z"
      />
    );
    expect(errorHtml).toContain('Could not load external classes');
    expect(errorHtml).toContain('data-sync-state="error"');
    expect(errorHtml).toContain('externalErrorBanner');
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain('Zaeemah');

    const freshHtml = renderToStaticMarkup(
      <TodayClassesSection
        classes={[]}
        selectedDateKey="2026-12-24"
        activeTz="Asia/Kolkata"
        externalEvents={[sampleExtEvent]}
        externalStale={false}
        externalError={null}
        externalLastSyncedAt={now.toISOString()}
      />
    );
    expect(freshHtml).not.toContain('out of date');
    expect(freshHtml).not.toContain('Could not load external classes');
    expect(freshHtml).toContain('Zaeemah');
  });

  it('wires syncError into ExternalCalendarPanel on CalendarPage and clears stale/error on successful syncNow', () => {
    const calPageSrc = fs.readFileSync(path.resolve('src/domains/calendar/CalendarPage.tsx'), 'utf8');
    expect(calPageSrc).toContain('syncError={ext.syncError || ext.loadError}');

    const hookSrc = fs.readFileSync(path.resolve('src/domains/externalCalendar/useExternalCalendar.ts'), 'utf8');
    expect(hookSrc).toContain('setStale(false); setSyncError(null); setLoadError(null);');
    expect(hookSrc).toContain("setSyncError(sRes.sync_error || 'Sync failed')");

    const dashCss = fs.readFileSync(path.resolve('src/domains/dashboard/mergedSchedule.module.css'), 'utf8');
    expect(dashCss).toContain('.externalErrorBanner');
    expect(dashCss).toContain('--color-danger-bg');
    expect(dashCss).toContain('.externalStaleNote');

    const calCss = fs.readFileSync(path.resolve('src/domains/calendar/externalCalendar.module.css'), 'utf8');
    expect(calCss).toContain('.syncLineError');
    expect(calCss).toContain('--color-danger-text');
    expect(calCss).toContain('.syncLineStale');
  });
});
