// Test chức năng riêng của hồ sơ Hà Giang: lọc dự án, menu điện thoại, điều hướng, font tiếng Việt,
// chữ ký thư pháp, nút in, và các phòng thủ phía client (CSP, không script/style inline).
import { test, expect, type Page } from '@playwright/test';

const isNarrow = (page: Page) => (page.viewportSize()?.width ?? 1280) < 760;
const visibleProjects = (page: Page) => page.locator('.proj:not([hidden])');

test.describe('lọc dự án', () => {
  test('bấm từng lĩnh vực chỉ hiện đúng dự án, trạng thái nằm trên URL', async ({ page }) => {
    await page.goto('/');
    const group = page.getByRole('group', { name: 'Lọc dự án theo lĩnh vực' });
    await expect(visibleProjects(page)).toHaveCount(3);

    const cases: Array<[string, string, string]> = [
      ['Khách sạn', 'khach-san', 'Thành Danh Hotel'],
      ['Spa & Làm đẹp', 'spa', 'PAM Spa Sora'],
      ['Du lịch & Tour', 'du-lich', 'Beyond Hoi An'],
    ];
    for (const [label, key, name] of cases) {
      const btn = group.getByRole('button', { name: label });
      await btn.scrollIntoViewIfNeeded();
      await btn.click();
      await expect(btn).toHaveAttribute('aria-pressed', 'true');
      await expect(visibleProjects(page)).toHaveCount(1);
      await expect(visibleProjects(page).getByRole('heading', { level: 3 })).toHaveText(name);
      await expect(page).toHaveURL(new RegExp(`linh-vuc=${key}`));
      await expect(page.locator('#filter-status')).toHaveText('Đang hiện 1 dự án');
      // Chỉ một nút được bấm tại một thời điểm
      await expect(group.locator('button[aria-pressed="true"]')).toHaveCount(1);
    }

    await group.getByRole('button', { name: /Tất cả/ }).click();
    await expect(visibleProjects(page)).toHaveCount(3);
    await expect(page).not.toHaveURL(/linh-vuc=/);
  });

  test('mở link có ?linh-vuc= giữ đúng bộ lọc; giá trị lạ quay về Tất cả', async ({ page }) => {
    await page.goto('/?linh-vuc=spa');
    await expect(visibleProjects(page)).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Spa & Làm đẹp' })).toHaveAttribute('aria-pressed', 'true');

    // Input xấu trên URL: không được hiện ra trang, không lỗi, hiện đủ 3 dự án
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?linh-vuc=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E');
    await expect(visibleProjects(page)).toHaveCount(3);
    await expect(page.getByRole('button', { name: /Tất cả/ })).toHaveAttribute('aria-pressed', 'true');
    expect(await page.locator('img[src="x"]').count()).toBe(0);
    expect(errors).toEqual([]);
  });

  test('bấm nhanh liên tục không làm lệch trạng thái', async ({ page }) => {
    await page.goto('/');
    const hotel = page.getByRole('button', { name: 'Khách sạn' });
    const all = page.getByRole('button', { name: /Tất cả/ });
    await hotel.scrollIntoViewIfNeeded();
    for (let i = 0; i < 6; i++) {
      await hotel.click();
      await all.click();
    }
    await hotel.dblclick();
    await expect(visibleProjects(page)).toHaveCount(1);
    await expect(page.locator('[data-filter][aria-pressed="true"]')).toHaveCount(1);
  });
});

test.describe('điều hướng', () => {
  test('menu điện thoại: mở, đóng bằng Esc, đóng khi chọn mục', async ({ page }) => {
    test.skip(!isNarrow(page), 'Menu chỉ có trên màn hình hẹp');
    await page.goto('/');
    const btn = page.getByRole('button', { name: 'Mục lục' });
    const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
    await expect(nav).toBeHidden();

    await btn.click();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    await expect(nav).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    await expect(nav).toBeHidden();
    await expect(btn).toBeFocused();

    await btn.click();
    await nav.getByRole('link', { name: 'Năng lực' }).click();
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    await expect(page).toHaveURL(/#nang-luc$/);
    await expect(page.locator('#nang-luc')).toBeInViewport();
  });

  test('thanh điều hướng desktop dẫn tới đúng section và đánh dấu mục đang đọc', async ({ page }) => {
    test.skip(isNarrow(page), 'Desktop');
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
    for (const [label, id] of [['Năng lực', 'nang-luc'], ['Dự án', 'du-an'], ['Quy trình', 'quy-trinh'], ['Kết nối', 'lien-he']]) {
      await nav.getByRole('link', { name: label }).click();
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
      await expect(page.locator(`#${id}`)).toBeInViewport();
    }
    await nav.getByRole('link', { name: 'Dự án' }).click();
    await expect(nav.getByRole('link', { name: 'Dự án' })).toHaveAttribute('aria-current', 'location');
    // Header có nền khi đã cuộn khỏi đỉnh
    await expect(page.locator('.site-head')).toHaveClass(/is-solid/);
  });

  test('bàn phím: Tab đầu tiên là link bỏ qua, Enter đưa tới nội dung chính', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Safari mặc định không Tab tới link (cài đặt hệ thống)');
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Bỏ qua, đến nội dung chính' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#noi-dung$/);
  });
});

test.describe('chữ và hình', () => {
  test('font thư pháp và font thân có đủ dấu tiếng Việt (không ghép glyph dự phòng)', async ({ page }) => {
    await page.goto('/');
    const missing = await page.evaluate(async () => {
      const sample = 'ÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈẺẼẸÊỀẾỂỄỆÌỈĨỊÒỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙỦŨỤƯỪỨỬỮỰỲÝỶỸỴàáảãạăằắẳẵặâầấẩẫậđèẻẽẹêềếểễệìỉĩịòỏõọôồốổỗộơờớởỡợùủũụưừứửữựỳýỷỹỵ';
      const out: string[] = [];
      const ctx = document.createElement('canvas').getContext('2d')!;
      for (const family of ['Great Vibes', 'Crimson Pro']) {
        await document.fonts.load(`64px "${family}"`, sample);
        for (const ch of sample) {
          ctx.font = `64px "${family}", monospace`;
          const a = ctx.measureText(ch).width;
          ctx.font = `64px "${family}", serif`;
          const b = ctx.measureText(ch).width;
          if (Math.abs(a - b) > 0.01) out.push(`${family}: ${ch}`);
        }
      }
      return out;
    });
    expect(missing, 'ký tự rơi về font dự phòng').toEqual([]);
  });

  test('chữ ký "được viết" xong và hiện đầy đủ', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/is-signed/, { timeout: 4_000 });
    const sig = page.getByRole('heading', { level: 1, name: 'Hà Giang' });
    await expect(sig).toBeVisible();
    // Sau khi animation xong, vùng cắt phải rộng hơn chữ (inset âm), không còn che phần nào
    await expect.poll(async () => sig.evaluate((el) => getComputedStyle(el).clipPath), { timeout: 5_000 })
      .toMatch(/inset\(-30% -6% -40% -12%\)|none/);
  });

  test('reduced motion: chữ ký hiện ngay, không bị cắt @modes', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const sig = page.getByRole('heading', { level: 1, name: 'Hà Giang' });
    expect(await sig.evaluate((el) => getComputedStyle(el).clipPath)).toBe('none');
    expect(await page.locator('.sun-leaves').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  });

  test('ảnh chân dung tải được, có alt, không gây giãn bố cục', async ({ page }) => {
    await page.goto('/');
    const img = page.getByRole('img', { name: /Chân dung Hà Giang/ });
    await expect(img).toBeVisible();
    expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    expect(await img.getAttribute('width')).toBe('747');
    expect(await img.getAttribute('height')).toBe('1024');
  });

  test('chữ trong hero không bị chân dung che (desktop)', async ({ page }) => {
    test.skip(isNarrow(page), 'Desktop');
    await page.goto('/');
    const overlap = await page.evaluate(() => {
      const photo = document.querySelector('.hero-portrait')!.getBoundingClientRect();
      // Phần người trong ảnh chiếm ~83% chiều ngang từ trái; phần còn lại là nền đã hoà vào tường
      const subjectRight = photo.left + photo.width * 0.83;
      const story = document.querySelector('.story')!.getBoundingClientRect();
      return subjectRight - story.left;
    });
    expect(overlap, 'px chữ đè lên người trong ảnh').toBeLessThanOrEqual(0);
  });
});

test.describe('hành động và phòng thủ phía client', () => {
  test('nút Lưu bản PDF gọi hộp in', async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __printed: number }).__printed = 0;
      window.print = () => { (window as unknown as { __printed: number }).__printed += 1; };
    });
    await page.goto('/');
    const btn = page.getByRole('button', { name: 'Lưu bản PDF' });
    await btn.scrollIntoViewIfNeeded();
    await btn.click();
    expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);
  });

  test('có CSP, không script/style inline, không handler inline', async ({ page }) => {
    await page.goto('/');
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).not.toContain('unsafe-eval');
    const inline = await page.evaluate(() => ({
      scripts: document.querySelectorAll('script:not([src])').length,
      styleAttrs: document.querySelectorAll('[style]').length,
      styleTags: document.querySelectorAll('style').length,
      handlers: Array.from(document.querySelectorAll('*')).filter((el) => Array.from(el.attributes).some((a) => a.name.startsWith('on'))).length,
    }));
    expect(inline).toEqual({ scripts: 0, styleAttrs: 0, styleTags: 0, handlers: 0 });
  });

  test('script inline bị CSP chặn (kiểm chứng phòng thủ)', async ({ page }) => {
    await page.goto('/');
    const ran = await page.evaluate(async () => {
      (window as unknown as { __pwned?: boolean }).__pwned = false;
      const s = document.createElement('script');
      s.textContent = 'window.__pwned = true';
      document.body.appendChild(s);
      await new Promise((r) => setTimeout(r, 50));
      return (window as unknown as { __pwned?: boolean }).__pwned;
    });
    expect(ran, 'script inline chèn vào DOM phải bị chặn').toBe(false);
  });

  test('file nhạy cảm không bị phục vụ (chỉ chạy với BASE_URL bản deploy)', async ({ request }) => {
    // Server dev local (python http.server) phục vụ cả thư mục, kể cả .git — chỉ dùng trên 127.0.0.1.
    test.skip(!process.env.BASE_URL, 'Đặt BASE_URL=<bản deploy> để kiểm');
    for (const path of ['/.env', '/.git/config', '/package-lock.json.bak']) {
      const r = await request.get(path);
      expect(r.status(), path).toBe(404);
    }
  });
});
