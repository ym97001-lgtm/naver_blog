// Run inside a logged-in 강남맛집 tab (https://xn--939au0g4vj8sq.net/mypage/index.php)
// via the Chrome extension's javascript tool. It starts in the background; poll
// `window.__cm` until `done` is true, then read `JSON.stringify(window.__cm.items)`.
// Throttled (400 ms per detail page) to stay polite to the site.
(() => {
  const state = { done: false, items: [], error: null };
  window.__cm = state;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const SORTS = ['ask', 'sel', 'rev', 'end', 'norv'];

  const grab = () =>
    [...document.querySelectorAll('li.list_item')]
      .map((li) => {
        const a = li.querySelector('a[href*="cp/?id="]');
        const id = a && (a.getAttribute('href').match(/id=(\d+)/) || [])[1];
        return { id, card: li.innerText.replace(/\n+/g, ' | ').slice(0, 300) };
      })
      .filter((x) => x.id);

  async function collectTab(sort) {
    document.querySelector(`button[data-sort="${sort}"]`).click();
    await sleep(1500);
    const seen = {};
    for (let page = 1; page < 60; page++) {
      for (const it of grab()) seen[it.id] = seen[it.id] || it.card;
      let next = [...document.querySelectorAll('a.pg_page')].find(
        (x) => x.textContent.replace(/\D/g, '') === String(page + 1),
      );
      if (!next) next = document.querySelector('a.pg_next');
      if (!next) break;
      const before = grab().map((x) => x.id).join();
      next.click();
      // The next page loads by AJAX and is sometimes slower than 1.5 s; stopping on the
      // first unchanged check dropped half the applications (2026-12-17: 36 of 78).
      let changed = false;
      for (let wait = 0; wait < 5 && !changed; wait++) {
        await sleep(1500);
        changed = grab().map((x) => x.id).join() !== before;
      }
      if (!changed) break;
    }
    return seen;
  }

  async function detail(id) {
    const html = await (await fetch('/cp/?id=' + id)).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script,style').forEach((s) => s.remove());
    const t = (doc.body.textContent || '').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n');
    const g = (re) => (t.match(re) || [])[1] || null;
    const addrs = [...t.matchAll(/\n((?:서울|경기|인천)[^\n]{4,60})/g)].map((m) => m[1].trim());
    return {
      apply: g(/신청기간\n([^\n]+)/),
      review: g(/등록기간\n([^\n]+)/),
      result: g(/결과발표\n([^\n]+)/),
      addr: addrs.find((a) => /[동로길가리]\s?\d/.test(a)) || addrs[0] || null,
    };
  }

  (async () => {
    try {
      const status = {};
      const cards = {};
      for (const sort of SORTS) {
        const seen = await collectTab(sort);
        for (const [id, card] of Object.entries(seen)) {
          // Keep the most advanced status: selected/reviewed beats applied.
          if (!status[id] || status[id] === 'ask' || status[id] === 'norv') status[id] = sort;
          cards[id] = cards[id] || card;
        }
      }
      for (const id of Object.keys(status)) {
        state.items.push({ id, status: status[id], card: cards[id], ...(await detail(id)) });
        await sleep(400);
      }
    } catch (e) {
      state.error = String(e);
    }
    state.done = true;
  })();
  return 'started';
})();
