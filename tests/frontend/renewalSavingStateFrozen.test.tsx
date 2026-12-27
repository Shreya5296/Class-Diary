import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StudentRenewalModal } from '../../src/domains/packages/StudentRenewalModal';
import * as apiClient from '../../src/api/apiClient';
import * as authModule from '../../src/auth/AuthProvider';
import { AppDataContext } from '../../src/context/AppDataContext';
import { Package } from '../../src/domains/packages/packageTypes';
import { Student } from '../../src/domains/students/studentTypes';

function setupMinimalDOM() {
  const g = globalThis as any;
  g.Element = class {};
  g.HTMLElement = class extends g.Element {};
  g.HTMLIFrameElement = class extends g.HTMLElement {};
  g.HTMLInputElement = class extends g.HTMLElement {};
  g.HTMLTextAreaElement = class extends g.HTMLElement {};
  g.HTMLSelectElement = class extends g.HTMLElement {};
  g.HTMLButtonElement = class extends g.HTMLElement {};

  function createNode(tag: string) {
    const attrs: Record<string, string> = {};
    const listeners: Record<string, Function[]> = {};
    const el: any = {
      nodeType: 1, tagName: tag.toUpperCase(), style: {}, children: [], childNodes: [],
      className: '', type: '', checked: false, disabled: false, value: '', options: [], selected: false, selectedIndex: -1,
      appendChild: (c: any) => { el.children.push(c); el.childNodes.push(c); c.parentNode = el; return c; },
      removeChild: (c: any) => { el.children = el.children.filter((x: any) => x !== c); el.childNodes = el.childNodes.filter((x: any) => x !== c); return c; },
      insertBefore: (c: any, ref: any) => {
        const idx = el.childNodes.indexOf(ref);
        if (idx >= 0) { el.childNodes.splice(idx, 0, c); el.children.splice(idx, 0, c); }
        else { el.childNodes.push(c); el.children.push(c); }
        c.parentNode = el; return c;
      },
      addEventListener: (ev: string, fn: Function) => { (listeners[ev] = listeners[ev] || []).push(fn); },
      removeEventListener: () => {},
      setAttribute: (k: string, v: string) => { attrs[k] = String(v); },
      getAttribute: (k: string) => attrs[k] ?? null,
      removeAttribute: (k: string) => { delete attrs[k]; },
      dispatchEvent: (e: any) => { (listeners[e.type] || []).forEach((fn) => fn(e)); return true; },
    };
    Object.setPrototypeOf(el, g.HTMLElement.prototype);
    return el;
  }

  const doc: any = {
    nodeType: 9, body: null,
    createElement: (tag: string) => { const el = createNode(tag); el.ownerDocument = doc; return el; },
    createElementNS: (_ns: string, tag: string) => { const el = createNode(tag); el.ownerDocument = doc; return el; },
    createTextNode: (text: string) => ({ nodeType: 3, textContent: text, nodeValue: text, ownerDocument: doc }),
    createComment: () => ({ nodeType: 8, ownerDocument: doc }),
    addEventListener: () => {}, removeEventListener: () => {}, activeElement: null,
  };
  doc.body = createNode('body'); doc.body.ownerDocument = doc;
  g.document = doc; g.window = g; g.window.addEventListener = () => {}; g.window.removeEventListener = () => {};
  g.Node = { ELEMENT_NODE: 1, TEXT_NODE: 3, COMMENT_NODE: 8, DOCUMENT_NODE: 9 };
  g.IS_REACT_ACT_ENVIRONMENT = true;
  return doc;
}

function getText(node: any): string {
  if (!node) return '';
  if (node.nodeType === 3) return String(node.textContent || '');
  const own = typeof node.textContent === 'string' && (!node.childNodes || node.childNodes.length === 0) ? node.textContent : '';
  return own + (node.childNodes || []).map(getText).join(' ');
}
function findNodes(node: any, pred: (n: any) => boolean, out: any[] = []): any[] {
  if (!node) return out;
  if (node.nodeType === 1 && pred(node)) out.push(node);
  for (const c of node.childNodes || []) findNodes(c, pred, out);
  return out;
}
function getReactProps(el: any): any {
  const key = Object.keys(el).find((k) => k.startsWith('__reactProps$'));
  return key ? el[key] : {};
}
async function clickBtn(rootEl: any, textMatch: string) {
  const btn = findNodes(rootEl, (n) => n.tagName === 'BUTTON' && getText(n).includes(textMatch))[0];
  if (!btn) throw new Error(`Button not found: ${textMatch}`);
  await act(async () => { await getReactProps(btn).onClick?.({ preventDefault: () => {}, stopPropagation: () => {} }); });
}
async function checkConfirm(rootEl: any) {
  const inputs = findNodes(rootEl, (n) => n.tagName === 'INPUT' && getReactProps(n).type === 'checkbox');
  await act(async () => { getReactProps(inputs[inputs.length - 1]).onChange?.({ target: { checked: true } }); });
}

describe('Item 3: Step 6 summary stays frozen while saving', () => {
  let doc: any;
  let root: any;
  let container: any;
  const student: Student = { student_id: 'STU_FRZ', student_name: 'Freeze Stu', full_name: 'Freeze Stu', status: 'ACTIVE' } as Student;

  beforeEach(() => {
    vi.restoreAllMocks();
    doc = setupMinimalDOM();
    container = doc.createElement('div');
    root = createRoot(container);
    const store: Record<string, string> = {};
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => store[k] || null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; }, clear: () => {} });
    vi.spyOn(authModule, 'useAuth').mockReturnValue({ token: 'tok', user: { email: 'a@b.com', role: 'admin' }, isAuthenticated: true } as any);
  });
  afterEach(() => { act(() => { try { root.unmount(); } catch {} }); });

  it('freezes Step 6 at 0 + 2 = 2 classes during optimistic save (never shifts to 4 classes)', async () => {
    const pkg1: Package = {
      package_id: 'p1', student_id: 'STU_FRZ', plan_type: 'Package', currency: 'INR',
      package_price: 2000, per_class: 1000, classes_purchased: 2, start_date: '2027-01-03', end_date: '2027-01-10',
      class_duration: 60, class_schedule: 'Sun - 5:00 PM', status: 'ACTIVE',
    };
    const clsUsed = [
      { session_id: 'c1', student_id: 'STU_FRZ', schedule_date: '2027-01-03', schedule_time: '17:00', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true, counts_toward_package: true },
      { session_id: 'c2', student_id: 'STU_FRZ', schedule_date: '2027-01-10', schedule_time: '17:00', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true, counts_toward_package: true },
    ];
    const listeners = new Set<() => void>();
    let cache: any = { students: [student], packages: [pkg1], classes: clsUsed, schedules: [], payments: [], fees: [] };
    const Harness: React.FC = () => {
      const [, force] = React.useState(0);
      React.useEffect(() => { const l = () => force((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
      return React.createElement(AppDataContext.Provider, {
        value: {
          dashboardData: cache,
          refreshAppData: vi.fn(async () => cache),
          updateDashboardCache: (u: any) => { cache = u(cache); listeners.forEach((l) => l()); },
        } as any,
      }, React.createElement(StudentRenewalModal, { initialStudent: student, onSuccess: vi.fn(async () => {}), onClose: vi.fn() }));
    };

    let resolveApi!: (v: any) => void;
    vi.spyOn(apiClient, 'sendApiRequest').mockReturnValueOnce(new Promise((res) => { resolveApi = res; }) as any);

    await act(async () => { root.render(React.createElement(Harness)); });
    await clickBtn(doc.body, 'Next Step'); // step 3
    // Set Newly Purchased Classes = 2
    const inputs = findNodes(doc.body, (n) => n.tagName === 'INPUT' && getReactProps(n).type === 'number');
    const qtyInput = inputs[0];
    await act(async () => { getReactProps(qtyInput).onChange?.({ target: { value: '2' } }); });
    await clickBtn(doc.body, 'Next Step'); // step 4
    await clickBtn(doc.body, 'Next Step'); // step 5
    await clickBtn(doc.body, 'Next Step'); // step 6
    await checkConfirm(doc.body);

    const beforeText = getText(doc.body);
    expect(beforeText.includes('2 classes')).toBe(true);
    expect(beforeText.includes('4 classes')).toBe(false);

    // Click Confirm and keep API request pending so optimistic cache update fires during Saving state
    const confirmBtn = findNodes(doc.body, (n) => n.tagName === 'BUTTON' && getText(n).includes('Confirm & Apply Renewal'))[0];
    await act(async () => {
      void getReactProps(confirmBtn).onClick?.({ preventDefault: () => {}, stopPropagation: () => {} });
    });

    // Optimistic package IS in cache (2 packages now), yet Step 6 MUST remain frozen at 2 classes (NOT 4 classes)
    expect(cache.packages).toHaveLength(2);
    const savingText = getText(doc.body);
    expect(savingText.includes('2 classes')).toBe(true);
    expect(savingText.includes('4 classes')).toBe(false);

    // Resolve API so no dangling promise remains
    await act(async () => {
      resolveApi({
        ok: true,
        data: {
          student_id: 'STU_FRZ', student_name: 'Freeze Stu', status: 'ACTIVE',
          previous_available_balance: 0, new_classes_purchased: 2, new_available_balance: 2,
          cumulative_purchased: 4, cumulative_consumed: 2, package: { ...pkg1, package_id: 'p2', start_date: '2027-01-10', end_date: '2027-01-17' },
          payment: null, sessions_created: 2,
        },
      });
    });
  });
});
