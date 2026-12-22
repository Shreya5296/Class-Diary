import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import fs from 'fs';
import path from 'path';

import { DateField, formatIsoToDmy, parseDateInputToIso } from '../../src/components/forms/DateField';
import { PaymentFormFields } from '../../src/domains/finances/PaymentFormFields';
import { FinanceToolbar } from '../../src/domains/finances/FinanceToolbar';
import { FinanceSummaryCards } from '../../src/domains/finances/FinanceSummaryCards';
import { buildInitialFinanceFilter } from '../../src/domains/finances/useFinancesData';
import { isPaymentInDateRange } from '../../src/domains/finances/financeDateRanges';
import { generateAttentionAlerts } from '../../src/domains/dashboard/attentionAlerts';
import { getStudentClassBalance } from '../../src/domains/packages/studentClassBalance';
import { ThingsThatNeedAttention } from '../../src/domains/dashboard/ThingsThatNeedAttention';
import { ClassBalanceCell } from '../../src/domains/classes/ClassBalanceCell';
import { HoverTooltip } from '../../src/components/overlays/HoverTooltip';
import { CompactMeetingLink } from '../../src/domains/meeting-links/CompactMeetingLink';
import linkStyles from '../../src/domains/meeting-links/meetingLink.module.css';
import { Student } from '../../src/domains/students/studentTypes';
import { Package } from '../../src/domains/packages/packageTypes';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { buildAttendanceAttentionAlerts } from '../../src/domains/dashboard/attentionAttendanceGrouping';

vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({ token: null }) }));

const SRC = path.resolve(__dirname, '../../src');

// ── Fix 1: Add Payment date shows DD-MM-YYYY ──────────────────────────────
describe('v102 Fix 1: payment date field uses the shared DateField (DD-MM-YYYY)', () => {
  it('renders ISO 2026-12-08 as 08-12-2026', () => {
    const html = renderToString(
      <DateField id="payment-date" aria-label="Payment date" value="2026-12-08" onChange={() => {}} />
    );
    expect(html).toContain('value="08/12/2026"');
  });

  it('parses DD-MM-YYYY input to ISO for storage/submit', () => {
    expect(parseDateInputToIso('08-12-2026')).toBe('2026-12-08');
    expect(formatIsoToDmy('2026-12-08')).toBe('08/12/2026');
    expect(parseDateInputToIso('2026-12-08')).toBe('2026-12-08');
  });

  it('PaymentFormFields renders the date through DateField, and the submit path keeps the ISO value', () => {
    const values = { student_id: 'STU_1', payment_date: '2026-12-08', amount: '1000', currency: 'INR', in_inr: '' };
    const html = renderToString(
      <PaymentFormFields
        values={values}
        errors={{}}
        students={[{ student_id: 'STU_1', student_name: 'Aarav' } as Student]}
        onStudentChange={() => {}}
        onValuesChange={() => {}}
      />
    );
    expect(html).toContain('08/12/2026');

    // The AddPaymentModal submit sends values.payment_date unchanged (ISO).
    const modalSrc = fs.readFileSync(path.join(SRC, 'domains/finances/AddPaymentModal.tsx'), 'utf8');
    expect(modalSrc).toContain('payment_date: values.payment_date');
    expect(modalSrc).not.toMatch(/payment_date[^\n]*formatIsoToDmy/);
  });
});

// ── Fix 3: Payment History selector defaults to All time ─────────────────
describe('v102 Fix 3: range selector says All time when showing all payments', () => {
  it('initial filter is all_time with the current month preselected', () => {
    const f = buildInitialFinanceFilter('Asia/Kolkata');
    expect(f.rangeType).toBe('all_time');
    expect(String(f.selectedMonth)).toMatch(/^\d{4}-\d{2}$/);
  });

  it('toolbar shows All time, no month picker, and falls back to all_time when rangeType is unset', () => {
    const base = { selectedMonth: '2026-12', search: '' };
    const allTime = renderToString(<FinanceToolbar filter={{ ...base, rangeType: 'all_time' }} onFilterChange={() => {}} />);
    expect(allTime).toContain('value="all_time"');
    expect(allTime).not.toContain('type="month"');

    const unset = renderToString(<FinanceToolbar filter={base as any} onFilterChange={() => {}} />);
    expect(unset).toContain('value="all_time"');
    expect(unset).not.toContain('type="month"');
  });

  it('choosing Month shows the month picker again', () => {
    const html = renderToString(
      <FinanceToolbar filter={{ rangeType: 'month', selectedMonth: '2026-12' }} onFilterChange={() => {}} />
    );
    expect(html).toContain('type="month"');
    expect(html).toContain('value="2026-12"');
  });

  it('all_time lists every payment and the earnings cards stay on the current Month', () => {
    expect(isPaymentInDateRange('2024-01-15', 'all_time', '2026-12', new Date(), 'Asia/Kolkata')).toBe(true);
    expect(isPaymentInDateRange('2026-12-02', 'all_time', '2026-12', new Date(), 'Asia/Kolkata')).toBe(true);
    const cards = renderToString(
      <FinanceSummaryCards payments={[]} selectedMonth="2026-12" rangeType="all_time" />
    );
    expect(cards).toContain('Monthly Earnings');
    expect(cards).not.toContain('All Time');
  });
});

// ── Fix 4a: attention card loading state ───────────────────────────────────
describe('v102 Fix 4a: attention card shows a loading skeleton, not "all caught up"', () => {
  const noop = () => Promise.resolve();

  it('while loading: skeleton, no "all caught up", no summary chips as zero', () => {
    const html = renderToString(
      <ThingsThatNeedAttention alerts={[]} onNavigate={noop} loading />
    );
    expect(html).toContain('role="status"');
    expect(html).not.toContain("all caught up");
    expect(html).not.toContain('Critical');
  });

  it('when ready and empty: the zero state appears', () => {
    const html = renderToString(
      <ThingsThatNeedAttention alerts={[]} onNavigate={noop} loading={false} />
    );
    expect(html).toContain('all caught up!');
    expect(html).toContain('Critical');
  });

  it('when ready with alerts: rows render and no skeleton', () => {
    const alert: any = {
      id: 'a1', studentId: 'S1', studentName: 'Sudarshini', reason: 'Only 1 class remaining — renewal pending.',
      severity: 'warning', actionLabel: 'Renew Package', targetSection: 'finances', category: 'renewal', urgency: 'pending',
    };
    const html = renderToString(
      <ThingsThatNeedAttention alerts={[alert]} onNavigate={noop} loading={false} />
    );
    expect(html).toContain('Student Renewals');
    expect(html).toContain('Sudarshini');
    expect(html).not.toContain('role="status"');
  });
});

// ── Fix 4b: one shared balance formula; renewal alerts match Students page ──
describe('v102 Fix 4b: renewal alerts use the same numbers as the Students page', () => {
  const REF = '2026-12-08';
  const student = (id: string, name: string): Student =>
    ({ student_id: id, student_name: name, status: 'ACTIVE' }) as Student;

  const link = (sid: string) => ({
    meeting_link_id: `ml_${sid}`, student_id: sid, meeting_link_1: 'https://meet.google.com/x',
    meeting_url: 'https://meet.google.com/x', provider: 'GOOGLE_MEET', is_preferred: true,
  });
  const sched = (sid: string) => [
    { student_id: sid, day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00', is_active: true },
  ];

  /** The OLD attention formula: raw stored totals, exact-case VOID skip. */
  const oldAttentionRemaining = (pkgs: Package[], sid: string): number => {
    let p = 0, c = 0;
    for (const pkg of pkgs) {
      if (pkg.student_id !== sid) continue;
      if (pkg.status !== 'VOID' && pkg.status !== 'CANCELLED') {
        p += Number(pkg.classes_purchased !== undefined ? pkg.classes_purchased : pkg.total_classes) || 0;
        c += Number(pkg.consumed_classes !== undefined ? pkg.consumed_classes : pkg.classes_consumed) || 0;
      }
    }
    return Math.max(0, p - c);
  };

  const recentCompleted = (sid: string, iso: string, count = 1): ClassSession[] =>
    Array.from({ length: count }, (_, i) => ({
      session_id: `s_${sid}_${i}`, student_id: sid, status: 'COMPLETED', scheduled_start: iso,
    }) as ClassSession);

  const runAlerts = (opts: { students: Student[]; packages: Package[]; sessions: ClassSession[] }) =>
    generateAttentionAlerts({
      students: opts.students,
      schedules: opts.students.flatMap((s) => sched(s.student_id)),
      meetingLinks: opts.students.map((s) => link(s.student_id) as any),
      packages: opts.packages,
      payments: [],
      sessions: opts.sessions,
      fees: [],
      referenceDateStr: REF,
    });

  it('(a) plain package 32 purchased / 31 consumed: "Only 1 class remaining" and the balance stays 31/32', () => {
    const pkg: Package = { student_id: 'STU_A', classes_purchased: 32, consumed_classes: 31, status: 'ACTIVE' } as Package;
    expect(getStudentClassBalance([pkg], [], 'STU_A')).toEqual({ totalPurchased: 32, totalConsumed: 31, remaining: 1 });
    const alerts = runAlerts({
      students: [student('STU_A', 'Aarav')],
      packages: [pkg],
      sessions: recentCompleted('STU_A', '2026-12-07T11:30:00.000Z', 31),
    });
    const renewal = alerts.find((a) => a.category === 'renewal');
    expect(renewal?.reason).toContain('1 class remaining');
  });

  it('(b) yearly plan whose stored classes_purchased differs from the computed total: Sudarshini-style miss', () => {
    // 49 Mondays between 2026-01-05 and 2026-12-14 (both Mondays).
    const mondays: string[] = [];
    for (let d = new Date(Date.UTC(2026, 0, 5)); d <= new Date(Date.UTC(2026, 11, 7)); d.setUTCDate(d.getUTCDate() + 7)) {
      mondays.push(d.toISOString().slice(0, 10));
    }
    const consumed = mondays.length; // completed sessions
    const pkg: Package = {
      student_id: 'STU_B', plan_type: 'ANNUAL', status: 'ACTIVE',
      start_date: '2026-01-05', end_date: '2026-12-14', class_schedule: 'MONDAY-17:00',
      class_duration: 60, classes_purchased: 60, consumed_classes: consumed,
    } as Package;
    const sessions = mondays.map((d, i) =>
      ({ session_id: `sb_${i}`, student_id: 'STU_B', status: 'COMPLETED', schedule_date: d, scheduled_start: `${d}T11:30:00.000Z` }) as ClassSession);

    // Real (Students page) numbers: total = 50 scheduled occurrences
    // (Mondays 2026-01-05..2026-12-14), consumed 49 -> 1 remaining
    const bal = getStudentClassBalance([pkg], sessions, 'STU_B');
    expect(bal.totalPurchased).toBe(50);
    expect(bal.totalConsumed).toBe(consumed);
    expect(bal.remaining).toBe(1);

    // The old attention formula saw the raw stored 60 -> remaining 11 -> no alert
    expect(oldAttentionRemaining([pkg], 'STU_B')).toBe(60 - consumed);

    const alerts = runAlerts({ students: [student('STU_B', 'Sudarshini')], packages: [pkg], sessions });
    const renewal = alerts.find((a) => a.category === 'renewal');
    expect(renewal).toBeDefined();
    expect(renewal?.reason).toContain('1 class remaining');
  });

  it('(c) old finished package plus a new one: consumed carries across packages, no alert when 8 remain', () => {
    const old1: Package = { student_id: 'STU_C', classes_purchased: 32, consumed_classes: 32, status: 'ACTIVE', start_date: '2026-06-01' } as Package;
    const new1: Package = { student_id: 'STU_C', classes_purchased: 8, consumed_classes: 0, status: 'ACTIVE', start_date: '2026-11-10' } as Package;
    const bal = getStudentClassBalance([old1, new1], [], 'STU_C');
    expect(bal).toEqual({ totalPurchased: 40, totalConsumed: 32, remaining: 8 });
    const alerts = runAlerts({
      students: [student('STU_C', 'Meera')],
      packages: [old1, new1],
      sessions: recentCompleted('STU_C', '2026-12-05T11:30:00.000Z', 32),
    });
    expect(alerts.find((a) => a.category === 'renewal')).toBeUndefined();
  });

  it('(d) a VOID package (lowercase) no longer inflates the total', () => {
    const voided: Package = { student_id: 'STU_D', classes_purchased: 10, consumed_classes: 0, status: 'void' } as Package;
    const active: Package = { student_id: 'STU_D', classes_purchased: 4, consumed_classes: 3, status: 'ACTIVE' } as Package;
    expect(getStudentClassBalance([voided, active], [], 'STU_D')).toEqual({ totalPurchased: 4, totalConsumed: 3, remaining: 1 });
    expect(oldAttentionRemaining([voided, active], 'STU_D')).toBe(11); // old: 14 - 3
    const alerts = runAlerts({
      students: [student('STU_D', 'Ravi')],
      packages: [voided, active],
      sessions: recentCompleted('STU_D', '2026-12-06T11:30:00.000Z', 3),
    });
    expect(alerts.find((a) => a.category === 'renewal')?.reason).toContain('1 class remaining');
  });

  it('remaining 0 gets the danger "No classes remaining" alert', () => {
    const pkg: Package = { student_id: 'STU_E', classes_purchased: 8, consumed_classes: 8, status: 'ACTIVE' } as Package;
    const alerts = runAlerts({
      students: [student('STU_E', 'Kabir')],
      packages: [pkg],
      sessions: recentCompleted('STU_E', '2026-12-07T11:30:00.000Z', 8),
    });
    const renewal = alerts.find((a) => a.category === 'renewal');
    expect(renewal?.reason).toContain('No classes remaining');
    expect(renewal?.severity).toBe('danger');
  });

  it('an unmarked past class is listed as Attendance Pending for her', () => {
    const sessions: ClassSession[] = [
      { session_id: 'un_1', student_id: 'STU_F', status: 'NOT_MARKED', schedule_date: '2026-12-07', schedule_time: '15:00', scheduled_start: '2026-12-07T15:00:00+05:30', duration_minutes: 60 } as ClassSession,
    ];
    const pkg: Package = { student_id: 'STU_F', classes_purchased: 8, consumed_classes: 7, status: 'ACTIVE' } as Package;
    const alerts = runAlerts({ students: [student('STU_F', 'Sudarshini')], packages: [pkg], sessions });
    const att = alerts.filter((a) => a.category === 'attendance');
    expect(att.length).toBeGreaterThan(0);
    expect(att[0].reason).toContain('not marked');
  });

  it('buildAttendanceAttentionAlerts alone also lists the overdue session', () => {
    const sess: ClassSession[] = [
      { session_id: 'un_2', student_id: 'STU_F', status: 'NOT_MARKED', schedule_date: '2026-12-07', schedule_time: '15:00', scheduled_start: '2026-12-07T15:00:00+05:30', duration_minutes: 60 } as ClassSession,
    ];
    const alerts = buildAttendanceAttentionAlerts({
      sessions: sess,
      packages: [],
      studentMap: new Map([['STU_F', student('STU_F', 'Sudarshini')]]),
      currentTimestampMs: Date.parse('2026-12-08T10:00:00Z'),
      activeTz: 'Asia/Kolkata',
    });
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts[0].studentId).toBe('STU_F');
  });
});

// ── Fix 5: digits use the one app font ────────────────────────────────────
describe('v102 Fix 5: no mono font on visible text, tabular-nums only where needed', () => {
  const walk = (dir: string, exts: string[]): string[] => {
    const out: string[] = [];
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) out.push(...walk(p, exts));
      else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
    }
    return out;
  };

  it('no var(--font-mono), font-family-mono or monospace on visible text outside tokens.css', () => {
    const files = walk(SRC, ['.css', '.tsx', '.ts']).filter((f) => !f.endsWith('tokens.css'));
    const offenders: string[] = [];
    for (const f of files) {
      const src = fs.readFileSync(f, 'utf8');
      if (/var\(--font-mono\)|var\(--font-family-mono\)|font-family:\s*monospace|fontFamily:\s*['"]monospace/.test(src)) {
        offenders.push(f);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('tabular-nums only in the live clock and the finance money cells', () => {
    const files = walk(SRC, ['.css']);
    const allowed = ['dashboardLiveClock.module.css', 'financesPage.module.css', 'financeSummaryCards.module.css'];
    const offenders: string[] = [];
    for (const f of files) {
      if (fs.readFileSync(f, 'utf8').includes('tabular-nums') && !allowed.some((a) => f.endsWith(a))) {
        offenders.push(f);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the 31/32 balance and the student ID cell use --font-size-sm', () => {
    const css = fs.readFileSync(path.join(SRC, 'domains/students/studentsPage.module.css'), 'utf8');
    const bal = css.match(/\.monoBalance \{[^}]*\}/)?.[0] || '';
    expect(bal).toContain('var(--font-size-sm)');
    expect(bal).toContain('font-weight: 600');
    const ctl = fs.readFileSync(path.join(SRC, 'domains/students/studentControls.module.css'), 'utf8');
    const id = ctl.match(/\.cellMonoId \{[^}]*\}/)?.[0] || '';
    expect(id).toContain('var(--font-size-sm)');
  });
});

// ── Fix 8: full meeting link on hover ─────────────────────────────────────
describe('v102 Fix 8: HoverTooltip shows the full link', () => {
  const longUrl = 'https://zoom.us/j/1234567890?pwd=verylongpasswordstringthatiswaytoolongforthechip';

  it('shows the full URL when open, nothing when closed', () => {
    const open = renderToString(
      <HoverTooltip content={longUrl} defaultOpen>
        <span className="chip">zoom.us/j/123…</span>
      </HoverTooltip>
    );
    expect(open).toContain(longUrl);
    const closed = renderToString(
      <HoverTooltip content={longUrl}>
        <span className="chip">zoom.us/j/123…</span>
      </HoverTooltip>
    );
    expect(closed).not.toContain(longUrl);
  });

  it('CompactMeetingLink keeps the chip classes and drops the native title', () => {
    const html = renderToString(
      <CompactMeetingLink
        cleanUrl="https://zoom.us/j/123456"
        platform="ZOOM"
        variantClass={linkStyles.chipZoom}
        isCopied={false}
        onCopyClick={() => {}}
      />
    );
    expect(html).toContain(linkStyles.compactChip);
    expect(html).toContain(linkStyles.chipZoom);
    expect(html).not.toContain('title=');
    expect(html).toContain('Copy');
  });

  it('neutral and Meet variants keep their classes', () => {
    const neutral = renderToString(
      <CompactMeetingLink cleanUrl="https://example.com/x" platform="OTHER" variantClass={linkStyles.chipNeutral} isCopied={false} onCopyClick={() => {}} />
    );
    expect(neutral).toContain(linkStyles.chipNeutral);
    const meet = renderToString(
      <CompactMeetingLink cleanUrl="https://meet.google.com/abc" platform="GOOGLE_MEET" variantClass={linkStyles.chipMeet} isCopied={false} onCopyClick={() => {}} />
    );
    expect(meet).toContain(linkStyles.chipMeet);
  });
});

// ── Fix 9a: Add Student popup font ─────────────────────────────────────────
describe('v102 Fix 9a: Add Student popup uses the app font', () => {
  it('.modalDialog sets var(--font-sans)', () => {
    const css = fs.readFileSync(path.join(SRC, 'domains/students/studentsPage.module.css'), 'utf8');
    const dialog = css.match(/\.modalDialog \{[^}]*\}/)?.[0] || '';
    expect(dialog).toContain('font-family: var(--font-sans)');
  });

  it('no inline fontFamily in the registration form files', () => {
    const files = [
      'StudentRegistrationForm.tsx', 'StudentDetailsSection.tsx', 'ParentDetailsSection.tsx',
      'PackageDetailsSection.tsx', 'ScheduleDetailsSection.tsx', 'AddStudentModal.tsx',
    ];
    for (const f of files) {
      const src = fs.readFileSync(path.join(SRC, 'domains/students', f), 'utf8');
      expect(src.includes('fontFamily'), f).toBe(false);
    }
  });
});

// ── Fix 11: Upcoming tab shows consumed and remaining on two lines ─────────
describe('v102 Fix 11: two-line balance cell in the Upcoming tab', () => {
  it('upcoming: "31 consumed" then "1 remaining" in the same cell', () => {
    const html = renderToString(
      <ClassBalanceCell consumed={31} purchased={32} variant="upcoming" />
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('31 consumed');
    expect(html).toContain('1 remaining');
    expect(html).not.toContain('remaining —');
  });

  it('past: renders single "X out of Y" balance figure only', () => {
    const html = renderToString(
      <ClassBalanceCell
        consumed={31}
        purchased={32}
        variant="past"
        progress={{ sessionNumber: 31, totalClasses: 32, remainingAfterSession: 1, display: '31 / 32', remainingDisplay: '1 remaining', countsTowardPackage: true } as any}
      />
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('31 out of 32');
    expect(html).not.toContain('consumed');
    expect(html).not.toContain('remaining');
  });

  it('no package renders a single "No package" line', () => {
    const upcoming = renderToString(<ClassBalanceCell consumed={0} purchased={0} variant="upcoming" />);
    expect(upcoming).toContain('No package');
    expect(upcoming).not.toContain('consumed');
    const past = renderToString(<ClassBalanceCell consumed={0} purchased={0} variant="past" />);
    expect(past).toContain('No package');
  });
});
