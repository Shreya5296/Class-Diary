import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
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
import { fetchExternalCalendarEvents, syncExternalCalendars, updateExternalCalendar } from '../../src/domains/externalCalendar/externalCalendarApi';
import * as apiClient from '../../src/api/apiClient';
import { MonthCalendarView } from '../../src/domains/calendar/MonthCalendarView';
import { WeeklyTimeGrid } from '../../src/domains/calendar/WeeklyTimeGrid';
import { WeekEventJoinButton } from '../../src/domains/calendar/WeekEventJoinButton';
import { DayCalendarView } from '../../src/domains/calendar/DayCalendarView';
import { ExternalEventPopup, BAMBINOS_PORTAL_URL } from '../../src/domains/calendar/ExternalEventPopup';
import { ExternalCalendarPanel } from '../../src/domains/calendar/ExternalCalendarPanel';
import { LinkedCalendarRow } from '../../src/domains/calendar/LinkedCalendarRow';
import { AddExternalCalendarModal } from '../../src/domains/calendar/AddExternalCalendarModal';
import { mergeExternalIntoDayColumns, toCalendarEventItem } from '../../src/domains/calendar/externalEventAdapter';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';

const sampleExtEvent: ExternalCalendarEvent = {
  calendar_id: 'extcal_test1',
  calendar_name: 'Bambinos',
  colour_key: 'plum',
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
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T06:00:00.000Z')); // 11:30 AM IST
  });

  afterEach(() => {
    vi.useRealTimers();
  });
  it('defines exactly 2 pale tinted palette keys (purple, plum) free of green/red/amber/blue/grey and falls back legacy keys to purple', () => {
    expect(DEFAULT_EXTERNAL_COLOUR_KEY).toBe('purple');
    expect(EXTERNAL_COLOUR_KEYS).toEqual(['purple', 'plum']);
    expect(new Set(EXTERNAL_COLOUR_KEYS).size).toBe(2);
    expect(EXTERNAL_CALENDAR_PALETTE.map((p) => p.bg.toLowerCase())).toEqual([
      '#f5f3ff', '#fae8ff',
    ]);
    expect(EXTERNAL_CALENDAR_PALETTE.map((p) => p.border.toLowerCase())).toEqual([
      '#5b21b6', '#86198f',
    ]);
    expect(EXTERNAL_CALENDAR_PALETTE.map((p) => p.text.toLowerCase())).toEqual([
      '#5b21b6', '#86198f',
    ]);
    const disallowed = new Set([
      '#059669', '#ecfdf5', '#a7f3d0', '#065f46', // green
      '#115e59', '#f0fdfa', // removed deep teal
      '#78350f', '#4a2311', '#efe5dd', // removed brown
      '#334155', '#475569', '#64748b', '#f1f5f9', // removed charcoal / grey
      '#4338ca', '#e0e7ff', '#eef2ff', // removed indigo
      '#dc2626', '#fef2f2', '#fecaca', '#991b1b', // red / pale red
      '#be185d', '#fdf2f8', // removed magenta / pink
      '#d97706', '#fffbeb', '#fde68a', '#92400e', // amber
      '#2563eb', '#1e3a8a', '#eaf2ff', '#dbeafe', // blue
      '#ffffff', // no white text on dark solid fills
    ]);
    const tokensCss = fs.readFileSync(path.resolve('src/styles/tokens.css'), 'utf8');
    for (const p of EXTERNAL_CALENDAR_PALETTE) {
      expect(disallowed.has(p.bg.toLowerCase())).toBe(false);
      expect(disallowed.has(p.border.toLowerCase())).toBe(false);
      expect(disallowed.has(p.text.toLowerCase())).toBe(false);
      expect(tokensCss).toContain(p.bg.toLowerCase());
      expect(tokensCss).toContain(p.text.toLowerCase());
    }
    for (const oldKey of ['indigo', 'deep_teal', 'brown', 'charcoal', 'teal', 'cyan', 'violet', 'pink', 'slate', 'magenta', '', 'unknown']) {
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

  it('omits blank feed_url on updateExternalCalendar and sends trimmed feed_url when provided', async () => {
    const spy = vi.spyOn(apiClient, 'sendApiRequest')
      .mockResolvedValue({ ok: true, data: {}, meta: { requestId: 'r3', timestamp: '2026-12-23T09:00:00.000Z' } });
    await updateExternalCalendar({ calendar_id: 'extcal_1', name: 'A', colour_key: 'purple', feed_url: '   ' }, 'tok');
    expect(spy).toHaveBeenNthCalledWith(1, 'externalCalendar.update', { calendar_id: 'extcal_1', name: 'A', colour_key: 'purple' }, { token: 'tok' });
    await updateExternalCalendar({ calendar_id: 'extcal_1', name: 'A', colour_key: 'plum', feed_url: '  https://cal.example.test/new.ics  ' }, 'tok');
    expect(spy).toHaveBeenNthCalledWith(2, 'externalCalendar.update', { calendar_id: 'extcal_1', name: 'A', colour_key: 'plum', feed_url: 'https://cal.example.test/new.ics' }, { token: 'tok' });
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

  it('merges month chips in time order and counts every class shown for that day', () => {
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
    expect(html).toContain('2 classes<');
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
    const dayBody = dayHtml.split('aria-label="Calendar status legend"')[0];
    expect(dayBody).toContain('Zaeemah');
    expect(dayBody).toContain('Bambinos');
    expect(dayBody).toContain('—');
    expect(dayBody).not.toContain('Join');
    expect(dayBody).not.toContain('Attended');
    expect(dayBody).not.toContain('Unrecorded');
  });

  it('renders read-only ExternalEventPopup with Close and Open in Bambinos link button', () => {
    const html = renderToStaticMarkup(React.createElement(ExternalEventPopup, { event: sampleExtEvent, onClose: () => {} }));
    expect(html).toContain('Read-only, from Bambinos');
    expect((html.match(/<button/g) || []).length).toBe(1);
    expect(html).toContain('Close');
    expect(html).toContain('Open in Bambinos');
    expect(html).toContain(`href="${BAMBINOS_PORTAL_URL}"`);
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');

    const withJoin = renderToStaticMarkup(
      React.createElement(ExternalEventPopup, {
        event: { ...sampleExtEvent, join_url: 'https://meet.example.com/room-123' },
        onClose: () => {},
      })
    );
    expect(withJoin).toContain('href="https://meet.example.com/room-123"');

    const withUnsafe = renderToStaticMarkup(
      React.createElement(ExternalEventPopup, {
        event: { ...sampleExtEvent, join_url: 'javascript:alert(1)' },
        onClose: () => {},
      })
    );
    expect(withUnsafe).toContain(`href="${BAMBINOS_PORTAL_URL}"`);
    expect(withUnsafe).not.toContain('javascript:');
  });

  it('renders ExternalCalendarPanel with Syncing... before first load and stale warning only after failure', () => {
    const cals = [{ calendar_id: 'extcal_1', name: 'Bambinos', colour_key: 'plum' as const, enabled: true, last_synced_at: '2026-12-23T08:00:00.000Z', last_sync_status: 'FAILED', event_count: 2 }];
    const initialHtml = renderToStaticMarkup(React.createElement(ExternalCalendarPanel, {
      calendars: [], stale: true, hasLoaded: false, lastSyncedAt: null, onToggleEnabled: async () => {}, onRemove: async () => {},
    }));
    expect(initialHtml).toContain('Syncing...');
    expect(initialHtml).not.toContain('Sync failed');
    expect(renderToStaticMarkup(React.createElement(ExternalCalendarPanel, {
      calendars: [], stale: false, hasLoaded: true, lastSyncedAt: null, onToggleEnabled: async () => {}, onRemove: async () => {},
    }))).toBe('');
    expect(renderToStaticMarkup(React.createElement(ExternalCalendarPanel, {
      calendars: cals, stale: true, syncing: true, hasLoaded: true, lastSyncedAt: '2026-12-23T08:00:00.000Z', onToggleEnabled: async () => {}, onRemove: async () => {},
    }))).toContain('Syncing...');
    expect(renderToStaticMarkup(React.createElement(ExternalCalendarPanel, {
      calendars: cals, stale: true, syncError: 'Timeout', syncing: false, hasLoaded: true, lastSyncedAt: '2026-12-23T08:00:00.000Z', onToggleEnabled: async () => {}, onRemove: async () => {},
    }))).toContain('Sync failed - showing last synced data');
    const staleOnlyHtml = renderToStaticMarkup(React.createElement(ExternalCalendarPanel, {
      calendars: cals, stale: true, syncError: null, syncing: false, hasLoaded: true, lastSyncedAt: '2026-12-23T08:00:00.000Z', onToggleEnabled: async () => {}, onRemove: async () => {},
    }));
    expect(staleOnlyHtml).toContain('Bambinos data may be out of date - last synced');
    expect(staleOnlyHtml.toLowerCase()).not.toContain('failed');
    expect(staleOnlyHtml.toLowerCase()).not.toContain('could not load');

    // Sync status renders inside the first linked-calendar row right after the calendar name, once across multiple calendars, with Sync now on the same strip
    const twoCals = [
      cals[0],
      { calendar_id: 'extcal_2', name: 'Robotics', colour_key: 'purple' as const, enabled: true, last_synced_at: '2026-12-23T05:59:00.000Z', last_sync_status: 'OK', event_count: 1 },
    ];
    const inlineHtml = renderToStaticMarkup(React.createElement(ExternalCalendarPanel, {
      calendars: twoCals,
      stale: false,
      syncError: null,
      syncing: false,
      hasLoaded: true,
      lastSyncedAt: '2026-12-23T05:59:00.000Z',
      onToggleEnabled: async () => {},
      onRemove: async () => {},
      onSyncNow: async () => {},
    }));
    expect(inlineHtml).not.toContain('syncHeader');
    expect((inlineHtml.match(/data-sync-state="/g) || []).length).toBe(1);
    const bambinosIdx = inlineHtml.indexOf('>Bambinos</span>');
    const statusIdx = inlineHtml.indexOf('Last synced 1 min ago');
    const toggleIdx = inlineHtml.indexOf('Show Bambinos');
    const roboticsIdx = inlineHtml.indexOf('>Robotics</span>');
    const syncBtnIdx = inlineHtml.indexOf('>Sync now</button>');
    expect(bambinosIdx).toBeGreaterThan(-1);
    expect(statusIdx).toBeGreaterThan(bambinosIdx);
    expect(statusIdx).toBeLessThan(toggleIdx);
    expect(toggleIdx).toBeLessThan(roboticsIdx);
    expect(syncBtnIdx).toBeGreaterThan(roboticsIdx);
  });

  it('shows edit pencil on LinkedCalendarRow and renders empty editable link field with exact labels, placeholders, and 2 swatches', () => {
    const cal = {
      calendar_id: 'extcal_1', name: 'Bambinos', colour_key: 'plum' as const,
      enabled: true, last_synced_at: '2026-12-23T08:00:00.000Z', last_sync_status: 'OK', event_count: 2,
    };
    const rowHtml = renderToStaticMarkup(
      React.createElement(LinkedCalendarRow, {
        calendar: cal, onToggleEnabled: async () => {}, onEdit: () => {}, onRemove: async () => {},
      })
    );
    expect(rowHtml).toContain('aria-label="Edit Bambinos"');

    const editModalHtml = renderToStaticMarkup(
      React.createElement(AddExternalCalendarModal, {
        isOpen: true, editingCalendar: cal, onClose: () => {}, onSave: async () => {}, onUpdate: async () => {},
      })
    );
    expect(editModalHtml).toContain('Edit External Calendar');
    expect(editModalHtml).toContain('External calendar link');
    expect(editModalHtml).not.toContain('.ics link');
    expect(editModalHtml).toContain('placeholder="https://.../calendar.ics"');
    expect(editModalHtml).toContain('placeholder="e.g. Bambinos"');
    expect(editModalHtml).toContain('Leave blank to keep the current link.');
    expect(editModalHtml).toMatch(/id="extcal-url"[^>]*value=""/);
    expect((editModalHtml.match(/role="radio"/g) || []).length).toBe(2);
    expect(editModalHtml).toContain('Purple');
    expect(editModalHtml).toContain('Plum');
    expect(editModalHtml).not.toContain('Indigo');
    expect(editModalHtml).not.toContain('Deep Teal');
    expect(editModalHtml).not.toContain('Brown');
    expect(editModalHtml).not.toContain('Charcoal');

    const addModalHtml = renderToStaticMarkup(
      React.createElement(AddExternalCalendarModal, {
        isOpen: true, onClose: () => {}, onSave: async () => {},
      })
    );
    expect(addModalHtml).toContain('Link External Calendar');
    expect(addModalHtml).toContain('External calendar link');
    expect(addModalHtml).not.toContain('.ics link');
    expect(addModalHtml).toContain('placeholder="https://.../calendar.ics"');
    expect(addModalHtml).toContain('placeholder="e.g. Bambinos"');
    expect(addModalHtml).toContain('Paste the calendar&#x27;s external feed link.');
    expect((addModalHtml.match(/role="radio"/g) || []).length).toBe(2);
  });

  it('renders Dashboard empty after empty response, failure warning when stale, no separate loading banner, and dims past external classes', () => {
    const css = fs.readFileSync(path.resolve('src/domains/dashboard/dashboardPage.module.css'), 'utf8');
    expect(css).toContain('@media (max-width: 1024px)');
    expect(css).toContain('grid-template-columns: 1fr');

    const useDashSrc = fs.readFileSync(path.resolve('src/domains/dashboard/useDashboardData.ts'), 'utf8');
    expect(useDashSrc).not.toContain('useExternalCalendar');
    const useCalSrc = fs.readFileSync(path.resolve('src/domains/calendar/useCalendarExternalView.ts'), 'utf8');
    expect(useCalSrc).toContain('useExternalCalendar');

    const emptyHtml = renderToStaticMarkup(
      React.createElement(TodayClassesSection, {
        classes: [], selectedDateKey: '2026-12-23', activeTz: 'Asia/Kolkata',
        externalEvents: [],
      })
    );
    expect(emptyHtml).toContain('Today&#x27;s Schedule');
    expect(emptyHtml).not.toContain('My Classes');
    expect(emptyHtml).not.toContain('External Classes');
    expect(emptyHtml).not.toContain('Loading external classes...');
    expect(emptyHtml).toContain('No classes scheduled for today.');

    const failHtml = renderToStaticMarkup(
      React.createElement(TodayClassesSection, {
        classes: [], selectedDateKey: '2026-12-23', activeTz: 'Asia/Kolkata',
        externalEvents: [],
        externalError: 'Network down', externalLastSyncedAt: '2026-12-23T08:00:00.000Z',
      })
    );
    expect(failHtml).toContain('Could not load external classes');
    expect(failHtml).toContain('Last synced');

    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-12-23T06:00:00.000Z')); // 11:30 AM IST
      const upcomingExtEvent: ExternalCalendarEvent = {
        ...sampleExtEvent, uid: 'uid-2', summary: 'Aarav',
        start_time: '16:00', end_time: '16:30',
        start_utc: '2026-12-23T10:30:00.000Z', end_utc: '2026-12-23T11:00:00.000Z',
      };
      const rowHtml = renderToStaticMarkup(
        React.createElement(TodayClassesSection, {
          classes: [], selectedDateKey: '2026-12-23', activeTz: 'Asia/Kolkata',
          externalEvents: [sampleExtEvent, upcomingExtEvent],
        })
      );
      expect(rowHtml).toContain('Zaeemah');
      expect(rowHtml).toContain('Aarav');
      expect(rowHtml).toContain('Bambinos');
      expect(rowHtml).not.toContain('<button');
      expect(rowHtml.match(/data-past="true"/g)?.length).toBe(1);
      expect(rowHtml).toContain('externalMuted');

      const monthHtml = renderToStaticMarkup(
        React.createElement(MonthCalendarView, {
          yearMonthStr: '2026-12', sessions: [], students: [],
          externalEvents: [sampleExtEvent, upcomingExtEvent], onSelectDate: () => {}, activeTz: 'Asia/Kolkata',
        })
      );
      expect(monthHtml.match(/pillPast/g)?.length).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
