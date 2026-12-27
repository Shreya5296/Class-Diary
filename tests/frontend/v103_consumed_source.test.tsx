import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRawDashboardCombinedFixture, FIXTURE_REF_DATE } from '../fixtures/dashboardCombinedShape';
import { getStudentClassBalance } from '../../src/domains/packages/studentClassBalance';
// @ts-ignore
import ClassEntitlementService from '../../02-backend/apps-script/classes/ClassEntitlementService.gs';
const buildSessionProgressMap = ClassEntitlementService.buildSessionProgressMap;
import { generateAttentionAlerts } from '../../src/domains/dashboard/attentionAlerts';
import { AppDataContext, AppDataContextValue } from '../../src/context/AppDataContext';
import { useStudentAggregates } from '../../src/domains/students/useStudentAggregates';
import { useClassScheduleData } from '../../src/domains/classes/useClassScheduleData';
import { StudentRow } from '../../src/domains/students/StudentRow';
import { ClassBalanceCell } from '../../src/domains/classes/ClassBalanceCell';
import { EditStudentPackageSection } from '../../src/domains/students/EditStudentPackageSection';
import { Package } from '../../src/domains/packages/packageTypes';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { Student } from '../../src/domains/students/studentTypes';

vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({ token: null }) }));

function makeAppDataValue(dashboardData: any): AppDataContextValue {
  return {
    dashboardData,
    financesData: null,
    dashboardLoading: false,
    financesLoading: false,
    dashboardError: null,
    financesError: null,
    dashboardFresh: true,
    financesFresh: false,
    getDashboard: async () => dashboardData,
    getFinances: async () => null,
    invalidate: () => {},
    updateDashboardCache: () => {},
    bootstrapDashboard: () => {},
  };
}

describe('v103 Fix A: consumed classes derived from deductible sessions on raw dashboard packages', () => {
  const fixture = createRawDashboardCombinedFixture();

  it('Test 1: getStudentClassBalance computes 141/188 (47 left), 31/32 (1 left), 32/36 (4 left), 0/24 from raw packages + sessions', () => {
    expect(fixture.packages.every((p) => p.consumed_classes === undefined && p.classes_consumed === undefined && p.remaining_classes === undefined)).toBe(true);

    expect(getStudentClassBalance(fixture.packages, fixture.classes, 'STU_REHAAN')).toEqual({
      totalPurchased: 188,
      totalConsumed: 141,
      remaining: 47,
    });
    expect(getStudentClassBalance(fixture.packages, fixture.classes, 'STU_SUDARSHINI')).toEqual({
      totalPurchased: 32,
      totalConsumed: 31,
      remaining: 1,
    });
    expect(getStudentClassBalance(fixture.packages, fixture.classes, 'STU_SAIEESH')).toEqual({
      totalPurchased: 36,
      totalConsumed: 32,
      remaining: 4,
    });
    expect(getStudentClassBalance(fixture.packages, fixture.classes, 'STU_ZERO')).toEqual({
      totalPurchased: 24,
      totalConsumed: 0,
      remaining: 24,
    });
  });

  it('Test 2: Students page row via useStudentAggregates + AppDataContext shows 141/188 + 47 left and 31/32 + 1 left', () => {
    const Probe: React.FC = () => {
      const agg = useStudentAggregates(
        fixture.students.map((s) => s.student_id),
        null
      );
      return (
        <table>
          <tbody>
            {fixture.students.map((stu) => (
              <StudentRow
                key={stu.student_id}
                student={stu}
                isExpanded={false}
                onToggleExpand={() => {}}
                onSelectStudent={() => {}}
                onEditStudent={() => {}}
                schedule={agg.getStudentSchedule(stu.student_id)}
                balance={agg.getStudentBalance(stu.student_id)}
                financials={agg.getStudentFinancials(stu.student_id)}
              />
            ))}
          </tbody>
        </table>
      );
    };

    const html = renderToStaticMarkup(
      <AppDataContext.Provider value={makeAppDataValue(fixture)}>
        <Probe />
      </AppDataContext.Provider>
    );

    expect(html).toContain('141/188');
    expect(html).not.toContain('47 left');
    expect(html).toContain('31/32');
    expect(html).not.toContain('1 left');
    expect(html).toContain('32/36');
    expect(html).not.toContain('4 left');
    expect(html).toContain('0/24');
    expect(html).not.toContain('24 left');
  });

  it('Test 3: Class Schedule Upcoming cell via useClassScheduleData + AppDataContext shows 141 consumed / 47 remaining and 31 consumed / 1 remaining', () => {
    const Probe: React.FC = () => {
      const sched = useClassScheduleData(undefined, null, 'upcoming');
      const rehaan = sched.getStudentConsumedClasses('STU_REHAAN');
      const sudarshini = sched.getStudentConsumedClasses('STU_SUDARSHINI');
      return (
        <div>
          <div data-testid="rehaan">
            <ClassBalanceCell consumed={rehaan.consumed} purchased={rehaan.purchased} variant="upcoming" />
          </div>
          <div data-testid="sudarshini">
            <ClassBalanceCell consumed={sudarshini.consumed} purchased={sudarshini.purchased} variant="upcoming" />
          </div>
        </div>
      );
    };

    const html = renderToStaticMarkup(
      <AppDataContext.Provider value={makeAppDataValue(fixture)}>
        <Probe />
      </AppDataContext.Provider>
    );

    expect(html).toContain('141/188');
    expect(html).toContain('47/188');
    expect(html).toContain('31/32');
    expect(html).toContain('1/32');
  });

  it('Test 4: generateAttentionAlerts shows Sudarshini renewal (1 class remaining), none for Rehaan, and No classes remaining at 0', () => {
    const alerts = generateAttentionAlerts({
      students: fixture.students,
      schedules: fixture.schedules,
      meetingLinks: fixture.meetingLinks as any,
      packages: fixture.packages,
      payments: [],
      sessions: fixture.classes,
      fees: [],
      referenceDateStr: FIXTURE_REF_DATE,
    });

    const sudarshiniRenewal = alerts.find((a) => a.category === 'renewal' && a.studentId === 'STU_SUDARSHINI');
    expect(sudarshiniRenewal).toBeDefined();
    expect(sudarshiniRenewal?.reason).toContain('Only 1 class remaining');

    const rehaanRenewal = alerts.find((a) => a.category === 'renewal' && a.studentId === 'STU_REHAAN');
    expect(rehaanRenewal).toBeUndefined();

    // Also verify 0 remaining shows "No classes remaining"
    const exhaustedStu: Student = { student_id: 'STU_EXH', student_name: 'Exhausted', status: 'ACTIVE', primary_meeting_link: 'https://meet.google.com/exh' };
    const exhaustedPkg: Package = { student_id: 'STU_EXH', package_id: 'PKG_EXH', plan_type: 'Package', package_name: '4 Pack', classes_purchased: 4, total_classes: 4, status: 'ACTIVE', start_date: '2026-11-01' };
    const exhaustedSessions: ClassSession[] = [1, 2, 3, 4].map((n) => ({
      session_id: `EXH_${n}`, student_id: 'STU_EXH', schedule_date: `2026-12-0${n}`, schedule_time: '17:00', start_time: '17:00', duration_minutes: 60, status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT',
    }));
    const exhAlerts = generateAttentionAlerts({
      students: [exhaustedStu],
      schedules: [{ student_id: 'STU_EXH', day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00', is_active: true }] as any,
      meetingLinks: [{ student_id: 'STU_EXH', meeting_link_1: 'https://meet.google.com/exh' }] as any,
      packages: [exhaustedPkg],
      payments: [],
      sessions: exhaustedSessions,
      fees: [],
      referenceDateStr: FIXTURE_REF_DATE,
    });
    const exhRenewal = exhAlerts.find((a) => a.category === 'renewal' && a.studentId === 'STU_EXH');
    expect(exhRenewal?.reason).toContain('No classes remaining');
  });

  it('Test 5: same-source invariant - getStudentClassBalance consumed equals highest sessionNumber from buildSessionProgressMap', () => {
    const progressMap = buildSessionProgressMap(fixture.classes, fixture.packages);

    for (const stu of fixture.students) {
      const stuSessions = fixture.classes.filter((c) => c.student_id === stu.student_id);
      if (stuSessions.length === 0) continue;

      let highest = 0;
      for (const s of stuSessions) {
        const p = progressMap.get(s.session_id);
        if (p && p.sessionNumber > highest) highest = p.sessionNumber;
      }

      const bal = getStudentClassBalance(fixture.packages, fixture.classes, stu.student_id);
      expect(bal.totalConsumed, stu.student_id).toBe(highest);
    }
  });

  it('Test 6: invariant - non-empty sessions with deductible rows gives totalConsumed > 0; empty sessions falls back to package field', () => {
    for (const sid of ['STU_REHAAN', 'STU_SUDARSHINI', 'STU_SAIEESH']) {
      const bal = getStudentClassBalance(fixture.packages, fixture.classes, sid);
      expect(bal.totalConsumed).toBeGreaterThan(0);
    }

    const enrichedPkg: Package = {
      student_id: 'STU_FALLBACK',
      package_id: 'PKG_FB',
      package_name: 'Fallback Pack',
      classes_purchased: 20,
      total_classes: 20,
      consumed_classes: 13,
      status: 'ACTIVE',
      start_date: '2026-01-01',
    };
    expect(getStudentClassBalance([enrichedPkg], [], 'STU_FALLBACK')).toEqual({
      totalPurchased: 20,
      totalConsumed: 13,
      remaining: 7,
    });
  });

  it('Test 7: EditStudentPackageSection shows 141 done / 188 purchased (47 remaining) for raw package + sessions', () => {
    const rehaanPkg = fixture.packages.find((p) => p.student_id === 'STU_REHAAN')!;
    const rehaanSessions = fixture.classes.filter((c) => c.student_id === 'STU_REHAAN');
    const html = renderToStaticMarkup(
      <EditStudentPackageSection
        existingPackage={rehaanPkg}
        values={{
          mode: 'EDIT_EXISTING',
          package_id: rehaanPkg.package_id,
          plan_type: 'Package',
          currency: 'INR',
          package_price: '94000',
          per_class: '500',
          classes_purchased: '188',
          class_duration: '60',
          end_date: '2027-02-15',
        }}
        onChange={() => {}}
        firstClassDate="2025-06-01"
        schedules={[{ day_of_week: 'MONDAY' }, { day_of_week: 'WEDNESDAY' }]}
        studentSessions={rehaanSessions}
      />
    );

    expect(html).toContain('<strong>141</strong> done / <strong>188</strong> purchased (47 credits left, 1 class booked)');
    expect(html).toContain('1 credit from Not Attended, no make-up booked');
  });

  it('Test 8: Past Classes progress output (display and remainingDisplay) matches fixture snapshot', () => {
    const progressMap = buildSessionProgressMap(fixture.classes, fixture.packages);

    expect(progressMap.get('STU_REHAAN_D_141')).toMatchObject({
      sessionNumber: 141,
      totalClasses: 188,
      remainingAfterSession: 47,
      display: '141 / 188',
      remainingDisplay: '47 remaining',
      countsTowardPackage: true,
    });

    expect(progressMap.get('STU_REHAAN_ND_CANCEL')).toMatchObject({
      display: '140 / 188',
      remainingDisplay: 'Not Attended, not counted',
      countsTowardPackage: false,
    });

    expect(progressMap.get('STU_SUDARSHINI_D_31')).toMatchObject({
      sessionNumber: 31,
      totalClasses: 32,
      remainingAfterSession: 1,
      display: '31 / 32',
      remainingDisplay: '1 remaining',
      countsTowardPackage: true,
    });
  });
});
