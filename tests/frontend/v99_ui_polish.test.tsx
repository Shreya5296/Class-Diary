import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { buildClassScheduleColumns } from '../../src/domains/classes/classScheduleColumns';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { StudentBalanceTable } from '../../src/domains/finances/StudentBalanceTable';
import { formatClassBalance } from '../../src/domains/students/classBalanceFormatter';
import { STUDENT_TABLE_COLUMNS, STUDENT_TABLE_GRID_TEMPLATE } from '../../src/domains/students/studentTableLayout';
import { MeetingLinkButton } from '../../src/domains/meeting-links/MeetingLinkButton';
// @ts-ignore
import ClassEntitlementService from '../../02-backend/apps-script/classes/ClassEntitlementService.gs';
const buildSessionProgressMap = ClassEntitlementService.buildSessionProgressMap;
import { isFinishedSessionStatus } from '../../src/domains/classes/sessionStatusStyles';
import { ClassSchedule } from '../../src/domains/classes/ClassSchedule';
import { ClassSessionForm } from '../../src/domains/classes/ClassSessionForm';
import { useClassScheduling } from '../../src/domains/classes/useClassScheduling';
import {
  getInitialClassStartTime,
  isTimeInFutureForDate,
} from '../../src/domains/classes/classStartTimeResolver';
import { TimePicker12 } from '../../src/components/forms/TimePicker12';
import scheduleStyles from '../../src/domains/classes/classSchedule.module.css';
import studentsStyles from '../../src/domains/students/studentsPage.module.css';
import linkStyles from '../../src/domains/meeting-links/meetingLink.module.css';
import * as authModule from '../../src/auth/AuthProvider';
import * as studentApi from '../../src/domains/students/studentApi';
import * as scheduleApi from '../../src/domains/classes/scheduleApi';
import * as packageApi from '../../src/domains/packages/packageApi';
import * as classApi from '../../src/domains/classes/classApi';

function setupMinimalDom() {
  const g = globalThis as any;
  if (!g.Element) g.Element = class {};
  if (!g.HTMLElement) g.HTMLElement = class extends g.Element {};
  if (!g.HTMLIFrameElement) g.HTMLIFrameElement = class extends g.HTMLElement {};
  if (!g.HTMLInputElement) g.HTMLInputElement = class extends g.HTMLElement {};
  if (!g.HTMLSelectElement) g.HTMLSelectElement = class extends g.HTMLElement {};
  if (!g.HTMLTextAreaElement) g.HTMLTextAreaElement = class extends g.HTMLElement {};

  function createNode(tag: string) {
    const listeners: Record<string, Function[]> = {};
    const children: any[] = [];
    let _textContent = '';
    const el: any = {
      nodeType: 1, tagName: tag.toUpperCase(), style: {}, children, childNodes: children, options: children,
      value: '', selectedIndex: -1, selected: false, disabled: false,
      get textContent() { return children.length ? children.map((c) => c.textContent || '').join('') : _textContent; },
      set textContent(v: string) { _textContent = String(v ?? ''); children.length = 0; },
      appendChild: (c: any) => { children.push(c); c.parentNode = el; return c; },
      removeChild: (c: any) => {
        const idx = children.indexOf(c);
        if (idx !== -1) children.splice(idx, 1);
        return c;
      },
      insertBefore: (c: any, ref?: any) => {
        c.parentNode = el;
        const idx = ref ? children.indexOf(ref) : -1;
        if (idx !== -1) children.splice(idx, 0, c);
        else children.push(c);
        return c;
      },
      addEventListener: (ev: string, fn: Function) => { (listeners[ev] = listeners[ev] || []).push(fn); },
      removeEventListener: (ev: string, fn: Function) => {
        listeners[ev] = (listeners[ev] || []).filter((f) => f !== fn);
      },
      setAttribute: (k: string, v: string) => {
        el[k] = v;
        if (k === 'class') el.className = v;
      },
      getAttribute: (k: string) => el[k] ?? null,
      getAttributeNames: () => [],
      removeAttribute: (k: string) => { delete el[k]; },
      dispatchEvent: (e: any) => {
        e.target = e.target || el;
        let curr: any = el;
        while (curr) {
          e.currentTarget = curr;
          const fns = curr._listeners?.[e.type] || [];
          for (const fn of fns) fn(e);
          if (e.cancelBubble) break;
          curr = curr.parentNode;
        }
        return !e.defaultPrevented;
      },
      _listeners: listeners,
    };
    Object.setPrototypeOf(el, g.HTMLElement.prototype);
    return el;
  }

  const doc: any = {
    nodeType: 9,
    createElement: (tag: string) => { const el = createNode(tag); el.ownerDocument = doc; return el; },
    createElementNS: (_ns: string, tag: string) => { const el = createNode(tag); el.ownerDocument = doc; return el; },
    createTextNode: (text: string) => ({ nodeType: 3, textContent: text, ownerDocument: doc }),
    createComment: () => ({ nodeType: 8, ownerDocument: doc }),
    addEventListener: () => {},
    removeEventListener: () => {},
    activeElement: null,
  };
  g.document = doc;
  g.window = g;
  g.window.addEventListener = () => {};
  g.window.removeEventListener = () => {};
  if (!g.Node) {
    g.Node = class {};
    g.Node.ELEMENT_NODE = 1;
    g.Node.TEXT_NODE = 3;
    g.Node.COMMENT_NODE = 8;
    g.Node.DOCUMENT_NODE = 9;
  }
  g.IS_REACT_ACT_ENVIRONMENT = true;
  return doc;
}

function collectText(node: any): string {
  if (!node) return '';
  if (node.nodeType === 3) return node.textContent || '';
  if (!(node.children || []).length && node.textContent) return node.textContent;
  return (node.children || []).map(collectText).join(' ');
}

function findFirst(node: any, pred: (n: any) => boolean): any {
  if (!node) return null;
  if (pred(node)) return node;
  for (const child of node.children || []) {
    const found = findFirst(child, pred);
    if (found) return found;
  }
  return null;
}

describe('v99: UI polish fixes (all 8 items)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authModule, 'useAuth').mockReturnValue({
      token: 'tok',
      user: { id: 'u1', email: 'admin@example.com', name: 'Admin' },
      login: vi.fn(),
      logout: vi.fn(),
      refreshUser: vi.fn(),
    } as any);
  });

  afterEach(() => {
    vi.useRealTimers();
    const g = globalThis as any;
    delete g.document;
    delete g.window;
    delete g.Node;
  });

  it('Fix 1: Balance text is 14px (--font-size-sm) and uses colRemUpcoming on Upcoming and colRem on Past', () => {
    const root = process.cwd();
    const schedCss = fs.readFileSync(path.join(root, 'src/domains/classes/classSchedule.module.css'), 'utf8');
    const stuCss = fs.readFileSync(path.join(root, 'src/domains/students/studentsPage.module.css'), 'utf8');

    expect(schedCss).toMatch(/\.colRem\s*\{[^}]*font-size:\s*var\(--font-size-sm\)/);
    expect(schedCss).toMatch(/\.colRem\s*\{[^}]*color:\s*var\(--color-text-main\)/);
    expect(schedCss).toMatch(/\.colRemUpcoming\s*\{[^}]*font-size:\s*var\(--font-size-sm\)[^}]*font-weight:\s*600[^}]*color:\s*var\(--brand-navy\)/);
    expect(stuCss).toMatch(/\.remainingOk\s*\{[^}]*font-size:\s*var\(--font-size-sm\)[^}]*color:\s*var\(--color-success-text\)/);
    expect(stuCss).toMatch(/\.remainingZero\s*\{[^}]*font-size:\s*var\(--font-size-sm\)[^}]*color:\s*var\(--brand-slate\)/);

    const sess: ClassSession = { session_id: 's1', student_id: 'STU_1', schedule_date: '2026-12-10', schedule_time: '10:00' };
    const upCols = buildClassScheduleColumns({
      activeTab: 'upcoming',
      getStudentConsumedClasses: () => ({ consumed: 2, purchased: 10 }),
      handleUpdateStatus: async () => {},
      handleRestore: async () => {},
    });
    const pastCols = buildClassScheduleColumns({
      activeTab: 'past',
      getStudentConsumedClasses: () => ({ consumed: 2, purchased: 10 }),
      handleUpdateStatus: async () => {},
      handleRestore: async () => {},
    });

    const upHtml = renderToStaticMarkup(<>{upCols[3].render?.(sess)}</>);
    const pastHtml = renderToStaticMarkup(<>{pastCols[2].render?.(sess)}</>);
    expect(upHtml).toContain(scheduleStyles.colRemUpcoming);
    expect(upHtml).toContain('8/10');
    expect(pastHtml).toContain(scheduleStyles.colBalance);
    expect(pastHtml).toContain('2/10');
    expect(pastHtml).not.toContain('consumed');
  });

  it('Fix 2: All visible src/ CSS uses --font-sans or inherit (no visible var(--font-mono)), while tokens.css keeps --font-mono', () => {
    const root = process.cwd();
    const walkCss = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return walkCss(full);
        return entry.name.endsWith('.css') ? [full] : [];
      });

    const cssFiles = walkCss(path.join(root, 'src')).filter((f) => !f.endsWith('tokens.css'));
    for (const file of cssFiles) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, file).not.toContain('var(--font-mono)');
      for (const m of content.matchAll(/font-family:\s*([^;]+);/g)) {
        expect(['inherit', 'var(--font-sans)', 'var(--font-family-sans)']).toContain(m[1].trim());
      }
    }

    const clockCss = fs.readFileSync(path.join(root, 'src/domains/dashboard/dashboardLiveClock.module.css'), 'utf8');
    expect(clockCss).toMatch(/\.liveTime\s*\{[^}]*font-family:\s*var\(--font-sans\)/);
    expect(clockCss).toMatch(/\.sidebarClockTime\s*\{[^}]*font-family:\s*var\(--font-sans\)/);
    const settingsCss = fs.readFileSync(path.join(root, 'src/domains/settings/settingsPage.module.css'), 'utf8');
    expect(settingsCss).toMatch(/\.emailValue\s*\{[^}]*font-family:\s*var\(--font-sans\)/);
    const tokensCss = fs.readFileSync(path.join(root, 'src/styles/tokens.css'), 'utf8');
    expect(tokensCss).toContain('--font-mono:');
  });

  it('Fix 3: Shared table headers wrap cleanly without nowrap clipping', () => {
    const tablesCss = fs.readFileSync(path.join(process.cwd(), 'src/components/tables/tables.module.css'), 'utf8');
    const thBlock = tablesCss.match(/\.table th\s*\{[^}]*\}/)?.[0] || '';
    expect(thBlock).toContain('white-space: normal');
    expect(thBlock).toContain('overflow-wrap: break-word');
    expect(thBlock).toContain('vertical-align: middle');
    expect(thBlock).not.toContain('white-space: nowrap');

    const html = renderToStaticMarkup(
      <StudentBalanceTable
        records={[{
          student_id: 'STU_1',
          student_name: 'Aarav',
          perClassRate: { hasRate: false },
          packageTotalsByCurrency: { INR: 10000 },
          paymentTotalsByCurrency: { INR: 5000 },
          paymentCount: 1,
        } as any]}
      />
    );
    expect(html).toContain('Package Value');
    expect(html).toContain('Payments Received');
    expect(html).not.toContain('Lifetime');
  });

  it('Fix 4: Students table has no min-width: 1000px, columns sum to 100%, and balance has no leading zero', () => {
    const stuCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/students/studentsPage.module.css'), 'utf8');
    expect(stuCss).not.toContain('1000px');
    expect(studentsStyles.tableBlock).toBeTruthy();

    const totalPct = Object.values(STUDENT_TABLE_COLUMNS).reduce((s, c) => s + parseInt(c.width, 10), 0);
    expect(totalPct).toBe(100);
    expect(STUDENT_TABLE_GRID_TEMPLATE).toBe('19% 13% 17% 15% 16% 20%');

    expect(formatClassBalance(0, 24)).toBe('0/24');
    expect(formatClassBalance(0, 0)).toBe('0/0');
    expect(formatClassBalance(5, 24)).toBe('5/24');
  });

  it('Fix 5: Compact meeting link chip uses per-platform colours (Zoom blue, Meet green, other neutral) with shared fixed width', () => {
    const linkCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/meeting-links/meetingLink.module.css'), 'utf8');
    expect(linkCss).toMatch(/\.compactChip\s*\{[^}]*width:\s*176px/);
    // Variant colours come from compound selectors, not from .compactChip directly
    expect(linkCss).toContain('.compactChip.chipZoom');
    expect(linkCss).toContain('.compactChip.chipMeet');
    expect(linkCss).toContain('.compactChip.chipNeutral');

    const zoomHtml = renderToStaticMarkup(<MeetingLinkButton url="https://zoom.us/j/123456" compact />);
    const meetHtml = renderToStaticMarkup(<MeetingLinkButton url="https://meet.google.com/abc-defg-hij" compact />);
    expect(zoomHtml).toContain(linkStyles.compactChip);
    expect(meetHtml).toContain(linkStyles.compactChip);
    expect(zoomHtml).toContain(linkStyles.chipZoom);
    expect(meetHtml).toContain(linkStyles.chipMeet);
    // v102: native title removed in favour of the shared HoverTooltip
    expect(zoomHtml).toContain('zoom.us/j/123456');
    expect(meetHtml).toContain('meet.google.com/abc-defg-hij');
    expect(zoomHtml).toContain('Copy');
  });

  it('Fix 6: Cancelled and no-show rows show running standing when package total is known and "— / —" when unknown', () => {
    const pkg = { student_id: 'STU_1', classes_purchased: 188, status: 'ACTIVE' } as any;
    const sessions: ClassSession[] = [
      { session_id: 's1', student_id: 'STU_1', schedule_date: '2026-12-01', schedule_time: '10:00', session_status: 'COMPLETED', deduct_class: true },
      { session_id: 's2', student_id: 'STU_1', schedule_date: '2026-12-02', schedule_time: '10:00', session_status: 'CANCELLED', attendance_status: 'CANCELLED', deduct_class: false },
      { session_id: 's3', student_id: 'STU_1', schedule_date: '2026-12-03', schedule_time: '10:00', session_status: 'COMPLETED', attendance_status: 'NO_SHOW', deduct_class: false },
      { session_id: 'u1', student_id: 'STU_UNK', schedule_date: '2026-12-03', schedule_time: '11:00', session_status: 'CANCELLED', deduct_class: false },
    ];
    const map = buildSessionProgressMap(sessions, [pkg]);
    expect(map.get('s2')?.display).toBe('1 / 188');
    expect(map.get('s2')?.remainingDisplay).toBe('Not Attended, not counted');
    expect(map.get('s3')?.display).toBe('1 / 188');
    expect(map.get('s3')?.remainingDisplay).toBe('Not Attended, not counted');
    expect(map.get('u1')?.display).toBe('— / —');
  });

  it('Fix 7: TimePicker12 opens blank on past today time, keeps future time, and blank picker blocks submit', async () => {
    const blankPickerHtml = renderToStaticMarkup(<TimePicker12 onChange={() => {}} aria-label="Start Time" />);
    expect(blankPickerHtml).toContain('<option value="" disabled="" selected="">--</option>');

    // Today at 18:00 IST -> 17:00 default and 16:00 recurring are past => blank; 19:00 is future => kept
    const nowEvening = new Date('2026-12-08T18:00:00+05:30');
    expect(getInitialClassStartTime('2026-12-08', nowEvening, 'Asia/Kolkata')).toBe('');
    expect(isTimeInFutureForDate('2026-12-08', '16:00', nowEvening, 'Asia/Kolkata')).toBe(false);
    expect(isTimeInFutureForDate('2026-12-08', '19:00', nowEvening, 'Asia/Kolkata')).toBe(true);
    expect(isTimeInFutureForDate('2026-12-09', '10:00', nowEvening, 'Asia/Kolkata')).toBe(true);

    // Today at 10:00 IST -> 17:00 default is still future => kept
    const nowMorning = new Date('2026-12-08T10:00:00+05:30');
    expect(getInitialClassStartTime('2026-12-08', nowMorning, 'Asia/Kolkata')).toBe('17:00');

    // Hook + Form integration with fake timers set to 18:00 IST
    vi.useFakeTimers();
    vi.setSystemTime(nowEvening);
    vi.spyOn(studentApi, 'fetchStudents').mockResolvedValue([{ student_id: 'stu_1', student_name: 'Aarav', status: 'ACTIVE' }]);
    vi.spyOn(scheduleApi, 'fetchSchedules').mockResolvedValue([{ day_of_week: 'TUESDAY', start_time: '16:00', is_active: true } as any]);
    vi.spyOn(packageApi, 'fetchPackages').mockResolvedValue([]);

    const doc = setupMinimalDom();
    const container = doc.createElement('div');
    const root = createRoot(container);
    let latestHook: any;
    const Probe = () => {
      latestHook = useClassScheduling('stu_1', 'tok');
      return null;
    };

    await act(async () => {
      root.render(<Probe />);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(latestHook.classDate).toBe('2026-12-08');
    expect(latestHook.startTime).toBe('');

    // Changing to future date restores recurring time; changing back to today clears it again
    await act(async () => { latestHook.setClassDate('2026-12-09'); });
    expect(latestHook.startTime).toBe('16:00');
    await act(async () => { latestHook.setClassDate('2026-12-08'); });
    expect(latestHook.startTime).toBe('');

    // Form with blank picker blocks submission and shows validation message
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    await act(async () => {
      root.render(<ClassSessionForm studentId="stu_1" onSubmit={onSubmit} onCancel={() => {}} />);
      await Promise.resolve();
      await Promise.resolve();
    });
    const formEl = findFirst(container, (n) => n.tagName === 'FORM');
    expect(formEl).toBeTruthy();
    expect(collectText(container)).not.toContain('Crosses midnight!');

    await act(async () => {
      formEl.dispatchEvent({ type: 'submit', bubbles: true, cancelable: true, preventDefault: () => {}, stopPropagation: () => {} });
    });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(collectText(container)).toContain('Please specify a class start time.');
    act(() => { root.unmount(); });
  });

  it('Fix 8: Finished rows (Attended/No-Show/Missed/Cancelled) receive rowFinished class while Upcoming rows do not', async () => {
    const schedCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/classes/classSchedule.module.css'), 'utf8');
    expect(schedCss).toContain('.rowFinished .colSub');
    expect(schedCss).toContain('.rowFinished .colRem');
    expect(schedCss).toContain('color: var(--color-text-main)');

    expect(isFinishedSessionStatus('COMPLETED', 'PRESENT')).toBe(true);
    expect(isFinishedSessionStatus('COMPLETED', 'NO_SHOW')).toBe(true);
    expect(isFinishedSessionStatus('MISSED', 'ABSENT')).toBe(true);
    expect(isFinishedSessionStatus('CANCELLED', 'CANCELLED')).toBe(true);
    expect(isFinishedSessionStatus('SCHEDULED', 'NOT_MARKED')).toBe(false);

    vi.spyOn(classApi, 'fetchClasses').mockResolvedValue([
      { session_id: 's_done', student_id: 'STU_1', student_name: 'Aarav', schedule_date: '2020-01-01', schedule_time: '10:00', status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT' },
      { session_id: 's_up', student_id: 'STU_1', student_name: 'Aarav', schedule_date: '2099-01-01', schedule_time: '10:00', status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' },
    ]);
    vi.spyOn(packageApi, 'fetchPackages').mockResolvedValue([]);
    vi.spyOn(studentApi, 'fetchStudents').mockResolvedValue([]);

    const doc = setupMinimalDom();
    const container = doc.createElement('div');
    const root = createRoot(container);
    await act(async () => {
      root.render(<ClassSchedule initialTab="past" />);
      await new Promise((r) => setTimeout(r, 0));
    });
    const doneRow = findFirst(container, (n) => n.tagName === 'TR' && String(n.className || n.class || '').includes(scheduleStyles.rowFinished));
    expect(doneRow).toBeTruthy();

    const container2 = doc.createElement('div');
    const root2 = createRoot(container2);
    await act(async () => {
      root2.render(<ClassSchedule initialTab="upcoming" />);
      await new Promise((r) => setTimeout(r, 0));
    });
    const upFinishedRow = findFirst(container2, (n) => n.tagName === 'TR' && String(n.className || n.class || '').includes(scheduleStyles.rowFinished));
    expect(upFinishedRow).toBeNull();
    act(() => { root.unmount(); root2.unmount(); });
  });
});
