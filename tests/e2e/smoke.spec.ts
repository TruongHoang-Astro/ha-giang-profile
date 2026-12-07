// Smoke test theo template skill qa-testing: tải sạch, axe, link, bấm mọi nút, reduced motion.
import { test, expect, type Page, type ConsoleMessage } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const PATH = '/';
// Nút "Lưu bản PDF" mở hộp in của hệ điều hành → kiểm riêng ở profile.spec.ts (có stub window.print).
const UNSAFE_BUTTON = /xóa|xoá|delete|thanh toán|gửi|submit|đăng xuất|pdf|in\b/i;

type Problems = { errors: string[]; badResponses: string[] };

function watch(page: Page): Problems {
  const problems: Problems = { errors: [], badResponses: [] };
  page.on('pageerror', (err) => problems.errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg: ConsoleMessage) => {
    if (msg.type() === 'error') problems.errors.push(`console: ${msg.text()}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) problems.badResponses.push(`${res.status()} ${res.url()}`);
  });
  return problems;
}

async function settle(page: Page, extraMs = 0) {
  await page.waitForLoadState('load');
  await page.waitForLoadState('networkidle', { timeout: 6_000 }).catch(() => {});
  if (extraMs > 0) await page.waitForTimeout(extraMs);
}

async function visibleTextKeys(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    document.querySelectorAll('h1, h2, h3, p, a, button, li').forEach((el) => {
      const text = el.textContent?.replace(/\s+/g, ' ').trim();
      const r = el.getBoundingClientRect();
      if (!text || r.width === 0 || r.height === 0 || r.top > window.innerHeight || r.bottom < 0) return;
      for (let n: Element | null = el; n; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (Number(cs.opacity) < 0.05 || cs.visibility === 'hidden') return;
      }
      out.push(`${el.tagName.toLowerCase()} "${text.slice(0, 50)}"`);
    });
    return out;
  });
}

test.describe('trang chủ', () => {
  test('tải sạch: không lỗi JS/console/request, không cuộn ngang, có lang + title', async ({ page }) => {
    const problems = watch(page);
    const res = await page.goto(PATH);
    expect(res?.status()).toBeLessThan(400);
    await settle(page);
    expect(await page.locator('html').getAttribute('lang')).toBe('vi');
    expect((await page.title()).trim()).not.toBe('');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, 'cuộn ngang (px)').toBeLessThanOrEqual(1);
    expect(problems.errors, 'lỗi JS / console (gồm vi phạm CSP)').toEqual([]);
    expect(problems.badResponses, 'request trả 4xx/5xx').toEqual([]);
  });

  test('accessibility: axe 0 lỗi serious/critical @modes', async ({ page }) => {
    await page.goto(PATH);
    await settle(page, 3_200); // chờ chữ ký và hiệu ứng vào trang xong
    // Cuộn hết trang để mọi phần tử .reveal hiện ra trước khi quét
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(1_200);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const serious = violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.impact} · ${v.id} · ${v.nodes.length} phần tử · ví dụ: ${v.nodes[0]?.target.join(' ')}`);
    expect(serious).toEqual([]);
  });

  test('link: không có link chết, link mở thẻ mới có noopener, anchor trỏ đúng id', async ({ page }) => {
    await page.goto(PATH);
    await settle(page);
    const issues = await page.evaluate(() => {
      const out: string[] = [];
      document.querySelectorAll('a').forEach((a) => {
        const href = a.getAttribute('href');
        if (href === null || href.trim() === '' || href === '#' || href.trim().toLowerCase().startsWith('javascript:')) out.push(`link chết: ${a.outerHTML.slice(0, 100)}`);
        else if (href.startsWith('#') && !document.getElementById(href.slice(1))) out.push(`anchor không có đích: ${href}`);
        if (a.getAttribute('target') === '_blank' && !/noopener/.test(a.getAttribute('rel') ?? '')) out.push(`thiếu noopener: ${href}`);
        if (href && /^http:\/\//.test(href)) out.push(`link http không mã hoá: ${href}`);
      });
      return out;
    });
    expect(issues).toEqual([]);
  });

  test('bấm mọi nút an toàn không gây lỗi JS', async ({ page }) => {
    const problems = watch(page);
    await page.goto(PATH);
    await settle(page, 2_000);
    const buttons = page.getByRole('button');
    const count = await buttons.count();
    let clicked = 0;
    for (let i = 0; i < count; i++) {
      const btn = buttons.nth(i);
      if (!(await btn.isVisible()) || !(await btn.isEnabled())) continue;
      const name = (await btn.innerText()).trim();
      if (UNSAFE_BUTTON.test(name)) continue;
      await btn.scrollIntoViewIfNeeded();
      await btn.click({ timeout: 4_000 }).catch((e) => problems.errors.push(`không bấm được "${name}": ${String(e).split('\n')[0]}`));
      clicked += 1;
      await page.keyboard.press('Escape');
    }
    expect(clicked).toBeGreaterThan(0);
    expect(problems.errors).toEqual([]);
  });

  test('reduced motion: không có nội dung bị kẹt ẩn so với chế độ thường @modes', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(PATH);
    await settle(page, 3_500);
    const normal = await visibleTextKeys(page);
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await page.goto(PATH);
    await settle(page, 600);
    const reduced = new Set(await visibleTextKeys(page));
    const stuck = [...new Set(normal)].filter((k) => !reduced.has(k));
    expect(stuck).toEqual([]);
  });
});
