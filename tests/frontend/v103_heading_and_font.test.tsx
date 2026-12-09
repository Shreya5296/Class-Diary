import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'fs';
import path from 'path';

import { StudentDetailsSection } from '../../src/domains/students/StudentDetailsSection';
import { ParentDetailsSection } from '../../src/domains/students/ParentDetailsSection';
import { PackageDetailsSection } from '../../src/domains/students/PackageDetailsSection';
import { ScheduleDetailsSection } from '../../src/domains/students/ScheduleDetailsSection';
import { EditStudentPersonalSection } from '../../src/domains/students/EditStudentPersonalSection';
import { EditStudentLinksSection } from '../../src/domains/students/EditStudentLinksSection';
import { EditStudentPackageSection } from '../../src/domains/students/EditStudentPackageSection';
import formModalStyles from '../../src/domains/students/studentForms.module.css';

vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({ token: null }) }));

const ROOT = path.resolve(__dirname, '../..');
const SRC = path.join(ROOT, 'src');

function walk(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, exts));
    else if (exts.some((x) => entry.name.endsWith(x))) out.push(full);
  }
  return out;
}

describe('v103 Fix B: Add Student and Edit Student section headings use shared type tokens', () => {
  it('controlTokens.css defines --type-form-heading-* and --type-form-label-* tokens', () => {
    const css = fs.readFileSync(path.join(SRC, 'styles/controlTokens.css'), 'utf8');
    expect(css).toContain('--type-form-heading-family: var(--font-sans);');
    expect(css).toContain('--type-form-heading-size: var(--font-size-base);');
    expect(css).toContain('--type-form-heading-weight: 700;');
    expect(css).toContain('--type-form-heading-color: var(--brand-navy);');
    expect(css).toContain('--type-form-label-size: var(--font-size-sm);');
    expect(css).toContain('--type-form-label-weight: 600;');
    expect(css).toContain('--type-form-label-color: var(--brand-navy);');
  });

  it('studentForms.module.css points .sectionHeading and .sectionHeadingDivider at --type-form-heading-*', () => {
    const css = fs.readFileSync(path.join(SRC, 'domains/students/studentForms.module.css'), 'utf8');
    const heading = css.match(/\.sectionHeading \{[^}]*\}/)?.[0] || '';
    const divider = css.match(/\.sectionHeadingDivider \{[^}]*\}/)?.[0] || '';
    for (const rule of [heading, divider]) {
      expect(rule).toContain('var(--font-sans)');
      expect(rule).toContain('var(--type-form-heading-size)');
      expect(rule).toContain('var(--type-form-heading-weight)');
      expect(rule).toContain('var(--type-form-heading-color)');
    }
  });

  it('all section headings in registration and edit-student forms resolve to the heading class with no inline font/color styles', () => {
    const html = renderToStaticMarkup(
      <div>
        <StudentDetailsSection
          values={{ student_name: '', subject: '', student_phone: '', student_email: '', primary_meeting_link: '' }}
          onChange={() => {}}
        />
        <ParentDetailsSection
          values={{ parent_name: '', parent_phone: '', parent_email: '' }}
          onChange={() => {}}
        />
        <PackageDetailsSection
          values={{ plan_type: 'Package', currency: 'INR', package_price: '', per_class: '', classes_purchased: '', class_duration: '60', end_date: '' }}
          onChange={() => {}}
        />
        <ScheduleDetailsSection
          schedules={[]}
          classDuration="60"
          onAdd={() => {}}
          onRemove={() => {}}
          onChange={() => {}}
        />
        <EditStudentPersonalSection
          values={{ student_name: 'A', status: 'ACTIVE' }}
          onChange={() => {}}
        />
        <EditStudentLinksSection meetingLink="" onChange={() => {}} />
        <EditStudentPackageSection
          existingPackage={null}
          values={{ mode: 'EDIT_EXISTING', plan_type: 'Package', currency: 'INR', package_price: '', per_class: '', classes_purchased: '', class_duration: '60', end_date: '' }}
          onChange={() => {}}
        />
      </div>
    );

    const h4Matches = Array.from(html.matchAll(/<h4([^>]*)>([^<]+)<\/h4>/g));
    expect(h4Matches).toHaveLength(7);

    const headingClasses = [formModalStyles.sectionHeading, formModalStyles.sectionHeadingDivider];
    for (const [, attrs] of h4Matches) {
      expect(headingClasses.some((cls) => attrs.includes(cls)), attrs).toBe(true);
      expect(attrs).not.toMatch(/style=/i);
    }

    const sectionFiles = [
      'StudentDetailsSection.tsx',
      'ParentDetailsSection.tsx',
      'PackageDetailsSection.tsx',
      'ScheduleDetailsSection.tsx',
      'EditStudentPersonalSection.tsx',
      'EditStudentLinksSection.tsx',
      'EditStudentPackageSection.tsx',
    ];
    for (const f of sectionFiles) {
      const src = fs.readFileSync(path.join(SRC, 'domains/students', f), 'utf8');
      const sourceH4s = Array.from(src.matchAll(/<h4([^>]*)>/g));
      for (const [, attrs] of sourceH4s) {
        expect(attrs).toMatch(/modalStyles\.(sectionHeading|sectionHeadingDivider)/);
        expect(attrs).not.toMatch(/style=/);
      }
    }
  });
});

describe('v103 Fix C: self-hosted Inter Variable font and consistent lining numerals', () => {
  it('src scan fails on font-mono, monospace, tabular-nums, or inline fontFamily in visible text', () => {
    const files = walk(SRC, ['.css', '.ts', '.tsx']);
    const monoOffenders: string[] = [];
    const tabularOffenders: string[] = [];
    const inlineFontOffenders: string[] = [];

    for (const f of files) {
      const src = fs.readFileSync(f, 'utf8');
      const isTokens = f.endsWith(path.join('styles', 'tokens.css'));
      const isDoodleSvg = f.includes(`${path.sep}doodles${path.sep}`);

      if (!isTokens && /font-mono|monospace/.test(src)) {
        monoOffenders.push(f);
      }
      if (/tabular-nums/.test(src)) {
        tabularOffenders.push(f);
      }
      if (!isDoodleSvg && /fontFamily/.test(src)) {
        inlineFontOffenders.push(f);
      }
    }

    expect(monoOffenders).toEqual([]);
    expect(tabularOffenders).toEqual([]);
    expect(inlineFontOffenders).toEqual([]);
  });

  it('--font-sans in tokens.css starts with Inter Variable and main.tsx imports @fontsource-variable/inter once', () => {
    const tokens = fs.readFileSync(path.join(SRC, 'styles/tokens.css'), 'utf8');
    const fontSansLine = tokens.split('\n').find((l) => l.includes('--font-sans:')) || '';
    expect(fontSansLine).toMatch(/--font-sans:\s*'Inter Variable',/);

    const mainTsx = fs.readFileSync(path.join(SRC, 'main.tsx'), 'utf8');
    const importCount = (mainTsx.match(/@fontsource-variable\/inter/g) || []).length;
    expect(importCount).toBe(1);

    const pkgJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    expect(pkgJson.dependencies['@fontsource-variable/inter']).toBeDefined();
  });

  it('global.css sets lining-nums once on html and no local font-variant-numeric/font-feature-settings overrides exist', () => {
    const globalCss = fs.readFileSync(path.join(SRC, 'styles/global.css'), 'utf8');
    expect((globalCss.match(/lining-nums/g) || []).length).toBe(1);
    expect(globalCss).toMatch(/html\s*\{[^}]*font-variant-numeric:\s*lining-nums proportional-nums;/);
    expect(globalCss).toMatch(/html\s*\{[^}]*font-feature-settings:\s*'lnum' 1;/);

    const otherCss = walk(SRC, ['.css']).filter((f) => !f.endsWith(path.join('styles', 'global.css')));
    const overrideFiles = otherCss.filter((f) => {
      const s = fs.readFileSync(f, 'utf8');
      return /font-variant-numeric|font-feature-settings/.test(s);
    });
    expect(overrideFiles).toEqual([]);
  });
});
