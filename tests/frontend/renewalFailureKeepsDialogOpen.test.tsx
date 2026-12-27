import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StudentRenewalModal } from '../../src/domains/packages/StudentRenewalModal';
import { renewStudentPackage } from '../../src/domains/packages/renewalApi';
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
      nodeType: 1,
      tagName: tag.toUpperCase(),
      style: {},
      children: [],
      childNodes: [],
      className: '',
      type: '',
      checked: false,
      disabled: false,
      value: '',
      options: [],
      selected: false,
      selectedIndex: -1,
      appendChild: (c: any) => { el.children.push(c); el.childNodes.push(c); c.parentNode = el; return c; },
      removeChild: (c: any) => {
        el.children = el.children.filter((x: any) => x !== c);
        el.childNodes = el.childNodes.filter((x: any) => x !== c);
        return c;
      },
      insertBefore: (c: any, ref: any) => {
        const idx = el.childNodes.indexOf(ref);
        if (idx >= 0) { el.childNodes.splice(idx, 0, c); el.children.splice(idx, 0, c); }
        else { el.childNodes.push(c); el.children.push(c); }
        c.parentNode = el;
        return c;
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
    nodeType: 9,
    body: null,
    createElement: (tag: string) => { const el = createNode(tag); el.ownerDocument = doc; return el; },
    createElementNS: (_ns: string, tag: string) => { const el = createNode(tag); el.ownerDocument = doc; return el; },
    createTextNode: (text: string) => ({ nodeType: 3, textContent: text, nodeValue: text, ownerDocument: doc }),
    createComment: () => ({ nodeType: 8, ownerDocument: doc }),
    addEventListener: () => {},
    removeEventListener: () => {},
    activeElement: null,
  };
  doc.body = createNode('body');
  doc.body.ownerDocument = doc;
  g.document = doc;
  g.window = g;
  g.window.addEventListener = () => {};
  g.window.removeEventListener = () => {};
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

async function clickButtonByText(rootEl: any, textMatch: string) {
  const btns = findNodes(rootEl, (n) => n.tagName === 'BUTTON' && getText(n).includes(textMatch));
  if (btns.length === 0) throw new Error(`Button not found: ${textMatch}; text="${getText(rootEl).slice(0, 300)}"`);
  const props = getReactProps(btns[0]);
  await act(async () => {
    await props.onClick?.({ preventDefault: () => {}, stopPropagation: () => {}, currentTarget: btns[0], target: btns[0] });
  });
}

async function checkConfirmBox(rootEl: any) {
  const inputs = findNodes(rootEl, (n) => n.tagName === 'INPUT' && getReactProps(n).type === 'checkbox');
  const confirmBox = inputs[inputs.length - 1];
  if (!confirmBox) throw new Error('Confirm checkbox not found');
  const props = getReactProps(confirmBox);
  await act(async () => {
    props.onChange?.({ target: { checked: true }, currentTarget: { checked: true } });
  });
}

describe('Item 1: Failed or uncommitted renewal never closes the dialog silently', () => {
  const student: Student = {
    student_id: 'STU_R2',
    student_name: 'Test Renew',
    full_name: 'Test Renew',
    status: 'ACTIVE',
  } as Student;

  const pkg1: Package = {
    package_id: 'p1',
    student_id: 'STU_R2',
    plan_type: 'Package',
    currency: 'INR',
    package_price: 2000,
    per_class: 1000,
    classes_purchased: 2,
    start_date: '2027-01-03',
    end_date: '2027-01-10',
    class_duration: 60,
    class_schedule: 'Sun - 5:00 PM',
    status: 'ACTIVE',
  };

  let mockStorage: Record<string, string>;
  let doc: any;
  let container: any;
  let root: any;

  beforeEach(() => {
    vi.restoreAllMocks();
    mockStorage = {};
    doc = setupMinimalDOM();
    container = doc.createElement('div');
    root = createRoot(container);
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => mockStorage[k] || null,
      setItem: (k: string, v: string) => { mockStorage[k] = String(v); },
      removeItem: (k: string) => { delete mockStorage[k]; },
      clear: () => { mockStorage = {}; },
    });
    vi.spyOn(authModule, 'useAuth').mockReturnValue({
      token: 'tok', user: { email: 'a@b.com', role: 'admin' }, isAuthenticated: true,
    } as any);
  });

  afterEach(() => {
    act(() => { try { root.unmount(); } catch {} });
  });

  it('renewalApi rejects dupExisting (idempotentRetry inside data), missing package, and success=false', async () => {
    const formData: any = {
      student, new_classes_purchased: '2', plan_type: 'Package', currency: 'INR',
      per_class: '1000', package_price: '2000', class_duration: '60',
      start_date: '2027-01-10', end_date: '2027-01-17', next_due_date: '2027-01-10',
      schedules: [{ day_of_week: 'SUNDAY', start_time: '17:00', end_time: '18:00' }],
      payment: { record_payment: false, amount: '', currency: 'INR', payment_date: '2027-01-10' },
      confirmed: true,
    };

    vi.spyOn(apiClient, 'sendApiRequest').mockResolvedValueOnce({
      ok: true,
      data: {
        student_id: 'STU_R2', student_name: 'Test Renew', status: 'ACTIVE',
        previous_available_balance: 2, new_classes_purchased: 2, new_available_balance: 2,
        cumulative_purchased: 2, cumulative_consumed: 0, package: pkg1, payment: null,
        sessions_created: 0, idempotentRetry: true,
      },
    } as any);
    await expect(renewStudentPackage(formData, 'tok', 'k_dup')).rejects.toThrow(/identical package already exists/i);

    vi.spyOn(apiClient, 'sendApiRequest').mockResolvedValueOnce({
      ok: true,
      data: { student_id: 'STU_R2', student_name: 'Test Renew', status: 'ACTIVE', new_classes_purchased: 2 },
    } as any);
    await expect(renewStudentPackage(formData, 'tok', 'k_nopkg')).rejects.toThrow(/did not confirm the new package/i);

    vi.spyOn(apiClient, 'sendApiRequest').mockResolvedValueOnce({
      ok: true,
      data: { success: false, package: pkg1 },
    } as any);
    await expect(renewStudentPackage(formData, 'tok', 'k_false')).rejects.toThrow(/Package renewal failed/i);
  });

  it('forces the second renewal of the same student to fail (including dupExisting no-op) and keeps dialog open with error and unchanged state', async () => {
    const listeners = new Set<() => void>();
    let cache: any = {
      students: [student],
      packages: [pkg1],
      classes: [],
      schedules: [],
      payments: [],
      fees: [],
    };
    const makeCtx = (): any => ({
      dashboardData: cache,
      refreshAppData: vi.fn(async () => cache),
      updateDashboardCache: (updater: any) => {
        cache = updater(cache);
        listeners.forEach((l) => l());
      },
    });

    const Harness: React.FC<{ onSuccess: any; onClose: any }> = ({ onSuccess, onClose }) => {
      const [, force] = React.useState(0);
      React.useEffect(() => {
        const l = () => force((n) => n + 1);
        listeners.add(l);
        return () => { listeners.delete(l); };
      }, []);
      return React.createElement(
        AppDataContext.Provider,
        { value: makeCtx() },
        React.createElement(StudentRenewalModal, { initialStudent: student, onSuccess, onClose })
      );
    };

    const pkg2: Package = {
      ...pkg1,
      package_id: 'p2',
      start_date: '2027-01-10',
      end_date: '2027-01-17',
    };

    // 1. First renewal commits cleanly
    vi.spyOn(apiClient, 'sendApiRequest').mockResolvedValueOnce({
      ok: true,
      data: {
        student_id: 'STU_R2', student_name: 'Test Renew', status: 'ACTIVE',
        previous_available_balance: 2, new_classes_purchased: 2, new_available_balance: 4,
        cumulative_purchased: 4, cumulative_consumed: 0, package: pkg2, payment: null,
        sessions_created: 2,
      },
    } as any);

    const onSuccess1 = vi.fn(async () => {});
    const onClose1 = vi.fn();
    await act(async () => { root.render(React.createElement(Harness, { onSuccess: onSuccess1, onClose: onClose1 })); });
    for (let i = 0; i < 4; i++) await clickButtonByText(doc.body, 'Next Step');
    await checkConfirmBox(doc.body);
    await clickButtonByText(doc.body, 'Confirm & Apply Renewal');

    expect(onSuccess1).toHaveBeenCalledTimes(1);
    expect(onClose1).toHaveBeenCalledTimes(1);
    expect(cache.packages).toHaveLength(2);
    const snapshotBeforeSecond = JSON.parse(JSON.stringify(cache));

    // Unmount and re-open modal for the second renewal of the same student
    await act(async () => { root.unmount(); });
    container = doc.createElement('div');
    root = createRoot(container);

    // 2. Second renewal returns backend dupExisting no-op response (HTTP 200 ok:true, nothing committed)
    vi.spyOn(apiClient, 'sendApiRequest').mockResolvedValueOnce({
      ok: true,
      data: {
        student_id: 'STU_R2', student_name: 'Test Renew', status: 'ACTIVE',
        previous_available_balance: 4, new_classes_purchased: 2, new_available_balance: 4,
        cumulative_purchased: 4, cumulative_consumed: 0, package: pkg2, payment: null,
        sessions_created: 0, idempotentRetry: true,
      },
    } as any);

    const onSuccess2 = vi.fn(async () => {});
    const onClose2 = vi.fn();
    await act(async () => { root.render(React.createElement(Harness, { onSuccess: onSuccess2, onClose: onClose2 })); });
    for (let i = 0; i < 4; i++) await clickButtonByText(doc.body, 'Next Step');
    await checkConfirmBox(doc.body);
    const textBeforeConfirm = getText(doc.body);
    const effBefore = textBeforeConfirm.match(/Effective from:\s*[\d/]+/)?.[0];
    const endBefore = textBeforeConfirm.match(/Package ends:\s*[\d/]+/)?.[0];
    expect(effBefore).toBeTruthy();
    expect(endBefore).toBeTruthy();

    await clickButtonByText(doc.body, 'Confirm & Apply Renewal');

    expect(onSuccess2).not.toHaveBeenCalled();
    expect(onClose2).not.toHaveBeenCalled();
    const modalText = getText(doc.body);
    expect(modalText.includes('identical package already exists')).toBe(true);
    expect(cache).toEqual(snapshotBeforeSecond);

    // Item 13: Dates and rollover summary stay EXACTLY as they were when Confirm was pressed
    expect(modalText.match(/Effective from:\s*[\d/]+/)?.[0]).toBe(effBefore);
    expect(modalText.match(/Package ends:\s*[\d/]+/)?.[0]).toBe(endBefore);
    expect(modalText.includes('4')).toBe(true);
    expect(modalText.includes('6 classes')).toBe(true);

    // Button is enabled again so she can retry
    const retryBtn = findNodes(doc.body, (n) => n.tagName === 'BUTTON' && getText(n).includes('Confirm & Apply Renewal'))[0];
    expect(retryBtn).toBeTruthy();
    expect(getReactProps(retryBtn).disabled).toBe(false);
  });
});
