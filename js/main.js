// Hà Giang — hồ sơ năng lực. Không phụ thuộc thư viện ngoài.
(() => {
  'use strict';

  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* 1. Chữ ký: chờ font thư pháp có đủ dấu rồi mới "viết", tối đa 2,5 giây */
  let signed = false;
  const sign = () => {
    if (signed) return;
    signed = true;
    root.classList.add('is-signed');
  };
  const signTimer = window.setTimeout(sign, 2500);
  if (document.fonts && typeof document.fonts.load === 'function') {
    document.fonts.load('400 1em "Great Vibes"', 'Hà Giang').then(
      () => { window.clearTimeout(signTimer); sign(); },
      () => { window.clearTimeout(signTimer); sign(); }
    );
  } else {
    window.clearTimeout(signTimer);
    sign();
  }

  /* 2. Thanh đầu trang: có nền khi rời khỏi đỉnh trang */
  const head = document.querySelector('[data-head]');
  if (head) {
    let ticking = false;
    const update = () => {
      head.classList.toggle('is-solid', window.scrollY > 24);
      ticking = false;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }, { passive: true });
    update();
  }

  /* 2b. Tên ở góc trên trái chỉ hiện khi tên lớn ở hero đã trôi khỏi màn hình.
     Đo theo vị trí khi cuộn, không dùng IntersectionObserver: lúc chữ ký chưa "viết" xong nó bị
     clip-path che kín, observer coi là không giao nhau ngay từ đầu nên không báo lại khi cuộn qua. */
  const heroName = document.getElementById('hero-name');
  if (head && heroName) {
    const morph = makeBrandMorph(head.querySelector('.brand'));
    let headH = head.offsetHeight;
    let shown = null;
    let pending = false;
    const checkName = () => {
      pending = false;
      const gone = heroName.getBoundingClientRect().bottom <= headH;
      if (gone === shown) return;
      head.classList.toggle('show-brand', gone);
      if (morph) morph.go(gone ? 1 : 0, shown === null);
      shown = gone;
    };
    const queueName = () => {
      if (!pending) { pending = true; window.requestAnimationFrame(checkName); }
    };
    checkName();
    window.addEventListener('scroll', queueName, { passive: true });
    window.addEventListener('resize', () => { headH = head.offsetHeight; queueName(); }, { passive: true });
  }

  /* Nét chữ "NR GLOBAL" → "Hà Giang": mỗi cặp nét (điểm nguồn → điểm đích, sinh sẵn bởi
     tools/brand_morph.py) nội suy theo tiến độ P. Lần lượt từ trái sang phải, từng nét rời chỗ
     (thành đường viền mực), bay theo một cung nhỏ, đáp xuống thì đổ đầy mực đỏ. P lùi thì chạy ngược. */
  function makeBrandMorph(brand) {
    const data = window.HG_BRAND_MORPH;
    const svg = brand && brand.querySelector('.brand-morph');
    if (!svg || !data || !Array.isArray(data.pairs) || !data.pairs.length || reduceMotion.matches) return null;
    const from = svg.querySelector('.bm-from');
    const to = svg.querySelector('.bm-to');
    const restA = svg.querySelector('.bm-rest-a');
    const restB = svg.querySelector('.bm-rest-b');
    const flow = svg.querySelector('.bm-flow');
    const STAGGER = 0.9;
    const DURATION = 1900;
    const clamp = (x) => Math.min(1, Math.max(0, x));
    const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
    const ring = (pts, reverse) => {
      const n = pts.length / 2;
      let d = '';
      for (let j = 0; j < n; j += 1) {
        const i = reverse ? n - 1 - j : j;
        d += (j ? 'L' : 'M') + pts[2 * i] + ' ' + pts[2 * i + 1];
      }
      return d + 'Z';
    };
    const srcRing = [];
    const dstRing = [];
    const srcGlyph = [];
    const dstGlyph = [];
    const pairs = data.pairs.map((p) => {
      const n = p.a.length / 2;
      let ax = 0;
      let bx = 0;
      for (let i = 0; i < n; i += 1) { ax += p.a[2 * i]; bx += p.b[2 * i]; }
      if (srcRing[p.ai] === undefined) srcRing[p.ai] = ring(p.a, false);
      if (dstRing[p.bi] === undefined) dstRing[p.bi] = ring(p.b, p.r === 1);
      srcGlyph[p.ai] = p.ga;
      dstGlyph[p.bi] = p.gb;
      return { a: p.a, b: p.b, n, s: p.s, ga: p.ga, gb: p.gb, lift: Math.min(240, Math.abs(bx - ax) / n * 0.3) };
    });
    let P = 0;
    let target = 0;
    let raf = 0;
    let last = 0;

    const draw = () => {
      from.style.opacity = P <= 0 ? '1' : '0';
      to.style.opacity = P >= 1 ? '1' : '0';
      if (P <= 0 || P >= 1) {
        restA.setAttribute('d', '');
        restB.setAttribute('d', '');
        flow.setAttribute('d', '');
        return;
      }
      // Cả chữ cùng rời / cùng đổ mực, để lỗ trong chữ (O, B, a…) không còn lại thành chấm mực
      const left = {};
      const landed = {};
      const ks = pairs.map((p) => ease(clamp(P * (1 + STAGGER) - STAGGER * p.s)));
      pairs.forEach((p, j) => {
        if (ks[j] > 0) left[p.ga] = false;
        if (ks[j] < 1) landed[p.gb] = false;
      });
      let line = '';
      pairs.forEach((p, j) => {
        const k = ks[j];
        // Nét còn nằm yên trong chữ chưa rời, hoặc đã đáp vào chữ đã đổ mực: phần tô lo; còn lại vẽ viền
        if (k <= 0 && left[p.ga] !== false) return;
        if (k >= 1 && landed[p.gb] !== false) return;
        const up = p.lift * Math.sin(Math.PI * k);
        for (let i = 0; i < p.n; i += 1) {
          const x = p.a[2 * i] + (p.b[2 * i] - p.a[2 * i]) * k;
          const y = p.a[2 * i + 1] + (p.b[2 * i + 1] - p.a[2 * i + 1]) * k - up;
          line += (i ? 'L' : 'M') + Math.round(x) + ' ' + Math.round(y);
        }
        line += 'Z';
      });
      restA.setAttribute('d', srcRing.filter((d, i) => left[srcGlyph[i]] !== false).join(''));
      restB.setAttribute('d', dstRing.filter((d, i) => landed[dstGlyph[i]] !== false).join(''));
      flow.setAttribute('d', line);
    };
    const tick = (now) => {
      const step = Math.min(64, now - last) / DURATION;
      last = now;
      P = target > P ? Math.min(target, P + step) : Math.max(target, P - step);
      draw();
      raf = P === target ? 0 : window.requestAnimationFrame(tick);
    };

    brand.classList.add('has-morph');
    draw();
    return {
      go(t, instant) {
        target = t;
        if (instant) {
          if (raf) window.cancelAnimationFrame(raf);
          raf = 0;
          P = t;
          draw();
        } else if (!raf) {
          last = window.performance.now();
          raf = window.requestAnimationFrame(tick);
        }
      },
    };
  }

  /* 2c. Đo chiều cao hero để chân ảnh chân dung chạm đúng mép bàn gỗ */
  const heroBox = document.querySelector('.hero');
  if (heroBox && 'ResizeObserver' in window) {
    new ResizeObserver((entries) => {
      const h = Math.round(entries[0].borderBoxSize?.[0]?.blockSize ?? heroBox.offsetHeight);
      heroBox.style.setProperty('--hero-h', `${h}px`);
    }).observe(heroBox);
  }

  /* 3. Mục lục trên điện thoại */
  const menuBtn = document.querySelector('.menu-btn');
  const nav = document.getElementById('site-nav');
  const isMenuOpen = () => menuBtn && menuBtn.getAttribute('aria-expanded') === 'true';
  const setMenu = (open) => {
    if (!menuBtn || !head) return;
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    head.classList.toggle('menu-open', open);
  };
  if (menuBtn && nav) {
    menuBtn.addEventListener('click', () => setMenu(!isMenuOpen()));
    nav.addEventListener('click', (event) => {
      if (event.target instanceof Element && event.target.closest('a')) setMenu(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isMenuOpen()) {
        setMenu(false);
        menuBtn.focus();
      }
    });
    document.addEventListener('click', (event) => {
      if (isMenuOpen() && event.target instanceof Node && !head.contains(event.target)) setMenu(false);
    });
    const wide = window.matchMedia('(min-width: 760px)');
    wide.addEventListener('change', (event) => { if (event.matches) setMenu(false); });
  }

  /* 4. Đánh dấu mục đang đọc trên thanh điều hướng */
  const navLinks = Array.from(document.querySelectorAll('.site-nav a[href^="#"]'));
  const linkFor = new Map();
  navLinks.forEach((link) => {
    const target = document.getElementById(link.getAttribute('href').slice(1));
    if (target) linkFor.set(target, link);
  });
  if ('IntersectionObserver' in window && linkFor.size) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((l) => l.removeAttribute('aria-current'));
        const active = linkFor.get(entry.target);
        if (active) active.setAttribute('aria-current', 'location');
      });
    }, { rootMargin: '-42% 0px -52% 0px' });
    linkFor.forEach((_, section) => spy.observe(section));
  }

  /* 5. Lọc dự án theo lĩnh vực — trạng thái nằm trên URL (?linh-vuc=…) để chia sẻ được */
  const FILTERS = new Set(['tat-ca', 'khach-san', 'spa', 'du-lich']);
  const filterBtns = Array.from(document.querySelectorAll('[data-filter]'));
  const projects = Array.from(document.querySelectorAll('.proj[data-category]'));
  const status = document.getElementById('filter-status');
  const applyFilter = (rawKey, fromUser) => {
    const key = FILTERS.has(rawKey) ? rawKey : 'tat-ca';
    let shown = 0;
    filterBtns.forEach((btn) => btn.setAttribute('aria-pressed', btn.dataset.filter === key ? 'true' : 'false'));
    projects.forEach((card) => {
      const visible = key === 'tat-ca' || card.dataset.category === key;
      card.hidden = !visible;
      if (visible) {
        shown += 1;
        card.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-in'));
      }
    });
    if (fromUser) {
      if (status) status.textContent = `Đang hiện ${shown} dự án`;
      const url = new URL(window.location.href);
      if (key === 'tat-ca') url.searchParams.delete('linh-vuc');
      else url.searchParams.set('linh-vuc', key);
      window.history.replaceState(null, '', url);
    }
  };
  filterBtns.forEach((btn) => btn.addEventListener('click', () => applyFilter(btn.dataset.filter, true)));
  const initial = new URL(window.location.href).searchParams.get('linh-vuc');
  if (initial) applyFilter(initial, false);

  /* 6. Hiện dần khi cuộn tới */
  const reveals = document.querySelectorAll('.reveal, .botan');
  if (!reduceMotion.matches && 'IntersectionObserver' in window) {
    root.classList.add('can-reveal');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    reveals.forEach((el) => io.observe(el));
  }

  /* 6b. Hoa lá chỉ lay theo gió khi đang trong khung nhìn */
  if (!reduceMotion.matches && 'IntersectionObserver' in window) {
    const wind = new IntersectionObserver((entries) => {
      entries.forEach((entry) => entry.target.classList.toggle('is-on', entry.isIntersecting));
    });
    document.querySelectorAll('.botan.sway').forEach((el) => wind.observe(el));
  }

  /* 6c. Một ngày trong phòng nắng: cả trang là một ngày, 06:30 → 18:30.
     Mặt trời đi từ đông sang tây nên vệt nắng qua khung cửa trôi từ phải sang trái,
     nghiêng theo góc nắng, ngắn lại lúc trưa, ngả vàng rồi hồng khi về chiều. */
  const daylight = document.querySelector('.daylight');
  const dial = document.querySelector('.dial');
  if (daylight && dial && !reduceMotion.matches) {
    const dialTime = dial.querySelector('.dial-time');
    const dayHero = document.getElementById('top');
    const clamp01 = (x) => Math.min(1, Math.max(0, x));
    const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
    let heroH = 0;
    let maxY = 1;
    let lastTime = '';
    let queued = false;

    const measureDay = () => {
      heroH = dayHero ? dayHero.offsetHeight : 0;
      maxY = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    };
    const paint = () => {
      queued = false;
      const y = window.scrollY;
      const t = clamp01(y / maxY);
      const noon = Math.sin(t * Math.PI);
      const w = window.innerWidth;
      const h = window.innerHeight;
      const st = daylight.style;
      const o = smooth(heroH * 0.3, heroH * 0.85, y);
      st.setProperty('--dl-o', o.toFixed(3));
      st.setProperty('--lx', ((0.34 - 0.7 * t) * w).toFixed(1) + 'px');
      st.setProperty('--ly', ((-0.16 + 0.34 * noon) * h).toFixed(1) + 'px');
      st.setProperty('--sk', (-32 + 64 * t).toFixed(2) + 'deg');
      st.setProperty('--lsy', (1.42 - 0.5 * noon).toFixed(3));
      st.setProperty('--warm', (smooth(0.5, 0.85, t) * 0.3).toFixed(3));
      st.setProperty('--dusk', (smooth(0.8, 1, t) * 0.26).toFixed(3));
      dial.style.setProperty('--dl-o', o.toFixed(3));
      dial.style.setProperty('--ang', (t * 180).toFixed(2) + 'deg');

      const mins = Math.round((6.5 + 12 * t) * 12) * 5;
      const time = String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
      if (time !== lastTime) { dialTime.textContent = time; lastTime = time; }
    };
    const queue = () => {
      if (!queued) { queued = true; window.requestAnimationFrame(paint); }
    };
    measureDay();
    paint();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', () => { measureDay(); queue(); }, { passive: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measureDay(); queue(); });
    window.addEventListener('load', () => { measureDay(); queue(); });
  }

  /* 7. Tạm dừng lá rung khi hero ra khỏi màn hình (đỡ tốn pin) */
  const hero = document.getElementById('top');
  if (hero && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      hero.classList.toggle('is-offscreen', !entry.isIntersecting);
    }).observe(hero);
  }

  /* 8. Lưu bản PDF */
  const printBtn = document.querySelector('[data-print]');
  if (printBtn) printBtn.addEventListener('click', () => window.print());
})();
