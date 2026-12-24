import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { STUDENT_TABLE_COLUMNS, STUDENT_TABLE_GRID_TEMPLATE } from '../../src/domains/students/studentTableLayout';

describe('Students table responsive layout (900px overflow fix)', () => {
  it('removes the 920px forced min-width while preserving all 6 columns and 1440px desktop layout', () => {
    const stuCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/students/studentsPage.module.css'), 'utf8');
    const rowCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/students/studentRow.module.css'), 'utf8');
    const linkCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/meeting-links/meetingLink.module.css'), 'utf8');

    // No forced 920px minimum width that overflows 900px viewports
    expect(stuCss).not.toContain('min-width: 920px');
    expect(stuCss).toMatch(/\.tableBlock\s*\{[^}]*width:\s*100%;[^}]*min-width:\s*0;[^}]*box-sizing:\s*border-box;/);

    // Responsive wrapping/padding at <= 1024px (covers 900px) without breaking desktop header nowrap
    expect(stuCss).toMatch(/\.tableHead\s+\.headerCell\s*\{[^}]*white-space:\s*nowrap;/);
    expect(stuCss).toMatch(/@media\s*\(max-width:\s*1024px\)\s*\{[^}]*\.tableHead\s+\.headerCell\s*\{[^}]*white-space:\s*normal;/);
    expect(rowCss).toMatch(/@media\s*\(max-width:\s*1024px\)\s*\{[^}]*\.row\s+td\s*\{[^}]*padding:\s*0\.7rem 0\.5rem;/);

    // Meeting link chip stays fixed 176px on wide desktops and shrinks cleanly alongside Copy at <= 1024px
    expect(linkCss).toMatch(/\.compactChip\s*\{[^}]*width:\s*176px;/);
    expect(linkCss).toMatch(/\.copyBtn\s*\{[^}]*flex-shrink:\s*0;/);
    expect(linkCss).toMatch(/@media\s*\(max-width:\s*1024px\)\s*\{[\s\S]*\.compactChip\s*\{[^}]*width:\s*auto;[^}]*flex:\s*1 1 auto;[^}]*max-width:\s*176px;[^}]*min-width:\s*0;/);

    // All 6 columns kept in original order and percentages
    expect(Object.keys(STUDENT_TABLE_COLUMNS)).toEqual([
      'student', 'subject', 'schedule', 'classesConsumed', 'classesRemaining', 'meetingLink',
    ]);
    expect(STUDENT_TABLE_GRID_TEMPLATE).toBe('19% 13% 17% 15% 16% 20%');
  });
});
