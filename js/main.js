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

  /* 2b. Tên ở góc trên trái chỉ hiện khi tên lớn ở hero đã trôi khỏi màn hình */
  const heroName = document.getElementById('hero-name');
  if (head && heroName) {
    if ('IntersectionObserver' in window) {
      const nameWatch = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          const gone = !entry.isIntersecting && entry.boundingClientRect.top < 0;
          head.classList.toggle('show-brand', gone);
        });
      }, { rootMargin: `-${head.offsetHeight}px 0px 0px 0px` });
      nameWatch.observe(heroName);
    } else {
      head.classList.add('show-brand');
    }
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
  const reveals = document.querySelectorAll('.reveal');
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
