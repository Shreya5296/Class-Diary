import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { LibraryPage } from '../../src/domains/library/LibraryPage';
import { LibraryTable } from '../../src/domains/library/LibraryTable';
import { LibraryGroupedSearchResults } from '../../src/domains/library/LibraryGroupedSearchResults';
import { useLibraryData } from '../../src/domains/library/useLibraryData';
import { extractGradeOptions, findGradeColumn, findStickyColumnIndex, rowMatchesGrade } from '../../src/domains/library/libraryGradeFilter';
import { parseLibraryCellLink } from '../../src/domains/library/libraryLinkUtils';
import { fetchLibraryCatalog, fetchLibraryRows, searchLibrary } from '../../src/domains/library/libraryApi';
import * as apiClient from '../../src/api/apiClient';

vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { email: 'shreya@example.com', name: 'Shreya', isAdmin: true },
    token: 'tok_lib',
    signInWithToken: vi.fn(),
    signOut: vi.fn(),
  }),
}));

vi.mock('../../src/components/decor/PageDoodles', () => ({
  PageDoodles: () => null,
}));

function installDomStub() {
  const g = globalThis as any;
  const prev = {
    Element: g.Element,
    HTMLElement: g.HTMLElement,
    HTMLIFrameElement: g.HTMLIFrameElement,
    HTMLInputElement: g.HTMLInputElement,
    HTMLSelectElement: g.HTMLSelectElement,
    document: g.document,
    window: g.window,
    Node: g.Node,
    act: g.IS_REACT_ACT_ENVIRONMENT,
  };
  const makeNode = (tag: string): any => {
    const listeners: Record<string, Array<(e?: any) => void>> = {};
    const attrs: Record<string, string> = {};
    const el: any = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      childNodes: [],
      children: [],
      style: { setProperty: () => {}, removeProperty: () => {} },
      className: '',
      value: '',
      disabled: false,
      parentNode: null,
      get options() {
        return el.childNodes.filter((c: any) => c.tagName === 'OPTION');
      },
      get textContent() {
        return el.childNodes.map((c: any) => c.nodeValue ?? c.textContent ?? '').join('');
      },
      set textContent(v: string) {
        el.childNodes = v ? [{ nodeType: 3, nodeValue: v, textContent: v }] : [];
      },
      appendChild(c: any) { c.parentNode = el; el.childNodes.push(c); return c; },
      removeChild(c: any) { const i = el.childNodes.indexOf(c); if (i >= 0) el.childNodes.splice(i, 1); return c; },
      insertBefore(c: any, ref: any) {
        c.parentNode = el;
        const i = el.childNodes.indexOf(ref);
        if (i >= 0) el.childNodes.splice(i, 0, c);
        else el.childNodes.push(c);
        return c;
      },
      __listeners: listeners,
      addEventListener(type: string, fn: (e?: any) => void) {
        listeners[type] = listeners[type] || [];
        listeners[type].push(fn);
      },
      removeEventListener(type: string, fn: (e?: any) => void) {
        listeners[type] = (listeners[type] || []).filter((f) => f !== fn);
      },
      dispatchEvent(ev: any) {
        const event = { ...ev, target: ev.target || el, currentTarget: el };
        let cur: any = el;
        while (cur) {
          event.currentTarget = cur;
          const map = cur.__listeners;
          if (map && map[ev.type]) {
            [...map[ev.type]].forEach((fn: any) => fn(event));
          }
          if (!ev.bubbles) break;
          cur = cur.parentNode;
        }
        return true;
      },
      setAttribute(k: string, v: string) { attrs[k] = String(v); },
      getAttribute(k: string) { return attrs[k] ?? null; },
      removeAttribute(k: string) { delete attrs[k]; },
      querySelectorAll(pred: (n: any) => boolean) {
        const out: any[] = [];
        const walk = (n: any) => {
          if (pred(n)) out.push(n);
          (n.childNodes || []).forEach(walk);
        };
        walk(el);
        return out;
      },
    };
    Object.setPrototypeOf(el, g.HTMLElement.prototype);
    return el;
  };
  g.Element = class {};
  g.HTMLElement = class extends g.Element {};
  g.HTMLIFrameElement = class extends g.HTMLElement {};
  g.HTMLInputElement = class extends g.HTMLElement {};
  g.HTMLSelectElement = class extends g.HTMLElement {};
  g.Node = class { static ELEMENT_NODE = 1; static TEXT_NODE = 3; static COMMENT_NODE = 8; static DOCUMENT_NODE = 9; };
  const doc: any = {
    nodeType: 9,
    title: '',
    activeElement: null,
    createElement: (t: string) => { const n = makeNode(t); n.ownerDocument = doc; return n; },
    createElementNS: (_ns: string, t: string) => { const n = makeNode(t); n.ownerDocument = doc; return n; },
    createTextNode: (text: string) => ({ nodeType: 3, textContent: text, nodeValue: text, ownerDocument: doc }),
    createComment: () => ({ nodeType: 8, ownerDocument: doc }),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  g.document = doc;
  g.window = g;
  g.IS_REACT_ACT_ENVIRONMENT = true;
  return {
    doc,
    restore: () => {
      g.Element = prev.Element;
      g.HTMLElement = prev.HTMLElement;
      g.HTMLIFrameElement = prev.HTMLIFrameElement;
      g.HTMLInputElement = prev.HTMLInputElement;
      g.HTMLSelectElement = prev.HTMLSelectElement;
      g.document = prev.document;
      g.window = prev.window;
      g.Node = prev.Node;
      g.IS_REACT_ACT_ENVIRONMENT = prev.act;
    },
  };
}

function flushMicrotasks() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function findAll(root: any, pred: (n: any) => boolean): any[] {
  const out: any[] = [];
  const walk = (n: any) => {
    if (n && n.nodeType === 1 && pred(n)) out.push(n);
    if (n && Array.isArray(n.childNodes)) n.childNodes.forEach(walk);
  };
  walk(root);
  return out;
}

describe('Library Browser Helpers & Validation', () => {
  it('resolves sticky column by header: Level, then Subject / level, else index 0', () => {
    expect(findStickyColumnIndex(['Course', '  Level  ', 'Lesson'])).toBe(1);
    expect(findStickyColumnIndex(['Course', 'Subject / level', 'Topic'])).toBe(1);
    expect(findStickyColumnIndex(['Subject / Level', 'LEVEL', 'Topic'])).toBe(1);
    expect(findStickyColumnIndex(['Grade', 'Lesson'])).toBe(0);
    expect(findStickyColumnIndex([])).toBe(0);
  });

  it('orders grade options KG, Level 0, numeric Grade N, then remaining alphabetically and splits on " / "', () => {
    const col = findGradeColumn(['Lesson', '  Grade  ', 'Level']);
    expect(col).toEqual({ index: 1, label: 'Grade' });
    expect(findGradeColumn(['Lesson', 'Level'])).toEqual({ index: 1, label: 'Level' });
    expect(findGradeColumn(['Lesson', 'Topic'])).toBeNull();

    const rows = [
      ['L1', 'Grade 10 / Grade 2'],
      ['L2', 'Beta'],
      ['L3', 'Level 0 / KG'],
      ['L4', 'Alpha'],
      ['L5', 'Grade 1'],
    ];
    expect(extractGradeOptions(rows, 1)).toEqual(['KG', 'Level 0', 'Grade 1', 'Grade 2', 'Grade 10', 'Alpha', 'Beta']);
    expect(rowMatchesGrade(rows[0], 1, 'Grade 2')).toBe(true);
    expect(rowMatchesGrade(rows[0], 1, 'Grade 3')).toBe(false);
  });

  it('classifies URLs as Canva, Drive, or Link and rejects non-http values', () => {
    expect(parseLibraryCellLink('https://www.canva.com/design/xyz')).toEqual({ href: 'https://www.canva.com/design/xyz', label: 'Canva' });
    expect(parseLibraryCellLink('https://drive.google.com/file/d/123')).toEqual({ href: 'https://drive.google.com/file/d/123', label: 'Drive' });
    expect(parseLibraryCellLink('https://example.org/lesson')).toEqual({ href: 'https://example.org/lesson', label: 'Link' });
    expect(parseLibraryCellLink('plain text')).toBeNull();
  });

  it('validates API response shapes and throws plain Error on malformed payloads', async () => {
    vi.spyOn(apiClient, 'sendApiRequest').mockResolvedValue({ ok: true, data: { bad: true } } as any);
    await expect(fetchLibraryCatalog('tok')).rejects.toThrowError();
    await expect(fetchLibraryRows('Math', 'tok')).rejects.toThrowError();
    await expect(searchLibrary('ab', 'tok')).rejects.toThrowError();
  });
});

describe('LibraryPage & LibraryTable rendering', () => {
  let dom: ReturnType<typeof installDomStub>;

  beforeEach(() => {
    dom = installDomStub();
    vi.useRealTimers();
  });

  afterEach(() => {
    dom.restore();
    vi.restoreAllMocks();
  });

  it('renders URL anchors with rel="noopener noreferrer", empty tab message, and 50-row infinite scroll', () => {
    const emptyHtml = renderToStaticMarkup(
      <LibraryTable headers={['Lesson']} rows={[]} totalCount={0} showTabColumn={false} emptyMessage="This tab has no lessons yet." />
    );
    expect(emptyHtml).toContain('This tab has no lessons yet.');

    const rows = Array.from({ length: 120 }, (_, i) => ({
      key: `r-${i}`,
      cells: [`Lesson ${i + 1}`, i + 1, i === 0 ? 'https://www.canva.com/design/1' : ''],
    }));
    const html = renderToStaticMarkup(
      <LibraryTable headers={['Lesson', '#', 'Deck Link']} rows={rows} totalCount={120} showTabColumn={false} emptyMessage="Empty" />
    );
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('>Canva</a>');
    expect(html).toContain('Loading more lessons…');
    expect(html).not.toContain('Lesson 51');
    expect(html).not.toContain('Showing 1-100 of 120');

    const smallHtml = renderToStaticMarkup(
      <LibraryTable headers={['Lesson']} rows={rows.slice(0, 10)} totalCount={10} showTabColumn={false} emptyMessage="Empty" />
    );
    expect(smallHtml).toContain("That&#x27;s all 10 lessons");
  });

  it('loads catalog, caches tab rows on switch, filters grades, hides filter when absent, and searches across tabs', async () => {
    const sendSpy = vi.spyOn(apiClient, 'sendApiRequest').mockImplementation(async (op, payload) => {
      if (op === 'library.get') {
        return {
          ok: true,
          data: {
            tabs: [
              { name: 'Math', row_count: 2, headers: ['Grade', 'Lesson', 'Deck Link'], grade_column: { index: 0, label: 'Grade' }, grade_values: ['Grade 1', 'Grade 2'] },
              { name: 'Notes', row_count: 1, headers: ['Topic', 'Summary'], grade_column: null, grade_values: [] },
            ],
          },
        } as any;
      }
      if (op === 'library.list' && payload?.tab === 'Math') {
        return {
          ok: true,
          data: {
            tab: 'Math',
            headers: ['Grade', 'Lesson', 'Deck Link'],
            rows: [
              ['Grade 1', 'Fractions', 'https://drive.google.com/file/1'],
              ['Grade 2', 'Decimals', ''],
            ],
            row_numbers: [2, 3],
            links: [
              [null, null, 'https://drive.google.com/file/1'],
              [null, null, null],
            ],
            row_count: 2,
            truncated: false,
          },
        } as any;
      }
      if (op === 'library.list' && payload?.tab === 'Notes') {
        return {
          ok: true,
          data: {
            tab: 'Notes',
            headers: ['Topic', 'Summary'],
            rows: [['Tips', 'Keep sessions upbeat']],
            row_numbers: [2],
            links: [[null, null]],
            row_count: 1,
            truncated: false,
          },
        } as any;
      }
      if (op === 'library.search') {
        return {
          ok: true,
          data: {
            query: String(payload?.query || ''),
            matches: [{ tab: 'Math', row: ['Grade 1', 'Fractions', 'https://drive.google.com/file/1'] }],
            total_matches: 1,
          },
        } as any;
      }
      throw new Error(`Unexpected op ${op}`);
    });

    const loadingHtml = renderToStaticMarkup(<LibraryPage />);
    expect(loadingHtml).toContain('aria-label="Loading library"');

    const container = dom.doc.createElement('div');
    const root = createRoot(container);
    await act(async () => { root.render(<LibraryPage />); });
    await act(async () => { await flushMicrotasks(); await flushMicrotasks(); });

    const tabButtons = findAll(container, (n) => n.getAttribute('role') === 'tab');
    expect(tabButtons.length).toBe(2);
    expect(tabButtons[0].textContent).toContain('Math');
    expect(tabButtons[0].textContent).toContain('2');
    expect(tabButtons[0].getAttribute('aria-selected')).toBe('true');

    expect(findAll(container, (n) => n.tagName === 'SELECT').length).toBe(1);
    expect(container.textContent).toContain('Fractions');
    expect(container.textContent).toContain('Decimals');

    // Switch to Notes (no Grade/Level column)
    await act(async () => { tabButtons[1].dispatchEvent({ type: 'click', bubbles: true }); });
    await act(async () => { await flushMicrotasks(); });
    expect(findAll(container, (n) => n.tagName === 'SELECT').length).toBe(0);
    expect(container.textContent).toContain('Keep sessions upbeat');

    // Switch back to Math — must NOT refetch library.list
    await act(async () => { tabButtons[0].dispatchEvent({ type: 'click', bubbles: true }); });
    await act(async () => { await flushMicrotasks(); });
    const listCalls = sendSpy.mock.calls.filter(([op]) => op === 'library.list');
    expect(listCalls.length).toBe(2);

    await act(async () => { root.unmount(); });
  });

  it('shows ErrorState with retry instead of an empty table when catalog fails', async () => {
    vi.spyOn(apiClient, 'sendApiRequest').mockRejectedValue(new Error('Network down'));
    const container = dom.doc.createElement('div');
    const root = createRoot(container);
    await act(async () => { root.render(<LibraryPage />); });
    await act(async () => { await flushMicrotasks(); });

    expect(findAll(container, (n) => n.getAttribute('role') === 'alert').length).toBe(1);
    expect(container.textContent).toContain('Network down');
    expect(container.textContent).toContain('Try Again');
    expect(findAll(container, (n) => n.tagName === 'TABLE').length).toBe(0);

    await act(async () => { root.unmount(); });
  });

  it('supports search with leading Tab column, empty search copy, grade filtering, and pagination reset', async () => {
    const emptySearchHtml = renderToStaticMarkup(
      <LibraryTable headers={[]} rows={[]} totalCount={0} page={1} onPageChange={() => {}} showTabColumn emptyMessage='No lesson matches "xyz" in any tab.' />
    );
    expect(emptySearchHtml).toContain('No lesson matches &quot;xyz&quot; in any tab.');

    const searchHtml = renderToStaticMarkup(
      <LibraryTable headers={['Grade', 'Lesson']} rows={[{ key: 'm-0', tab: 'Math', cells: ['Grade 1', 'Addition'] }]} totalCount={1} page={1} onPageChange={() => {}} showTabColumn emptyMessage="Empty" />
    );
    expect(searchHtml).toContain('>Tab</th>');
    expect(searchHtml).toContain('>Math</span>');

    vi.spyOn(apiClient, 'sendApiRequest').mockImplementation(async (op, payload) => {
      if (op === 'library.get') {
        return { ok: true, data: { tabs: [{ name: 'Math', row_count: 2, headers: ['Grade', 'Lesson'], grade_column: { index: 0, label: 'Grade' }, grade_values: ['Grade 1', 'Grade 2'] }, { name: 'Coding', row_count: 1, headers: ['Topic'], grade_column: null, grade_values: [] }] } } as any;
      }
      if (op === 'library.list' && payload?.tab === 'Math') {
        return { ok: true, data: { tab: 'Math', headers: ['Grade', 'Lesson'], rows: [['Grade 1', 'Fractions'], ['Grade 2', 'Decimals']], row_numbers: [2, 3], links: [[null, null], [null, null]], row_count: 2, truncated: false } } as any;
      }
      if (op === 'library.list' && payload?.tab === 'Coding') {
        return { ok: true, data: { tab: 'Coding', headers: ['Topic'], rows: [['Loops']], row_numbers: [2], links: [[null]], row_count: 1, truncated: false } } as any;
      }
      if (op === 'library.search') {
        return { ok: true, data: { query: String(payload?.query || ''), matches: [{ tab: 'Coding', row: ['Loops'] }], total_matches: 1 } } as any;
      }
      throw new Error(`Unexpected op ${op}`);
    });

    let hook!: ReturnType<typeof useLibraryData>;
    const Harness: React.FC = () => { hook = useLibraryData('tok_lib'); return null; };
    const container = dom.doc.createElement('div');
    const root = createRoot(container);
    await act(async () => { root.render(<Harness />); });
    await act(async () => { await flushMicrotasks(); await flushMicrotasks(); });

    expect(hook.filteredIndexes.length).toBe(2);
    await act(async () => { hook.setPage(3); });
    expect(hook.page).toBe(3);

    await act(async () => { hook.setGrade('Grade 1'); });
    expect(hook.page).toBe(1);
    expect(hook.filteredIndexes).toEqual([0]);
    expect(hook.activeRows?.rows[hook.filteredIndexes[0]]).toEqual(['Grade 1', 'Fractions']);

    await act(async () => { hook.setPage(2); hook.setSearchInput('loop'); });
    expect(hook.page).toBe(1);
    await act(async () => { await new Promise((r) => setTimeout(r, 360)); });
    await act(async () => { await flushMicrotasks(); });
    expect(hook.isSearchActive).toBe(true);
    expect(hook.searchResult?.matches).toEqual([{ tab: 'Coding', row: ['Loops'] }]);

    await act(async () => { hook.setSearchInput(''); });
    expect(hook.isSearchActive).toBe(false);
    expect(hook.activeTab).toBe('Math');

    await act(async () => { root.unmount(); });
  });

  it('groups multi-tab search results in catalog order with real headers, pads short rows, omits Tab column and pagination, and keeps single-tab pagination', () => {
    const catalog = [
      { name: 'Math', row_count: 2, headers: ['Grade', 'Lesson', 'Deck Link'] },
      { name: 'Coding', row_count: 2, headers: ['Level', 'Project', 'Notes', 'Extra'] },
    ];
    // Intentionally supply Coding match BEFORE Math match to verify catalog ordering
    const groupedHtml = renderToStaticMarkup(
      <LibraryGroupedSearchResults
        matches={[
          { tab: 'Coding', row: ['Level 0', 'Loop Game'] },
          { tab: 'Math', row: ['Grade 1', 'Addition', 'https://www.canva.com/design/1'] },
        ]}
        totalMatches={350}
        catalogTabs={catalog}
      />
    );
    expect(groupedHtml).not.toContain('Column 1');
    expect(groupedHtml).not.toContain('>Tab</th>');
    expect(groupedHtml).not.toContain('Previous');
    expect(groupedHtml).not.toContain('Next');
    expect(groupedHtml).not.toContain('first 2 matches shown');
    expect(groupedHtml).toContain('Showing 2 of 350 matches across 2 tabs');
    expect(groupedHtml).toContain('stickyCol');
    expect(groupedHtml).toContain('Math search results');
    expect(groupedHtml).toContain('Coding search results');
    expect(groupedHtml.indexOf('Math search results')).toBeLessThan(groupedHtml.indexOf('Coding search results'));
    expect(groupedHtml).toContain('>Grade</th>');
    expect(groupedHtml).toContain('>Deck Link</th>');
    expect(groupedHtml).toContain('>Level</th>');
    expect(groupedHtml).toContain('>Extra</th>');
    // Padded cells for Coding row (2 values -> 4 <td> cells)
    const codingSection = groupedHtml.split('Coding search results')[1];
    expect((codingSection.match(/<td/g) || []).length).toBe(4);

    // Single-tab search keeps Tab column and 100-row pagination
    const singleRows = Array.from({ length: 120 }, (_, i) => ({
      key: `Math-${i}`,
      tab: 'Math',
      cells: ['Grade 1', `Lesson ${i + 1}`, ''],
    }));
    const singleHtml = renderToStaticMarkup(
      <LibraryTable
        headers={['Grade', 'Lesson', 'Deck Link']}
        rows={singleRows}
        totalCount={120}
        page={1}
        onPageChange={() => {}}
        showTabColumn
        emptyMessage="Empty"
      />
    );
    expect(singleHtml).toContain('>Tab</th>');
    expect(singleHtml).toContain('stickyCol');
    expect(singleHtml).toContain('Loading more lessons…');
    expect(singleHtml).not.toContain('Previous');
    expect(singleHtml).not.toContain('Next');
  });

  it('applies stickyCol by header name (Level, then Subject / level, else first column) in both tab and grouped search tables', () => {
    const levelHtml = renderToStaticMarkup(
      <LibraryTable
        headers={['Course', 'Level', 'Topic']}
        rows={[{ key: 'w-0', cells: ['', 'Level 1', 'Shapes'] }]}
        totalCount={1}
        page={1}
        onPageChange={() => {}}
        showTabColumn={false}
        emptyMessage="Empty"
      />
    );
    expect(levelHtml).toMatch(/<th class="[^"]*">Course<\/th>/);
    expect(levelHtml).not.toMatch(/<th class="[^"]*stickyCol[^"]*">Course<\/th>/);
    expect(levelHtml).toMatch(/<th class="[^"]*stickyCol[^"]*">Level<\/th>/);
    expect(levelHtml).toMatch(/<td class="[^"]*stickyCol[^"]*">.*Level 1/s);
    expect((levelHtml.match(/<th class="[^"]*stickyCol[^"]*"/g) || []).length).toBe(1);
    expect((levelHtml.match(/<td class="[^"]*stickyCol[^"]*"/g) || []).length).toBe(1);

    const subjectLevelHtml = renderToStaticMarkup(
      <LibraryTable
        headers={['Course', '  Subject / Level  ', 'Topic']}
        rows={[{ key: 's-0', cells: ['', 'Civics / L2', 'Rights'] }]}
        totalCount={1}
        page={1}
        onPageChange={() => {}}
        showTabColumn={false}
        emptyMessage="Empty"
      />
    );
    expect(subjectLevelHtml).not.toMatch(/<th class="[^"]*stickyCol[^"]*">Course<\/th>/);
    expect(subjectLevelHtml).toMatch(/<th class="[^"]*stickyCol[^"]*">\s*Subject \/ Level\s*<\/th>/);
    expect(subjectLevelHtml).toMatch(/<td class="[^"]*stickyCol[^"]*">.*Civics \/ L2/s);

    const fallbackHtml = renderToStaticMarkup(
      <LibraryTable
        headers={['Grade', 'Lesson']}
        rows={[{ key: 'r-0', cells: ['Grade 1', 'Fractions'] }]}
        totalCount={1}
        page={1}
        onPageChange={() => {}}
        showTabColumn={false}
        emptyMessage="Empty"
      />
    );
    expect(fallbackHtml).toMatch(/<th class="[^"]*stickyCol[^"]*">Grade<\/th>/);
    expect(fallbackHtml).not.toMatch(/<th class="[^"]*stickyCol[^"]*">Lesson<\/th>/);
    expect(fallbackHtml).toMatch(/<td class="[^"]*stickyCol[^"]*">.*Grade 1/s);

    const groupedHtml = renderToStaticMarkup(
      <LibraryGroupedSearchResults
        matches={[
          { tab: 'Worksheets', row: ['', 'Level 2', 'Patterns'] },
          { tab: 'Social Science', row: ['', 'History / L1', 'Empires'] },
          { tab: 'Math', row: ['Grade 1', 'Addition'] },
        ]}
        totalMatches={3}
        catalogTabs={[
          { name: 'Worksheets', row_count: 1, headers: ['Course', 'Level', 'Topic'] },
          { name: 'Social Science', row_count: 1, headers: ['Course', 'Subject / level', 'Topic'] },
          { name: 'Math', row_count: 1, headers: ['Grade', 'Lesson'] },
        ]}
      />
    );
    const wsSection = groupedHtml.split('Worksheets search results')[1].split('Social Science search results')[0];
    expect(wsSection).not.toMatch(/<th class="[^"]*stickyCol[^"]*">Course<\/th>/);
    expect(wsSection).toMatch(/<th class="[^"]*stickyCol[^"]*">Level<\/th>/);
    expect(wsSection).toMatch(/<td class="[^"]*stickyCol[^"]*">.*Level 2/s);

    const ssSection = groupedHtml.split('Social Science search results')[1].split('Math search results')[0];
    expect(ssSection).not.toMatch(/<th class="[^"]*stickyCol[^"]*">Course<\/th>/);
    expect(ssSection).toMatch(/<th class="[^"]*stickyCol[^"]*">Subject \/ level<\/th>/);
    expect(ssSection).toMatch(/<td class="[^"]*stickyCol[^"]*">.*History \/ L1/s);

    const mathSection = groupedHtml.split('Math search results')[1];
    expect(mathSection).toMatch(/<th class="[^"]*stickyCol[^"]*">Grade<\/th>/);

    const tabHtml = renderToStaticMarkup(
      <LibraryTable
        headers={['Course', 'Level', 'Topic']}
        rows={[{ key: 'r-0', tab: 'Worksheets', cells: ['', 'Level 1', 'Shapes'] }]}
        totalCount={1}
        page={1}
        onPageChange={() => {}}
        showTabColumn
        emptyMessage="Empty"
      />
    );
    expect(tabHtml).toMatch(/<th class="[^"]*stickyCol[^"]*">Tab<\/th>/);
    expect((tabHtml.match(/<th class="[^"]*stickyCol[^"]*"/g) || []).length).toBe(1);
    expect((tabHtml.match(/<td class="[^"]*stickyCol[^"]*"/g) || []).length).toBe(1);
  });

  it('renders arbitrary sheet-driven columns including Project code link 2 without hardcoding headers', () => {
    const html = renderToStaticMarkup(
      <LibraryTable
        headers={['Level', 'Project', 'Project code link 2']}
        rows={[{ key: 'c-0', cells: ['Level 0', 'Snake', 'https://example.org/code-2'] }]}
        totalCount={1}
        page={1}
        onPageChange={() => {}}
        showTabColumn={false}
        emptyMessage="Empty"
      />
    );
    expect(html).toContain('>Project code link 2</th>');
    expect(html).toContain('href="https://example.org/code-2"');
  });

  it('renders scroll hint only when the scroll container overflows horizontally', async () => {
    const prevResizeObserver = (globalThis as any).ResizeObserver;
    const observers: Array<() => void> = [];
    (globalThis as any).ResizeObserver = class {
      cb: () => void;
      constructor(cb: () => void) { this.cb = cb; observers.push(cb); }
      observe() {}
      disconnect() {}
    };

    try {
      const container = dom.doc.createElement('div');
      const root = createRoot(container);
      await act(async () => {
        root.render(
          <LibraryTable
            headers={['Grade', 'Lesson']}
            rows={[{ key: 'r-0', cells: ['Grade 1', 'Fractions'] }]}
            totalCount={1}
            page={1}
            onPageChange={() => {}}
            showTabColumn={false}
            emptyMessage="Empty"
          />
        );
      });

      const tableEl = findAll(container, (n) => n.tagName === 'TABLE')[0];
      const scrollEl = tableEl?.parentNode;
      expect(scrollEl).toBeTruthy();

      // Not overflowing
      scrollEl.scrollWidth = 600;
      scrollEl.clientWidth = 800;
      await act(async () => { observers.forEach((cb) => cb()); });
      expect(container.textContent).not.toContain('Scroll sideways to see all columns');

      // Overflowing
      scrollEl.scrollWidth = 1200;
      scrollEl.clientWidth = 800;
      await act(async () => { observers.forEach((cb) => cb()); });
      expect(container.textContent).toContain('Scroll sideways to see all columns');

      // Resize back to fit
      scrollEl.scrollWidth = 800;
      scrollEl.clientWidth = 800;
      await act(async () => { observers.forEach((cb) => cb()); });
      expect(container.textContent).not.toContain('Scroll sideways to see all columns');

      await act(async () => { root.unmount(); });
    } finally {
      (globalThis as any).ResizeObserver = prevResizeObserver;
    }
  });

  it('loads additional search matches via Show more button and hides it when all matches are loaded', async () => {
    const sendSpy = vi.spyOn(apiClient, 'sendApiRequest').mockImplementation(async (op, payload) => {
      if (op === 'library.get') {
        return { ok: true, data: { tabs: [{ name: 'Math', row_count: 3, headers: ['Lesson'], grade_column: null, grade_values: [] }] } } as any;
      }
      if (op === 'library.list') {
        return { ok: true, data: { tab: 'Math', headers: ['Lesson'], rows: [['L1']], row_numbers: [2], links: [[null]], row_count: 1, truncated: false } } as any;
      }
      if (op === 'library.search') {
        const offset = Number(payload?.offset || 0);
        if (offset === 0) {
          return {
            ok: true,
            data: { query: 'ab', offset: 0, matches: [{ tab: 'Math', row: ['Match 1'] }, { tab: 'Math', row: ['Match 2'] }], total_matches: 3 },
          } as any;
        }
        return {
          ok: true,
          data: { query: 'ab', offset: 2, matches: [{ tab: 'Math', row: ['Match 3'] }], total_matches: 3 },
        } as any;
      }
      throw new Error(`Unexpected op ${op}`);
    });

    const container = dom.doc.createElement('div');
    const root = createRoot(container);
    await act(async () => { root.render(<LibraryPage />); });
    await act(async () => { await flushMicrotasks(); await flushMicrotasks(); });

    const input = findAll(container, (n) => n.tagName === 'INPUT')[0];
    const findReactProps = (node: any) => {
      const key = Object.keys(node).find((k) => k.startsWith('__reactProps$'));
      return key ? node[key] : null;
    };
    // Simulate typing 1 character -> hint visible
    await act(async () => { findReactProps(input).onChange({ target: { value: 'a' } }); });
    expect(container.textContent).toContain('Type at least 2 characters to search all tabs.');

    await act(async () => { findReactProps(input).onChange({ target: { value: 'ab' } }); });
    expect(container.textContent).not.toContain('Type at least 2 characters to search all tabs.');
    await act(async () => { await new Promise((r) => setTimeout(r, 360)); });
    await act(async () => { await flushMicrotasks(); await flushMicrotasks(); });

    expect(container.textContent).toContain('Match 1');
    expect(container.textContent).toContain('Match 2');
    expect(container.textContent).not.toContain('Match 3');
    const moreBtn = findAll(container, (n) => n.tagName === 'BUTTON' && n.textContent.includes('Show 1 more match'))[0];
    expect(moreBtn).toBeTruthy();

    await act(async () => { moreBtn.dispatchEvent({ type: 'click', bubbles: true }); });
    await act(async () => { await flushMicrotasks(); await flushMicrotasks(); });

    expect(container.textContent).toContain('Match 1');
    expect(container.textContent).toContain('Match 2');
    expect(container.textContent).toContain('Match 3');
    expect(findAll(container, (n) => n.tagName === 'BUTTON' && n.textContent.includes('more match')).length).toBe(0);
    const searchCalls = sendSpy.mock.calls.filter(([op]) => op === 'library.search');
    expect(searchCalls.map(([, p]) => p?.offset)).toEqual([0, 2]);

    await act(async () => { root.unmount(); });
  });
});
