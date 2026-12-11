// Run inside a logged-in 리뷰플레이스 tab via the Chrome extension's javascript tool,
// once per list page (the lists are rendered by AJAX, so read the live DOM):
//   /my/cmp_req.php      -> STATUS = 'ask'  (신청한 캠페인)
//   /my/cmp_select.php   -> STATUS = 'sel'  (선정된 캠페인)
//   /my/cmp_register.php -> STATUS = 'rev'  (등록한 리뷰)
// Set STATUS on the first line before running. Returns a JSON array.
const STATUS = 'ask';
await (async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await sleep(1500); // let the AJAX list render

  const cards = {};
  for (const item of document.querySelectorAll('.con_item')) {
    const a = item.querySelector('a[href*="pr/?id="]');
    const id = a && (a.getAttribute('href').match(/id=(\d+)/) || [])[1];
    if (id) cards[id] = item.innerText.replace(/\n+/g, ' | ').trim().slice(0, 300);
  }

  async function detail(id) {
    const html = await (await fetch('/pr/?id=' + id)).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script,style').forEach((s) => s.remove());
    const t = (doc.body.textContent || '').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n');
    const g = (re) => (t.match(re) || [])[1] || null;
    return {
      apply: g(/모집기간 ([^\n]+)/),
      announce: g(/리뷰어발표 ([^\n]+)/),
      review: g(/리뷰 등록기간 ([^\n]+)/),
      offer: g(/제공내역\n([^\n]+)/),
    };
  }

  const items = [];
  for (const [id, card] of Object.entries(cards)) {
    items.push({ id, status: STATUS, card, ...(await detail(id)) });
    await sleep(400);
  }
  window.__rp = items;
})();
JSON.stringify(window.__rp);
