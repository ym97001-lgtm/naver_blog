// Fetch every post of blog.naver.com/eenoeyh through the mobile blog API and
// the mobile post page, and save block-level content for style analysis:
// text with per-paragraph formatting (align, font size/family, color, bold...),
// quote/line styles, image layout + captions + URLs, sticker packs.
// It also saves a few sample photos per post so editing (crop, filter, text
// overlay) can be checked by eye.
// Run with: ego-browser nodejs -e "await import('file:///C:/Users/USER/Desktop/blog/scripts/analyze/fetch-posts.mjs')"
// ego-browser scripts do not inherit cwd, so every path below is absolute.
const fs = await import("node:fs/promises");
const BLOG_ID = "eenoeyh";
const OUT_DIR = "C:/Users/USER/Desktop/blog/analysis/";
const PHOTO_DIR = OUT_DIR + "photos/"; // git-ignored
const SAMPLE_PHOTOS = 8; // per post, spread evenly from first to last. 0 = skip

const SPACE = `${BLOG_ID} blog analysis`;
const entry = (await listTaskSpaces()).find((s) => s.name === SPACE);
const task = !entry ? await createTaskSpace(SPACE)
  : entry.ownership === "user" ? await claimTaskSpace(SPACE)
  : entry.ownership === "agentDelegatedToUser" ? await takeOverTaskSpace(SPACE)
  : await useTaskSpace(SPACE);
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
function extract() {
  // Runs inside the page. Keeps the old fields (t, paras, n, text) so older
  // scripts still work, and adds formatting fields next to them.
  const layoutOf = (el) => (el.className.match(/se-l-[\w-]+/g) || []);
  const colorOf = (s) => s && s !== "inherit" ? s.replace(/\s/g, "").toLowerCase() : null;

  function paraFormat(p) {
    const align = (p.className.match(/se-text-paragraph-align-(\w+)/) || [])[1] || "left";
    const fs = new Set(), ff = new Set(), color = new Set(), bg = new Set();
    let bold = 0, italic = 0, underline = 0, strike = 0;
    for (const el of p.querySelectorAll("span, b, strong, i, em, u, s")) {
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").replace(/\u200b/g, "");
      for (const c of el.classList) {
        if (/^se-fs-./.test(c)) fs.add(c.replace(/^se-fs-/, ""));
        if (/^se-ff-./.test(c)) ff.add(c.replace(/^se-ff-/, ""));
      }
      const c = colorOf(el.style.color); if (c) color.add(c);
      const b = colorOf(el.style.backgroundColor); if (b) bg.add(b);
      if (!own.trim()) continue;
      const tag = el.tagName;
      const w = el.style.fontWeight;
      if (tag === "B" || tag === "STRONG" || w === "bold" || +w >= 600) bold += own.length;
      if (tag === "I" || tag === "EM") italic += own.length;
      if (tag === "U" || /underline/.test(el.style.textDecoration)) underline += own.length;
      if (tag === "S" || /line-through/.test(el.style.textDecoration)) strike += own.length;
    }
    const f = { align };
    if (fs.size) f.fs = [...fs];
    if (ff.size) f.ff = [...ff];
    if (color.size) f.color = [...color];
    if (bg.size) f.bg = [...bg];
    if (bold) f.bold = bold;
    if (italic) f.italic = italic;
    if (underline) f.underline = underline;
    if (strike) f.strike = strike;
    return f;
  }

  // Text runs that carry a highlight, color or bold, so the report can say WHAT is emphasized.
  function marks(p) {
    const out = [];
    for (const span of p.querySelectorAll("span")) {
      const text = span.textContent.replace(/\u200b/g, "").trim();
      if (!text) continue;
      const bg = colorOf(span.style.backgroundColor), color = colorOf(span.style.color), bold = !!span.querySelector("b, strong");
      if (bg || color || bold) out.push({ text, ...(bg && { bg }), ...(color && { color }), ...(bold && { bold }) });
    }
    return out;
  }

  // A GIF is rendered as <video class="_gifmp4" data-gif-url>, a photo as <img> in a link with data-linkdata.
  function imgInfo(comp) {
    const items = [...comp.querySelectorAll(".se-module-image")].map((m) => {
      const gif = m.querySelector("video._gifmp4, video[data-gif-url]");
      const img = m.querySelector("img");
      let d = {};
      try { d = JSON.parse(m.querySelector("[data-linkdata]")?.getAttribute("data-linkdata") || "{}"); } catch { /* not JSON: fall back to the element */ }
      const url = gif?.getAttribute("data-gif-url") || d.src || img?.getAttribute("data-lazy-src") || img?.getAttribute("src") || "";
      const w = +(d.originalWidth || 0), h = +(d.originalHeight || 0);
      return { url: url.replace(/\?type=.*$/, ""), size: w && h ? [w, h] : null, gif: !!gif || /\.gif/i.test(url) };
    });
    const cls = comp.className;
    const kind = /se-imageStrip/.test(cls) ? "strip"
      : /se-l-slide/.test(cls) ? "slide"
      : /se-l-collage/.test(cls) ? "collage"
      : /se-imageGroup/.test(cls) ? "group" : "single";
    const caption = [...comp.querySelectorAll(".se-caption")].map((c) => c.innerText.trim()).filter(Boolean).join(" / ");
    const info = {
      t: "img", n: items.length || 1, kind, layout: layoutOf(comp),
      gifs: items.filter((i) => i.gif).length, urls: items.map((i) => i.url), sizes: items.map((i) => i.size),
    };
    if (caption) info.caption = caption;
    return info;
  }

  const root = document.querySelector(".se-main-container") || document.body;
  const blocks = [];
  for (const comp of root.querySelectorAll(".se-component")) {
    const cls = comp.className;
    if (/se-image|se-imageGroup|se-imageStrip/.test(cls)) {
      blocks.push(imgInfo(comp));
    } else if (/se-placesMap|se-map/.test(cls)) {
      blocks.push({ t: "map", text: comp.innerText.trim().slice(0, 120) });
    } else if (/se-text/.test(cls)) {
      const ps = [...comp.querySelectorAll(".se-text-paragraph")];
      blocks.push({
        t: "text",
        paras: ps.map((x) => x.innerText.replace(/\u200b/g, "").trim()),
        fmt: ps.map(paraFormat),
        marks: ps.map(marks),
      });
    } else if (/se-quotation/.test(cls)) {
      const ps = [...comp.querySelectorAll(".se-text-paragraph")];
      blocks.push({ t: "quote", text: comp.innerText.trim(), layout: layoutOf(comp), fmt: ps.map(paraFormat) });
    } else if (/se-horizontalLine/.test(cls)) {
      blocks.push({ t: "hr", layout: layoutOf(comp) });
    } else if (/se-sticker/.test(cls)) {
      const src = comp.querySelector("img")?.getAttribute("src") || "";
      // pack = path segment that names the sticker set, e.g. ogq_xxx or line_xxx
      const pack = (src.match(/\/([a-z]+_[\w-]+)\//i) || [])[1] || null;
      blocks.push({ t: "sticker", src, pack });
    } else if (/se-oglink|se-link/.test(cls)) {
      blocks.push({ t: "link", text: comp.innerText.trim().slice(0, 120) });
    } else if (/se-video/.test(cls)) {
      blocks.push({ t: "video", layout: layoutOf(comp) });
    } else {
      const m = cls.match(/se-component\s+(se-[\w-]+)/);
      blocks.push({ t: "other", cls: m ? m[1] : cls.slice(0, 40), text: comp.innerText.trim().slice(0, 80) });
    }
  }
  const tags = [...document.querySelectorAll("a")].map((a) => a.innerText.trim()).filter((s) => /^#\S+$/.test(s));
  const doc = document.querySelector(".se-main-container")?.closest("[class*=se-viewer]") || root;
  return { blocks, tags: [...new Set(tags)], editor: (doc.className.match(/se-[\w-]+/g) || []).slice(0, 6) };
}

async function savePhotos(post) {
  if (!SAMPLE_PHOTOS) return;
  const urls = post.blocks.filter((b) => b.t === "img").flatMap((b) => b.urls || []);
  if (!urls.length) return;
  const n = Math.min(SAMPLE_PHOTOS, urls.length);
  const pick = [...new Set(Array.from({ length: n }, (_, k) => Math.round((k * (urls.length - 1)) / Math.max(n - 1, 1))))];
  const dir = `${PHOTO_DIR}${post.logNo}/`;
  await fs.mkdir(dir, { recursive: true });
  for (const i of pick) {
    // w800 = the mobile viewer size; pstatic serves images only with a Naver referer
    const url = urls[i] + "?type=w800";
    try {
      const r = await fetch(url, { headers: { Referer: "https://m.blog.naver.com/" } });
      if (!r.ok) { console.log("photo fail", r.status, post.logNo, i); continue; }
      const ext = ((r.headers.get("content-type") || "").match(/png|gif/) || ["jpg"])[0];
      await fs.writeFile(`${dir}${String(i + 1).padStart(2, "0")}.${ext}`, Buffer.from(await r.arrayBuffer()));
    } catch (e) {
      console.log("photo error", post.logNo, i, String(e).slice(0, 80));
    }
  }
}

const full = [];
for (const p of list) {
  const url = `https://m.blog.naver.com/${BLOG_ID}/${p.logNo}`;
  await page.goto(url);
  try { await page.waitForSelector(".se-main-container", { state: "attached", timeout: 15000 }); } catch {}
  // lazy images get their real src only after scrolling
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 800) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(800);
  const data = await page.evaluate(extract);
  const post = { ...p, url, ...data };
  full.push(post);
  await savePhotos(post);
  const fmtParas = data.blocks.filter((b) => b.fmt).flatMap((b) => b.fmt).filter((f) => f.align !== "left" || f.fs || f.color || f.bold).length;
  console.log(p.logNo, p.title.slice(0, 30), "blocks:", data.blocks.length, "tags:", data.tags.length, "styled paras:", fmtParas);
}
await fs.writeFile(OUT_DIR + "posts-full.json", JSON.stringify(full, null, 1), "utf8");
console.log("saved", full.length, "posts to", OUT_DIR, SAMPLE_PHOTOS ? `(sample photos in ${PHOTO_DIR})` : "");
