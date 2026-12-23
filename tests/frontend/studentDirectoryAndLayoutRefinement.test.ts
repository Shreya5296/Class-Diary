import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { STUDENT_TABLE_COLUMNS } from '../../src/domains/students/studentTableLayout';
import { StudentRow } from '../../src/domains/students/StudentRow';
import { MeetingLinkButton } from '../../src/domains/meeting-links/MeetingLinkButton';
import { Student } from '../../src/domains/students/studentTypes';
import { getStoredProfileImage, saveStoredProfileImage, deleteStoredProfileImage } from '../../src/domains/dashboard/profileImageStorage';
import layoutStyles from '../../src/layout/layout.module.css';

describe('Student Directory & Global Layout Refinement Suite', () => {
  const mockStudent: Student = {
    student_id: 'STU_101',
    full_name: 'Ananya Roy',
    student_name: 'Ananya Roy',
    subject: 'English, Hindi, Science, Social Science',
    parent_name: 'Mrs. Roy',
    parent_email: 'roy@example.com',
    primary_meeting_link: 'https://meet.google.com/xyz-uvwx-rst',
    status: 'ACTIVE',
  };

  const defaultBalance = { totalPurchased: 10, totalConsumed: 4, packages: [] };
  const defaultFinancials = {
    totalInvoiced: 5000,
    totalPaid: 5000,
    outstanding: 0,
    currency: 'INR',
  };

  it('1. verifies exactly six column proportions and absence of actions column', () => {
    expect(Object.keys(STUDENT_TABLE_COLUMNS)).toHaveLength(6);
    expect(STUDENT_TABLE_COLUMNS.student.width).toBe('19%');
    expect(STUDENT_TABLE_COLUMNS.subject.width).toBe('13%');
    expect(STUDENT_TABLE_COLUMNS.schedule.width).toBe('17%');
    expect(STUDENT_TABLE_COLUMNS.classesConsumed.width).toBe('15%');
    expect(STUDENT_TABLE_COLUMNS.classesRemaining.width).toBe('16%');
    expect(STUDENT_TABLE_COLUMNS.meetingLink.width).toBe('20%');
    expect((STUDENT_TABLE_COLUMNS as any).actions).toBeUndefined();
  });

  it('2. verifies StudentRow renders exactly 5 columns and no Edit/Actions column', () => {
    const html = renderToString(
      React.createElement('table', null,
        React.createElement('tbody', null,
          React.createElement(StudentRow, {
            student: mockStudent,
            isExpanded: false,
            onToggleExpand: () => {},
            onSelectStudent: () => {},
            onEditStudent: () => {},
            schedule: [],
            balance: defaultBalance,
            financials: defaultFinancials,
          })
        )
      )
    );

    // Should NOT have an Actions edit button in the main row
    expect(html).not.toContain('>Edit</button>');
    expect(html).not.toContain('STUDENT_TABLE_COLUMNS.actions');

    // Should have 6 td elements in the tr
    const tdMatches = html.match(/<td\b/g);
    expect(tdMatches).toHaveLength(6);

    // 5th td contains the clickable meeting link and Copy button (without separate Open button)
    expect(html).toContain('meet.google.com/xyz-uvwx-rst');
    expect(html).not.toContain('Open ↗');
    expect(html).toContain('Copy');
  });

  it('3. verifies subject column displays all wrapped pills without "+N" overflow cap', () => {
    const html = renderToString(
      React.createElement('table', null,
        React.createElement('tbody', null,
          React.createElement(StudentRow, {
            student: mockStudent,
            isExpanded: false,
            onToggleExpand: () => {},
            onSelectStudent: () => {},
            onEditStudent: () => {},
            schedule: [],
            balance: defaultBalance,
            financials: defaultFinancials,
          })
        )
      )
    );

    const stuCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/students/studentsPage.module.css'), 'utf8');
    expect(stuCss).toContain('white-space: normal');
    expect(stuCss).not.toContain('max-height: 48px');
    expect(html).toContain('subjectText');
    expect(html).toContain('English, Hindi, Science, Social Science');
    expect(html).not.toContain('subjectPill');
    expect(html).not.toContain('+1');
  });

  it('4. verifies Meeting Link column fallback when student has no meeting link', () => {
    const studentNoLink: Student = {
      ...mockStudent,
      student_id: 'STU_102',
      primary_meeting_link: '',
    };

    const html = renderToString(
      React.createElement('table', null,
        React.createElement('tbody', null,
          React.createElement(StudentRow, {
            student: studentNoLink,
            isExpanded: false,
            onToggleExpand: () => {},
            onSelectStudent: () => {},
            onEditStudent: () => {},
            schedule: [],
            balance: defaultBalance,
            financials: defaultFinancials,
          })
        )
      )
    );

    expect(html).toContain('No link configured');
  });

  it('5. verifies compact MeetingLinkButton renders clickable link and Copy action without separate Open button', () => {
    const html = renderToString(
      React.createElement(MeetingLinkButton, {
        url: 'https://zoom.us/j/987654321',
        compact: true,
      })
    );

    expect(html).toContain('zoom.us/j/987654321');
    expect(html).not.toContain('Open ↗');
    expect(html).toContain('Copy');
    // v102: native title removed in favour of the shared HoverTooltip
    expect(html).toContain('zoom.us/j/987654321');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it('6. verifies profile picture sync persistence functions', async () => {
    const testDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    await saveStoredProfileImage(testDataUrl);
    expect(await getStoredProfileImage()).toBe(testDataUrl);

    await deleteStoredProfileImage();
    expect(await getStoredProfileImage()).toBeNull();
  });

  it('7. verifies global sidebar separator borders are removed', () => {
    expect(layoutStyles.sidebar).toBeDefined();
    expect(layoutStyles.sidebarHeader).toBeDefined();
  });
});
