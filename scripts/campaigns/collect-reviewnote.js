// Run inside a logged-in 리뷰노트 tab on https://www.reviewnote.co.kr/users/my_campaign
// via the Chrome extension's javascript tool. Reads the campaign ids on the page
// (scrolls to load all), then each campaign from the site's own /api/campaign?id=.
// The result replaces the page body so get_page_text can copy it out.
// Status: a card with a "취소" button is still an application; anything else is
// treated as selected. Selected campaigns also show in 프로필 > 진행중 체험단.
await (async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let prev = -1;
  for (let i = 0; i < 20; i++) {
    window.scrollTo(0, document.body.scrollHeight);
    await sleep(800);
    const n = (document.body.innerText.match(/#\d{6,8}/g) || []).length;
    if (n === prev) break;
    prev = n;
  }
  const text = (document.querySelector('main') || document.body).innerText;
  const cards = text.split(/(?=#\d{6,8}\n)/).filter((b) => /^#\d/.test(b));
  const kst = (iso) => (iso ? new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(5, 10).replace('-', '.') : null);
  const nextDay = (iso) => (iso ? kst(new Date(Date.parse(iso) + 86400e3).toISOString()) : null);

  const rows = [];
  for (const card of cards) {
    const id = card.match(/^#(\d+)/)[1];
    const status = /\n취소\n/.test('\n' + card) ? 'ask' : 'sel';
    const c = await (await fetch('/api/campaign?id=' + id)).json();
    // BURST_LIMITED / ACCESS_RESTRICTED come back as {error}; stop instead of saving empty rows.
    if (c.error) throw new Error(`${c.error} at ${id} (${rows.length} rows read)`);
    const region = `${c.city || ''} ${(c.sido && c.sido.name) || ''}`.trim().replace(/구$/, '');
    const announce = nextDay(c.applyEndAt);
    rows.push([
      id, status, `[${region}] ${c.title}`, c.offer,
      `${kst(c.applyStartAt)} ~ ${kst(c.applyEndAt)}`,
      `${announce} ~ ${kst(c.reviewEndAt)}`,
      null,
      [c.address1, c.address2].filter(Boolean).join(' '),
      announce, Number(c.lat) || null, Number(c.lng) || null,
    ]);
    // /api/campaign answers BURST_LIMITED (5 min block) when called faster than ~3 s apart.
    await sleep(3500);
  }
  const out = {
    fields: ['id', 'status', 'title', 'offer', 'apply', 'review', 'result', 'addr', 'announce', 'lat', 'lng'],
    collected: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10),
    rows,
  };
  document.body.innerHTML = '';
  const pre = document.createElement('article');
  pre.textContent = JSON.stringify(out);
  document.body.appendChild(pre);
})();
'done';
