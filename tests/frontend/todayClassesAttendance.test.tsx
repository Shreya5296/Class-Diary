import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';
import { TodayClassActions } from '../../src/domains/dashboard/TodayClassActions';
import { generateAttentionAlerts } from '../../src/domains/dashboard/attentionAlerts';
import { isFutureSession } from '../../src/domains/classes/sessionFutureValidator';
import { handleMockClassRecordAttendance } from '../../src/api/mockClassOperations';
import { MOCK_CLASSES } from '../../src/api/mockDataInitial';
import { toInputDateFormat } from '../../src/lib/dateFormat';
import { ClassSession } from '../../src/domains/classes/classTypes';

describe('Item 4: Dashboard TodayClassesSection Attended / No-Show Buttons & Sync', () => {
  const todayKey = toInputDateFormat(new Date(), 'Asia/Kolkata');

  beforeEach(() => {
    for (const c of MOCK_CLASSES) {
      if (c.session_id === 'cls_today_sync_test') {
        const idx = MOCK_CLASSES.indexOf(c);
        if (idx !== -1) MOCK_CLASSES.splice(idx, 1);
      }
    }
  });

  it('shows only Join Class + start text before start time, Attended/No-Show/Join after start, and badge when marked', () => {
    const futureStart = new Date(Date.now() + 2 * 3600000).toISOString();
    const startedStart = new Date(Date.now() - 10 * 60000).toISOString();
    const futureSessions: ClassSession[] = [
      {
        session_id: 'cls_1', student_id: 'stu_1', student_name: 'Aarav',
        schedule_date: todayKey, schedule_time: '16:00', start_time: '16:00',
        scheduled_start: futureStart, duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED',
        attendance_status: 'NOT_MARKED', meeting_url: 'https://meet.google.com/abc-defg-hij',
      },
      {
        session_id: 'cls_2', student_id: 'stu_2', student_name: 'Diya',
        schedule_date: todayKey, schedule_time: '18:00', start_time: '18:00',
        scheduled_start: futureStart, duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED',
        attendance_status: 'NOT_MARKED', meeting_url: 'https://meet.google.com/xyz-uvwx-yz',
      },
    ];

    const futureHtml = renderToString(
      <TodayClassesSection classes={futureSessions} selectedDateKey={todayKey} activeTz="Asia/Kolkata" />
    );
    expect(futureHtml.match(/Join Class ↗/g)?.length).toBe(2);
    expect(futureHtml).toContain('Starts 4:00 PM');
    expect(futureHtml).toContain('Starts 6:00 PM');
    expect(futureHtml).not.toContain('Attended');
    expect(futureHtml).not.toContain('No-Show');

    const startedSession: ClassSession = {
      session_id: 'cls_started', student_id: 'stu_3', student_name: 'Rohan',
      schedule_date: todayKey, schedule_time: '10:00', start_time: '10:00',
      scheduled_start: startedStart, duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED', meeting_url: 'https://meet.google.com/rohan-class',
    };
    const startedHtml = renderToString(
      <TodayClassesSection classes={[startedSession]} selectedDateKey={todayKey} activeTz="Asia/Kolkata" />
    );
    expect(startedHtml.match(/Attended/g)?.length).toBe(1);
    expect(startedHtml.match(/No-Show/g)?.length).toBe(1);
    expect(startedHtml.match(/Join Class ↗/g)?.length).toBe(1);

    const markedSession: ClassSession = {
      ...startedSession, session_id: 'cls_marked',
      status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT',
    };
    const markedHtml = renderToString(
      <TodayClassesSection classes={[markedSession]} selectedDateKey={todayKey} activeTz="Asia/Kolkata" />
    );
    expect(markedHtml).toContain('Attended');
    expect(markedHtml).not.toContain('<button');
    expect(markedHtml).not.toContain('No-Show');
    expect(markedHtml).not.toContain('Join Class');
  });

  it('transitions automatically from future state to started state at start time and shows badge when marked', async () => {
    const g = globalThis as any;
    const prevDoc = g.document;
    const prevWin = g.window;
    const prevNode = g.Node;
    const prevAct = g.IS_REACT_ACT_ENVIRONMENT;
    const prevEl = g.Element;
    const prevHtml = g.HTMLElement;
    const prevIframe = g.HTMLIFrameElement;
    const prevInput = g.HTMLInputElement;
    const prevTextarea = g.HTMLTextAreaElement;

    const createNode = (tag: string): any => {
      const el: any = {
        nodeType: 1, tagName: tag.toUpperCase(), style: {}, children: [], childNodes: [],
        appendChild: (c: any) => { el.children.push(c); el.childNodes.push(c); c.parentNode = el; return c; },
        removeChild: (c: any) => {
          el.children = el.children.filter((x: any) => x !== c);
          el.childNodes = el.childNodes.filter((x: any) => x !== c);
          return c;
        },
        insertBefore: (c: any, ref: any) => {
          const idx = ref ? el.children.indexOf(ref) : -1;
          if (idx === -1) { el.children.push(c); el.childNodes.push(c); }
          else { el.children.splice(idx, 0, c); el.childNodes.splice(idx, 0, c); }
          c.parentNode = el;
          return c;
        },
        addEventListener: () => {}, removeEventListener: () => {},
        setAttribute: () => {}, removeAttribute: () => {},
      };
      Object.setPrototypeOf(el, g.HTMLElement.prototype);
      return el;
    };
    const doc: any = {
      nodeType: 9,
      createElement: (tag: string) => { const el = createNode(tag); el.ownerDocument = doc; return el; },
      createElementNS: (_ns: string, tag: string) => { const el = createNode(tag); el.ownerDocument = doc; return el; },
      createTextNode: (text: string) => ({ nodeType: 3, textContent: text, nodeValue: text, ownerDocument: doc }),
      createComment: () => ({ nodeType: 8, ownerDocument: doc }),
      addEventListener: () => {}, removeEventListener: () => {}, activeElement: null,
    };
    const readText = (node: any): string => {
      if (!node) return '';
      if (node.nodeType === 3) return String(node.nodeValue ?? node.textContent ?? '');
      if (node.childNodes?.length) return node.childNodes.map(readText).join(' ');
      return String(node.textContent ?? '');
    };

    try {
      g.Element = class {};
      g.HTMLElement = class extends g.Element {};
      g.HTMLIFrameElement = class extends g.HTMLElement {};
      g.HTMLInputElement = class extends g.HTMLElement {};
      g.HTMLTextAreaElement = class extends g.HTMLElement {};
      g.document = doc;
      g.window = g;
      g.Node = class { static ELEMENT_NODE = 1; static TEXT_NODE = 3; static COMMENT_NODE = 8; static DOCUMENT_NODE = 9; };
      g.IS_REACT_ACT_ENVIRONMENT = true;

      vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
      vi.setSystemTime(new Date('2026-12-07T18:29:00+05:30'));

      const session: ClassSession = {
        session_id: 'cls_timer', student_id: 'stu_t', student_name: 'Rehaan',
        schedule_date: '2026-12-07', schedule_time: '18:30', start_time: '18:30',
        scheduled_start: '2026-12-07T18:30:00+05:30', duration_minutes: 60,
        status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED',
      };

      const container = doc.createElement('div');
      const root = createRoot(container);
      await act(async () => {
        root.render(
          <TodayClassActions session={session} joinUrl="https://meet.google.com/t" canJoin={true} activeTz="Asia/Kolkata" />
        );
      });

      const beforeText = readText(container);
      expect(beforeText).toContain('Starts 6:30 PM');
      expect(beforeText).toContain('Join Class ↗');
      expect(beforeText).not.toContain('Attended');
      expect(beforeText).not.toContain('No-Show');

      await act(async () => {
        vi.advanceTimersByTime(60000);
      });

      const afterText = readText(container);
      expect(afterText).toContain('Attended');
      expect(afterText).toContain('No-Show');
      expect(afterText).toContain('Join Class ↗');
      expect(afterText).not.toContain('Starts 6:30 PM');

      await act(async () => {
        root.render(
          <TodayClassActions
            session={{ ...session, status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'NO_SHOW' }}
            joinUrl="https://meet.google.com/t"
            canJoin={false}
            activeTz="Asia/Kolkata"
          />
        );
      });
      const markedText = readText(container);
      expect(markedText).toContain('No-Show');
      expect(markedText).not.toContain('Attended');
      expect(markedText).not.toContain('Join Class');

      await act(async () => { root.unmount(); });
    } finally {
      vi.useRealTimers();
      g.document = prevDoc;
      g.window = prevWin;
      g.Node = prevNode;
      g.IS_REACT_ACT_ENVIRONMENT = prevAct;
      g.Element = prevEl;
      g.HTMLElement = prevHtml;
      g.HTMLIFrameElement = prevIframe;
      g.HTMLInputElement = prevInput;
      g.HTMLTextAreaElement = prevTextarea;
    }
  });

  it('enforces future-class guard on Attended and mandatory notes on No-Show, syncing Attendance Pending live', () => {
    const pastStart = new Date(Date.now() - 3 * 3600000).toISOString();
    const futureStart = new Date(Date.now() + 3 * 3600000).toISOString();

    expect(isFutureSession({ scheduled_start: futureStart })).toBe(true);
    expect(isFutureSession({ scheduled_start: pastStart })).toBe(false);

    const overdueTodaySession: ClassSession = {
      session_id: 'cls_today_sync_test',
      student_id: 'stu_sync',
      student_name: 'Sync Student',
      schedule_date: todayKey,
      schedule_time: '10:00',
      start_time: '10:00',
      scheduled_start: pastStart,
      duration_minutes: 60,
      status: 'SCHEDULED',
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
    };
    MOCK_CLASSES.push(overdueTodaySession as any);

    // Before marking: appears in Attendance Pending alerts AND shows action buttons in TodayClassesSection
    const alertsBefore = generateAttentionAlerts({
      students: [{ student_id: 'stu_sync', student_name: 'Sync Student', status: 'ACTIVE' }],
      sessions: [overdueTodaySession],
      activeTz: 'Asia/Kolkata',
      currentTimestampMs: Date.now(),
    });
    expect(alertsBefore.some((a) => a.category === 'attendance' && a.sessionId === 'cls_today_sync_test')).toBe(true);

    // Empty notes on NO_SHOW is rejected
    expect(() =>
      handleMockClassRecordAttendance({ session_id: 'cls_today_sync_test', outcome: 'NO_SHOW', session_notes: '   ' })
    ).toThrow(/Notes are required/);

    // Mark NO_SHOW with valid notes -> deduct_class: false, alert removed, TodayClassesSection shows No-Show badge
    const marked = handleMockClassRecordAttendance({
      session_id: 'cls_today_sync_test',
      outcome: 'NO_SHOW',
      attendance_status: 'NO_SHOW',
      session_notes: 'Student did not join',
    }) as ClassSession;

    expect(marked.session_status).toBe('COMPLETED');
    expect(marked.attendance_status).toBe('NO_SHOW');
    expect(marked.deduct_class).toBe(false);

    const alertsAfter = generateAttentionAlerts({
      students: [{ student_id: 'stu_sync', student_name: 'Sync Student', status: 'ACTIVE' }],
      sessions: [marked],
      activeTz: 'Asia/Kolkata',
      currentTimestampMs: Date.now(),
    });
    expect(alertsAfter.some((a) => a.category === 'attendance' && a.sessionId === 'cls_today_sync_test')).toBe(false);

    const htmlAfter = renderToString(
      <TodayClassesSection
        classes={[marked]}
        selectedDateKey={todayKey}
        activeTz="Asia/Kolkata"
      />
    );
    expect(htmlAfter).toContain('No-Show');
    expect(htmlAfter).not.toContain('Attended');
  });
});
