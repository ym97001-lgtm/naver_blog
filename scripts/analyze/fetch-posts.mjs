// Fetch every post of blog.naver.com/eenoeyh through the mobile blog API and
// the mobile post page, and save block-level content for style analysis.
// Run with: ego-browser nodejs -e "await import('file:///C:/Users/USER/Desktop/blog/scripts/analyze/fetch-posts.mjs')"
// ego-browser scripts do not inherit cwd, so every path below is absolute.
const fs = await import("node:fs/promises");
const BLOG_ID = "eenoeyh";
const OUT_DIR = "C:/Users/USER/Desktop/blog/analysis/";

const task = await taskSpace(`${BLOG_ID} blog analysis`);
const page = task.page("p1");
console.log({ spaceId: task.spaceId });

await page.goto(`https://m.blog.naver.com/${BLOG_ID}?tab=1`);
await page.waitForLoadState();
await page.waitForTimeout(1500);

// 1) post list via same-origin API call from inside the page
const list = [];
for (let p = 1; p <= 100; p++) {
  const res = await page.evaluate(async ({ blogId, pg }) => {
    const r = await fetch(`https://m.blog.naver.com/api/blogs/${blogId}/post-list?categoryNo=0&itemCount=30&page=${pg}&userId=`);
    if (!r.ok) return { ok: false, status: r.status };
    return { ok: true, json: await r.json() };
  }, { blogId: BLOG_ID, pg: p });
  if (!res.ok) { console.log({ apiFail: res.status, page: p }); break; }
  const items = res.json?.result?.items || [];
  if (!items.length) break;
  for (const it of items) {
    list.push({
      logNo: it.logNo,
      title: it.titleWithInspectMessage || it.title,
      date: it.addDate,
      category: it.categoryName,
      imgCount: it.thumbnailCount,
      sympathy: it.sympathyCnt,
      comments: it.commentCnt,
    });
  }
  if (items.length < 30) break;
}
await fs.mkdir(OUT_DIR, { recursive: true });
await fs.writeFile(OUT_DIR + "posts-list.json", JSON.stringify(list, null, 1), "utf8");
console.log({ total: list.length });

// 2) each post: SmartEditor ONE components in document order
const full = [];
for (const p of list) {
  const url = `https://m.blog.naver.com/${BLOG_ID}/${p.logNo}`;
  await page.goto(url);
  await page.waitForLoadState();
  try { await page.waitForSelector(".se-main-container", { state: "attached", timeout: 15000 }); } catch {}
  await page.waitForTimeout(800);
  const data = await page.evaluate(() => {
    const root = document.querySelector(".se-main-container") || document.body;
    const blocks = [];
    for (const comp of root.querySelectorAll(".se-component")) {
      const cls = comp.className;
      if (/se-image|se-imageGroup|se-imageStrip/.test(cls)) {
        blocks.push({ t: "img", n: comp.querySelectorAll("img").length || 1 });
      } else if (/se-placesMap|se-map/.test(cls)) {
        blocks.push({ t: "map", text: comp.innerText.trim().slice(0, 120) });
      } else if (/se-text/.test(cls)) {
        const paras = [...comp.querySelectorAll(".se-text-paragraph")].map((x) => x.innerText.replace(/\u200b/g, "").trim());
        blocks.push({ t: "text", paras });
      } else if (/se-quotation/.test(cls)) {
        blocks.push({ t: "quote", text: comp.innerText.trim() });
      } else if (/se-horizontalLine/.test(cls)) {
        blocks.push({ t: "hr" });
      } else if (/se-sticker/.test(cls)) {
        blocks.push({ t: "sticker" });
      } else if (/se-oglink|se-link/.test(cls)) {
        blocks.push({ t: "link", text: comp.innerText.trim().slice(0, 120) });
      } else if (/se-video/.test(cls)) {
        blocks.push({ t: "video" });
      } else {
        const m = cls.match(/se-component\s+(se-[\w-]+)/);
        blocks.push({ t: "other", cls: m ? m[1] : cls.slice(0, 40), text: comp.innerText.trim().slice(0, 80) });
      }
    }
    const tags = [...document.querySelectorAll("a")].map((a) => a.innerText.trim()).filter((s) => /^#\S+$/.test(s));
    return { blocks, tags: [...new Set(tags)] };
  });
  full.push({ ...p, url, ...data });
  console.log(p.logNo, p.title.slice(0, 30), "blocks:", data.blocks.length, "tags:", data.tags.length);
}
await fs.writeFile(OUT_DIR + "posts-full.json", JSON.stringify(full, null, 1), "utf8");
console.log("saved", full.length, "posts to", OUT_DIR);
