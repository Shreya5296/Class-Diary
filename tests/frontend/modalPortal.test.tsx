import { describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { acquireBodyScrollLock } from '../../src/components/overlays/bodyScrollLock';
import { ConfirmDialog } from '../../src/components/overlays/ConfirmDialog';

const ALL_DIALOG_FILES = [
  'src/components/overlays/ConfirmDialog.tsx',
  'src/domains/calendar/AddExternalCalendarModal.tsx',
  'src/domains/calendar/ExternalEventPopup.tsx',
  'src/domains/calendar/ScheduleExtraClassModal.tsx',
  'src/domains/classes/AttendanceNotesModal.tsx',
  'src/domains/classes/CancelClassModal.tsx',
  'src/domains/classes/EditSessionNotesModal.tsx',
  'src/domains/classes/GeneratePackageClassesModal.tsx',
  'src/domains/classes/ScheduleClassModal.tsx',
  'src/domains/dashboard/ProfilePictureModal.tsx',
  'src/domains/finances/AddPaymentModal.tsx',
  'src/domains/packages/StudentRenewalModal.tsx',
  'src/domains/students/AddStudentModal.tsx',
  'src/domains/students/EditStudentModal.tsx',
  'src/domains/students/DeleteStudentModal.tsx',
];

describe('Shared ModalPortal layering & consolidation', () => {
  beforeEach(() => {
    delete (globalThis as any).document;
  });

  it('defines shared modal z-index tokens strictly above sidebar, topbar, dropdowns, tooltips, and toasts', () => {
    const tokens = fs.readFileSync(path.resolve('src/styles/tokens.css'), 'utf8');
    const bdMatch = tokens.match(/--z-modal-backdrop:\s*(\d+)/);
    const dlgMatch = tokens.match(/--z-modal:\s*(\d+)/);
    expect(bdMatch).not.toBeNull();
    expect(dlgMatch).not.toBeNull();
    expect(Number(bdMatch![1])).toBeGreaterThan(9999);
    expect(Number(dlgMatch![1])).toBeGreaterThan(Number(bdMatch![1]));
  });

  it('routes every dialog, modal, confirmation, and popup through ModalPortal', () => {
    for (const rel of ALL_DIALOG_FILES) {
      const src = fs.readFileSync(path.resolve(rel), 'utf8');
      expect(src, `${rel} must use ModalPortal`).toContain('ModalPortal');
      expect(src, `${rel} must not inline role="dialog"`).not.toContain('role="dialog"');
    }

    const portalSrc = fs.readFileSync(path.resolve('src/components/overlays/ModalPortal.tsx'), 'utf8');
    expect(portalSrc).toContain('createPortal(content, document.body)');
    expect(portalSrc).toContain('acquireBodyScrollLock()');
    expect(portalSrc).toContain("e.key !== 'Escape'");
    expect(portalSrc).toContain('role="dialog"');
    expect(portalSrc).toContain('aria-modal="true"');
  });

  it('keeps no hardcoded low z-index on any modal backdrop stylesheet', () => {
    const styleFiles = [
      'src/components/overlays/confirmDialog.module.css',
      'src/domains/calendar/externalCalendar.module.css',
      'src/domains/students/studentsPage.module.css',
      'src/domains/dashboard/profilePictureModal.module.css',
      'src/domains/finances/paymentModalStyles.ts',
    ];
    for (const rel of styleFiles) {
      const src = fs.readFileSync(path.resolve(rel), 'utf8');
      expect(src, `${rel} must use --z-modal-backdrop`).toContain('--z-modal-backdrop');
    }
  });

  it('ref-counts body scroll lock across stacked dialogs', () => {
    (globalThis as any).document = { body: { style: { overflow: 'auto' } } };
    const releaseOuter = acquireBodyScrollLock();
    expect(document.body.style.overflow).toBe('hidden');
    const releaseInner = acquireBodyScrollLock();
    expect(document.body.style.overflow).toBe('hidden');
    releaseInner();
    expect(document.body.style.overflow).toBe('hidden');
    releaseInner(); // idempotent double release
    expect(document.body.style.overflow).toBe('hidden');
    releaseOuter();
    expect(document.body.style.overflow).toBe('auto');
  });

  it('renders ConfirmDialog cleanly in SSR with dialog role and both buttons', () => {
    const html = renderToStaticMarkup(
      <ConfirmDialog
        isOpen
        title="Remove linked calendar?"
        message="This stops syncing Bambinos events."
        confirmLabel="Remove"
        cancelLabel="Cancel"
        isDestructive
        onConfirm={() => {}}
        onCancel={() => {}}
      />
    );
    expect(html).toContain('data-modal-portal="true"');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('Remove linked calendar?');
    expect(html).toContain('Cancel');
    expect(html).toContain('Remove');
  });
});
