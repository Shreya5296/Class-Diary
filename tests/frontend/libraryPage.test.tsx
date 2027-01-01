import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { Sidebar } from '../../src/layout/Sidebar';
import { AppRoutes } from '../../src/app/appRoutes';
import { ROUTE_CONFIGS } from '../../src/app/routeAccess';
import { isValidSection, parseSectionFromHash } from '../../src/auth/loginRoute';
import { LibraryToolbar } from '../../src/domains/library/LibraryToolbar';
import { LibraryTabs } from '../../src/domains/library/LibraryTabs';
import { measureTabStripFade } from '../../src/domains/library/librarySubjectNarrowing';
import { LibraryGroupedSearchResults } from '../../src/domains/library/LibraryGroupedSearchResults';
import { LibraryFilterBar } from '../../src/domains/library/LibraryFilterBar';
import { groupCourseOptions } from '../../src/domains/library/LibraryCourseCombobox';
import { getLibraryCourseOptions } from '../../src/domains/library/libraryCourseOptions';
import { mapRowToLessonCard } from '../../src/domains/library/libraryCardMapper';

vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { email: 'shreya@example.com', name: 'Shreya', isAdmin: true },
    token: 'tok_1',
    signInWithToken: vi.fn(),
    signOut: vi.fn(),
  }),
}));

describe('v94 Library Page & Navigation', () => {
  it('places Library directly before Finances in Sidebar navigation', () => {
    const html = renderToStaticMarkup(
      <Sidebar activeSection="library" onNavigate={vi.fn()} />
    );
    const labels = [...html.matchAll(/<span class="[^"]*navLabel[^"]*">([^<]+)<\/span>/g)].map((m) => m[1]);
    expect(labels).toEqual(['Dashboard', 'Calendar', 'Students', 'Class Schedule', 'Library', 'Finances']);
  });

  it('resolves #library hash, renders LibraryPage with heading and glass card, and keeps unknown hash fallback', () => {
    expect(isValidSection('library')).toBe(true);
    expect(isValidSection('#library')).toBe(true);
    expect(parseSectionFromHash('#library')).toBe('library');
    expect(parseSectionFromHash('#unknown-section')).toBe('dashboard');
    expect(ROUTE_CONFIGS.library).toEqual({
      id: 'library',
      title: 'Library',
      subtitle: 'Your curriculum, straight from the Library Master sheet.',
      requiresAdmin: true,
    });

    const html = renderToStaticMarkup(
      <AppRoutes activeSection="library" onNavigate={vi.fn()} />
    );
    expect(html).toContain('<h1');
    expect(html).toContain('>Library</h1>');
    expect(html).not.toContain('Your curriculum, straight from the Library Master sheet.');
    expect(html).toContain('data-glass-card="true"');
  });

  it('shows the one-character search hint only when trimmed query length is 1', () => {
    const baseProps = {
      onSearchChange: vi.fn(),
      showGradeFilter: false,
      gradeColumn: null,
      gradeOptions: [],
      selectedGrade: 'ALL',
      onGradeChange: vi.fn(),
    };
    const emptyHtml = renderToStaticMarkup(<LibraryToolbar {...baseProps} searchInput="" />);
    expect(emptyHtml).not.toContain('Type at least 2 characters to search all tabs.');

    const oneCharHtml = renderToStaticMarkup(<LibraryToolbar {...baseProps} searchInput=" a " />);
    expect(oneCharHtml).toContain('Type at least 2 characters to search all tabs.');
    expect(oneCharHtml).toContain('role="status"');
    expect(oneCharHtml).toContain('aria-live="polite"');

    const twoCharHtml = renderToStaticMarkup(<LibraryToolbar {...baseProps} searchInput="ab" />);
    expect(twoCharHtml).not.toContain('Type at least 2 characters to search all tabs.');
  });

  it('keeps infinite scroll footer in normal flow beneath the card list without sticky positioning or inner scroll box', () => {
    const css = fs.readFileSync(path.resolve('src/domains/library/libraryPage.module.css'), 'utf8');
    const footerRule = css.match(/\.infiniteFooter\s*\{([^}]*)\}/)?.[1] || '';
    const listSectionRule = css.match(/\.listSection\s*\{([^}]*)\}/)?.[1] || '';

    expect(footerRule).not.toContain('position: sticky');
    expect(footerRule).not.toContain('bottom: 0');
    expect(listSectionRule).toContain('gap: 0');
    expect(css).not.toContain('max-height: 62vh');
    expect(css).toContain('.searchResultGroup');
    expect(css.match(/\.searchGroup\s*\{/g)?.length ?? 0).toBe(2);
    expect(css).toContain('overflow-wrap: anywhere');
    expect(css).toContain('overflow-x: auto');
    expect(css).toContain('min-width: max-content');
    expect(css).toContain('.tabListFadeBoth');
    expect(css).toContain('var(--lib-tab-fade)');
    expect(css).toContain('grid-column: 1 / -1');
    expect(css).toContain('.tabScrollBtn');
    expect(css).toContain('.tabScrollBtnHidden { display: none; }');
  });

  it('labels Deck/Homework/Extra/Worksheet chips uniquely, deduplicates and truncates order numbers, uses Level everywhere, sorts Course combobox numerically, and dims zero-match tabs', () => {
    const mapped = mapRowToLessonCard(
      ['Grade', 'Course', 'Course order', '#', 'Lesson', 'Deck Link', 'Extra link', 'Homework Link', 'Homework Link 2', 'Link'],
      [
        'Canva: Young Readers Program (Basic)', 'Young Readers Basic', '3.0', 1, 'Fractions',
        'https://www.canva.com/design/1', 'https://www.canva.com/design/2',
        'https://example.org/hw1', 'https://example.org/hw2', 'https://planetspark.in/ws',
      ]
    );
    expect(mapped.metaLine).toBe('Young Readers Basic | Canva: Young Readers Program (Basic) | #3');
    expect(mapped.linkChips.map((c) => ({ label: c.label, linkKind: c.linkKind }))).toEqual([
      { label: 'Deck', linkKind: 'canva' },
      { label: 'Extra link', linkKind: 'canva' },
      { label: 'Homework', linkKind: 'link' },
      { label: 'Homework 2', linkKind: 'link' },
      { label: 'Worksheet', linkKind: 'link' },
    ]);

    const grouped = groupCourseOptions(['ADV 10', 'ADV 2', 'ADV 1', 'ADV 100', 'Pro 1', 'Python Basics']);
    expect(grouped[0]).toEqual({ label: 'ADV', options: ['ADV 1', 'ADV 2', 'ADV 10', 'ADV 100'] });

    const tabsHtml = renderToStaticMarkup(
      <LibraryTabs
        tabs={[
          { name: 'Phonics', row_count: 171, headers: [], grade_column: null, grade_values: [] },
          { name: 'Math', row_count: 34, headers: [], grade_column: null, grade_values: [] },
        ]}
        activeTab="Math"
        tabStates={{ Phonics: { count: 0, disabled: true }, Math: { count: 5, disabled: false } }}
        onSelectTab={() => {}}
      />
    );
    expect(tabsHtml).toContain('disabled=""');
    expect(tabsHtml).toContain('aria-disabled="true"');
    expect(tabsHtml).toContain('>0</span>');
    expect(tabsHtml).toContain('>5</span>');

    const toolbarHtml = renderToStaticMarkup(<LibraryToolbar searchInput="" onSearchChange={() => {}} />);
    expect(toolbarHtml).toContain('placeholder="Search all tabs"');

    const narrowStrip = {
      scrollLeft: 0,
      clientWidth: 215,
      scrollWidth: 1414,
      getBoundingClientRect: () => ({ left: 0, right: 215, width: 215 }),
      children: [
        { getBoundingClientRect: () => ({ left: 0, right: 140, width: 140 }) },
        { getBoundingClientRect: () => ({ left: 144, right: 270, width: 126 }) },
      ],
    } as unknown as HTMLElement;
    const fade = measureTabStripFade(narrowStrip);
    expect(fade).toEqual({
      left: false,
      right: true,
      leftPx: 0,
      rightPx: 75,
      leftTransparentPx: 0,
      rightTransparentPx: 71,
    });
    expect(fade.leftPx + fade.rightPx).toBeLessThan(215);

    const manyCourses = Array.from({ length: 55 }, (_, i) => (i < 25 ? `ADV ${i + 1}` : `Pro ${i + 1}`));
    const comboHtml = renderToStaticMarkup(
      <LibraryFilterBar
        gradeColumn={{ index: 0, label: 'Grade' }}
        gradeOptions={['Grade 1']}
        hasCourseColumn
        courseOptions={manyCourses}
        filters={{ grade: '', course: '', hasDeck: false }}
        onGradeChange={() => {}}
        onCourseChange={() => {}}
        onHasDeckChange={() => {}}
        onAddCourse={() => {}}
        onAddLesson={() => {}}
      />
    );
    expect(comboHtml).toContain('>Grade</label>');
    expect(comboHtml).toContain('>All grades</option>');
    expect(comboHtml).not.toContain('>Unassigned</option>');
    expect(comboHtml).toContain('role="combobox"');

    const selectHtml = renderToStaticMarkup(
      <LibraryFilterBar
        gradeColumn={{ index: 0, label: 'Grade' }}
        gradeOptions={['Grade 1']}
        hasCourseColumn
        courseOptions={['Core', 'Advanced']}
        filters={{ grade: '', course: '', hasDeck: false }}
        onGradeChange={() => {}}
        onCourseChange={() => {}}
        onHasDeckChange={() => {}}
        onAddCourse={() => {}}
        onAddLesson={() => {}}
      />
    );
    expect(selectHtml).not.toContain('role="combobox"');
    expect(selectHtml).toContain('>All courses</option>');
  });

  it('labels Deck/Homework chips while preserving linkKind, formats #order meta, and renders real search tabCounts & edit pencil', () => {
    const mapped = mapRowToLessonCard(
      ['Grade', '#', 'Lesson', 'Deck Link', 'Homework Link'],
      ['Grade 1', 4, 'Fractions', 'https://www.canva.com/design/1', 'https://example.org/hw']
    );
    expect(mapped.metaLine).toBe('Grade 1 | #4');
    expect(mapped.linkChips.map((c) => ({ label: c.label, linkKind: c.linkKind }))).toEqual([
      { label: 'Deck', linkKind: 'canva' },
      { label: 'Homework', linkKind: 'link' },
    ]);

    const noGradeMapped = mapRowToLessonCard(['#', 'Lesson'], [12, 'Counting']);
    expect(noGradeMapped.metaLine).toBe('#12');

    const groupedHtml = renderToStaticMarkup(
      <LibraryGroupedSearchResults
        matches={[
          { tab: 'Phonics', row: ['Short A'], row_number: 2 },
          { tab: 'Reading', row: ['Story 1'], row_number: 5 },
        ]}
        totalMatches={1009}
        tabCounts={{ Phonics: 171, Reading: 838 }}
        catalogTabs={[
          { name: 'Phonics', row_count: 200, headers: ['Lesson'], grade_column: null, grade_values: [] },
          { name: 'Reading', row_count: 900, headers: ['Lesson'], grade_column: null, grade_values: [] },
        ]}
        onEditRow={() => {}}
      />
    );
    expect(groupedHtml).toContain('>171</span>');
    expect(groupedHtml).toContain('>838</span>');
    expect(groupedHtml).toContain('aria-label="Edit lesson"');

    const levelRows = [
      ['Kids', 'Phonics Starter', 'Lesson 1'],
      ['Kids', 'Early Reading', 'Lesson 2'],
      ['Teens', 'Academic Writing', 'Lesson 3'],
    ];
    expect(getLibraryCourseOptions(levelRows, ['Level', 'Course', 'Lesson'], '', 'Kids')).toEqual([
      'Early Reading',
      'Phonics Starter',
    ]);
    expect(getLibraryCourseOptions(levelRows, ['Level', 'Course', 'Lesson'], '', 'Teens')).toEqual([
      'Academic Writing',
    ]);
  });
});
