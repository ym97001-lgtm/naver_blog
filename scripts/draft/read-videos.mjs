// Download the videos of a post that is already published (tested on a public post only)
// to <outDir>videos/NN.mp4. Changes nothing on Naver.
// A temp-saved post cannot be read this way: Naver gives a play key (inkey) only on a published page (checked 2027-01-02).
// Config: draft.config.json { "blogId", "publishedLogNo", "outDir" }
const fs = await import("node:fs/promises");
const { readConfig } = await import("file:///C:/Users/user/Desktop/blog/scripts/draft/editor.mjs");
const cfg = await readConfig();
if (!/^\d+$/.test(String(cfg.publishedLogNo ?? ""))) throw new Error("SET_publishedLogNo");
const SPACE = "eenoeyh video reader";
const entry = (await listTaskSpaces()).find((s) => s.name === SPACE);
const task = entry ? await useTaskSpace(SPACE) : await createTaskSpace(SPACE);
const page = (await task.pages())[0] ?? (await task.newPage());
await page.goto(`https://m.blog.naver.com/${cfg.blogId}/${cfg.publishedLogNo}`, { timeout: 25000 });
const html = (await page.evaluate(() => document.documentElement.outerHTML)).replaceAll("&quot;", '"');
await task.finish({ keep: [] });

const keys = new Map(); // one video is described twice on the page; keep the first key
for (const m of html.matchAll(/"vid"\s*:\s*"(\w+)"\s*,\s*"inkey"\s*:\s*"(\w+)"/g)) if (!keys.has(m[1])) keys.set(m[1], m[2]);
if (!keys.size) throw new Error("NO_VIDEO_IN_POST");
await fs.mkdir(cfg.outDir + "videos", { recursive: true });
let n = 0;
for (const [vid, key] of keys) {
  const info = await fetch(`https://apis.naver.com/rmcnmv/rmcnmv/vod/play/v2.0/${vid}?key=${key}`, { headers: { Referer: "https://m.blog.naver.com/" } }).then((r) => r.json());
  const best = (info.videos?.list ?? []).sort((a, b) => b.size - a.size)[0];
  if (!best) throw new Error(`NO_SOURCE ${vid} ${JSON.stringify(info).slice(0, 200)}`);
  const file = `${String(++n).padStart(2, "0")}.mp4`;
  const r = await fetch(best.source, { headers: { Referer: "https://m.blog.naver.com/" } });
  if (!r.ok) throw new Error(`DOWNLOAD_FAILED ${file} ${r.status}`);
  await fs.writeFile(`${cfg.outDir}videos/${file}`, Buffer.from(await r.arrayBuffer()));
  console.log(file, best.encodingOption?.width, "x", best.encodingOption?.height, best.duration, "s");
}
