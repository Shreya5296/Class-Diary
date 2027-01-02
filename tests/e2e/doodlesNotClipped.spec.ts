import { test, expect } from '@playwright/test';

const MOCK_JWT = `${btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${btoa(JSON.stringify({ email: 'ashreya0502@gmail.com', name: 'Authorized Administrator' }))}.mocksig`;

const VIEWPORTS = [
  { name: '1280x720', width: 1280, height: 720 },
  { name: '820x900', width: 820, height: 900 },
  { name: '1366x768', width: 1366, height: 768 },
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '375x812', width: 375, height: 812 },
];

const PAGES = [
  { id: 'Dashboard', selector: 'aside button:has-text("Dashboard")', wait: 'text=Welcome back' },
  { id: 'Calendar', selector: 'aside button:has-text("Calendar")', wait: 'button[role="tab"]:has-text("week")' },
  { id: 'Students', selector: 'aside button:has-text("Students")', wait: 'h1:has-text("Students Directory")' },
  { id: 'Class Schedule', selector: 'aside button:has-text("Class Schedule")', wait: 'h1:has-text("Class Schedule & Attendance")' },
  { id: 'Library', selector: 'aside button:has-text("Library")', wait: 'h1:has-text("Library")' },
  { id: 'Finances', selector: 'aside button:has-text("Finances")', wait: 'h1:has-text("Finances")' },
  { id: 'Settings', selector: 'button[aria-label="Settings & Regional Preferences"]', wait: 'h1:has-text("Profile & Preferences")' },
];

for (const vp of VIEWPORTS) {
  test(`every visible doodle is unclipped (>=28px margin, safe card overlap) at ${vp.name} across 7 pages x 20 seeds`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/');
    await page.evaluate((tok) => {
      sessionStorage.setItem('smd_use_mock_data', 'true');
      sessionStorage.setItem('smd_auth_token', tok);
      sessionStorage.setItem('smd_auth_user', JSON.stringify({ email: 'ashreya0502@gmail.com', name: 'Authorized Administrator', isAdmin: true }));
    }, MOCK_JWT);

    const summaryRows: Array<{ page: string; viewport: string; minMargin: string; visible: number; hidden: number }> = [];

    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/');
    await page.locator('button[aria-label="Log out of session"]').waitFor({ state: 'attached', timeout: 10000 });
    await page.locator('text=Welcome back').waitFor({ state: 'visible', timeout: 10000 });
    expect(await page.locator('[data-testid="page-doodles"]').count()).toBe(1);

    for (const p of PAGES) {
      if (vp.width <= 900) {
        const toggle = page.locator('button[aria-label="Toggle navigation menu"]');
        if (await toggle.isVisible()) await toggle.click();
      }
      await page.locator(p.selector).click();
      await page.locator(p.wait).first().waitFor({ state: 'visible', timeout: 10000 });
      await page.waitForTimeout(100);

      let minMarginSeen = Infinity;
      let lastVisible = 0;
      let lastHidden = 0;

      for (let seed = 1; seed <= 20; seed++) {
        await page.evaluate((s) => {
          let a = s >>> 0;
          (window as unknown as { __v94DoodleRandom: () => number }).__v94DoodleRandom = () => {
            a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
          };
          window.dispatchEvent(new CustomEvent('v94:doodle-seed'));
        }, seed);

        for (const scrollToBottom of [false, true]) {
          const res = await page.evaluate(async ({ toBottom }) => {
            const main = document.querySelector('main') as HTMLElement;
            main.scrollTop = toBottom ? main.scrollHeight : 0;
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            const layer = document.querySelector('[data-testid="page-doodles"]') as HTMLElement | null;
            if (!layer) return { visible: 0, hidden: 0, minMargin: null, errors: [] };
            let clip = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
            let cur: HTMLElement | null = layer.parentElement;
            while (cur && cur !== document.documentElement) {
              const cs = getComputedStyle(cur);
              const r = cur.getBoundingClientRect();
              if (cs.overflowX !== 'visible') clip = { ...clip, left: Math.max(clip.left, r.left), right: Math.min(clip.right, r.right) };
              if (cs.overflowY !== 'visible') clip = { ...clip, top: Math.max(clip.top, r.top), bottom: Math.min(clip.bottom, r.bottom) };
              cur = cur.parentElement;
            }
            const avoidSel = '[data-doodle-avoid], [class*="pageHeader"], [class*="logoRow"], [class*="sidebarHeader"], [class*="sidebarFooter"], nav a, nav button, [class*="navItem"], [class*="toolbar"], [class*="Toolbar"], [class*="controlsBar"], [class*="tabContainer"], [role="tablist"], form, header, h1, h2, h3, h4, h5, h6, p, span, strong, label, li, td, th, input, select, textarea, button, a';
            const cards = Array.from(document.querySelectorAll<HTMLElement>(avoidSel))
              .filter((el) => el !== layer && !el.contains(layer) && !el.closest('[aria-hidden="true"]'))
              .map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
            const slots = Array.from(layer.children) as HTMLElement[];
            const layerHidden = getComputedStyle(layer).display === 'none';
            let visible = 0; let hidden = 0; let minM = Infinity;
            const errors: string[] = [];
            for (const s of slots) {
              const sHidden = layerHidden || s.hidden || getComputedStyle(s).display === 'none' || s.getAttribute('data-doodle-hidden') === 'true';
              if (sHidden) { hidden++; continue; }
              const r = ((s.firstElementChild as HTMLElement | null) ?? s).getBoundingClientRect();
              visible++;
              const m = Math.min(r.left - clip.left, clip.right - r.right, r.top - clip.top, clip.bottom - r.bottom);
              if (m < minM) minM = m;
              if (m < 27.5) errors.push(`margin=${m.toFixed(1)}`);
              const area = r.width * r.height;
              let maxR = 0;
              for (const c of cards) {
                const w = Math.min(r.right, c.right) - Math.max(r.left, c.left);
                const h = Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top);
                if (w > 0 && h > 0) maxR = Math.max(maxR, (w * h) / area);
              }
              if (maxR > 0) errors.push(`overlap=${(maxR * 100).toFixed(1)}%`);
            }
            return { visible, hidden, minMargin: minM === Infinity ? null : Math.round(minM), errors };
          }, { toBottom: scrollToBottom });

          expect(res.errors, `${p.id} ${vp.name} seed=${seed} bottom=${scrollToBottom}`).toEqual([]);
          if (res.minMargin !== null && res.minMargin < minMarginSeen) minMarginSeen = res.minMargin;
          if (seed === 1 && !scrollToBottom) { lastVisible = res.visible; lastHidden = res.hidden; }
        }
      }
      summaryRows.push({ page: p.id, viewport: vp.name, minMargin: minMarginSeen === Infinity ? 'N/A' : `${minMarginSeen}px`, visible: lastVisible, hidden: lastHidden });
    }
    console.table(summaryRows);
  });
}

test('teacher sidebar band shows a doodle in free space at 1280x720 and hides all doodles when no band has room', async ({ page }) => {
  await page.goto('/');
  await page.evaluate((tok) => {
    sessionStorage.setItem('smd_use_mock_data', 'true');
    sessionStorage.setItem('smd_auth_token', tok);
    sessionStorage.setItem('smd_auth_user', JSON.stringify({ email: 'ashreya0502@gmail.com', name: 'Authorized Administrator', isAdmin: true }));
  }, MOCK_JWT);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await page.locator('text=Welcome back').waitFor({ state: 'visible', timeout: 10000 });
  const visibleAt1280 = await page.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return Array.from(document.querySelectorAll('[data-testid="page-doodles"] > div')).filter(
      (el) => el.getAttribute('data-doodle-hidden') === 'false'
    ).length;
  });
  expect(visibleAt1280).toBeGreaterThanOrEqual(1);

  await page.setViewportSize({ width: 1280, height: 480 });
  const visibleAt480 = await page.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return Array.from(document.querySelectorAll('[data-testid="page-doodles"] > div')).filter(
      (el) => el.getAttribute('data-doodle-hidden') === 'false'
    ).length;
  });
  expect(visibleAt480).toBe(0);
});
