import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToString } from 'react-dom/server';
import { CancelClassModal } from '../../src/domains/classes/CancelClassModal';

describe('CancelClassModal UI & Text Alignment Fix', () => {
  it('renders title, description with wrapping constraints, field label, textarea, and actions in left-aligned container', () => {
    const html = renderToString(
      <CancelClassModal
        isOpen={true}
        isLoading={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    const modalsCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/classes/classModals.module.css'), 'utf8');

    // Modal Title
    expect(html).toContain('Cancel Class Session');
    expect(html).toContain('modalMedium');
    expect(html).toContain('modalLeftTitle');
    expect(modalsCss).toContain('text-align: left');

    // Supporting Description
    expect(html).toContain('Please specify the reason for cancelling this session. The reason will be recorded on the session history.');
    expect(html).toContain('modalLeftBody');
    expect(modalsCss).toContain('overflow-wrap: break-word');
    expect(modalsCss).toContain('white-space: normal');
    expect(modalsCss).toContain('max-width: 100%');
    expect(modalsCss).toContain('width: 100%');
    expect(modalsCss).toContain('min-width: 0');

    // Field Label
    expect(html).toContain('Cancellation Reason');
    expect(html).toContain('*');

    // Textarea
    expect(html).toContain('cancellation-reason-input');
    expect(html).toContain('e.g. Student ill, Family emergency, Scheduling conflict...');
    expect(html).toContain('modalTextarea');
    expect(modalsCss).toContain('min-height: 90px');

    // Footer actions
    expect(html).toContain('Cancel');
    expect(html).toContain('Confirm Cancellation');
    expect(html).toContain('modalActionsEnd');
    expect(modalsCss).toContain('justify-content: flex-end');
  });

  it('does not render when isOpen is false', () => {
    const html = renderToString(
      <CancelClassModal
        isOpen={false}
        isLoading={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    expect(html).toBe('');
  });
});
