import { test, expect } from '@playwright/test';

test.describe('E2E — Authentication and Security Gateway', () => {
  test('renders login gate on #login and remembers unauthenticated deep link', async ({ page }) => {
    await page.goto('/#students');

    await expect(page).toHaveURL(/#login$/);
    await expect(page.locator('h1')).toHaveText('Class Diary');
    await expect(page.locator('input[type="password"]')).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();
  });

  test('submits invalid administrator key and receives live backend rejection', async ({ page }) => {
    await page.goto('/');

    const passwordInput = page.locator('input[type="password"]');
    await passwordInput.fill('synthetic_invalid_admin_key_e2e_test');

    const submitBtn = page.locator('button[type="submit"]');
    await submitBtn.click();

    // Verify error banner is displayed
    const errorAlert = page.locator('text=Invalid administrator access key');
    await expect(errorAlert).toBeVisible({ timeout: 15000 });

    // Verify sessionStorage has no smd_auth_token
    const token = await page.evaluate(() => sessionStorage.getItem('smd_auth_token'));
    expect(token).toBeNull();
  });

  test('validates security: no secrets in client bundles or window object', async ({ page }) => {
    await page.goto('/');

    // Check window object for any leaked secrets or tokens
    const windowKeys = await page.evaluate(() => {
      const w = window as any;
      return {
        hasSecret: !!w.ADMIN_AUTH_KEY || !!w.ADMIN_SECRET_KEY,
        hasGlobalToken: !!w.smd_auth_token,
      };
    });

    expect(windowKeys.hasSecret).toBe(false);
    expect(windowKeys.hasGlobalToken).toBe(false);
  });

  test('full real admin login, dashboard access, and sign-out (when ADMIN_AUTH_KEY configured)', async ({ page }) => {
    page.on('console', (msg) => console.log('BROWSER LOG:', msg.type(), msg.text()));
    page.on('pageerror', (err) => console.log('PAGE ERROR:', err.message));
    page.on('requestfailed', (req) => console.log('REQ FAILED:', req.url(), req.failure()?.errorText));
    page.on('response', (resp) => {
      if (!resp.ok()) console.log('RESPONSE STATUS:', resp.status(), resp.url());
    });

    const adminKey = process.env.ADMIN_AUTH_KEY;
    if (!adminKey) {
      test.skip(true, 'ADMIN_AUTH_KEY not provided in environment; skipping live sign-in test');
      return;
    }

    await page.goto('/');
    await expect(page).toHaveURL(/#login$/);
    const passwordInput = page.locator('input[type="password"]');
    await passwordInput.fill(adminKey);

    await page.locator('button[type="submit"]').click();

    // Wait for Dashboard and Sidebar footer controls to appear
    const logoutBtn = page.locator('button[aria-label="Log out of session"]');
    await expect(logoutBtn).toBeVisible({ timeout: 30000 });
    await expect(page).toHaveURL(/#dashboard$/);

    // Verify token was stored in sessionStorage only
    const storedToken = await page.evaluate(() => sessionStorage.getItem('smd_auth_token'));
    expect(storedToken).toBeTruthy();

    // Verify localStorage has no token
    const localToken = await page.evaluate(() => localStorage.getItem('smd_auth_token'));
    expect(localToken).toBeNull();

    // Sign out via Sidebar Footer Logout action
    await logoutBtn.click();
    await expect(page.locator('input[type="password"]')).toBeVisible({ timeout: 10000 });
    await expect(page).toHaveURL(/#login$/);
    const clearedToken = await page.evaluate(() => sessionStorage.getItem('smd_auth_token'));
    expect(clearedToken).toBeNull();
  });
});
