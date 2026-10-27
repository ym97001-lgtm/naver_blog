// Naver blog search for one restaurant: collect top results, open up to
// cfg.openLimit posts on the mobile blog, read sympathy/comment counts and body,
// and save blogs-raw.json. Config: research.config.json { blogQuery, outDir, openLimit, excludeBlogId }.
const fs = await import("node:fs/promises");
const cfg = JSON.parse(await fs.readFile("C:/Users/USER/Desktop/blog/scripts/post/research.config.json", "utf8"));
const SPACE_NAME = "eenoeyh post research";
let task;
try { task = await taskSpace(SPACE_NAME); } catch (e) {
  const mine = (await listTaskSpaces()).find((s) => s.name === SPACE_NAME);
  if (!mine) throw e;
  task = await takeOverTaskSpace(mine.id);
}
let page;
try { page = task.page("p1"); await page.url(); } catch { page = task.userPage(); }

const q = cfg.blogQuery || cfg.query;
await page.goto(`https://m.search.naver.com/search.naver?where=m_blog&sm=mtb_jum&query=${encodeURIComponent(q)}`);
await page.waitForLoadState();
await page.waitForTimeout(3000);
for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 1500, { label: "scroll search results" }); await page.waitForTimeout(500); }
const results = await page.evaluate(() => {
  const out = [];
  for (const a of document.querySelectorAll("a[href*='blog.naver.com/']")) {
    const href = a.href;
    const m = href.match(/blog\.naver\.com\/([A-Za-z0-9_-]+)\/(\d{9,})/) || href.match(/blogId=([A-Za-z0-9_-]+)&logNo=(\d{9,})/);
    if (!m) continue;
    const key = m[1] + "/" + m[2];
    if (out.some((o) => o.key === key)) continue;
    const title = (a.innerText || "").replace(/\s+/g, " ").trim();
    out.push({ key, blogId: m[1], logNo: m[2], title: title.slice(0, 120), href });
  }
  return out;
});
// merge titles: keep the longest title per key
const byKey = {};
for (const r of results) { if (!byKey[r.key] || r.title.length > byKey[r.key].title.length) byKey[r.key] = r; }
let list = Object.values(byKey).filter((r) => r.blogId !== cfg.excludeBlogId).slice(0, 10);
console.log("SEARCH RESULTS", JSON.stringify(list.map((r) => r.key + " | " + r.title), null, 1));

const opened = [];
for (const r of list.slice(0, cfg.openLimit || 8)) {
  const url = `https://m.blog.naver.com/${r.blogId}/${r.logNo}`;
  await page.goto(url);
  await page.waitForLoadState();
  try { await page.waitForSelector(".se-main-container, #postViewArea, .post_ct", { state: "attached", timeout: 12000 }); } catch {}
  await page.waitForTimeout(1200);
  const data = await page.evaluate(() => {
    const t = (sel) => { const e = document.querySelector(sel); return e ? e.innerText.trim() : ""; };
    const title = t(".se-title-text") || t(".tit_h3") || document.title;
    const date = t(".blog_date") || t(".se_publishDate") || t(".date");
    const body = (document.querySelector(".se-main-container") || document.querySelector("#postViewArea") || document.body).innerText;
    const foot = document.body.innerText.slice(-1500);
    const symp = (foot.match(/공감\s*([\d,]+)/) || [])[1] || (document.querySelector(".u_likeit_list_count, .btn_like .num") || {}).innerText || "";
    const com = (foot.match(/댓글\s*([\d,]+)/) || [])[1] || "";
    const sponsored = /협찬|제공받|서포터즈|체험단|원고료|소정의/.test(body);
    return { title, date, symp, com, sponsored, bodyLen: body.length, body: body.slice(0, 9000), foot: foot.slice(-400) };
  });
  opened.push({ ...r, url, ...data });
  console.log("OPENED", r.key, "|", data.title.slice(0, 50), "| symp", data.symp, "com", data.com, "| sponsored", data.sponsored, "| len", data.bodyLen);
}
await fs.writeFile(cfg.outDir + "blogs-raw.json", JSON.stringify({ query: q, list, opened }, null, 1), "utf8");
console.log("SAVED", cfg.outDir + "blogs-raw.json");
