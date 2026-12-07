// Chụp ảnh trang ở nhiều khổ màn hình để soát giao diện: node tools/shots.mjs [url] [--motion]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const url = process.argv.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5242/';
const motion = process.argv.includes('--motion');
const out = new URL('../.shots/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });

const sizes = [
  { name: 'desk-1440', width: 1440, height: 900 },
  { name: 'desk-1280', width: 1280, height: 760 },
  { name: 'desk-1480', width: 1480, height: 755 },
  { name: 'desk-1366', width: 1366, height: 640 },
  { name: 'desk-1920', width: 1920, height: 1080 },
  { name: 'tab-820', width: 820, height: 1180, mobile: true },
  { name: 'mob-390', width: 390, height: 844, mobile: true },
  { name: 'mob-360', width: 360, height: 740, mobile: true },
];

const browser = await chromium.launch();
for (const s of sizes) {
  const ctx = await browser.newContext({
    viewport: { width: s.width, height: s.height },
    deviceScaleFactor: 1,
    isMobile: !!s.mobile,
    hasTouch: !!s.mobile,
    reducedMotion: motion ? 'no-preference' : 'reduce',
  });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(motion ? 3500 : 400);
  await page.screenshot({ path: `${out}${s.name}.png` });
  await page.screenshot({ path: `${out}${s.name}-full.png`, fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log(s.name, 'tràn ngang:', overflow, 'px');
  await ctx.close();
}
await browser.close();
