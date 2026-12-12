// Motion borrowed from editorial sites: a counting loader on the first visit of a session,
// headline words sliding up, blocks revealing as they scroll in, a drifting hero photo,
// and a section counter on the right edge. All of it is skipped under reduced motion.
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** 000 → 100 loader. Resolves when it is safe to show the page. */
export function playLoader() {
  const el = document.getElementById('loader');
  if (!el) return Promise.resolve();
  let seen = true;
  try {
    seen = Boolean(sessionStorage.getItem('seen-loader'));
    sessionStorage.setItem('seen-loader', '1');
  } catch {
    // Storage blocked (private mode, webview): skip the loader rather than block the page.
  }
  if (calm.matches || seen) { el.remove(); return Promise.resolve(); }
  const num = el.querySelector('.loader-num');
  return new Promise((resolve) => {
    const t0 = performance.now(), dur = 1100;
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      num.textContent = String(Math.round(100 * (1 - (1 - k) ** 2))).padStart(3, '0');
      if (k < 1) { requestAnimationFrame(tick); return; }
      el.classList.add('done');
      resolve();
      setTimeout(() => el.remove(), 900);
    };
    requestAnimationFrame(tick);
  });
}

function countUp(root) {
  root.querySelectorAll('.stat-num, .stage-tile b, .ledger-num').forEach((el) => {
    const node = el.firstChild;
    if (!node || node.nodeType !== 3) return;
    const end = Number(node.textContent);
    if (!Number.isFinite(end) || end <= 0) return;
    const decimals = String(end).includes('.') ? 1 : 0;
    const t0 = performance.now(), dur = 900;
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      node.textContent = (end * (1 - (1 - k) ** 3)).toFixed(decimals);
      if (k < 1) requestAnimationFrame(tick);
    };
    node.textContent = '0';
    requestAnimationFrame(tick);
  });
}

export function playEntrance(main) {
  requestAnimationFrame(() => dispatchEvent(new Event('scroll'))); // sync rail and drift
  if (calm.matches) return;
  main.classList.remove('is-entering');
  void main.offsetWidth; // restart the animation
  main.classList.add('is-entering');
  setTimeout(() => main.classList.remove('is-entering'), 1400);
  countUp(main);
}

export function setupMotion(main) {
  // Reveal: anything with .reveal fades up once it enters the viewport. A mutation
  // observer picks up blocks that views draw later (search filtering, re-renders).
  const io = calm.matches || !('IntersectionObserver' in window)
    ? null
    : new IntersectionObserver((entries) => {
        for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      }, { rootMargin: '0px 0px -8% 0px' });
  const watch = () => main.querySelectorAll('.reveal:not(.in)').forEach((el) => (io ? io.observe(el) : el.classList.add('in')));
  new MutationObserver(watch).observe(main, { childList: true, subtree: true });

  // Section counter (desktop) and the hero photo drift, both driven by scroll.
  const rail = document.getElementById('rail');
  let ticking = false;
  const onScroll = () => {
    ticking = false;
    const y = window.scrollY;
    const photo = main.querySelector('.hero-photo');
    if (photo && !calm.matches) photo.style.setProperty('--drift', `${Math.min(y, 900) * 0.18}px`);
    if (!rail) return;
    const secs = [...main.querySelectorAll('[data-sec]')];
    if (!secs.length) { rail.hidden = true; return; }
    rail.hidden = false;
    let cur = 0;
    for (const s of secs) if (s.getBoundingClientRect().top < innerHeight * 0.45) cur = Number(s.dataset.sec);
    const max = document.documentElement.scrollHeight - innerHeight;
    rail.querySelector('.rail-no').textContent = `N°${String(cur).padStart(2, '0')}`;
    rail.style.setProperty('--p', max > 0 ? (y / max).toFixed(3) : '0');
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('hashchange', () => setTimeout(onScroll, 50));
  setTimeout(onScroll, 300);
}
