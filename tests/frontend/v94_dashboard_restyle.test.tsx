import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString, renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { DashboardDoodles } from '../../src/domains/dashboard/DashboardDoodles';
import { DashboardWelcomePanel } from '../../src/domains/dashboard/DashboardWelcomePanel';
import { ActiveStudentsCard } from '../../src/domains/dashboard/ActiveStudentsCard';
import { Sidebar } from '../../src/layout/Sidebar';
import { GlowOrbs } from '../../src/components/decor/GlowOrbs';
import { buildCardClipBoxes } from '../../src/components/decor/glassBlobLayout';
import { PageCard } from '../../src/components/layout/PageCard';

vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { email: 'shreya@example.com', name: 'Shreya', isAdmin: true },
    token: 'tok_1',
    signInWithToken: vi.fn(),
    signOut: vi.fn(),
  }),
}));

describe('v94 Dashboard Restyle', () => {
  it('renders 4 doodles using login helpers, CSS variables, aria-hidden, and edge-safe slots', () => {
    const html = renderToString(<DashboardDoodles random={() => 0.37} />);
    expect(html).toContain('aria-hidden="true"');
    const slots = html.match(/data-dashboard-slot="slot\d+"/g) || [];
    expect(slots).toHaveLength(4);
    expect(html).toContain('--base-rot:');
    expect(html).toContain('--doodle-scale:');
    expect(html).toContain('--doodle-size-step:');

    const doodlesCss = fs.readFileSync(
      path.join(process.cwd(), 'src/domains/dashboard/dashboardDoodles.module.css'),
      'utf8'
    );
    expect(doodlesCss).toContain('inset: 0;');
    expect(doodlesCss).toContain('overflow: visible;');
    expect(doodlesCss).toContain('bottom:');
    expect(doodlesCss).not.toMatch(/^\s*top:/m);
    expect(doodlesCss).toContain('width: 110px;');
    expect(doodlesCss).toContain('max-width: 1199px');
    expect(doodlesCss).toContain('max-width: 1024px');
    expect(doodlesCss).toContain('max-width: 899px');
    expect(doodlesCss).toContain('max-width: 639px');
    expect(doodlesCss).not.toContain('-1.5rem');
    expect(doodlesCss).not.toContain('tiltNeg');
    expect(doodlesCss).not.toContain('tiltPos');
    expect(doodlesCss).toContain('prefers-reduced-motion: reduce');
  });

  it('renders tagline in DashboardWelcomePanel and no inline styles in ActiveStudentsCard', () => {
    const welcomeHtml = renderToString(<DashboardWelcomePanel />);
    expect(welcomeHtml).toContain('Teach More. Worry Less.');
    expect(welcomeHtml).toContain('Welcome back,');

    const activeHtml = renderToStaticMarkup(
      <ActiveStudentsCard
        overview={{ activeStudentsCount: 3, classesUpcoming7Days: 0, outstandingFeesTotal: 0, currency: 'INR' }}
        students={[
          { student_id: 's1', student_name: 'A', status: 'ACTIVE' },
          { student_id: 's2', student_name: 'B', status: 'HOLD' },
        ]}
      />
    );
    expect(activeHtml).toContain('1 on hold');
    expect(activeHtml).not.toContain('style="');
  });

  it('uses shared --card-* frosted glass tokens and fallbacks in tokens.css across all 5 dashboard cards', () => {
    const root = process.cwd();
    const tokens = fs.readFileSync(path.join(root, 'src/styles/tokens.css'), 'utf8');
    expect(tokens).toContain('--brand-navy: #1e3a8a;');
    expect(tokens).toContain('--brand-blue: #2563eb;');
    expect(tokens).toContain('--brand-gold: #f5ad16;');
    expect(tokens).toContain('--card-bg-solid: #ffffff;');
    expect(tokens).toContain('--card-bg: rgba(255, 255, 255, 0.55);');
    expect(tokens).toContain('--card-bg-inner: rgba(37, 99, 235, 0.05);');
    expect(tokens).toContain('--card-blur: blur(18px) saturate(170%);');
    expect(tokens).toContain('--card-radius: 20px;');
    expect(tokens).toContain('--card-border: 1px solid rgba(255, 255, 255, 0.80);');
    expect(tokens).toContain('--card-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.90), 0 12px 32px rgba(30, 58, 138, 0.14), 0 2px 6px rgba(30, 58, 138, 0.06);');
    expect(tokens).toContain('prefers-reduced-transparency: reduce');
    expect(tokens).toContain('@supports not');
    expect(tokens).not.toContain('#0d9488');
    expect(tokens).not.toContain('139, 92, 246');

    const cardCssFiles = [
      'src/domains/dashboard/dashboardWelcomePanel.module.css',
      'src/domains/dashboard/activeStudentsCard.module.css',
      'src/domains/dashboard/todayClassesSection.module.css',
      'src/domains/dashboard/thingsThatNeedAttention.module.css',
      'src/domains/dashboard/dashboardMiniCalendar.module.css',
    ];
    for (const rel of cardCssFiles) {
      const css = fs.readFileSync(path.join(root, rel), 'utf8');
      expect(css).toContain('var(--card-bg)');
      expect(css).toContain('backdrop-filter: var(--card-blur)');
      expect(css).toContain('var(--card-radius)');
      expect(css).toContain('var(--card-border)');
      expect(css).toContain('var(--card-shadow)');
      expect(css).not.toContain('0 12px 32px rgba(30, 58, 138, 0.12)');
    }
  });

  it('renders GlowOrbs clipped inside card boxes only (no page-wide orb1..orb4) with >=24px blob inset', () => {
    const orbsHtml = renderToString(<GlowOrbs />);
    expect(orbsHtml).toContain('aria-hidden="true"');
    const orbsCss = fs.readFileSync(
      path.join(process.cwd(), 'src/components/decor/glowOrbs.module.css'),
      'utf8'
    );
    expect(orbsCss).toContain('pointer-events: none;');
    expect(orbsCss).toContain('overflow: hidden;');
    expect(orbsCss).toContain('border-radius: var(--card-radius);');
    expect(orbsCss).toContain('filter: blur(24px);');
    expect(orbsCss).toContain('max-width: 639px');
    expect(orbsCss).not.toContain('.orb1');
    expect(orbsCss).not.toContain('.orb4');
    expect(orbsCss).not.toContain('139, 92, 246');
    expect(orbsCss).not.toContain('13, 148, 136');

    const boxes = buildCardClipBoxes([
      { left: 10, top: 10, width: 488, height: 150, tint: 'blue' },
      { left: 510, top: 10, width: 320, height: 103, tint: 'gold' },
      { left: 10, top: 180, width: 120, height: 50 }, // tiny skipped
      { left: 10, top: 250, width: 600, height: 300, isTableOnly: true }, // table skipped
    ], 1280);
    expect(boxes).toHaveLength(2);
    expect(boxes[0].blobs).toHaveLength(1);
    expect(boxes[1].blobs).toHaveLength(1);
    for (const box of boxes) {
      for (const b of box.blobs) {
        expect(b.left).toBeGreaterThanOrEqual(24);
        expect(b.top).toBeGreaterThanOrEqual(24);
        expect(b.left + b.width).toBeLessThanOrEqual(box.width - 24);
        expect(b.top + b.height).toBeLessThanOrEqual(box.height - 24);
      }
    }
    expect(buildCardClipBoxes([{ left: 0, top: 0, width: 340, height: 150 }], 375)).toEqual([]);

    const cardHtml = renderToString(<PageCard as="div" padding="sm">Hello</PageCard>);
    expect(cardHtml).toContain('data-glass-card="true"');
    expect(cardHtml).toContain('>Hello</div>');
  });

  it('uses light login-matched sidebar, gold active accent, and login-style app background without collapse rules', () => {
    const root = process.cwd();
    const tokens = fs.readFileSync(path.join(root, 'src/styles/tokens.css'), 'utf8');
    const layoutCss = fs.readFileSync(path.join(root, 'src/layout/layout.module.css'), 'utf8');
    const footerCss = fs.readFileSync(path.join(root, 'src/layout/sidebarFooter.module.css'), 'utf8');
    const clockCss = fs.readFileSync(path.join(root, 'src/domains/dashboard/dashboardLiveClock.module.css'), 'utf8');

    expect(tokens).toContain('--color-sidebar-text: #1e3a8a;');
    expect(tokens).toContain('--color-sidebar-active: #dbeafe;');
    expect(tokens).toContain('--app-bg-base: #eaf2ff;');
    expect(layoutCss).toContain('linear-gradient(180deg, #f4f8ff 0%, #eaf2ff 60%, #fff6dd 100%)');
    expect(layoutCss).toContain('var(--app-bg-base)');
    expect(layoutCss).not.toContain('139, 92, 246');
    expect(layoutCss).not.toContain('13, 148, 136');
    expect(layoutCss).toContain('inset 3px 0 0 #f5ad16');
    expect(layoutCss).toContain('outline: 2px solid #f5ad16;');
    expect(layoutCss).toContain('min-height: 44px;');
    expect(layoutCss).toContain('width: var(--sidebar-width);');
    expect(layoutCss).toContain('height: 48px;');
    expect(layoutCss).not.toContain('sidebarCollapsed');
    expect(layoutCss).not.toContain('desktopCollapseToggle');
    expect(layoutCss).not.toContain('brandLogoCollapsed');
    expect(layoutCss).not.toContain('68px');
    expect(layoutCss).not.toContain('height: 88px;');
    expect(footerCss).not.toContain('Collapsed');
    expect(footerCss).toContain('background-color: var(--card-bg-solid);');
    expect(clockCss).toContain('color: var(--brand-slate);');
    expect(clockCss).toContain('background: rgba(245, 173, 22, 0.22);');
  });

  it('sidebar has no collapse button and always shows all navigation labels', () => {
    const html = renderToString(
      <Sidebar activeSection="dashboard" onNavigate={vi.fn()} />
    );
    expect(html).not.toContain('Collapse sidebar');
    expect(html).not.toContain('Expand sidebar');
    expect(html).not.toContain('desktopCollapseToggle');
    expect(html).toContain('src="/icons/wordmark-96.png"');
    expect(html).not.toContain('icon-192.png');
    for (const label of ['Dashboard', 'Calendar', 'Students', 'Class Schedule', 'Finances']) {
      expect(html).toContain(`>${label}<`);
    }
  });
});
