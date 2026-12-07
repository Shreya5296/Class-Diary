import { test, expect } from '@playwright/test';

const MOCK_JWT = `${btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${btoa(JSON.stringify({ email: 'ashreya0502@gmail.com', name: 'Authorized Administrator' }))}.mocksig`;

const VIEWPORTS = [
  { name: '1280x720', width: 1280, height: 720 },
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
  { id: 'Finances', selector: 'aside button:has-text("Finances")', wait: 'h1:has-text("Finances")' },
  { id: 'Settings', selector: 'button[aria-label="Settings & Regional Preferences"]', wait: 'h1:has-text("Profile & Preferences")' },
];

test('every glass blob sits inside a card clip box with >=24px inset across 6 pages x 6 viewports', async ({ page }) => {
  await page.goto('/');
  await page.evaluate((tok) => {
    sessionStorage.setItem('smd_use_mock_data', 'true');
    sessionStorage.setItem('smd_auth_token', tok);
    sessionStorage.setItem('smd_auth_user', JSON.stringify({ email: 'ashreya0502@gmail.com', name: 'Authorized Administrator', isAdmin: true }));
  }, MOCK_JWT);

  const summary: Array<{ page: string; viewport: string; blobs: number; minInset: string }> = [];

  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/');
    await page.locator('button[aria-label="Log out of session"]').waitFor({ state: 'attached', timeout: 10000 });

    for (const p of PAGES) {
      if (vp.width <= 900) {
        const toggle = page.locator('button[aria-label="Toggle navigation menu"]');
        if (await toggle.isVisible()) await toggle.click();
      }
      await page.locator(p.selector).click();
      await page.locator(p.wait).first().waitFor({ state: 'visible', timeout: 10000 });
      await page.waitForTimeout(150);

      const res = await page.evaluate(async () => {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const layer = document.querySelector('[data-testid="glow-orbs"]') as HTMLElement | null;
        if (!layer) return { blobs: 0, minInset: null, errors: ['missing glow-orbs'] };
        const main = document.querySelector('main') as HTMLElement;
        const cardRects = Array.from(main.querySelectorAll<HTMLElement>('[data-glass-card], .glassCard'))
          .filter((el) => !el.closest('[role="dialog"]') && !el.closest('[aria-hidden="true"]') && !el.closest('aside'))
          .map((el) => el.getBoundingClientRect());
        const layerHidden = getComputedStyle(layer).display === 'none';
        const errors: string[] = [];
        const blobs = Array.from(layer.querySelectorAll<HTMLElement>('[data-glass-blob]'));
        if (window.innerWidth < 640 && !layerHidden && blobs.length > 0) {
          errors.push('blobs visible below 640px');
        }
        let minInset = Infinity;
        let visibleBlobs = 0;
        for (const blob of blobs) {
          if (layerHidden || getComputedStyle(blob).display === 'none') continue;
          const br = blob.getBoundingClientRect();
          if (br.width <= 0 || br.height <= 0) continue;
          visibleBlobs++;
          const clip = blob.closest('[data-glass-clip]') as HTMLElement | null;
          if (!clip) { errors.push('blob outside clip box'); continue; }
          const cr = clip.getBoundingClientRect();
          const matchingCard = cardRects.find((c) => Math.abs(c.left - cr.left) <= 2 && Math.abs(c.top - cr.top) <= 2 && Math.abs(c.width - cr.width) <= 2 && Math.abs(c.height - cr.height) <= 2);
          if (!matchingCard) errors.push('clip box outside any glass card rect');
          const inset = Math.min(br.left - cr.left, cr.right - br.right, br.top - cr.top, cr.bottom - br.bottom);
          if (inset < minInset) minInset = inset;
          if (inset < 23.5) errors.push(`inset=${inset.toFixed(1)}`);
        }
        return { blobs: visibleBlobs, minInset: minInset === Infinity ? null : Math.round(minInset), errors };
      });

      expect(res.errors, `${p.id} ${vp.name}`).toEqual([]);
      summary.push({ page: p.id, viewport: vp.name, blobs: res.blobs, minInset: res.minInset === null ? 'N/A' : `${res.minInset}px` });
    }
  }
  console.table(summary);
});
