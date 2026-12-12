// Collects up to 4 photo URLs per campaign for the dashboard's hover preview.
// Run in a tab on the site (any page) via the Chrome extension's javascript tool,
// after setting SITE and IDS. The JSON result replaces the page body so
// get_page_text can copy it into analysis/campaigns/photos-<site>.json.
// Only URLs are stored; the dashboard loads the images from the site's own server.
const SITE = 'gangnam'; // gangnam | reviewplace | reviewnote
const IDS = [];
await (async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const uniq = (a) => [...new Set(a)];
  const html = async (path) => (await fetch(path)).text();

  const byId = {
    // Campaign gallery: thumb-cmp_<id>-<hash>_760x.jpg; 300x300 thumbs as fallback.
    gangnam: async (id) => {
      const h = await html(`/cp/?id=${id}`);
      const big = uniq([...h.matchAll(new RegExp(`//gangnam-review\\.net/data/file/cmp/[\\d/]+/thumb-cmp_${id}-[a-f0-9]+_760x\\.(?:jpe?g|png)`, 'g'))].map((m) => 'https:' + m[0]));
      const small = uniq([...h.matchAll(new RegExp(`//gangnam-review\\.net/data/file/cmp/[\\d/]+/thumb-cmp_${id}-[a-f0-9]+_300x300\\.(?:jpe?g|png)`, 'g'))].map((m) => 'https:' + m[0]));
      return (big.length ? big : small).slice(0, 4);
    },
    // Photos pasted into the campaign description.
    reviewplace: async (id) => {
      const h = await html(`/pr/?id=${id}`);
      return uniq([...h.matchAll(/\/data\/editor\/[\w/]+\.(?:jpe?g|png)/g)].map((m) => 'https://www.reviewplace.co.kr' + m[0])).slice(0, 4);
    },
    // Main image plus any extra images, served from the site's Firebase bucket.
    reviewnote: async (id) => {
      const c = await (await fetch(`/api/campaign?id=${id}`)).json();
      const keys = [c.imageKey, ...(c.images || []).map((i) => (typeof i === 'string' ? i : i && i.imageKey))].filter(Boolean);
      return uniq(keys).slice(0, 4).map((k) => `https://firebasestorage.googleapis.com/v0/b/reviewnote-e92d9.appspot.com/o/${encodeURIComponent(k)}?alt=media`);
    },
  };

  const out = {};
  for (const id of IDS) {
    try { out[id] = await byId[SITE](id); } catch { out[id] = []; }
    await sleep(350);
  }
  document.body.innerHTML = '';
  const a = document.createElement('article');
  a.textContent = JSON.stringify(out);
  document.body.appendChild(a);
})();
'done';
