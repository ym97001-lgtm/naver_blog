// Naver Place lookup for one restaurant: search, open the first matching place,
// and dump home + menu tab text. Reads scripts/post/research.config.json:
//   { "query": "꽃게집 회기", "outDir": "C:/.../inbox/<folder>/" }
// Run: ego-browser nodejs -e "await import('file:///C:/Users/USER/Desktop/blog/scripts/post/research-place.mjs')"
const fs = await import("node:fs/promises");
const cfg = JSON.parse(await fs.readFile("C:/Users/USER/Desktop/blog/scripts/post/research.config.json", "utf8"));
// Resume the research space. After a browser permission prompt the space is
// user-controlled, so take it over by id instead of creating a new one.
const SPACE_NAME = "eenoeyh post research";
let task;
try {
  task = await taskSpace(SPACE_NAME);
} catch (e) {
  const spaces = await listTaskSpaces();
  const mine = spaces.find((s) => s.name === SPACE_NAME);
  if (!mine) throw e;
  task = await takeOverTaskSpace(mine.id);
}
let page;
try { page = task.page("p1"); await page.url(); } catch { page = task.userPage(); }
if (!page) page = await task.newPage();
console.log({ spaceId: task.spaceId, query: cfg.query, page: page.label });

await page.goto(`https://m.place.naver.com/restaurant/list?query=${encodeURIComponent(cfg.query)}`);
await page.waitForLoadState();
await page.waitForTimeout(2500);
const results = await page.evaluate(() => {
  const out = [];
  for (const a of document.querySelectorAll("a[href*='/restaurant/']")) {
    const m = a.getAttribute("href").match(/\/restaurant\/(\d+)/);
    if (!m) continue;
    const li = a.closest("li");
    const text = (li ? li.innerText : a.innerText).replace(/\s+/g, " ").trim().slice(0, 160);
    if (!out.some((o) => o.id === m[1])) out.push({ id: m[1], text });
  }
  return out.slice(0, 8);
});
console.log("RESULTS", JSON.stringify(results, null, 1));
if (!results.length) {
  console.log("NO_RESULTS");
  console.log((await page.evaluate(() => document.body.innerText)).slice(0, 1500));
} else {
  const pick = cfg.placeId ? results.find((r) => r.id === String(cfg.placeId)) || results[0] : results[0];
  const dump = {};
  for (const tab of ["home", "menu"]) {
    await page.goto(`https://m.place.naver.com/restaurant/${pick.id}/${tab}`);
    await page.waitForLoadState();
    await page.waitForTimeout(2500);
    // expand "더보기" buttons for hours/menu when present
    await page.evaluate(() => {
      for (const b of document.querySelectorAll("a, button")) {
        const t = (b.innerText || "").trim();
        if (/^(더보기|펼쳐보기|영업시간 더보기|메뉴 더보기)/.test(t)) { try { b.click(); } catch {} }
      }
    });
    await page.waitForTimeout(1200);
    dump[tab] = await page.evaluate(() => document.body.innerText);
    console.log(`--- ${tab} (${dump[tab].length} chars) ---`);
    console.log(dump[tab].slice(0, 6000));
  }
  await fs.mkdir(cfg.outDir, { recursive: true });
  await fs.writeFile(cfg.outDir + "place-raw.json", JSON.stringify({ query: cfg.query, placeId: pick.id, results, ...dump }, null, 1), "utf8");
  console.log("SAVED", cfg.outDir + "place-raw.json");
}
