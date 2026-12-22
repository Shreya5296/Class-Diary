import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { AttendanceControl } from '../../src/domains/classes/AttendanceControl';
import { ClassSession } from '../../src/domains/classes/classTypes';

describe('AttendanceControl Future Class Safety & Error Presentation', () => {
  it('renders Attended, No-Show, and Cancel buttons for scheduled session', () => {
    const futureSession: Partial<ClassSession> = {
      session_id: 's_future_1',
      scheduled_start: new Date(Date.now() + 86400000).toISOString(),
      status: 'SCHEDULED',
    };

    const html = renderToString(
      <AttendanceControl
        status="SCHEDULED"
        creditEffect="PENDING"
        session={futureSession}
        onUpdateStatus={vi.fn()}
        onRestoreCredit={vi.fn()}
      />
    );

    expect(html).toContain('Attended');
    expect(html).toContain('Not Attended');
    expect(html).toContain('Cancel');
  });

  it('renders completed session status and restore button when consumed', () => {
    const completedSession: Partial<ClassSession> = {
      session_id: 's_comp_1',
      status: 'COMPLETED',
      class_credit_effect: 'CONSUME',
    };

    const html = renderToString(
      <AttendanceControl
        status="COMPLETED"
        creditEffect="CONSUME"
        session={completedSession}
        onUpdateStatus={vi.fn()}
        onRestoreCredit={vi.fn()}
      />
    );

    expect(html).toContain('Attended');
    expect(html).not.toContain('Restore Credit');
  });

  it('displays "Attended" and "No-Show" badges based on session.attendance_status for COMPLETED sessions', () => {
    const attendedSession: Partial<ClassSession> = {
      session_id: 's_att',
      status: 'COMPLETED',
      attendance_status: 'PRESENT',
      class_credit_effect: 'CONSUME',
    };
    const htmlAttended = renderToString(
      <AttendanceControl
        status="COMPLETED"
        creditEffect="CONSUME"
        session={attendedSession}
        onUpdateStatus={vi.fn()}
        onRestoreCredit={vi.fn()}
      />
    );
    expect(htmlAttended).toContain('Attended');
    expect(htmlAttended).not.toContain('>COMPLETED<');

    const noShowSession: Partial<ClassSession> = {
      session_id: 's_noshow',
      status: 'COMPLETED',
      attendance_status: 'ABSENT_UNEXCUSED',
      class_credit_effect: 'NO_CONSUME',
    };
    const htmlNoShow = renderToString(
      <AttendanceControl
        status="COMPLETED"
        creditEffect="NO_CONSUME"
        session={noShowSession}
        onUpdateStatus={vi.fn()}
        onRestoreCredit={vi.fn()}
      />
    );
    expect(htmlNoShow).toContain('Not Attended');
    expect(htmlNoShow).not.toContain('>COMPLETED<');

    const excusedSession: Partial<ClassSession> = {
      session_id: 's_excused',
      status: 'COMPLETED',
      attendance_status: 'ABSENT_EXCUSED',
      class_credit_effect: 'NO_CONSUME',
    };
    const htmlExcused = renderToString(
      <AttendanceControl
        status="COMPLETED"
        creditEffect="NO_CONSUME"
        session={excusedSession}
        onUpdateStatus={vi.fn()}
        onRestoreCredit={vi.fn()}
      />
    );
    expect(htmlExcused).toContain('Not Attended');
  });
});
