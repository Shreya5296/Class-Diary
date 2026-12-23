import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  buildPaymentPayloadSignature,
  createDefaultPaymentFormValues,
  createIdempotencyEntry,
  isIdempotencyConflictError,
  resolveIdempotencyEntry,
} from '../../src/domains/finances/paymentIdempotencyState';
import { usePaymentModalForm } from '../../src/domains/finances/usePaymentModalForm';
import {
  clearPendingPayment,
  savePendingPayment,
  removePendingPayment,
} from '../../src/domains/finances/paymentIdempotency';
import { ApiClientError } from '../../src/api/apiErrors';
import { toInputDateFormat } from '../../src/lib/dateFormat';
import { Package } from '../../src/domains/packages/packageTypes';
import { AddPaymentModal } from '../../src/domains/finances/AddPaymentModal';
import { AuthContext } from '../../src/auth/AuthProvider';
import * as paymentApi from '../../src/domains/payments/paymentApi';
import * as studentApi from '../../src/domains/students/studentApi';

function installMinimalDom() {
  const g = globalThis as any;
  const saved = {
    document: g.document, window: g.window, Node: g.Node,
    addEventListener: g.addEventListener, removeEventListener: g.removeEventListener, dispatchEvent: g.dispatchEvent,
    IS_REACT_ACT_ENVIRONMENT: g.IS_REACT_ACT_ENVIRONMENT,
    Element: g.Element, HTMLElement: g.HTMLElement,
    HTMLIFrameElement: g.HTMLIFrameElement,
    HTMLInputElement: g.HTMLInputElement,
    HTMLTextAreaElement: g.HTMLTextAreaElement,
  };
  const listeners: Record<string, Array<(e: any) => void>> = {};
  const createNode = (tag: string): any => {
    const el: any = {
      nodeType: 1, tagName: tag.toUpperCase(), style: {}, children: [], childNodes: [],
      props: {},
      appendChild: (c: any) => { el.children.push(c); el.childNodes.push(c); c.parentNode = el; return c; },
      removeChild: (c: any) => {
        el.children = el.children.filter((x: any) => x !== c);
        el.childNodes = el.childNodes.filter((x: any) => x !== c);
        return c;
      },
      insertBefore: (c: any, ref: any) => {
        const idx = ref ? el.children.indexOf(ref) : -1;
        if (idx === -1) { el.children.push(c); el.childNodes.push(c); }
        else { el.children.splice(idx, 0, c); el.childNodes.splice(idx, 0, c); }
        c.parentNode = el;
        return c;
      },
      addEventListener: (type: string, fn: any) => { (el._listeners ||= {})[type] = fn; },
      removeEventListener: () => {},
      setAttribute: (k: string, v: any) => { el.props[k] = v; },
      removeAttribute: (k: string) => { delete el.props[k]; },
      focus: () => {},
    };
    if (tag.toUpperCase() === 'SELECT') {
      Object.defineProperty(el, 'options', {
        get: () => el.children.filter((c: any) => c.tagName === 'OPTION'),
      });
    }
    Object.setPrototypeOf(el, g.HTMLElement.prototype);
    return el;
  };
  const doc: any = {
    nodeType: 9,
    createElement: (tag: string) => { const el = createNode(tag); el.ownerDocument = doc; return el; },
    createElementNS: (_ns: string, tag: string) => { const el = createNode(tag); el.ownerDocument = doc; return el; },
    createTextNode: (text: string) => ({ nodeType: 3, textContent: text, nodeValue: text, ownerDocument: doc }),
    createComment: () => ({ nodeType: 8, ownerDocument: doc }),
    addEventListener: (t: string, fn: any) => { (listeners[t] ||= []).push(fn); },
    removeEventListener: (t: string, fn: any) => { listeners[t] = (listeners[t] || []).filter((x) => x !== fn); },
    dispatchEvent: (e: any) => { (listeners[e.type] || []).forEach((fn) => fn(e)); return true; },
    activeElement: null,
  };
  g.Element = class {};
  g.HTMLElement = class extends g.Element {};
  g.HTMLIFrameElement = class extends g.HTMLElement {};
  g.HTMLInputElement = class extends g.HTMLElement {};
  g.HTMLTextAreaElement = class extends g.HTMLElement {};
  g.document = doc;
  g.addEventListener = doc.addEventListener;
  g.removeEventListener = doc.removeEventListener;
  g.dispatchEvent = doc.dispatchEvent;
  g.window = g;
  g.Node = class { static ELEMENT_NODE = 1; static TEXT_NODE = 3; static COMMENT_NODE = 8; static DOCUMENT_NODE = 9; };
  g.IS_REACT_ACT_ENVIRONMENT = true;

  const restore = () => { Object.assign(g, saved); };
  return { doc, restore };
}

describe('Payment Idempotency Key Rotation', () => {
  const packages: Package[] = [
    { student_id: 'STU_1', currency: 'INR', package_price: 5000, status: 'ACTIVE' } as Package,
    { student_id: 'STU_2', currency: 'USD', package_price: 200, status: 'ACTIVE' } as Package,
  ];

  beforeEach(() => {
    clearPendingPayment();
    vi.restoreAllMocks();
  });

  it('produces identical normalised signatures for equivalent payloads and different keys for different payloads', () => {
    const a = { student_id: ' STU_1 ', payment_date: '2026-12-23', amount: '1000.00', currency: 'inr' };
    const b = { student_id: 'STU_1', payment_date: '2026-12-23', amount: '1000', currency: 'INR' };
    expect(buildPaymentPayloadSignature(a)).toBe(buildPaymentPayloadSignature(b));

    let counter = 0;
    const mint = () => `key_${++counter}`;
    const entry1 = createIdempotencyEntry(a, mint);
    expect(resolveIdempotencyEntry(entry1, b, false, mint)).toBe(entry1);

    // Changing any signature field mints a new key when no pending payment exists
    const diffStudent = resolveIdempotencyEntry(entry1, { ...b, student_id: 'STU_2' }, false, mint);
    expect(diffStudent.key).not.toBe(entry1.key);

    const diffDate = resolveIdempotencyEntry(entry1, { ...b, payment_date: '2026-12-24' }, false, mint);
    expect(diffDate.key).not.toBe(entry1.key);

    const diffAmount = resolveIdempotencyEntry(entry1, { ...b, amount: '2000' }, false, mint);
    expect(diffAmount.key).not.toBe(entry1.key);

    const diffCurrency = resolveIdempotencyEntry(entry1, { ...b, currency: 'USD' }, false, mint);
    expect(diffCurrency.key).not.toBe(entry1.key);

    // When a pending payment exists, the key stays locked for safe retry
    const locked = resolveIdempotencyEntry(entry1, { ...b, amount: '9999' }, true, mint);
    expect(locked.key).toBe(entry1.key);

    expect(isIdempotencyConflictError(new ApiClientError({ code: 'IDEMPOTENCY_CONFLICT', message: 'Conflict' }))).toBe(true);
    expect(isIdempotencyConflictError(new ApiClientError({ code: 'VALIDATION_ERROR', message: 'Bad' }))).toBe(false);
    expect(isIdempotencyConflictError(new Error('Other'))).toBe(false);
  });

  it('keeps key for identical retry, rotates for different payload, resets and rotates on save and reopen', async () => {
    const dom = installMinimalDom();
    try {
      const container = dom.doc.createElement('div');
      const root = createRoot(container);
      let latest!: ReturnType<typeof usePaymentModalForm>;

      const Harness: React.FC<{ isOpen: boolean }> = ({ isOpen }) => {
        latest = usePaymentModalForm(isOpen, packages, 'admin_1');
        return null;
      };

      await act(async () => { root.render(<Harness isOpen={false} />); });
      const keyBeforeOpen = latest.idempKey;

      // Opening modal with no pending payment resets defaults and mints a fresh key
      await act(async () => { root.render(<Harness isOpen={true} />); });
      const openKey = latest.idempKey;
      expect(openKey).not.toBe(keyBeforeOpen);
      expect(latest.values).toEqual(createDefaultPaymentFormValues());

      // Two different payloads produce two different keys
      await act(async () => {
        latest.handleStudentChange('STU_1');
        latest.setValues((prev) => ({ ...prev, amount: '1500' }));
      });
      const payload1Key = latest.idempKey;
      expect(payload1Key).not.toBe(openKey);

      // Identical retry of the same four fields keeps the same key (even with normalised amount / in_inr change)
      await act(async () => {
        latest.setValues((prev) => ({ ...prev, amount: '1500.00', currency: 'inr', in_inr: '1500' }));
      });
      expect(latest.idempKey).toBe(payload1Key);

      // Changing payload mints a new key
      await act(async () => {
        latest.setValues((prev) => ({ ...prev, amount: '2500' }));
      });
      const payload2Key = latest.idempKey;
      expect(payload2Key).not.toBe(payload1Key);

      // Successful save clears values and leaves a fresh key for the next payment
      await act(async () => { latest.handlePaymentSaved(); });
      const postSaveKey = latest.idempKey;
      expect(postSaveKey).not.toBe(payload2Key);
      expect(latest.values).toEqual({
        student_id: '',
        payment_date: toInputDateFormat(),
        amount: '',
        currency: 'INR',
        in_inr: '',
      });

      // Closing and reopening modal after success starts with empty defaults and a new key
      await act(async () => { root.render(<Harness isOpen={false} />); });
      await act(async () => { root.render(<Harness isOpen={true} />); });
      const reopenKey = latest.idempKey;
      expect(reopenKey).not.toBe(postSaveKey);
      expect(latest.values.student_id).toBe('');
      expect(latest.values.amount).toBe('');
      expect(latest.values.currency).toBe('INR');
      expect(latest.values.payment_date).toBe(toInputDateFormat());

      await act(async () => { root.unmount(); });
    } finally {
      dom.restore();
    }
  });

  it('preserves pending payment key on reopen and rotates when cleared from storage (no stale closure)', async () => {
    const dom = installMinimalDom();
    try {
      const container = dom.doc.createElement('div');
      const root = createRoot(container);
      let latest!: ReturnType<typeof usePaymentModalForm>;

      const Harness: React.FC<{ isOpen: boolean }> = ({ isOpen }) => {
        latest = usePaymentModalForm(isOpen, packages, 'admin_1');
        return null;
      };

      savePendingPayment({
        idempotency_key: 'pending_key_abc',
        student_id: 'STU_1',
        student_name: 'Aarav',
        amount: 3000,
        currency: 'INR',
        in_inr: 3000,
        payment_date: '2026-12-20',
        dispatched_at: Date.now(),
        persistence_class: 'AMBIGUOUS_OUTCOME',
        admin_id: 'admin_1',
      }, 'admin_1');

      await act(async () => { root.render(<Harness isOpen={true} />); });
      expect(latest.idempKey).toBe('pending_key_abc');
      expect(latest.currentPending?.idempotency_key).toBe('pending_key_abc');
      expect(latest.values.amount).toBe('3000');

      // Clearing the pending payment notifies the subscription, which reads fresh refs (not stale closure)
      await act(async () => { removePendingPayment('pending_key_abc', 'admin_1'); });
      expect(latest.currentPending).toBeNull();
      expect(latest.idempKey).not.toBe('pending_key_abc');

      await act(async () => { root.unmount(); });
    } finally {
      dom.restore();
    }
  });

  it('rotates the idempotency key on IDEMPOTENCY_CONFLICT without auto-resubmitting in AddPaymentModal', async () => {
    const dom = installMinimalDom();
    try {
      const sentKeys: string[] = [];
      vi.spyOn(studentApi, 'fetchStudents').mockResolvedValue([
        { student_id: 'STU_1', student_name: 'Aarav', status: 'ACTIVE' } as any,
      ]);
      const recordSpy = vi.spyOn(paymentApi, 'recordPayment')
        .mockImplementationOnce(async (input) => {
          sentKeys.push(String(input.idempotency_key));
          throw new ApiClientError({ code: 'IDEMPOTENCY_CONFLICT', message: 'Key reused with different payload' });
        })
        .mockImplementationOnce(async (input) => {
          sentKeys.push(String(input.idempotency_key));
          return { payment_id: 'PAY_2' } as any;
        });

      const container = dom.doc.createElement('div');
      const root = createRoot(container);
      const mockAuth: any = {
        status: 'authenticated', user: { email: 'admin@test.com', name: 'Admin' },
        token: 'tok_1', signInWithToken: vi.fn(), signOut: vi.fn(),
      };
      const onSuccess = vi.fn().mockResolvedValue(undefined);

      await act(async () => {
        root.render(
          <AuthContext.Provider value={mockAuth}>
            <AddPaymentModal isOpen={true} token="tok_1" packages={packages} payments={[]} onClose={() => {}} onSuccess={onSuccess} />
          </AuthContext.Provider>
        );
      });

      const findEl = (node: any, pred: (n: any) => boolean): any => {
        if (!node) return null;
        if (pred(node)) return node;
        for (const c of node.childNodes || []) {
          const hit = findEl(c, pred);
          if (hit) return hit;
        }
        return null;
      };

      // Open student combobox, pick STU_1, enter amount, then submit twice
      const comboboxEl = findEl(container, (n) => n.tagName === 'INPUT' && n.props.role === 'combobox');
      const numInput = findEl(container, (n) => n.tagName === 'INPUT' && n.props.type === 'number');
      const formEl = findEl(container, (n) => n.tagName === 'FORM');
      expect(comboboxEl).toBeTruthy();
      expect(numInput).toBeTruthy();
      expect(formEl).toBeTruthy();

      const getProps = (el: any) => {
        const k = Object.keys(el).find((key) => key.startsWith('__reactProps$'));
        return k ? el[k] : null;
      };

      await act(async () => {
        getProps(comboboxEl).onFocus();
      });
      const optionEl = findEl(container, (n) => n.props?.role === 'option');
      expect(optionEl).toBeTruthy();
      await act(async () => {
        getProps(optionEl).onMouseDown?.({ preventDefault: () => {} });
        getProps(optionEl).onClick?.();
      });
      await act(async () => {
        getProps(numInput).onChange({ target: { value: '1200' } });
      });

      // First manual submit -> hits IDEMPOTENCY_CONFLICT; must NOT auto-resubmit
      await act(async () => {
        await getProps(formEl).onSubmit({ preventDefault: () => {} });
      });
      expect(recordSpy).toHaveBeenCalledTimes(1);
      expect(onSuccess).not.toHaveBeenCalled();

      // Second manual submit -> sends a rotated, fresh idempotency key and succeeds
      await act(async () => {
        await getProps(formEl).onSubmit({ preventDefault: () => {} });
      });
      expect(recordSpy).toHaveBeenCalledTimes(2);
      expect(sentKeys[0]).toBeTruthy();
      expect(sentKeys[1]).toBeTruthy();
      expect(sentKeys[1]).not.toBe(sentKeys[0]);
      expect(onSuccess).toHaveBeenCalledTimes(1);

      await act(async () => { root.unmount(); });
    } finally {
      dom.restore();
    }
  });
});
