import { test, expect } from '@playwright/test';
test('Pencarian, tautan bagian, progres, ukuran dan PDF', async ({ page }) => {
  await page.goto('./#dokumentasi');
  await page.getByLabel('Cari panduan', { exact: true }).fill('pemisah');
  await expect(page.locator('.document-card mark').first()).toHaveText(/pemisah/i);
  await page.goto('./#dokumentasi/mulai');
  const body = page.locator('.read-body');
  await expect(page.locator('.reading-time time')).toContainText('Diperbarui');
  await expect(page.locator('.read-related a').first()).toBeVisible();
  await page.getByRole('button', { name: 'Simpan panduan' }).click();
  await expect(page.getByRole('button', { name: 'Tersimpan' })).toBeVisible();
  const px = () => body.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const base = await px();
  await page.getByLabel('Perbesar teks').click();
  expect(await px()).toBe(base + 1);
  await page.getByLabel('Salin tautan bagian').last().click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain('#dokumentasi/mulai?bagian=bagian-');
  await page.goto(link);
  await page.reload();
  await expect.poll(() => page.locator('progress').evaluate((el) => el.value)).toBeGreaterThan(0);
  expect(await px()).toBe(base + 1);
  await page.locator('article').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect.poll(() => page.locator('progress').evaluate((el) => el.value)).toBeGreaterThan(99);
  await page.emulateMedia({ media: 'print' });
  await expect(body).toBeVisible();
  await expect(page.locator('.reading-actions')).toBeHidden();
  await expect(page.locator('article')).toHaveCSS('overflow-y', 'visible');
  expect((await page.pdf()).length).toBeGreaterThan(10000);
  await page.emulateMedia({ media: 'screen' });
  await page.setViewportSize({ width: 390, height: 760 });
  await expect(page.locator('.guide-open')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
test('MDXEditor privat, tema gelap, gambar, tabel, daftar, catatan dan kode', async ({ page }) => {
  await page.goto('./tests/reader.html');
  const visual = page.locator('.guide-writing').first();
  await expect(visual).toBeVisible({ timeout: 15000 });
  await visual.click();
  await page.getByRole('button', { name: 'Tips', exact: true }).click();
  await expect(visual).toContainText('Tips');
  await page.getByText('Markdown', { exact: true }).click();
  const raw = page.getByLabel('Sumber Markdown');
  await raw.fill(
    '## Tes\n\n## Tes\n\n- Satu\n- Dua\n\n| Nama | Nilai |\n| --- | --- |\n| A | 42 |\n\n![Logo](media/test.png)\n\n~~~js\nconst n = 42\n~~~',
  );
  await raw.press('Control+End');
  for (const name of ['Catatan', 'Tips', 'Peringatan'])
    await page.getByRole('button', { name, exact: true }).click();
  await page.getByText('Visual', { exact: true }).click();
  await expect(visual.locator('li')).toHaveCount(2);
  await expect(visual.locator('table')).toContainText('42');
  await expect(visual.locator('img').first()).toBeVisible();
  await page.getByLabel('Perbesar gambar Logo').click();
  await expect(page.locator('.image-viewer')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.image-viewer')).toBeHidden();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page.locator('.read-note')).toHaveCount(3);
  await expect(page.locator('.read-body h2').last()).toHaveAttribute('id', 'bagian-2');
  await page.getByLabel('Salin kode').click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('const n = 42');
  await page.getByLabel('Salin tautan bagian').last().click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    '#admin/privat?doc=demo&bagian=bagian-2',
  );
  await page.getByText('Markdown', { exact: true }).click();
  for (const text of ['media/test.png', '42', 'Satu', 'Catatan', 'Tips', 'Peringatan'])
    await expect(raw).toHaveValue(new RegExp(text));
});
test('Tautan privat memuat dokumen berizin dan menuju subjudul tanpa memuat judul di URL', async ({
  page,
}) => {
  const summary = {
    id: 'demo',
    title: 'Panduan simulasi',
    version: 1,
    category: 'Uji',
    updated: Date.UTC(2026, 4, 20),
  };
  await page.route('**/private**', (route) =>
    route.fulfill({
      json: route.request().url().endsWith('/demo')
        ? {
            ...summary,
            body: '## Awal\n\n' + 'Paragraf panjang.\n\n'.repeat(60) + '## Penutup',
            images: {},
          }
        : [summary],
    }),
  );
  await page.goto('./tests/reader.html#admin/privat?doc=demo&bagian=bagian-2');
  await expect(page.locator('time')).toContainText('20 Mei 2026');
  await expect(page.locator('#bagian-2')).toBeInViewport();
  await expect(page.locator('.reading-title')).toHaveText(summary.title);
});
