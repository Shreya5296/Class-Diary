import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { useSingleFlight } from '../../src/domains/classes/useSingleFlight';
import { AttendanceNotesModal } from '../../src/domains/classes/AttendanceNotesModal';

function createDeferred<T>() {
  let resolve!: (val: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function installDomStub() {
  const g = globalThis as any;
  const prev = { Element: g.Element, HTMLElement: g.HTMLElement, HTMLIFrameElement: g.HTMLIFrameElement, HTMLInputElement: g.HTMLInputElement, HTMLTextAreaElement: g.HTMLTextAreaElement, document: g.document, window: g.window, Node: g.Node, act: g.IS_REACT_ACT_ENVIRONMENT };
  const makeNode = (tag: string) => {
    const el: any = {
      nodeType: 1, tagName: tag.toUpperCase(), childNodes: [], children: [], style: {},
      className: '', textContent: '', parentNode: null,
      appendChild(c: any) { c.parentNode = el; el.childNodes.push(c); return c; },
      removeChild(c: any) { const i = el.childNodes.indexOf(c); if (i >= 0) el.childNodes.splice(i, 1); return c; },
      insertBefore(c: any, ref: any) { c.parentNode = el; const i = el.childNodes.indexOf(ref); if (i >= 0) el.childNodes.splice(i, 0, c); else el.childNodes.push(c); return c; },
      addEventListener: () => {}, removeEventListener: () => {}, setAttribute: () => {}, removeAttribute: () => {},
    };
    Object.setPrototypeOf(el, g.HTMLElement.prototype);
    return el;
  };
  g.Element = class {};
  g.HTMLElement = class extends g.Element {};
  g.HTMLIFrameElement = class extends g.HTMLElement {};
  g.HTMLInputElement = class extends g.HTMLElement {};
  g.HTMLTextAreaElement = class extends g.HTMLElement {};
  g.Node = class { static ELEMENT_NODE = 1; static TEXT_NODE = 3; static COMMENT_NODE = 8; static DOCUMENT_NODE = 9; };
  const doc: any = {
    nodeType: 9, activeElement: null,
    createElement: (t: string) => { const n = makeNode(t); n.ownerDocument = doc; return n; },
    createElementNS: (_ns: string, t: string) => { const n = makeNode(t); n.ownerDocument = doc; return n; },
    createTextNode: (text: string) => ({ nodeType: 3, textContent: text, nodeValue: text, ownerDocument: doc }),
    createComment: () => ({ nodeType: 8, ownerDocument: doc }),
    addEventListener: () => {}, removeEventListener: () => {},
  };
  g.document = doc; g.window = g; g.IS_REACT_ACT_ENVIRONMENT = true;
  return {
    doc,
    restore: () => {
      g.Element = prev.Element; g.HTMLElement = prev.HTMLElement; g.HTMLIFrameElement = prev.HTMLIFrameElement;
      g.HTMLInputElement = prev.HTMLInputElement; g.HTMLTextAreaElement = prev.HTMLTextAreaElement;
      g.document = prev.document; g.window = prev.window; g.Node = prev.Node; g.IS_REACT_ACT_ENVIRONMENT = prev.act;
    },
  };
}

describe('useSingleFlight & AttendanceNotesModal single-flight confirm', () => {
  let dom: ReturnType<typeof installDomStub>;

  beforeEach(() => {
    dom = installDomStub();
  });

  afterEach(() => {
    dom.restore();
  });

  function mountHook() {
    let hookApi: ReturnType<typeof useSingleFlight> = null as any;
    const Harness: React.FC = () => {
      hookApi = useSingleFlight();
      return null;
    };
    const container = dom.doc.createElement('div');
    const root = createRoot(container);
    return {
      render: async () => { await act(async () => { root.render(React.createElement(Harness)); }); },
      getHook: () => hookApi,
      unmount: async () => { await act(async () => { root.unmount(); }); },
    };
  }

  it('calls cb once when run(cb) is invoked twice in the same tick and unlocks after promise settles', async () => {
    const h = mountHook();
    await h.render();

    const first = createDeferred<void>();
    const cb = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(Promise.resolve());

    await act(async () => {
      h.getHook().run(cb);
      h.getHook().run(cb);
    });

    expect(cb).toHaveBeenCalledTimes(1);
    expect(h.getHook().locked).toBe(true);

    await act(async () => {
      first.resolve();
      await first.promise;
    });

    expect(h.getHook().locked).toBe(false);

    await act(async () => {
      h.getHook().run(cb);
      await Promise.resolve();
    });

    expect(cb).toHaveBeenCalledTimes(2);
    expect(h.getHook().locked).toBe(false);

    await h.unmount();
  });

  it('releases the lock when a returned promise rejects', async () => {
    const h = mountHook();
    await h.render();

    const deferred = createDeferred<void>();
    const cb = vi.fn().mockReturnValueOnce(deferred.promise);

    await act(async () => {
      h.getHook().run(cb);
    });
    expect(h.getHook().locked).toBe(true);

    await act(async () => {
      deferred.reject(new Error('save failed'));
      await deferred.promise.catch(() => {});
    });
    expect(h.getHook().locked).toBe(false);

    await h.unmount();
  });

  it('keeps lock set for non-thenable returns until reset() is called, and stale settlements do not clear a new flight', async () => {
    const h = mountHook();
    await h.render();

    const syncCb = vi.fn();
    await act(async () => {
      h.getHook().run(syncCb);
      h.getHook().run(syncCb);
    });
    expect(syncCb).toHaveBeenCalledTimes(1);
    expect(h.getHook().locked).toBe(true);

    await act(async () => {
      h.getHook().reset();
    });
    expect(h.getHook().locked).toBe(false);

    const oldDeferred = createDeferred<void>();
    const newDeferred = createDeferred<void>();
    const asyncCb = vi.fn().mockReturnValueOnce(oldDeferred.promise).mockReturnValueOnce(newDeferred.promise);

    await act(async () => {
      h.getHook().run(asyncCb);
    });
    await act(async () => {
      h.getHook().reset();
      h.getHook().run(asyncCb);
    });
    expect(asyncCb).toHaveBeenCalledTimes(2);
    expect(h.getHook().locked).toBe(true);

    await act(async () => {
      oldDeferred.resolve();
      await oldDeferred.promise;
    });
    expect(h.getHook().locked).toBe(true);

    await act(async () => {
      newDeferred.resolve();
      await newDeferred.promise;
    });
    expect(h.getHook().locked).toBe(false);

    await h.unmount();
  });

  it('AttendanceNotesModal renders the Confirm button disabled while isLoading is true', () => {
    const html = renderToStaticMarkup(
      <AttendanceNotesModal
        isOpen={true}
        outcome="Attended"
        isLoading={true}
        initialNotes="Covered exercises"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    const confirmBtnMatch = html.match(/<button[^>]*data-testid="confirm-attendance-notes-button"[^>]*>.*?<\/button>/);
    expect(confirmBtnMatch).not.toBeNull();
    const confirmBtnHtml = confirmBtnMatch![0];
    expect(confirmBtnHtml).toContain('disabled=""');
    expect(confirmBtnHtml).toContain('type="button"');
    expect(confirmBtnHtml).toContain('Saving…');

    const cancelBtnMatch = html.match(/<button[^>]*>Cancel<\/button>/);
    expect(cancelBtnMatch).not.toBeNull();
    expect(cancelBtnMatch![0]).toContain('type="button"');
    expect(cancelBtnMatch![0]).toContain('disabled=""');
  });
});
