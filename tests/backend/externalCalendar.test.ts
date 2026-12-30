import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

const require = createRequire(import.meta.url);
const SheetRegistry = require('../../02-backend/apps-script/sheets/SheetRegistry.gs');
const OperationRouter = require('../../02-backend/apps-script/api/OperationRouter.gs');
const IcsParser = require('../../02-backend/apps-script/externalCalendar/IcsParser.gs');
const ExtSec = require('../../02-backend/apps-script/externalCalendar/ExternalCalendarSecurity.gs');
const ExtSvc = require('../../02-backend/apps-script/externalCalendar/ExternalCalendarService.gs');

const FAKE_HOST = 'calendar.example.test';
const FAKE_TOKEN = 'FAKE_SECRET_TOKEN_98765';
const FAKE_FEED_URL = `https://${FAKE_HOST}/feeds/${FAKE_TOKEN}.ics`;

const FIXTURE_ICS = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'BEGIN:VEVENT',
  'UID:uid-utc-cross',
  'SUMMARY:Zaeemah  Khan',
  'DESCRIPTION:Line one',
  ' continued with space',
  '\tand tab',
  'DTSTART:20261223T200000Z',
  'DTEND:20261223T204500Z',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:uid-all-day',
  'SUMMARY:Holiday Block',
  'DTSTART;VALUE=DATE:20261225',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:uid-duration',
  'SUMMARY:Aarav',
  'DTSTART;TZID=America/New_York:20261224T090000',
  'DURATION:PT45M',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:uid-default-30',
  'SUMMARY:Maya',
  'DTSTART:20261224T110000',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:uid-cancelled',
  'SUMMARY:Cancelled Student',
  'STATUS:CANCELLED',
  'DTSTART:20261224T120000Z',
  'DTEND:20261224T130000Z',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:uid-malformed',
  'SUMMARY:Broken Time',
  'DTSTART:NOT-A-DATE',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

function createPropsMock(initial: Record<string, string>) {
  const store: Record<string, string> = { ...initial };
  return {
    getScriptProperties: () => ({
      getProperty: (k: string) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setProperty: (k: string, v: string) => { store[k] = String(v); },
      deleteProperty: (k: string) => { delete store[k]; },
      getProperties: () => ({ ...store }),
    }),
  };
}

function formatIstForUtilities(dateObj: Date, _tz: string, fmt: string): string {
  const ist = new Date(dateObj.getTime() + 330 * 60 * 1000);
  const p2 = (n: number) => (n < 10 ? `0${n}` : String(n));
  if (fmt === 'yyyy-MM-dd') return `${ist.getUTCFullYear()}-${p2(ist.getUTCMonth() + 1)}-${p2(ist.getUTCDate())}`;
  if (fmt === 'HH:mm') return `${p2(ist.getUTCHours())}:${p2(ist.getUTCMinutes())}`;
  return dateObj.toISOString();
}

describe('External Calendar Backend', () => {
  let ss: MockSpreadsheet;
  let fetchSpy: ReturnType<typeof vi.fn>;
  let origProps: unknown;
  let origFetch: unknown;
  let origUtils: unknown;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T12:00:00.000Z'));
    ss = new MockSpreadsheet();
    origProps = (globalThis as any).PropertiesService;
    origFetch = (globalThis as any).UrlFetchApp;
    origUtils = (globalThis as any).Utilities;
    fetchSpy = vi.fn(() => ({
      getResponseCode: () => 200,
      getContentText: () => FIXTURE_ICS,
    }));
    (globalThis as any).PropertiesService = createPropsMock({ EXTERNAL_FEED_ALLOWED_HOSTS: FAKE_HOST });
    (globalThis as any).UrlFetchApp = { fetch: fetchSpy };
    (globalThis as any).Utilities = { formatDate: formatIstForUtilities };
  });

  afterEach(() => {
    vi.useRealTimers();
    (globalThis as any).PropertiesService = origProps;
    (globalThis as any).UrlFetchApp = origFetch;
    (globalThis as any).Utilities = origUtils;
    vi.restoreAllMocks();
  });

  it('registers all externalCalendar.* operations including sync without altering canonical sheets', () => {
    const ops = OperationRouter.getRegisteredOperations();
    for (const op of ['externalCalendar.list', 'externalCalendar.add', 'externalCalendar.update', 'externalCalendar.remove', 'externalCalendar.events.list', 'externalCalendar.sync']) {
      expect(ops).toContain(op);
    }
    expect(SheetRegistry.getCanonicalSheetNames()).toEqual(['Students', 'Packages', 'Payments', 'ClassSessions']);
  });

  it('unfolds lines, converts UTC to IST across date boundary, handles all-day, DURATION, default 30m, CANCELLED, and malformed blocks', () => {
    const parsed = IcsParser.parseIcsCalendar(FIXTURE_ICS);
    expect(parsed.ok).toBe(true);
    expect(parsed.skipped).toBe(1);
    expect(parsed.events).toHaveLength(4);

    const utcCross = parsed.events.find((e: any) => e.uid === 'uid-utc-cross');
    expect(utcCross.date_key).toBe('2026-12-24');
    expect(utcCross.start_time).toBe('01:30');
    expect(utcCross.end_time).toBe('02:15');
    expect(utcCross.duration_minutes).toBe(45);
    expect(utcCross.summary).toBe('Zaeemah  Khan');
    expect(utcCross.description).toBe('Line onecontinued with spaceand tab');

    const allDay = parsed.events.find((e: any) => e.uid === 'uid-all-day');
    expect(allDay.all_day).toBe(1);
    expect(allDay.date_key).toBe('2026-12-25');
    expect(allDay.start_time).toBe('');
    expect(allDay.end_time).toBe('');

    const durEv = parsed.events.find((e: any) => e.uid === 'uid-duration');
    expect(durEv.date_key).toBe('2026-12-24');
    expect(durEv.start_time).toBe('09:00');
    expect(durEv.end_time).toBe('09:45');
    expect(durEv.duration_minutes).toBe(45);

    const defEv = parsed.events.find((e: any) => e.uid === 'uid-default-30');
    expect(defEv.start_time).toBe('11:00');
    expect(defEv.end_time).toBe('11:30');
    expect(defEv.duration_minutes).toBe(30);
    expect(parsed.events.find((e: any) => e.uid === 'uid-cancelled')).toBeUndefined();
  });

  it('rejects empty allowlist, bad hosts, http, userinfo, non-standard ports, IPs, localhost, redirects, oversize, and >2000 events', () => {
    (globalThis as any).PropertiesService = createPropsMock({});
    const noAllow = ExtSec.extValidateFeedUrl(FAKE_FEED_URL);
    expect(noAllow.valid).toBe(false);
    expect(noAllow.code).toBe('FEED_HOST_NOT_ALLOWED');
    expect(noAllow.message).not.toContain(FAKE_TOKEN);

    (globalThis as any).PropertiesService = createPropsMock({ EXTERNAL_FEED_ALLOWED_HOSTS: FAKE_HOST });
    for (const bad of [
      `http://${FAKE_HOST}/${FAKE_TOKEN}.ics`,
      `https://user:pass@${FAKE_HOST}/${FAKE_TOKEN}.ics`,
      `https://${FAKE_HOST}:8443/${FAKE_TOKEN}.ics`,
      'https://127.0.0.1/feed.ics',
      'https://localhost/feed.ics',
      'https://box.local/feed.ics',
      'https://[::1]/feed.ics',
      `https://evil.example.test/${FAKE_TOKEN}.ics`,
    ]) {
      const r = ExtSec.extValidateFeedUrl(bad);
      expect(r.valid).toBe(false);
      expect(r.message).not.toContain(FAKE_TOKEN);
    }

    fetchSpy.mockReturnValueOnce({ getResponseCode: () => 302, getContentText: () => '' });
    const redir = ExtSec.extFetchFeedBody(FAKE_FEED_URL, `https://${FAKE_HOST}/...`);
    expect(redir.ok).toBe(false);
    expect(redir.message).toContain(`https://${FAKE_HOST}/...`);
    expect(redir.message).not.toContain(FAKE_TOKEN);
    expect(fetchSpy).toHaveBeenCalledWith(FAKE_FEED_URL, { method: 'get', muteHttpExceptions: true, followRedirects: false });

    const bigBody = `BEGIN:VCALENDAR\n${'X'.repeat(2 * 1024 * 1024 + 10)}`;
    fetchSpy.mockReturnValueOnce({ getResponseCode: () => 200, getContentText: () => bigBody });
    expect(ExtSec.extFetchFeedBody(FAKE_FEED_URL, `https://${FAKE_HOST}/...`).code).toBe('FEED_TOO_LARGE');

    const tooMany = ['BEGIN:VCALENDAR'];
    for (let i = 0; i < 2001; i++) tooMany.push('BEGIN:VEVENT', `UID:u${i}`, 'DTSTART:20261224T090000Z', 'END:VEVENT');
    tooMany.push('END:VCALENDAR');
    expect(IcsParser.parseIcsCalendar(tooMany.join('\n')).code).toBe('FEED_TOO_LARGE');
  });

  it('never fetches inside events.list, syncs only when stale, preserves data on failure, reconciles UIDs, and falls back old colour keys to purple', () => {
    const addRes = ExtSvc.ExtCalSvc_add(ss, { name: 'Bambinos', colour_key: 'plum', feed_url: FAKE_FEED_URL }, 'idemp_1');
    expect(addRes.success).toBe(true);
    expect(addRes.data.calendar.calendar_id.startsWith('extcal_')).toBe(true);
    expect(addRes.data.skipped).toBe(1);
    expect(JSON.stringify(addRes)).not.toContain(FAKE_TOKEN);

    const replay = ExtSvc.ExtCalSvc_add(ss, { name: 'Bambinos', colour_key: 'plum', feed_url: FAKE_FEED_URL }, 'idemp_1');
    expect(replay.data.calendar.calendar_id).toBe(addRes.data.calendar.calendar_id);
    expect(ExtSvc.ExtCalSvc_add(ss, { name: 'Other', colour_key: 'purple', feed_url: FAKE_FEED_URL }).code).toBe('DUPLICATE_FEED');
    expect(ExtSvc.ExtCalSvc_add(ss, { name: 'Bad', colour_key: 'deep_teal', feed_url: `https://${FAKE_HOST}/other.ics` }).code).toBe('VALIDATION_ERROR');

    // Old stored colour keys (including indigo, deep_teal, brown, charcoal, magenta) fall back to purple on read without rewriting the stored sheet row
    const calSheet = ss.getSheetByName('ExternalCalendars')!;
    for (const oldKey of ['indigo', 'deep_teal', 'brown', 'charcoal', 'teal', 'cyan', 'violet', 'pink', 'slate', 'magenta']) {
      calSheet.getRange(2, 3, 1, 1).setValue(oldKey);
      expect(ExtSvc.ExtCalSvc_list(ss).data[0].colour_key).toBe('purple');
      expect(calSheet.getRange(2, 3, 1, 1).getValues()[0][0]).toBe(oldKey);
      expect(ExtSvc.ExtCalSvc_listEvents(ss, { from: '2026-12-23', to: '2026-12-30' }).data.events[0].colour_key).toBe('purple');
    }

    // Fresh cache: sync skips network fetch
    fetchSpy.mockClear();
    expect(ExtSvc.ExtCalSvc_sync(ss).data.skipped_count).toBe(1);
    expect(fetchSpy).not.toHaveBeenCalled();

    // Make calendar stale (>15 min): events.list MUST NOT fetch remotely!
    const oldIso = new Date(Date.now() - 20 * 60 * 1000).toISOString();
    calSheet.getRange(2, 7, 1, 1).setValue(oldIso);
    fetchSpy.mockClear();
    const staleList = ExtSvc.ExtCalSvc_listEvents(ss, { from: '2026-12-23', to: '2026-12-30' });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(staleList.data.stale).toBe(true);
    expect(staleList.data.last_synced_at).toBe(oldIso);
    expect(staleList.data.events).toHaveLength(4);

    // externalCalendar.sync with 200 empty feed fails safely and keeps previous 4 rows
    fetchSpy.mockReturnValueOnce({ getResponseCode: () => 200, getContentText: () => 'BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR' });
    const failSync = ExtSvc.ExtCalSvc_sync(ss);
    expect(failSync.data.failed_count).toBe(1);
    expect(failSync.data.stale).toBe(true);
    expect(ExtSvc.ExtCalSvc_listEvents(ss, { from: '2026-12-23', to: '2026-12-30' }).data.events).toHaveLength(4);
    expect(JSON.stringify(failSync)).not.toContain(FAKE_TOKEN);

    // Immediate non-forced retry after failure is skipped by 15-minute backoff
    const backedOffSync = ExtSvc.ExtCalSvc_sync(ss, false);
    expect(backedOffSync.data.synced_count).toBe(0);
    expect(backedOffSync.data.skipped_count).toBe(1);
    expect(backedOffSync.data.stale).toBe(true);

    // Forced manual sync with 1 event succeeds and reconciles vanished UIDs
    const oneEventIcs = 'BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nUID:uid-utc-cross\nSUMMARY:Zaeemah  Khan\nDTSTART:20261224T040000Z\nDTEND:20261224T043000Z\nEND:VEVENT\nEND:VCALENDAR';
    fetchSpy.mockReturnValueOnce({ getResponseCode: () => 200, getContentText: () => oneEventIcs });
    const okSync = ExtSvc.ExtCalSvc_sync(ss, true);
    expect(okSync.data.synced_count).toBe(1);
    expect(okSync.data.stale).toBe(false);
    const afterEvents = ExtSvc.ExtCalSvc_listEvents(ss, { from: '2026-12-23', to: '2026-12-30' });
    expect(afterEvents.data.stale).toBe(false);
    expect(afterEvents.data.events).toHaveLength(1);
    expect(afterEvents.data.events[0].uid).toBe('uid-utc-cross');

    // Update: blank feed_url keeps existing link without fetching
    const cid = addRes.data.calendar.calendar_id;
    fetchSpy.mockClear();
    const keepRes = ExtSvc.ExtCalSvc_update(ss, { calendar_id: cid, name: 'Bambinos 2', colour_key: 'purple', feed_url: '   ' });
    expect(keepRes.success).toBe(true);
    expect(keepRes.data.name).toBe('Bambinos 2');
    expect(keepRes.data.colour_key).toBe('purple');
    expect(ExtSvc.ExtCalSvc_update(ss, { calendar_id: cid, colour_key: 'indigo' }).code).toBe('VALIDATION_ERROR');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(calSheet.getRange(2, 4, 1, 1).getValues()[0][0]).toBe(FAKE_FEED_URL);

    // Update: invalid host, http, or non-ICS body fails safely and keeps old link and events
    const badHost = ExtSvc.ExtCalSvc_update(ss, { calendar_id: cid, feed_url: 'https://evil.example.test/secret.ics' });
    expect(badHost.success).toBe(false);
    expect(badHost.code).toBe('FEED_HOST_NOT_ALLOWED');
    expect(badHost.message).not.toContain('secret');

    const badScheme = ExtSvc.ExtCalSvc_update(ss, { calendar_id: cid, feed_url: `http://${FAKE_HOST}/new.ics` });
    expect(badScheme.success).toBe(false);
    expect(badScheme.code).toBe('INVALID_FEED_URL');

    const newUrl = `https://${FAKE_HOST}/feeds/NEW_TOKEN_54321.ics`;
    fetchSpy.mockReturnValueOnce({ getResponseCode: () => 200, getContentText: () => '<html>Not ICS</html>' });
    const badBody = ExtSvc.ExtCalSvc_update(ss, { calendar_id: cid, feed_url: newUrl });
    expect(badBody.success).toBe(false);
    expect(badBody.code).toBe('INVALID_ICS');
    expect(badBody.message).not.toContain('NEW_TOKEN_54321');
    expect(calSheet.getRange(2, 4, 1, 1).getValues()[0][0]).toBe(FAKE_FEED_URL);
    expect(ExtSvc.ExtCalSvc_listEvents(ss, { from: '2026-12-23', to: '2026-12-30' }).data.events).toHaveLength(1);

    // Update: valid new link replaces stored link, never returns it, and re-syncs immediately
    const replacedIcs = 'BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nUID:uid-new-1\nSUMMARY:New Student\nDTSTART:20261224T050000Z\nDTEND:20261224T053000Z\nEND:VEVENT\nEND:VCALENDAR';
    fetchSpy.mockReturnValueOnce({ getResponseCode: () => 200, getContentText: () => replacedIcs });
    const updOk = ExtSvc.ExtCalSvc_update(ss, { calendar_id: cid, name: 'Bambinos 3', feed_url: newUrl });
    expect(updOk.success).toBe(true);
    expect(JSON.stringify(updOk)).not.toContain('NEW_TOKEN_54321');
    expect(calSheet.getRange(2, 4, 1, 1).getValues()[0][0]).toBe(newUrl);
    const replacedEvents = ExtSvc.ExtCalSvc_listEvents(ss, { from: '2026-12-23', to: '2026-12-30' }).data.events;
    expect(replacedEvents).toHaveLength(1);
    expect(replacedEvents[0].uid).toBe('uid-new-1');

    // Remove calendar deletes calendar and its events
    expect(ExtSvc.ExtCalSvc_remove(ss, { calendar_id: cid }).success).toBe(true);
    expect(ExtSvc.ExtCalSvc_list(ss).data).toHaveLength(0);
    expect(ss.getSheetByName('ExternalCalendarEvents')!.getLastRow()).toBe(1);
  });

  it('unescapes RFC 5545 text escapes in SUMMARY, LOCATION, and DESCRIPTION in order', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:uid-comma',
      'SUMMARY:Demo · Utkarsh\\, Siddhi mandhan\\,',
      'DTSTART:20261224T040000Z',
      'DTEND:20261224T043000Z',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:uid-semi',
      'SUMMARY:Math\\; Science\\; Lab',
      'DTSTART:20261224T050000Z',
      'DTEND:20261224T053000Z',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:uid-backslash',
      'SUMMARY:Path C:\\\\new\\\\,end\\:ok\\nnext\\Nline',
      'LOCATION:Room A\\, Floor 2\\; Wing B\\nNorth',
      'DESCRIPTION:Line 1\\nLine 2\\NLine 3\\\\nLiteral\\, here\\; done\\x',
      'DTSTART:20261224T060000Z',
      'DTEND:20261224T063000Z',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const parsed = IcsParser.parseIcsCalendar(ics);
    expect(parsed.ok).toBe(true);
    expect(parsed.events).toHaveLength(3);

    const commaEv = parsed.events.find((e: any) => e.uid === 'uid-comma');
    expect(commaEv.summary).toBe('Demo · Utkarsh, Siddhi mandhan,');

    const semiEv = parsed.events.find((e: any) => e.uid === 'uid-semi');
    expect(semiEv.summary).toBe('Math; Science; Lab');

    const bsEv = parsed.events.find((e: any) => e.uid === 'uid-backslash');
    expect(parsed.events.find((e: any) => e.uid === 'uid-backslash').summary).toBe('Path C:\\new\\,end:ok next line');
    expect(bsEv.location).toBe('Room A, Floor 2; Wing B North');
    expect(bsEv.description).toBe('Line 1\nLine 2\nLine 3\\nLiteral, here; donex');
  });

  it('stamps last_synced_at and OK status on HTTP 304 Not Modified and runs on jittered 15-min trigger ticks', () => {
    fetchSpy.mockReturnValueOnce({
      getResponseCode: () => 200,
      getHeaders: () => ({ ETag: '"v1"', 'Last-Modified': 'Sat, 26 Dec 2026 12:00:00 GMT' }),
      getContentText: () => FIXTURE_ICS,
    });
    const addRes = ExtSvc.ExtCalSvc_add(ss, { name: 'Bambinos', colour_key: 'plum', feed_url: FAKE_FEED_URL });
    expect(addRes.success).toBe(true);
    const calSheet = ss.getSheetByName('ExternalCalendars')!;
    const earlierIso = new Date(Date.now() - 13.5 * 60 * 1000).toISOString();
    calSheet.getRange(2, 7, 1, 1).setValue(earlierIso);

    // Without jitterMs, 13.5m is skipped by 15m TTL
    fetchSpy.mockClear();
    expect(ExtSvc.ExtCalSvc_sync(ss, false).data.skipped_count).toBe(1);
    expect(fetchSpy).not.toHaveBeenCalled();

    // With scheduled-trigger jitterMs (2 min), 13.5m proceeds and 304 stamps last_synced_at + OK
    fetchSpy.mockReturnValueOnce({
      getResponseCode: () => 304,
      getHeaders: () => ({ ETag: '"v1"' }),
      getContentText: () => '',
    });
    const syncRes = ExtSvc.ExtCalSvc_sync(ss, false, { jitterMs: 2 * 60 * 1000 });
    expect(syncRes.success).toBe(true);
    expect(syncRes.data.synced_count).toBe(1);
    expect(syncRes.data.failed_count).toBe(0);
    expect(syncRes.data.stale).toBe(false);
    expect(syncRes.data.last_synced_at).toBeTruthy();
    expect(Date.parse(syncRes.data.last_synced_at)).toBeGreaterThan(Date.parse(earlierIso));
    expect(calSheet.getRange(2, 7, 1, 1).getValues()[0][0]).toBe(syncRes.data.last_synced_at);
    expect(calSheet.getRange(2, 8, 1, 1).getValues()[0][0]).toBe('OK');
    expect(calSheet.getRange(2, 9, 1, 1).getValues()[0][0]).toBe('');
  });
});
