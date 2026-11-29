import { expect, test } from '@playwright/test';

test('public pages support direct navigation and refresh with healthy local assets', async ({ page }) => {
  const errors: string[] = [];
  const failedAssets: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.origin === 'http://127.0.0.1:3100' && /\.(?:js|css|png|ico|svg|woff2?)(?:$|\?)/.test(url.pathname) && response.status() >= 400) {
      failedAssets.push(`${response.status()} ${url.pathname}`);
    }
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['/', '/shop', '/product/loader-test-manjha', '/cart', '/about', '/craftsmanship',
    '/contact', '/track-order', '/login', '/register', '/forgot-password', '/admin/login', '/delivery/login']) {
    expect((await page.goto(path))?.status(), path).toBeLessThan(400);
    await expect(page.locator('main')).toBeVisible();
    expect((await page.reload())?.status(), path + ' refresh').toBeLessThan(400);
  }
  expect(errors).toEqual([]);
  expect(failedAssets).toEqual([]);
});

test('protected direct URLs terminate at login and missing URLs remain 404', async ({ request }) => {
  for (const [path, login] of [['/account', '/login'], ['/checkout', '/login'], ['/admin', '/admin/login'],
    ['/admin/delivery', '/admin/login'], ['/delivery', '/delivery/login']]) {
    const response = await request.get(path, { maxRedirects: 5 });
    expect(response.status()).toBe(200);
    expect(new URL(response.url()).pathname).toBe(login);
  }
  expect((await request.get('/this-page-does-not-exist', { maxRedirects: 5 })).status()).toBe(404);
});

test('core public pages fit a mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['/', '/shop', '/product/loader-test-manjha', '/cart', '/contact']) {
    await page.goto(path);
    await expect(page.locator('main')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), path).toBe(false);
  }
});
