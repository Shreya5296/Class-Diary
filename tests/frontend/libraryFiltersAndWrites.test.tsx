import { describe, it, expect, vi, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { applyFilters } from '../../src/domains/library/libraryFilters';
import { getLibraryCourseOptions } from '../../src/domains/library/libraryCourseOptions';
import { getSubjectsForGrade } from '../../src/domains/library/librarySubjectNarrowing';
import { buildLibraryRowFields } from '../../src/domains/library/libraryRowFormFields';
import { LibraryCellContent } from '../../src/domains/library/LibraryCellContent';
import { LibraryFilterChips } from '../../src/domains/library/LibraryFilterChips';
import { LibraryToolbar } from '../../src/domains/library/LibraryToolbar';
import { useLibraryData } from '../../src/domains/library/useLibraryData';
import { clearLibrarySessionCache } from '../../src/domains/library/librarySessionCache';
import { LibraryTab } from '../../src/domains/library/libraryTypes';
import * as apiClient from '../../src/api/apiClient';

describe('Library Filters, Fields, Links & Writes', () => {
  afterEach(() => {
    clearLibrarySessionCache();
    vi.restoreAllMocks();
  });

  it('applies grade, course, and hasDeck filters and derives dependent course options & subject narrowing', () => {
    const headers = ['Grade', 'Course', 'Lesson', 'Deck Link'];
    const rows = [
      ['KG / Grade 1', 'Foundations / Core', 'Shapes', 'https://www.canva.com/design/1'],
      ['Grade 1', 'Core', 'Addition', ''],
      ['Grade 2', 'Advanced', 'Algebra', 'https://drive.google.com/file/d/2'],
    ];
    const links = [
      [null, null, null, 'https://www.canva.com/design/1'],
      [null, null, null, null],
      [null, null, null, 'https://drive.google.com/file/d/2'],
    ];

    expect(applyFilters(rows, links, headers, { grade: 'Grade 1', course: 'Core', hasDeck: true })).toEqual([0]);
    expect(applyFilters(rows, links, ['Grade', 'Course', 'Lesson', 'Link'], { grade: 'Grade 1', course: 'Core', hasDeck: true })).toEqual([0, 1]);
    expect(applyFilters(rows, links, ['Grade', 'Lesson'], { grade: '', course: 'Core', hasDeck: false })).toEqual([0, 1, 2]);
    expect(getLibraryCourseOptions(rows, headers, 'Grade 1')).toEqual(['Core', 'Foundations']);
    expect(getLibraryCourseOptions(rows, ['Grade', 'Lesson'], 'Grade 1')).toEqual([]);

    const tabs: LibraryTab[] = [
      { name: 'Math', row_count: 3, headers, grade_column: { index: 0, label: 'Grade' }, grade_values: ['KG', 'Grade 1', 'Grade 2'] },
      { name: 'Phonics', row_count: 1, headers: ['Level', 'Lesson'], grade_column: { index: 0, label: 'Level' }, grade_values: ['Level 0'] },
    ];
    expect(getSubjectsForGrade(tabs, 'Grade 1')).toEqual(['Math']);
    expect(getSubjectsForGrade(tabs, '')).toEqual(['Math', 'Phonics']);
  });

  it('builds form fields by header type and required mode, and renders lesson-name links as anchors', () => {
    const fields = buildLibraryRowFields(['#', 'Grade', 'Course', 'Course order', 'Lesson', 'Deck Link'], 'add-course');
    expect(fields.map((f) => ({ header: f.header, type: f.type, required: f.required }))).toEqual([
      { header: '#', type: 'number', required: false },
      { header: 'Grade', type: 'text', required: false },
      { header: 'Course', type: 'text', required: true },
      { header: 'Course order', type: 'number', required: false },
      { header: 'Lesson', type: 'text', required: false },
      { header: 'Deck Link', type: 'url', required: false },
    ]);

    const richHtml = renderToStaticMarkup(<LibraryCellContent value="Short A" linkUrl="https://drive.google.com/file/d/short-a" />);
    expect(richHtml).toContain('<a ');
    expect(richHtml).toContain('href="https://drive.google.com/file/d/short-a"');
    expect(richHtml).toContain('target="_blank"');
    expect(richHtml).toContain('rel="noopener noreferrer"');
    expect(richHtml).toContain('>Short A</a>');

    const chipHtml = renderToStaticMarkup(<LibraryCellContent value="https://www.canva.com/design/1" linkUrl="https://www.canva.com/design/1" />);
    expect(chipHtml).toContain('>Canva</a>');
  });

  it('renders live lesson count in toolbar and filter chips with Clear all', () => {
    const idleHtml = renderToStaticMarkup(
      <LibraryToolbar
        searchInput=""
        onSearchChange={() => {}}
        filters={{ grade: '', course: '', hasDeck: false }}
        gradeColumn={{ index: 0, label: 'Grade' }}
        filteredCount={10}
        totalCount={10}
      />
    );
    expect(idleHtml).toContain('10 lessons');
    expect(idleHtml).not.toContain('Clear all');

    const searchHtml = renderToStaticMarkup(
      <LibraryToolbar
        searchInput="worksheet"
        onSearchChange={() => {}}
        isSearchActive
        filteredCount={300}
        totalCount={3961}
      />
    );
    expect(searchHtml).toContain('300 of 3,961 lessons');

    const hasDeckOnlyToolbarHtml = renderToStaticMarkup(
      <LibraryToolbar
        searchInput=""
        onSearchChange={() => {}}
        filters={{ grade: '', course: '', hasDeck: true }}
        gradeColumn={{ index: 0, label: 'Grade' }}
        filteredCount={495}
        totalCount={495}
      />
    );
    expect(hasDeckOnlyToolbarHtml).toContain('495 lessons');
    expect(hasDeckOnlyToolbarHtml).not.toContain('495 of 495 lessons');
    expect(hasDeckOnlyToolbarHtml).not.toContain('Clear all');

    const activeToolbarHtml = renderToStaticMarkup(
      <LibraryToolbar
        searchInput=""
        onSearchChange={() => {}}
        filters={{ grade: 'Grade 1', course: 'Core', hasDeck: true }}
        gradeColumn={{ index: 0, label: 'Grade' }}
        filteredCount={3}
        totalCount={10}
      />
    );
    expect(activeToolbarHtml).toContain('3 of 10 lessons');

    const activeHtml = renderToStaticMarkup(
      <LibraryFilterChips
        filters={{ grade: 'Grade 1', course: 'Core', hasDeck: true }}
        gradeLabel="Grade"
        searchTerm="phonics"
        onClearGrade={() => {}}
        onClearCourse={() => {}}
        onClearSearch={() => {}}
        onClearHasDeck={() => {}}
        onClearAll={() => {}}
      />
    );
    expect(activeHtml).toContain('Grade: Grade 1');
    expect(activeHtml).toContain('Course: Core');
    expect(activeHtml).toContain('Search: phonics');
    expect(activeHtml).not.toContain('Has deck');
    expect(activeHtml).toContain('Clear all');

    const loadingHtml = renderToStaticMarkup(
      <LibraryToolbar
        searchInput=""
        onSearchChange={() => {}}
        filters={{ grade: '', course: '', hasDeck: false }}
        gradeColumn={{ index: 0, label: 'Grade' }}
        filteredCount={0}
        totalCount={0}
        isLoadingCount
      />
    );
    expect(loadingHtml).toContain('Loading…');
    expect(loadingHtml).not.toContain('0 lessons');
  });

  it('narrows subjects by grade, clears filters when added row does not match, and reloads on timeout without retrying', async () => {
    const g = globalThis as any;
    const prevDoc = g.document;
    const prevWin = g.window;
    const prevAct = g.IS_REACT_ACT_ENVIRONMENT;
    const prevHtml = g.HTMLElement;
    const prevIframe = g.HTMLIFrameElement;
    const makeEl = (): any => ({
      nodeType: 1,
      tagName: 'DIV',
      ownerDocument: null as any,
      childNodes: [],
      addEventListener: () => {},
      removeEventListener: () => {},
      appendChild(c: any) { this.childNodes.push(c); return c; },
      removeChild() {},
    });
    g.document = {
      nodeType: 9,
      createElement: () => { const el = makeEl(); el.ownerDocument = g.document; return el; },
      createTextNode: () => ({ nodeType: 3 }),
      createComment: () => ({ nodeType: 8 }),
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    g.HTMLElement = class {};
    g.HTMLIFrameElement = class {};
    g.window = g;
    g.IS_REACT_ACT_ENVIRONMENT = true;

    try {
      const sendSpy = vi.spyOn(apiClient, 'sendApiRequest').mockImplementation(async (op, payload) => {
        if (op === 'library.get') {
          return {
            ok: true,
            data: {
              tabs: [
                { name: 'Phonics', row_count: 1, headers: ['Level', 'Lesson'], grade_column: { index: 0, label: 'Level' }, grade_values: ['Level 0'] },
                { name: 'Math', row_count: 1, headers: ['Grade', 'Course', 'Lesson'], grade_column: { index: 0, label: 'Grade' }, grade_values: ['Grade 1'] },
              ],
            },
          } as any;
        }
        if (op === 'library.list' && payload?.tab === 'Phonics') {
          return { ok: true, data: { tab: 'Phonics', headers: ['Level', 'Lesson'], rows: [['Level 0', 'Short A']], row_numbers: [2], links: [[null, null]], row_count: 1, truncated: false } } as any;
        }
        if (op === 'library.list' && payload?.tab === 'Math') {
          return { ok: true, data: { tab: 'Math', headers: ['Grade', 'Course', 'Lesson'], rows: [['Grade 1', 'Core', 'Addition']], row_numbers: [2], links: [[null, null, null]], row_count: 1, truncated: false } } as any;
        }
        if (op === 'library.addRow') {
          if (payload?.values?.Lesson === 'Timeout Lesson') {
            const err = new Error('Request timed out');
            err.name = 'AbortError';
            throw err;
          }
          return { ok: true, data: { row_number: 3, row: ['Grade 2', 'Advanced', 'Decimals'], links: [null, null, null] } } as any;
        }
        throw new Error(`Unexpected op ${op}`);
      });

      let hook!: ReturnType<typeof useLibraryData>;
      const Harness: React.FC = () => { hook = useLibraryData('tok_lib'); return null; };
      const container = g.document.createElement('div');
      const root = createRoot(container);
      await act(async () => { root.render(<Harness />); });
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });

      expect(hook.activeTab).toBe('Phonics');
      // Selecting Grade 1 keeps all tabs visible, marks Phonics disabled with count 0, and allows switching to Math
      await act(async () => { hook.setGrade('Grade 1'); });
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(hook.visibleTabs.map((t) => t.name)).toEqual(['Phonics', 'Math']);
      expect(hook.tabStates?.Phonics).toEqual({ count: 0, disabled: false });
      expect(hook.tabStates?.Math).toEqual({ count: 1, disabled: false });
      await act(async () => { hook.selectTab('Math'); });
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(hook.activeTab).toBe('Math');

      // Removing Grade chip keeps Course filter intact, Clear all resets to default (Has deck ticked)
      await act(async () => { hook.setCourse('Core'); });
      await act(async () => { hook.setGrade(''); });
      expect(hook.filters.grade).toBe('');
      expect(hook.filters.course).toBe('Core');
      await act(async () => { hook.clearAllFilters(); });
      expect(hook.filters.course).toBe('');
      expect(hook.filters.hasDeck).toBe(true);

      // Adding a Grade 2 row while Grade 1 is active clears Grade/Course filters
      await act(async () => { hook.setGrade('Grade 1'); });
      await act(async () => { await hook.saveNewRow({ Grade: 'Grade 2', Course: 'Advanced', Lesson: 'Decimals' }); });
      expect(hook.filters.grade).toBe('');
      expect(hook.filters.course).toBe('');

      // Timeout error triggers reload without retrying the write
      const listCallsBefore = sendSpy.mock.calls.filter(([op]) => op === 'library.list').length;
      let caughtError: Error | null = null;
      await act(async () => {
        try {
          await hook.saveNewRow({ Grade: 'Grade 1', Course: 'Core', Lesson: 'Timeout Lesson' });
        } catch (err) {
          caughtError = err as Error;
        }
      });
      expect(caughtError?.message).toBe('Request timed out');
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      const addCalls = sendSpy.mock.calls.filter(([op]) => op === 'library.addRow');
      expect(addCalls.length).toBe(2);
      expect(addCalls[1][2]?.retryOnTimeout).toBe(false);
      expect(sendSpy.mock.calls.filter(([op]) => op === 'library.list').length).toBeGreaterThan(listCallsBefore);

      await act(async () => { root.unmount(); });
    } finally {
      g.document = prevDoc;
      g.window = prevWin;
      g.IS_REACT_ACT_ENVIRONMENT = prevAct;
      g.HTMLElement = prevHtml;
      g.HTMLIFrameElement = prevIframe;
    }
  });

  it('uses backend exact filtered_count on batched open and filter changes without drifting on scroll', async () => {
    const g = globalThis as any;
    const prevDoc = g.document;
    const prevWin = g.window;
    const prevAct = g.IS_REACT_ACT_ENVIRONMENT;
    const prevHtml = g.HTMLElement;
    const prevIframe = g.HTMLIFrameElement;
    const makeEl = (): any => ({
      nodeType: 1, tagName: 'DIV', ownerDocument: null as any, childNodes: [],
      addEventListener: () => {}, removeEventListener: () => {},
      appendChild(c: any) { this.childNodes.push(c); return c; }, removeChild() {},
    });
    g.document = {
      nodeType: 9,
      createElement: () => { const el = makeEl(); el.ownerDocument = g.document; return el; },
      createTextNode: () => ({ nodeType: 3 }), createComment: () => ({ nodeType: 8 }),
      addEventListener: () => {}, removeEventListener: () => {},
    };
    g.HTMLElement = class {};
    g.HTMLIFrameElement = class {};
    g.window = g;
    g.IS_REACT_ACT_ENVIRONMENT = true;

    try {
      const batch1Rows = Array.from({ length: 50 }, (_, i) => ['Grade 2', `Lesson ${i + 1}`, `https://canva.com/${i + 1}`]);
      const batch1Links = Array.from({ length: 50 }, (_, i) => [null, null, `https://canva.com/${i + 1}`]);
      const batch2Rows = Array.from({ length: 100 }, (_, i) => ['Grade 2', `Lesson ${i + 51}`, `https://canva.com/${i + 51}`]);
      const batch2Links = Array.from({ length: 100 }, (_, i) => [null, null, `https://canva.com/${i + 51}`]);

      vi.spyOn(apiClient, 'sendApiRequest').mockImplementation(async (op, payload) => {
        if (op === 'library.get') {
          return {
            ok: true,
            data: {
              tabs: [
                { name: 'Grammar & Language', row_count: 2538, headers: ['Grade', 'Lesson', 'Deck Link'], grade_column: { index: 0, label: 'Grade' }, grade_values: ['Grade 2'] },
              ],
              initial_rows: {
                tab: 'Grammar & Language',
                headers: ['Grade', 'Lesson', 'Deck Link'],
                rows: batch1Rows,
                row_numbers: Array.from({ length: 50 }, (_, i) => i + 2),
                links: batch1Links,
                row_count: 2538,
                truncated: false,
                has_more: true,
                filtered_count: 2538,
              },
            },
          } as any;
        }
        if (op === 'library.count') {
          return {
            ok: true,
            data: {
              tab: payload?.tab,
              total_count: 2538,
              filtered_count: payload?.grade === 'Grade 2' ? 260 : 2538,
            },
          } as any;
        }
        if (op === 'library.list') {
          return {
            ok: true,
            data: {
              tab: 'Grammar & Language',
              headers: ['Grade', 'Lesson', 'Deck Link'],
              rows: batch2Rows,
              row_numbers: Array.from({ length: 100 }, (_, i) => i + 52),
              links: batch2Links,
              row_count: 2538,
              truncated: false,
              has_more: true,
            },
          } as any;
        }
        throw new Error(`Unexpected op ${op}`);
      });

      let hook!: ReturnType<typeof useLibraryData>;
      const Harness: React.FC = () => { hook = useLibraryData('tok_exact'); return null; };
      const container = g.document.createElement('div');
      const root = createRoot(container);
      await act(async () => { root.render(<Harness />); });
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });

      // Fresh open with Has deck ticked uses exact filtered_count (2538), not 50
      expect(hook.filters.hasDeck).toBe(true);
      expect(hook.exactFilteredCount).toBe(2538);

      // Selecting Grade 2 fetches exact count (260) immediately
      await act(async () => { hook.setGrade('Grade 2'); });
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(hook.exactFilteredCount).toBe(260);

      // Scrolling loads batch 2 (50 -> 150 rows), exactFilteredCount stays 260
      await act(async () => { hook.loadMoreRows(); });
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(hook.activeRows?.rows.length).toBe(150);
      expect(hook.exactFilteredCount).toBe(260);

      await act(async () => { root.unmount(); });
    } finally {
      g.document = prevDoc;
      g.window = prevWin;
      g.IS_REACT_ACT_ENVIRONMENT = prevAct;
      g.HTMLElement = prevHtml;
      g.HTMLIFrameElement = prevIframe;
    }
  });
});
