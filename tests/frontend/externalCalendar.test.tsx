import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_EXTERNAL_COLOUR_KEY,
  EXTERNAL_CALENDAR_PALETTE,
  EXTERNAL_COLOUR_KEYS,
  normalizeExternalColourKey,
} from '../../src/domains/externalCalendar/externalCalendarPalette';
import { ExternalCalendarEvent } from '../../src/domains/externalCalendar/externalCalendarTypes';
import { fetchExternalCalendarEvents, syncExternalCalendars } from '../../src/domains/externalCalendar/externalCalendarApi';
import * as apiClient from '../../src/api/apiClient';
import { MonthCalendarView } from '../../src/domains/calendar/MonthCalendarView';
import { WeeklyTimeGrid } from '../../src/domains/calendar/WeeklyTimeGrid';
import { WeekEventJoinButton } from '../../src/domains/calendar/WeekEventJoinButton';
import { DayCalendarView } from '../../src/domains/calendar/DayCalendarView';
import { ExternalEventPopup } from '../../src/domains/calendar/ExternalEventPopup';
import { ExternalCalendarPanel } from '../../src/domains/calendar/ExternalCalendarPanel';
import { mergeExternalIntoDayColumns, toCalendarEventItem } from '../../src/domains/calendar/externalEventAdapter';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';

const sampleExtEvent: ExternalCalendarEvent = {
  calendar_id: 'extcal_test1',
  calendar_name: 'Bambinos',
  colour_key: 'deep_teal',
  uid: 'uid-1',
  summary: 'Zaeemah',
  description: '',
  date_key: '2026-12-23',
  start_time: '09:00',
  end_time: '09:30',
  start_utc: '2026-12-23T03:30:00.000Z',
  end_utc: '2026-12-23T04:00:00.000Z',
  duration_minutes: 30,
  all_day: 0,
};

describe('External Calendar Frontend', () => {
  it('defines 4 unique dark solid palette keys free of green/red/amber/pale-red and falls back legacy keys including magenta to purple', () => {
    expect(DEFAULT_EXTERNAL_COLOUR_KEY).toBe('purple');
    expect(EXTERNAL_COLOUR_KEYS).toEqual(['purple', 'deep_teal', 'brown', 'charcoal']);
    expect(new Set(EXTERNAL_COLOUR_KEYS).size).toBe(4);
    expect(EXTERNAL_CALENDAR_PALETTE.map((p) => p.bg.toLowerCase())).toEqual([
      '#5b21b6', '#115e59', '#78350f', '#334155',
    ]);
    const disallowed = new Set([
      '#059669', '#ecfdf5', '#a7f3d0', '#065f46', // green
      '#dc2626', '#fef2f2', '#fecaca', '#991b1b', // red / pale red
      '#be185d', '#fdf2f8', // removed magenta / pink
      '#d97706', '#fffbeb', '#fde68a', '#92400e', // amber
      '#2563eb', '#1e3a8a', '#eaf2ff', '#dbeafe', // blue
    ]);
    for (const p of EXTERNAL_CALENDAR_PALETTE) {
      expect(disallowed.has(p.bg.toLowerCase())).toBe(false);
      expect(disallowed.has(p.border.toLowerCase())).toBe(false);
      expect(p.text.toLowerCase()).toBe('#ffffff');
    }
    for (const oldKey of ['indigo', 'teal', 'cyan', 'violet', 'pink', 'slate', 'magenta', '', 'unknown']) {
      expect(normalizeExternalColourKey(oldKey)).toBe('purple');
    }
  });

  it('calls events.list with skipCache: true and exposes syncExternalCalendars', async () => {
    const spy = vi.spyOn(apiClient, 'sendApiRequest')
      .mockResolvedValueOnce({
        ok: true,
        data: { events: [], stale: true, last_synced_at: null, sync_error: null },
        meta: { requestId: 'r1', timestamp: '2026-12-23T00:00:00.000Z' },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { synced_count: 1, skipped_count: 0, failed_count: 0, stale: false, last_synced_at: '2026-12-23T09:00:00.000Z', sync_error: null },
        meta: { requestId: 'r2', timestamp: '2026-12-23T09:00:00.000Z' },
      });
    await fetchExternalCalendarEvents('2026-12-01', '2026-12-31', 'tok');
    expect(spy).toHaveBeenNthCalledWith(1, 'externalCalendar.events.list', { from: '2026-12-01', to: '2026-12-31' }, { token: 'tok', skipCache: true });
    const syncRes = await syncExternalCalendars('tok');
    expect(spy).toHaveBeenNthCalledWith(2, 'externalCalendar.sync', {}, { token: 'tok', skipCache: true });
    expect(syncRes.synced_count).toBe(1);
    spy.mockRestore();
  });

  it('renders own month classes immediately without placeholder chips while external events have not arrived', () => {
    const html = renderToStaticMarkup(
      React.createElement(MonthCalendarView, {
        yearMonthStr: '2026-12',
        sessions: [{
          session_id: 's1', student_id: 'STU_001', student_name: 'Riya',
          schedule_date: '2026-12-23', schedule_time: '10:00', status: 'SCHEDULED', session_status: 'SCHEDULED',
        } as any],
        students: [{ student_id: 'STU_001', student_name: 'Riya' } as any],
        onSelectDate: () => {},
        activeTz: 'Asia/Kolkata',
      })
    );
    expect(html).toContain('10:00 AM Riya');
    expect(html).not.toContain('data-external-chip="true"');
    expect(html).not.toContain('Syncing...');
  });

  it('merges month chips in time order and counts owner classes only', () => {
    const html = renderToStaticMarkup(
      React.createElement(MonthCalendarView, {
        yearMonthStr: '2026-12',
        sessions: [{
          session_id: 's1', student_id: 'STU_001', student_name: 'Riya',
          schedule_date: '2026-12-23', schedule_time: '10:00', status: 'SCHEDULED', session_status: 'SCHEDULED',
        } as any],
        students: [{ student_id: 'STU_001', student_name: 'Riya' } as any],
        externalEvents: [sampleExtEvent],
        onSelectDate: () => {},
        activeTz: 'Asia/Kolkata',
      })
    );
    expect(html).toContain('1 class<');
    expect(html).toContain('9:00 AM Zaeemah');
    expect(html).toContain('10:00 AM Riya');
    expect(html.indexOf('9:00 AM Zaeemah')).toBeLessThan(html.indexOf('10:00 AM Riya'));
    expect(html).toContain('data-external-chip="true"');
  });

  it('renders no Join or attendance control on external events in Week and Day views', () => {
    const extItem = toCalendarEventItem(sampleExtEvent);
    expect(renderToStaticMarkup(React.createElement(WeekEventJoinButton, { event: extItem, dateKey: '2026-12-23' }))).toBe('');

    const weekCols = mergeExternalIntoDayColumns(
      [{ dateKey: '2026-12-23', dayName: 'Wed', dayNumber: '23', isToday: true, events: [] }],
      [sampleExtEvent]
    );
    const weekHtml = renderToStaticMarkup(React.createElement(WeeklyTimeGrid, { dayColumns: weekCols }));
    expect(weekHtml).toContain('Zaeemah');
    expect(weekHtml).not.toContain('Join');
    expect(weekHtml).not.toContain('No meeting link');

    const dayHtml = renderToStaticMarkup(
      React.createElement(DayCalendarView, { selectedDateStr: '2026-12-23', events: [extItem] })
    );
    expect(dayHtml).toContain('Zaeemah');
    expect(dayHtml).toContain('Bambinos');
    expect(dayHtml).toContain('—');
    expect(dayHtml).not.toContain('Join');
    expect(dayHtml).not.toContain('Attended');
    expect(dayHtml).not.toContain('Unrecorded');
  });

  it('renders read-only ExternalEventPopup with Close as the only button', () => {
    const html = renderToStaticMarkup(React.createElement(ExternalEventPopup, { event: sampleExtEvent, onClose: () => {} }));
    expect(html).toContain('Read-only, from Bambinos');
    expect((html.match(/<button/g) || []).length).toBe(1);
    expect(html).toContain('Close');
  });

  it('renders ExternalCalendarPanel with Syncing... while syncing and stale warning on failure', () => {
    const cals = [{ calendar_id: 'extcal_1', name: 'Bambinos', colour_key: 'deep_teal' as const, enabled: true, last_synced_at: '2026-12-23T08:00:00.000Z', last_sync_status: 'FAILED', event_count: 2 }];
    expect(renderToStaticMarkup(React.createElement(ExternalCalendarPanel, {
      calendars: [], stale: false, lastSyncedAt: null, onToggleEnabled: async () => {}, onRemove: async () => {},
    }))).toBe('');
    expect(renderToStaticMarkup(React.createElement(ExternalCalendarPanel, {
      calendars: cals, stale: true, syncing: true, lastSyncedAt: '2026-12-23T08:00:00.000Z', onToggleEnabled: async () => {}, onRemove: async () => {},
    }))).toContain('Syncing...');
    expect(renderToStaticMarkup(React.createElement(ExternalCalendarPanel, {
      calendars: cals, stale: true, syncing: false, lastSyncedAt: '2026-12-23T08:00:00.000Z', onToggleEnabled: async () => {}, onRemove: async () => {},
    }))).toContain('Sync failed - showing last synced data');
  });

  it('renders Dashboard two columns with stacking CSS, empty state, and failed-fetch fallback', () => {
    const css = fs.readFileSync(path.resolve('src/domains/dashboard/todayClassesSection.module.css'), 'utf8');
    expect(css).toContain('@media (max-width: 899px)');
    expect(css).toContain('grid-template-columns: 1fr');

    const emptyHtml = renderToStaticMarkup(
      React.createElement(TodayClassesSection, { classes: [], selectedDateKey: '2026-12-23', activeTz: 'Asia/Kolkata', externalEvents: [] })
    );
    expect(emptyHtml).toContain('My Classes');
    expect(emptyHtml).toContain('External Classes');
    expect(emptyHtml).toContain('No external classes today.');

    const failHtml = renderToStaticMarkup(
      React.createElement(TodayClassesSection, {
        classes: [], selectedDateKey: '2026-12-23', activeTz: 'Asia/Kolkata',
        externalEvents: [], externalError: 'Network down', externalLastSyncedAt: '2026-12-23T08:00:00.000Z',
      })
    );
    expect(failHtml).toContain('Could not load external classes');
    expect(failHtml).toContain('Last synced');

    const rowHtml = renderToStaticMarkup(
      React.createElement(TodayClassesSection, {
        classes: [], selectedDateKey: '2026-12-23', activeTz: 'Asia/Kolkata', externalEvents: [sampleExtEvent],
      })
    );
    const extSlice = rowHtml.slice(rowHtml.indexOf('external-classes-column'));
    expect(extSlice).toContain('Zaeemah');
    expect(extSlice).toContain('Bambinos');
    expect(extSlice).not.toContain('<button');
  });
});
