import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import * as classApi from '../../src/domains/classes/classApi';
import * as actionErrorToast from '../../src/context/actionErrorToast';
import * as appDataState from '../../src/context/appDataState';
import { useAttendanceSave } from '../../src/domains/classes/useAttendanceSave';
import { AttendanceControl } from '../../src/domains/classes/AttendanceControl';
import { executeClassStatusUpdate } from '../../src/domains/classes/pastClassSelection';
import { AppDataContext } from '../../src/context/AppDataContext';
import { DashboardCombinedData } from '../../src/api/combinedApi';
import { ClassSession } from '../../src/domains/classes/classTypes';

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

describe('Optimistic attendance save (useAttendanceSave & UI)', () => {
  const baseSession: ClassSession = {
    session_id: 'STU1__2026-12-01__17:00',
    student_id: 'STU1',
    student_name: 'Aarav',
    schedule_date: '2026-12-01',
    schedule_time: '17:00',
    start_time: '17:00',
    scheduled_start: '2026-12-01T17:00:00+05:30',
    duration_minutes: 60,
    status: 'SCHEDULED',
    session_status: 'SCHEDULED',
    attendance_status: 'NOT_MARKED',
    deduct_class: false,
    class_credit_effect: 'PENDING',
    session_notes: '',
  };

  let dom: ReturnType<typeof installDomStub>;

  beforeEach(() => {
    vi.restoreAllMocks();
    actionErrorToast.clearActionErrors();
    dom = installDomStub();
  });

  afterEach(() => {
    dom.restore();
  });

  function mountHarness(initialDash: DashboardCombinedData, onMakeupCreated = vi.fn()) {
    let dash: DashboardCombinedData | null = initialDash;
    let hookApi: ReturnType<typeof useAttendanceSave> = null as any;
    const ctxValue: any = {
      get dashboardData() { return dash; },
      financesData: null, dashboardLoading: false, financesLoading: false,
      dashboardError: null, financesError: null,
      getDashboard: vi.fn(), getFinances: vi.fn(), invalidate: vi.fn(), bootstrapDashboard: vi.fn(),
      updateDashboardCache: (updater: (prev: DashboardCombinedData | null) => DashboardCombinedData | null) => {
        dash = updater(dash);
      },
    };
    const Harness: React.FC = () => {
      hookApi = useAttendanceSave({ token: 'tok', onMakeupCreated });
      return null;
    };
    const container = dom.doc.createElement('div');
    const root = createRoot(container);
    const render = async () => {
      await act(async () => {
        root.render(React.createElement(AppDataContext.Provider, { value: ctxValue }, React.createElement(Harness)));
      });
    };
    return {
      render,
      getHook: () => hookApi,
      getDash: () => dash,
      onMakeupCreated,
      unmount: async () => { await act(async () => { root.unmount(); }); },
    };
  }

  it('closes modal immediately, sets pending + optimistic patch before resolve, ignores repeat tap, and reconciles with server row on success', async () => {
    const deferred = createDeferred<ClassSession>();
    const recSpy = vi.spyOn(classApi, 'recordAttendance').mockReturnValue(deferred.promise);
    const makeupSpy = vi.fn();
    const closeSpy = vi.fn();
    const successSpy = vi.fn();

    const dash: DashboardCombinedData = {
      students: [{ student_id: 'STU1', student_name: 'Aarav' } as any],
      packages: [{ package_id: 'PKG1', student_id: 'STU1', status: 'ACTIVE', end_date: '2026-12-22' } as any],
      classes: [{ ...baseSession }],
      lastAttendedNotes: { STU1: 'Old note' },
    };

    const h = mountHarness(dash, makeupSpy);
    await h.render();

    await act(async () => {
      h.getHook().saveAttendance({
        sessionId: baseSession.session_id,
        session: baseSession,
        outcome: 'Not Attended',
        notes: 'Student sick',
        onCloseModal: closeSpy,
        onSuccess: successSpy,
      });
    });

    // Modal closed immediately, optimistic patch applied, row pending before resolve
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(h.getHook().isPending(baseSession.session_id)).toBe(true);
    expect(h.getDash()?.classes?.[0].session_status).toBe('COMPLETED');
    expect(h.getDash()?.classes?.[0].attendance_status).toBe('Not Attended');
    expect(h.getDash()?.classes?.[0].deduct_class).toBe(false);
    expect(h.getDash()?.classes?.[0].session_notes).toBe('Student sick');
    expect(successSpy).not.toHaveBeenCalled();

    // Repeat tap while pending sends NO second request
    await act(async () => {
      h.getHook().saveAttendance({
        sessionId: baseSession.session_id,
        session: baseSession,
        outcome: 'Not Attended',
        notes: 'Duplicate tap',
      });
    });
    expect(recSpy).toHaveBeenCalledTimes(1);

    // Resolve with server response including replacement_session & updated_package_end_date
    const rep: ClassSession = {
      session_id: 'STU1__2026-12-29__17:00',
      student_id: 'STU1', student_name: 'Aarav', package_id: 'PKG1',
      schedule_date: '2026-12-29', schedule_time: '17:00', start_time: '17:00',
      duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', is_makeup: true,
    };
    await act(async () => {
      deferred.resolve({
        ...baseSession,
        session_status: 'COMPLETED',
        attendance_status: 'Not Attended',
        deduct_class: false,
        class_credit_effect: 'NO_CONSUME',
        session_notes: 'Student sick (server)',
        replacement_session: rep,
        updated_package_end_date: '2026-12-29',
      } as any);
      await deferred.promise;
    });

    expect(h.getHook().isPending(baseSession.session_id)).toBe(false);
    expect(successSpy).toHaveBeenCalledTimes(1);
    expect(makeupSpy).toHaveBeenCalledWith(expect.objectContaining({ session_id: rep.session_id }));
    expect(h.getDash()?.classes?.[0].session_notes).toBe('Student sick (server)');
    expect(h.getDash()?.classes?.some((c) => c.session_id === rep.session_id)).toBe(true);
    expect(h.getDash()?.packages?.[0].end_date).toBe('2026-12-29');

    await h.unmount();
  });

  it('on failure reverts row to exact previous values, reports toast error + inline error, and reopens modal with typed notes', async () => {
    const deferred = createDeferred<ClassSession>();
    vi.spyOn(classApi, 'recordAttendance').mockReturnValue(deferred.promise);
    const toastSpy = vi.spyOn(actionErrorToast, 'reportActionError');
    const failureSpy = vi.fn();

    const dash: DashboardCombinedData = {
      students: [{ student_id: 'STU1', student_name: 'Aarav' } as any],
      packages: [],
      classes: [{ ...baseSession }],
      lastAttendedNotes: { STU1: 'Previous attended note' },
    };

    const h = mountHarness(dash);
    await h.render();

    await act(async () => {
      h.getHook().saveAttendance({
        sessionId: baseSession.session_id,
        session: baseSession,
        outcome: 'Attended',
        notes: 'Covered chords',
        onFailure: failureSpy,
      });
    });

    expect(h.getHook().isPending(baseSession.session_id)).toBe(true);
    expect(h.getDash()?.classes?.[0].session_status).toBe('COMPLETED');
    expect(h.getDash()?.lastAttendedNotes?.STU1).toBe('Covered chords');

    await act(async () => {
      deferred.reject(new Error('Network down'));
      await deferred.promise.catch(() => {});
    });

    expect(h.getHook().isPending(baseSession.session_id)).toBe(false);
    expect(h.getDash()?.classes?.[0].session_status).toBe('SCHEDULED');
    expect(h.getDash()?.classes?.[0].attendance_status).toBe('NOT_MARKED');
    expect(h.getDash()?.classes?.[0].deduct_class).toBe(false);
    expect(h.getDash()?.classes?.[0].session_notes).toBe('');
    expect(h.getDash()?.lastAttendedNotes?.STU1).toBe('Previous attended note');
    expect(h.getHook().getError(baseSession.session_id)).toBe('Network down');
    expect(toastSpy).toHaveBeenCalledWith('Could not save attendance', 'Network down');
    expect(h.getHook().retryModal).toMatchObject({
      sessionId: baseSession.session_id,
      outcome: 'Attended',
      notes: 'Covered chords',
    });
    expect(failureSpy).toHaveBeenCalledWith('Network down', 'Attended', 'Covered chords');

    await h.unmount();
  });

  it('sends one recordAttendance call with materialize: true for recurring rows (no scheduleClass call)', async () => {
    const recSpy = vi.spyOn(classApi, 'recordAttendance').mockResolvedValue({
      ...baseSession, session_id: 'STU1__2026-12-10__17:00', session_status: 'COMPLETED', attendance_status: 'Attended', deduct_class: true,
    });
    const schedSpy = vi.spyOn(classApi, 'scheduleClass');

    const h = mountHarness({ students: [], packages: [], classes: [] });
    await h.render();

    await act(async () => {
      h.getHook().saveAttendance({
        sessionId: 'rec_STU1_2026-12-10',
        session: { ...baseSession, session_id: 'rec_STU1_2026-12-10' },
        outcome: 'Attended',
        notes: 'Recurring done',
        materialize: {
          materialize: true,
          student_id: 'STU1',
          student_name: 'Aarav',
          schedule_date: '2026-12-10',
          schedule_time: '17:00',
          duration_minutes: 60,
          topic: 'Class Session',
        },
      });
    });
    await act(async () => { await Promise.resolve(); });

    expect(schedSpy).not.toHaveBeenCalled();
    expect(recSpy).toHaveBeenCalledTimes(1);
    expect(recSpy).toHaveBeenCalledWith(
      'rec_STU1_2026-12-10', 'Attended', 'tok', undefined, 'Recurring done',
      expect.objectContaining({ materialize: true, student_id: 'STU1', schedule_date: '2026-12-10', schedule_time: '17:00' })
    );

    await h.unmount();
  });

  it('AttendanceControl renders "Saving..." beside badge while pending and inline row error on failure', () => {
    const pendingHtml = renderToString(
      <AttendanceControl
        status="COMPLETED"
        creditEffect="CONSUME"
        session={{ ...baseSession, session_status: 'COMPLETED', attendance_status: 'Attended', deduct_class: true }}
        isPending={true}
        onUpdateStatus={() => {}}
      />
    );
    expect(pendingHtml).toContain('Attended');
    expect(pendingHtml).toContain('Saving...');

    const errHtml = renderToString(
      <AttendanceControl
        status="SCHEDULED"
        creditEffect="PENDING"
        session={baseSession}
        rowError="Save failed"
        onUpdateStatus={() => {}}
      />
    );
    expect(errHtml).toContain('Save failed');
    expect(errHtml).not.toContain('Saving...');
  });

  it('executeClassStatusUpdate does not await background refresh after local patch', async () => {
    vi.spyOn(classApi, 'recordAttendance').mockResolvedValue({
      ...baseSession, session_status: 'COMPLETED', attendance_status: 'Attended', deduct_class: true,
    });
    const neverResolves = new Promise<void>(() => {});
    vi.spyOn(appDataState, 'refreshAppDataStore').mockReturnValue(neverResolves);
    const refetchSpy = vi.fn().mockReturnValue(neverResolves);
    const patchSpy = vi.fn();

    const result = await executeClassStatusUpdate({
      sessionId: baseSession.session_id,
      outcome: 'Attended',
      notes: 'Done',
      token: 'tok',
      patchSessionsById: patchSpy,
      applyAttendanceUpdate: () => false,
      refetch: refetchSpy,
    });

    expect(patchSpy).toHaveBeenCalledTimes(1);
    expect(result.warning).toBeUndefined();
  });
});
