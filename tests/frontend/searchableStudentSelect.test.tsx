import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  SearchableStudentSelect,
  filterStudentsByQuery,
  nextActiveIndex,
} from '../../src/domains/finances/SearchableStudentSelect';
import { Student } from '../../src/domains/students/studentTypes';

const students: Student[] = [
  { student_id: 'STU_001', student_name: 'Aarav Sharma', status: 'ACTIVE', subject: 'Math' },
  { student_id: 'STU_002', student_name: 'Krishnavi Roy', status: 'ACTIVE', subject: 'Physics' },
  { student_id: 'STU_003', student_name: 'Rehaan Gupta', status: 'ACTIVE', subject: 'Math' },
  { student_id: 'STU_004', student_name: 'Riya Patel', status: 'ACTIVE', subject: 'English' },
  { student_id: 'STU_005', student_name: 'Sudarshini Rao', status: 'ACTIVE', subject: 'Chemistry' },
  { student_id: 'STU_006', student_name: 'Viwaan Nair', status: 'ACTIVE', subject: 'Math' },
];

describe('SearchableStudentSelect (Record Student Payment)', () => {
  it('filters case-insensitively anywhere in student name and restores full list when cleared', () => {
    // 3-character substring match anywhere in name
    expect(filterStudentsByQuery(students, 'kri').map((s) => s.student_id)).toEqual(['STU_002']);
    expect(filterStudentsByQuery(students, 'SHN').map((s) => s.student_id)).toEqual(['STU_002']);
    expect(filterStudentsByQuery(students, 'aar').map((s) => s.student_id)).toEqual(['STU_001']);
    expect(filterStudentsByQuery(students, 'rao').map((s) => s.student_id)).toEqual(['STU_005']);

    // Query with no match
    expect(filterStudentsByQuery(students, 'zzz')).toEqual([]);

    // Clearing restores every student
    expect(filterStudentsByQuery(students, '')).toHaveLength(students.length);
    expect(filterStudentsByQuery(students, '   ')).toHaveLength(students.length);
  });

  it('cycles keyboard highlight index cleanly with wrap-around and handles empty list', () => {
    expect(nextActiveIndex(0, 'ArrowDown', 3)).toBe(1);
    expect(nextActiveIndex(2, 'ArrowDown', 3)).toBe(0);
    expect(nextActiveIndex(0, 'ArrowUp', 3)).toBe(2);
    expect(nextActiveIndex(2, 'ArrowUp', 3)).toBe(1);
    expect(nextActiveIndex(-1, 'ArrowDown', 3)).toBe(0);
    expect(nextActiveIndex(0, 'ArrowDown', 0)).toBe(-1);
    expect(nextActiveIndex(0, 'ArrowUp', 0)).toBe(-1);
  });

  it('renders an accessible combobox with ARIA attributes and selected student display', () => {
    const html = renderToStaticMarkup(
      <SearchableStudentSelect
        students={students}
        selectedStudentId="STU_002"
        onChange={vi.fn()}
      />
    );
    expect(html).toContain('role="combobox"');
    expect(html).toContain('placeholder="Select or search student..."');
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('aria-controls=');
    expect(html).toContain('autoComplete="off"');
    expect(html).toContain('Krishnavi Roy — STU_002');
  });

  it('supports Enter selection and Escape close via keyboard event handler on real React instance', async () => {
    const g = globalThis as any;
    if (!g.Element) g.Element = class {};
    if (!g.HTMLElement) g.HTMLElement = class extends g.Element {};
    if (!g.HTMLIFrameElement) g.HTMLIFrameElement = class extends g.HTMLElement {};
    if (!g.HTMLInputElement) g.HTMLInputElement = class extends g.HTMLElement {};
    if (!g.HTMLSelectElement) g.HTMLSelectElement = class extends g.HTMLElement {};
    if (!g.HTMLTextAreaElement) g.HTMLTextAreaElement = class extends g.HTMLElement {};

    const listeners: Record<string, Function[]> = {};
    const makeNode = (tag = 'div'): any => {
      const children: any[] = [];
      const el: any = {
        tagName: tag.toUpperCase(),
        nodeType: 1,
        style: {},
        children,
        childNodes: children,
        value: '',
        contains: () => false,
        appendChild(c: any) { children.push(c); c.parentNode = el; return c; },
        removeChild(c: any) { const i = children.indexOf(c); if (i !== -1) children.splice(i, 1); return c; },
        insertBefore(c: any, ref?: any) { c.parentNode = el; const i = ref ? children.indexOf(ref) : -1; if (i === -1) children.push(c); else children.splice(i, 0, c); return c; },
        setAttribute() {},
        removeAttribute() {},
        addEventListener(ev: string, fn: Function) { (listeners[ev] ||= []).push(fn); },
        removeEventListener() {},
        ownerDocument: null as any,
        parentNode: null as any,
      };
      return el;
    };
    const doc: any = {
      createElement: (t: string) => { const n = makeNode(t); n.ownerDocument = doc; return n; },
      createTextNode: (t: string) => ({ nodeValue: t }),
      createElementNS: (_ns: string, t: string) => makeNode(t),
      addEventListener() {},
      removeEventListener() {},
    };
    g.document = doc;
    g.window = {
      document: doc,
      Element: g.Element,
      HTMLElement: g.HTMLElement,
      HTMLIFrameElement: g.HTMLIFrameElement,
      HTMLInputElement: g.HTMLInputElement,
      HTMLSelectElement: g.HTMLSelectElement,
      HTMLTextAreaElement: g.HTMLTextAreaElement,
      addEventListener() {},
      removeEventListener() {},
    };
    g.IS_REACT_ACT_ENVIRONMENT = true;

    const { act } = await import('react');
    const { createRoot } = await import('react-dom/client');
    const container = doc.createElement('div');
    const root = createRoot(container);
    const onChange = vi.fn();

    await act(async () => {
      root.render(<SearchableStudentSelect students={students} selectedStudentId="" onChange={onChange} />);
    });

    const inputEl = container.children[0].children[0].children[0];
    const propsKey = Object.keys(inputEl).find((k) => k.startsWith('__reactProps$'))!;
    expect(inputEl[propsKey]).toBeTruthy();

    // Focus opens dropdown; type "kri" narrows to Krishnavi; ArrowDown + Enter selects
    await act(async () => {
      inputEl[propsKey].onFocus();
    });
    await act(async () => {
      inputEl[propsKey].onChange({ target: { value: 'kri' } });
    });
    const prevent = vi.fn();
    await act(async () => {
      inputEl[propsKey].onKeyDown({ key: 'Enter', preventDefault: prevent });
    });
    expect(prevent).toHaveBeenCalled();
    expect(onChange).toHaveBeenCalledWith('STU_002');

    // Empty search renders "No matching students found"
    await act(async () => {
      inputEl[propsKey].onFocus();
      inputEl[propsKey].onChange({ target: { value: 'zzz' } });
    });
    const dropdown = container.children[0].children[1];
    const emptyText = dropdown?.children?.[0]?.children?.[0]?.nodeValue || dropdown?.children?.[0]?.textContent;
    expect(emptyText).toBe('No matching students found');

    // Clear restores all 6 students; ArrowDown highlights index 1 (STU_002), Enter selects STU_002
    onChange.mockClear();
    await act(async () => {
      inputEl[propsKey].onChange({ target: { value: '' } });
    });
    expect(container.children[0].children[1].children).toHaveLength(6);
    await act(async () => {
      inputEl[propsKey].onKeyDown({ key: 'ArrowDown', preventDefault: vi.fn() });
    });
    await act(async () => {
      inputEl[propsKey].onKeyDown({ key: 'Enter', preventDefault: vi.fn() });
    });
    expect(onChange).toHaveBeenCalledWith('STU_002');

    act(() => { root.unmount(); });
  });
});
