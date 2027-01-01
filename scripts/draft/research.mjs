// Read public blog posts found by one Naver blog search: facts about a shop, or how top posts are built.
// Config: scripts/draft/research.config.json { "jobs": [{ "query", "out", "open", "must" }], "excludeBlogId" }
//   source: "influencer" reads Naver's influencer tab instead (one post per influencer)
//   must = word the title or text has to contain (shop name); open = posts to read (5-8)
// Output per job: a JSON file with text, structure numbers and outline. Stops at a CAPTCHA.
const fs = await import("node:fs/promises");
const cfg = JSON.parse(await fs.readFile("C:/Users/user/Desktop/blog/scripts/draft/research.config.json", "utf8"));
const SPACE = "eenoeyh post research";
const entry = (await listTaskSpaces()).find((s) => s.name === SPACE);
const task = !entry ? await createTaskSpace(SPACE)
  : entry.ownership === "user" ? await claimTaskSpace(SPACE)
  : entry.ownership === "agentDelegatedToUser" ? await takeOverTaskSpace(SPACE)
  : await useTaskSpace(SPACE);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pages = await task.pages();
while (pages.length < 2) pages.push(await task.newPage());

async function search(page, q) {
  await page.goto(`https://m.search.naver.com/search.naver?ssc=tab.m_blog.all&query=${encodeURIComponent(q)}`, { timeout: 30000 });
  await sleep(1500);
  return page.evaluate(() => {
    if (/자동입력 방지|비정상적인 접근/.test(document.body.innerText)) return "CAPTCHA";
    const by = {};
    for (const a of document.querySelectorAll("a[href*='blog.naver.com/']")) {
      const m = a.href.match(/blog\.naver\.com\/([A-Za-z0-9_-]+)\/(\d{9,})/);
      if (!m) continue;
      const key = m[1] + "/" + m[2], title = (a.innerText || "").replace(/\s+/g, " ").trim();
      by[key] ??= { key, title: "" };
      if (title.length > by[key].title.length) by[key].title = title.slice(0, 160);
    }
    return Object.values(by);
  });
}

// Public like counts for all results in one request, so the posts people reacted to are read first. View counts are not public.
async function byLikes(found) {
  const id = (key) => key.replace("/", "_");
  const q = found.map((f) => `BLOG[${id(f.key)}]`).join("|");
  const r = await fetch("https://blog.like.naver.com/v1/search/contents?suppress_response_codes=true&q=" + encodeURIComponent(q), { headers: { Referer: "https://m.blog.naver.com/" } });
  const contents = r.ok ? (await r.json().catch(() => ({}))).contents ?? [] : [];
  if (!contents.length) { console.log("LIKES_UNAVAILABLE: search order is kept"); return found; }
  const likes = Object.fromEntries(contents.map((c) => [c.contentsId, (c.reactions ?? []).reduce((sum, x) => sum + x.count, 0)]));
  return found.map((f) => ({ ...f, likes: likes[id(f.key)] ?? 0 })).sort((a, b) => b.likes - a.likes);
}

// The influencer tab links to in.naver.com, which forwards to the blog post
async function influencers(page, q, max) {
  await page.goto(`https://m.search.naver.com/search.naver?ssc=tab.m_influencer.chl&where=m_influencer&query=${encodeURIComponent(q)}`, { timeout: 30000 });
  await sleep(1500);
  const urls = await page.evaluate(() => {
    const one = {};
    for (const a of document.querySelectorAll("a[href*='/contents/internal/']")) one[a.href.split("/")[3]] ??= a.href;
    return Object.values(one);
  });
  const found = [];
  for (const u of urls.slice(0, max)) {
    await page.goto(u, { timeout: 30000 });
    await sleep(1800);
    const key = await page.evaluate(() => {
      const hay = [location.href, ...[...document.querySelectorAll("iframe, a[href*='blog.naver.com/']")].map((x) => x.src || x.href)].join(" ");
      const m = hay.match(/blog\.naver\.com\/([A-Za-z0-9_-]+)\/(\d{9,})/) || hay.match(/blogId=([A-Za-z0-9_-]+)&(?:amp;)?logNo=(\d{9,})/);
      return m ? m[1] + "/" + m[2] : null;
    });
    if (key) found.push({ key, title: "", influencer: u.split("/")[3].split("?")[0] });
  }
  return found;
}

// Daily visitors are public on the mobile blog home unless the owner hides them
async function home(page, blogId) {
  await page.goto("https://m.blog.naver.com/" + blogId, { timeout: 30000 });
  await sleep(1200);
  return page.evaluate(() => {
    const t = document.body.innerText;
    return { today: (t.match(/오늘\s*([\d,]+)/) || [])[1] ?? "", total: (t.match(/전체\s*([\d,]{3,})/) || [])[1] ?? "", neighbors: (t.match(/([\d,]+)명의 이웃/) || [])[1] ?? "" };
  });
}

async function read(page, key) {
  await page.goto("https://m.blog.naver.com/" + key, { timeout: 30000 });
  try { await page.waitForSelector("css:.se-main-container", { state: "attached", timeout: 8000 }); } catch { return null; }
  await sleep(900);
  return page.evaluate(() => {
    const main = document.querySelector(".se-main-container");
    const comps = [...main.querySelectorAll(":scope > .se-component, :scope .se-component")];
    const type = (c) => (c.className.match(/se-component se-(\w+)/) || [])[1];
    const outline = comps.map((c) => {
      const t = type(c);
      if (/text|quotation|documentTitle/.test(t)) return { t, x: c.innerText.replace(/\n{2,}/g, "\n").trim().slice(0, 700) };
      if (/image|video/i.test(t)) return { t, n: c.querySelectorAll(".se-module-image").length || 1, gif: c.querySelectorAll("video._gifmp4").length, cap: c.querySelector(".se-caption")?.innerText.trim() };
      return { t };
    }).filter((o) => o.t && (o.x !== ""));
    const all = document.body.innerText, text = main.innerText;
    const num = (re) => (all.match(re) || [])[1] || "";
    return {
      title: document.querySelector(".se-title-text")?.innerText.trim(), date: document.querySelector(".blog_date")?.innerText.trim(),
      influencer: /인플루언서/.test(all), neighbors: num(/([\d,.]+만?)\s*명의?\s*이웃/) || num(/이웃\s*([\d,.]+만?)/), sympathy: num(/공감\s*([\d,]+)/), comments: num(/댓글\s*([\d,]+)/),
      sponsored: /협찬|제공받|서포터즈|체험단|원고료|소정의/.test(text), chars: text.replace(/\s/g, "").length,
      tags: [...document.querySelectorAll(".post_tag a, [class*=tag] a")].map((a) => a.innerText.trim()).filter((t) => t.startsWith("#")).slice(0, 30),
      outline,
    };
  });
}

await Promise.all(pages.slice(0, 2).map(async (page, lane) => {
  for (const job of cfg.jobs.filter((_, i) => i % 2 === lane)) {
    let found = await (job.source === "influencer" ? influencers : search)(page, job.query, job.open ?? 5);
    if (found === "CAPTCHA") { console.log("CAPTCHA", job.query); return; }
    found = found.filter((f) => !f.key.startsWith(cfg.excludeBlogId + "/"));
    if (job.source !== "influencer" && found.length) found = await byLikes(found);
    const posts = [];
    for (const [rank, f] of found.entries()) {
      if (posts.length >= (job.open ?? 5)) break;
      const p = await read(page, f.key);
      await sleep(700);
      if (!p || (job.must && !(p.title + JSON.stringify(p.outline)).replace(/\s/g, "").includes(job.must))) continue;
      posts.push({ rank: rank + 1, key: f.key, ...p, likes: f.likes ?? null, influencer: f.influencer ?? null, home: job.visitors ? await home(page, f.key.split("/")[0]) : undefined });
      await fs.writeFile(job.out, JSON.stringify({ query: job.query, found, posts }, null, 1), "utf8"); // keep what is read if the run is cut short
    }
    console.log(job.query, "| found", found.length, "| read", posts.length, "| likes", found.slice(0, 5).map((f) => f.likes ?? "-").join(","));
  }
}));
