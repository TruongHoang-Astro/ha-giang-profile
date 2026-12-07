import { chromium } from '@playwright/test';
const b = await chromium.launch();
for (const [w,h] of [[1480,755],[1366,640],[1920,1080],[1200,800],[390,844],[360,780]]) {
  const p = await b.newPage({viewport:{width:w,height:h}, reducedMotion:'reduce'});
  await p.goto('http://127.0.0.1:5242/');
  await p.waitForTimeout(400);
  const r = await p.evaluate(() => {
    const R = s => { const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return [Math.round(b.left),Math.round(b.right)]; };
    return {vw: document.documentElement.clientWidth, brand:R('.brand'), nav:R('.site-nav'), menu:R('.menu-btn'), img:R('.hero-portrait img'), sig:R('.signature'), story:R('.story'), side:R('.hero-side'), pillars:R('.pillars'), keywords:R('.keywords'), motto:R('.motto')};
  });
  const iw = r.img[1]-r.img[0];
  r.personL = Math.round(r.img[0] + iw*136/747); r.personR = Math.round(r.img[0] + iw*622/747);
  console.log(w, JSON.stringify(r));
}
await b.close();
