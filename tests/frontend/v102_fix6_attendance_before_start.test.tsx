import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { AttendanceControl } from '../../src/domains/classes/AttendanceControl';
import { TodayClassActions } from '../../src/domains/dashboard/TodayClassActions';
import { makeIsoInTz } from '../../src/domains/dashboard/calendarEventGenerator';
import { getSessionStartTimestamp, isFutureSession } from '../../src/domains/classes/sessionFutureValidator';
import { ClassSession } from '../../src/domains/classes/classTypes';

// 2026-12-08 is the "today" of the scenario. 14:55 IST == 09:25 UTC.
const BEFORE_START_IST = '2026-12-08T09:25:00.000Z'; // 14:55 IST
const AT_START_IST = '2026-12-08T10:30:00.000Z';    // 16:00 IST sharp
const AFTER_START_IST = '2026-12-08T10:31:00.000Z'; // 16:01 IST

const startIso = makeIsoInTz('2026-12-08', '16:00', 'Asia/Kolkata');

const recSession: Partial<ClassSession> = {
  session_id: 'rec_STU_1_20261208',
  student_id: 'STU_1',
  student_name: 'Saieesh',
  status: 'SCHEDULED',
  schedule_date: '2026-12-08',
  schedule_time: '16:00',
  scheduled_start: startIso,
};

const savedSession: Partial<ClassSession> = {
  session_id: 'cs_99',
  student_id: 'STU_1',
  student_name: 'Saieesh',
  status: 'SCHEDULED',
  schedule_date: '2026-12-08',
  schedule_time: '16:00',
  scheduled_start: '2026-12-08T16:00:00+05:30',
};

describe('v102 Fix 6: Attended / No-Show not usable before the class starts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('the generated rec_ ISO string carries a real offset and parses to a timestamp', () => {
    expect(startIso).toBe('2026-12-08T16:00:00+05:30');
    const ts = getSessionStartTimestamp(recSession as ClassSession, 'Asia/Kolkata');
    expect(ts).not.toBeNull();
    vi.setSystemTime(new Date(BEFORE_START_IST));
    expect(isFutureSession(recSession as ClassSession, Date.now(), 'Asia/Kolkata')).toBe(true);
    vi.setSystemTime(new Date(AT_START_IST));
    expect(isFutureSession(recSession as ClassSession, Date.now(), 'Asia/Kolkata')).toBe(false);
  });

  describe('Class Schedule Upcoming row (AttendanceControl)', () => {
    const render = (session: Partial<ClassSession>) =>
      renderToString(
        <AttendanceControl
          status="SCHEDULED"
          creditEffect="PENDING"
          session={session}
          onUpdateStatus={() => Promise.resolve()}
          onRestoreCredit={() => Promise.resolve()}
        />
      );

    const buttonState = (html: string, label: string) => {
      const re = new RegExp(`<button[^>]*disabled[^>]*>(?:(?!</button>)[\\s\\S])*?${label}`);
      const anyBtn = new RegExp(`<button[^>]*>(?:(?!</button>)[\\s\\S])*?${label}`);
      if (!anyBtn.test(html)) return 'missing';
      return re.test(html) ? 'disabled' : 'enabled';
    };

    it('at 14:55 IST: Attended and Not Attended present but disabled with title, no Cancel button', () => {
      vi.setSystemTime(new Date(BEFORE_START_IST));
      for (const session of [recSession, savedSession]) {
        const html = render(session);
        expect(html).toContain('Attended');
        expect(html).toContain('Not Attended');
        expect(buttonState(html, 'Attended')).toBe('disabled');
        expect(buttonState(html, 'Not Attended')).toBe('disabled');
        expect(html).toContain('Opens when the class starts');
        expect(buttonState(html, 'Cancel')).toBe('missing');
      }
    });

    it('at 16:00 IST sharp and after: enabled', () => {
      for (const when of [AT_START_IST, AFTER_START_IST]) {
        vi.setSystemTime(new Date(when));
        const html = render(recSession);
        expect(buttonState(html, 'Attended')).toBe('enabled');
        expect(buttonState(html, 'Not Attended')).toBe('enabled');
        expect(html).not.toContain('Opens when the class starts');
      }
    });

    it('a session with an unreadable time keeps today\'s behaviour (buttons shown)', () => {
      vi.setSystemTime(new Date(BEFORE_START_IST));
      const unreadable: Partial<ClassSession> = {
        session_id: 'cs_bad', student_id: 'STU_1', status: 'SCHEDULED',
        schedule_date: '2026-12-08', missing_time: true,
      };
      const html = render(unreadable);
      expect(buttonState(html, 'Attended')).toBe('enabled');
      expect(buttonState(html, 'Not Attended')).toBe('enabled');
    });
  });

  describe('Dashboard today row (TodayClassActions)', () => {
    const render = (session: Partial<ClassSession>) =>
      renderToString(
        <TodayClassActions
          session={{ ...session, is_recurring: true } as any}
          canJoin={false}
          activeTz="Asia/Kolkata"
        />
      );

    it('at 14:55 IST: no active Attended / No-Show buttons for a rec_ session', () => {
      vi.setSystemTime(new Date(BEFORE_START_IST));
      const html = render(recSession);
      expect(html).toContain('Join Class');
      const activeAttended = /<button[^>]*>(?:(?!<\/button>)[\s\S])*?Attended/.test(html);
      const activeNoShow = /<button[^>]*>(?:(?!<\/button>)[\s\S])*?No-Show/.test(html);
      expect(activeAttended).toBe(false);
      expect(activeNoShow).toBe(false);
    });

    it('at 14:55 IST: same for a real saved session', () => {
      vi.setSystemTime(new Date(BEFORE_START_IST));
      const html = render(savedSession);
      expect(/<button[^>]*>(?:(?!<\/button>)[\s\S])*?Attended/.test(html)).toBe(false);
      expect(/<button[^>]*>(?:(?!<\/button>)[\s\S])*?No-Show/.test(html)).toBe(false);
    });

    it('at and after 16:00 IST the buttons appear', () => {
      vi.setSystemTime(new Date(AT_START_IST));
      const html = render(recSession);
      expect(/<button[^>]*>(?:(?!<\/button>)[\s\S])*?Attended/.test(html)).toBe(true);
      expect(/<button[^>]*>(?:(?!<\/button>)[\s\S])*?Not Attended/.test(html)).toBe(true);
    });
  });
});
