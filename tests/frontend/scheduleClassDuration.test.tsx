import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { ClassSessionForm } from '../../src/domains/classes/ClassSessionForm';
import {
  useClassScheduling,
  resolveCreditPackageForClass,
  resolvePackageDuration,
} from '../../src/domains/classes/useClassScheduling';
import * as studentApi from '../../src/domains/students/studentApi';
import * as scheduleApi from '../../src/domains/classes/scheduleApi';
import * as packageApi from '../../src/domains/packages/packageApi';
import { Package } from '../../src/domains/packages/packageTypes';

vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({ token: 'tok' }) }));

function setupDom() {
  const g = globalThis as any;
  if (!g.Element) g.Element = class {};
  if (!g.HTMLElement) g.HTMLElement = class extends g.Element {};
  if (!g.HTMLIFrameElement) g.HTMLIFrameElement = class extends g.HTMLElement {};
  if (!g.HTMLInputElement) g.HTMLInputElement = class extends g.HTMLElement {};
  if (!g.HTMLSelectElement) g.HTMLSelectElement = class extends g.HTMLElement {};
  if (!g.HTMLTextAreaElement) g.HTMLTextAreaElement = class extends g.HTMLElement {};
  const mkNode = (tag = 'div'): any => ({
    tagName: tag.toUpperCase(),
    nodeType: 1,
    children: [] as any[],
    appendChild(c: any) { this.children.push(c); return c; },
    removeChild(c: any) { this.children = this.children.filter((x: any) => x !== c); return c; },
    addEventListener() {},
    removeEventListener() {},
    setAttribute() {},
    removeAttribute() {},
    style: {},
    ownerDocument: null as any,
    parentNode: null as any,
    childNodes: [] as any[],
  });
  const doc: any = {
    createElement: (t: string) => { const n = mkNode(t); n.ownerDocument = doc; return n; },
    createTextNode: (t: string) => ({ nodeValue: t }),
    createElementNS: (_ns: string, t: string) => mkNode(t),
    addEventListener() {},
    removeEventListener() {},
  };
  (globalThis as any).document = doc;
  (globalThis as any).window = {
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
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  return doc;
}

describe('Schedule Class popup duration defaulting', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(studentApi, 'fetchStudents').mockResolvedValue([
      { student_id: 'STU_KRI', student_name: 'Krishnavi', status: 'ACTIVE' },
      { student_id: 'STU_FORTY', student_name: 'Riya', status: 'ACTIVE' },
      { student_id: 'STU_NONE', student_name: 'NoDur', status: 'ACTIVE' },
    ]);
    vi.spyOn(scheduleApi, 'fetchSchedules').mockResolvedValue([]);
  });

  it('picks the package a new class will draw credit from (chronological, skipping exhausted/void)', () => {
    const exhaustedOld: Package = {
      package_id: 'p1', student_id: 'STU_M', package_name: 'Old', start_date: '2024-01-01',
      classes_purchased: 10, total_classes: 10, consumed_classes: 10, remaining_classes: 0,
      class_duration: 60, status: 'ACTIVE',
    };
    const voided: Package = {
      package_id: 'p0', student_id: 'STU_M', package_name: 'Void', start_date: '2023-01-01',
      classes_purchased: 10, total_classes: 10, remaining_classes: 10,
      class_duration: 40, status: 'VOID',
    };
    const activeCurrent: Package = {
      package_id: 'p2', student_id: 'STU_M', package_name: 'Current', start_date: '2025-01-01',
      classes_purchased: 30, total_classes: 30, consumed_classes: 27, remaining_classes: 3,
      class_duration: 30, status: 'ACTIVE',
    };
    const activeLater: Package = {
      package_id: 'p3', student_id: 'STU_M', package_name: 'Next', start_date: '2026-01-01',
      classes_purchased: 20, total_classes: 20, consumed_classes: 0, remaining_classes: 20,
      class_duration: 60, status: 'ACTIVE',
    };

    const chosen = resolveCreditPackageForClass([activeLater, voided, exhaustedOld, activeCurrent], 'STU_M');
    expect(chosen?.package_id).toBe('p2');
    expect(resolvePackageDuration(chosen)).toBe(30);
    expect(resolvePackageDuration({ package_id: 'p', student_id: 's', package_name: 'P', total_classes: 5, start_date: '2026-01-01', status: 'ACTIVE', duration_minutes: 40 })).toBe(40);
    expect(resolvePackageDuration({ package_id: 'p', student_id: 's', package_name: 'P', total_classes: 5, start_date: '2026-01-01', status: 'ACTIVE' })).toBeNull();
  });

  it('defaults duration to student package, computes end time, preserves manual override, and resets on student change', async () => {
    const pkgMap: Record<string, Package[]> = {
      STU_KRI: [{ package_id: 'pk1', student_id: 'STU_KRI', package_name: '30 Pack', total_classes: 30, remaining_classes: 3, class_duration: 30, start_date: '2025-01-10', status: 'ACTIVE' }],
      STU_FORTY: [{ package_id: 'pk2', student_id: 'STU_FORTY', package_name: '40 Pack', total_classes: 20, remaining_classes: 10, class_duration: 40, start_date: '2026-01-01', status: 'ACTIVE' }],
      STU_NONE: [{ package_id: 'pk3', student_id: 'STU_NONE', package_name: 'No Dur', total_classes: 10, remaining_classes: 5, start_date: '2026-01-01', status: 'ACTIVE' }],
    };
    vi.spyOn(packageApi, 'fetchPackages').mockImplementation(async (sid) => (sid ? (pkgMap[sid] || []) : []));

    const doc = setupDom();
    const container = doc.createElement('div');
    const root = createRoot(container);
    let state: any;
    const Probe = () => {
      state = useClassScheduling('STU_KRI', 'tok', new Date('2026-12-24T04:00:00.000Z'), {
        date: '2026-12-26', time: '18:00', preserveInitialSlot: true,
      });
      return null;
    };

    await act(async () => {
      root.render(<Probe />);
      await Promise.resolve();
      await Promise.resolve();
    });
    // Krishnavi 30-min package -> 30 min, 18:00 -> 18:30
    expect(state.durationMinutes).toBe(30);
    expect(state.hasPackageDuration).toBe(true);
    expect(state.endTime).toBe('18:30');

    // Manual override to 60 holds
    await act(async () => { state.setDurationMinutes(60); });
    expect(state.durationMinutes).toBe(60);
    expect(state.isDurationOverridden).toBe(true);
    expect(state.endTime).toBe('19:00');

    // Changing student resets override and applies Riya's 40-min package
    await act(async () => {
      state.setSelectedStudentId('STU_FORTY');
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(state.isDurationOverridden).toBe(false);
    expect(state.durationMinutes).toBe(40);
    expect(state.endTime).toBe('18:40');

    // Changing to student with no package duration defaults back to 60
    await act(async () => {
      state.setSelectedStudentId('STU_NONE');
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(state.durationMinutes).toBe(60);
    expect(state.hasPackageDuration).toBe(false);
    expect(state.endTime).toBe('19:00');

    act(() => { root.unmount(); });

    const formHtml = renderToStaticMarkup(
      <ClassSessionForm studentId="STU_KRI" initialDate="2026-12-26" initialTime="18:00" onSubmit={async () => {}} onCancel={() => {}} />
    );
    expect(formHtml).toContain('id="class-duration"');
    expect(formHtml).toContain('aria-label="Class Duration"');
    expect(formHtml).toContain('<option value="30">30 min</option>');
    expect(formHtml).toContain('<option value="40">40 min</option>');
    expect(formHtml).toContain('<option value="60" selected="">60 min</option>');
  });
});
