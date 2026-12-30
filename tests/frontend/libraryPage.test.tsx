import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { Sidebar } from '../../src/layout/Sidebar';
import { AppRoutes } from '../../src/app/appRoutes';
import { ROUTE_CONFIGS } from '../../src/app/routeAccess';
import { isValidSection, parseSectionFromHash } from '../../src/auth/loginRoute';
import { LibraryToolbar } from '../../src/domains/library/LibraryToolbar';

vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { email: 'shreya@example.com', name: 'Shreya', isAdmin: true },
    token: 'tok_1',
    signInWithToken: vi.fn(),
    signOut: vi.fn(),
  }),
}));

describe('v94 Library Page & Navigation', () => {
  it('places Library directly before Finances in Sidebar navigation', () => {
    const html = renderToStaticMarkup(
      <Sidebar activeSection="library" onNavigate={vi.fn()} />
    );
    const labels = [...html.matchAll(/<span class="[^"]*navLabel[^"]*">([^<]+)<\/span>/g)].map((m) => m[1]);
    expect(labels).toEqual(['Dashboard', 'Calendar', 'Students', 'Class Schedule', 'Library', 'Finances']);
  });

  it('resolves #library hash, renders LibraryPage with heading and glass card, and keeps unknown hash fallback', () => {
    expect(isValidSection('library')).toBe(true);
    expect(isValidSection('#library')).toBe(true);
    expect(parseSectionFromHash('#library')).toBe('library');
    expect(parseSectionFromHash('#unknown-section')).toBe('dashboard');
    expect(ROUTE_CONFIGS.library).toEqual({
      id: 'library',
      title: 'Library',
      subtitle: 'Your curriculum, straight from the Library Master sheet.',
      requiresAdmin: true,
    });

    const html = renderToStaticMarkup(
      <AppRoutes activeSection="library" onNavigate={vi.fn()} />
    );
    expect(html).toContain('<h1');
    expect(html).toContain('>Library</h1>');
    expect(html).not.toContain('Your curriculum, straight from the Library Master sheet.');
    expect(html).toContain('data-glass-card="true"');
  });

  it('shows the one-character search hint only when trimmed query length is 1', () => {
    const baseProps = {
      onSearchChange: vi.fn(),
      showGradeFilter: false,
      gradeColumn: null,
      gradeOptions: [],
      selectedGrade: 'ALL',
      onGradeChange: vi.fn(),
    };
    const emptyHtml = renderToStaticMarkup(<LibraryToolbar {...baseProps} searchInput="" />);
    expect(emptyHtml).not.toContain('Type at least 2 characters to search all tabs.');

    const oneCharHtml = renderToStaticMarkup(<LibraryToolbar {...baseProps} searchInput=" a " />);
    expect(oneCharHtml).toContain('Type at least 2 characters to search all tabs.');
    expect(oneCharHtml).toContain('role="status"');
    expect(oneCharHtml).toContain('aria-live="polite"');

    const twoCharHtml = renderToStaticMarkup(<LibraryToolbar {...baseProps} searchInput="ab" />);
    expect(twoCharHtml).not.toContain('Type at least 2 characters to search all tabs.');
  });

  it('keeps pagination footer in normal flow directly beneath the scroll container with opaque background', () => {
    const css = fs.readFileSync(path.resolve('src/domains/library/libraryPage.module.css'), 'utf8');
    const paginationRule = css.match(/\.pagination\s*\{([^}]*)\}/)?.[1] || '';
    const tableSectionRule = css.match(/\.tableSection\s*\{([^}]*)\}/)?.[1] || '';
    const tableScrollPagedRule = css.match(/\.tableScrollPaged\s*\{([^}]*)\}/)?.[1] || '';

    expect(paginationRule).not.toContain('position: sticky');
    expect(paginationRule).not.toContain('bottom: 0');
    expect(paginationRule).toContain('background: var(--card-bg-solid)');
    expect(tableSectionRule).toContain('gap: 0');
    expect(tableScrollPagedRule).toContain('border-bottom: none');
  });
});
