// Read one temp-saved Naver post and keep a full backup. Never saves or publishes.
// Config: scripts/draft/draft.config.json  { "blogId", "logNo" or "title", "outDir" }
//   With neither, or with a title that is not unique, it prints the 임시저장 list and stops.
// Output in outDir: original.json (first read only, never overwritten), current.json, photos/NN.ext
const fs = await import("node:fs/promises");
const { readConfig, openBlankEditor, getDocument, listTemp, openTemp } = await import("file:///C:/Users/user/Desktop/blog/scripts/draft/editor.mjs");
const cfg = await readConfig();
const page = await openBlankEditor({ listTaskSpaces, createTaskSpace, claimTaskSpace, takeOverTaskSpace, useTaskSpace }, cfg);

const list = await listTemp(page, cfg.blogId);
const hits = list.filter((t) => (cfg.logNo ? t.logNo === cfg.logNo : t.title === cfg.title));
if (hits.length !== 1) {
  for (const t of list) console.log(t.logNo, new Date(t.modiDate + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " "), t.title || "(제목 없음)");
  throw new Error(`CHOOSE_A_DRAFT ${hits.length} matches: set logNo`);
}
await openTemp(page, cfg.blogId, hits[0].logNo);
const doc = await getDocument(page);

await fs.mkdir(cfg.outDir + "photos", { recursive: true });
const text = JSON.stringify(doc, null, 1);
await fs.writeFile(cfg.outDir + "original.json", text, { encoding: "utf8", flag: "wx" }).catch((e) => { if (e.code !== "EEXIST") throw e; });
await fs.writeFile(cfg.outDir + "current.json", text, "utf8");

const images = [];
(function walk(o) {
  if (!o || typeof o !== "object") return;
  if (o["@ctype"] === "image" && o.src) images.push(o);
  Object.values(o).forEach(walk);
})(doc);
const index = [];
for (const [i, im] of images.entries()) {
  const ext = (im.src.match(/\.(jpe?g|png|gif|webp)(?:\?|$)/i)?.[1] ?? "jpg").toLowerCase();
  const name = `${String(i + 1).padStart(2, "0")}.${ext}`;
  // The image host allows no cross-origin page fetch, so download from the script with the blog as referer
  const r = await fetch(im.src, { headers: { Referer: "https://blog.naver.com/" } });
  if (r.ok) await fs.writeFile(`${cfg.outDir}photos/${name}`, Buffer.from(await r.arrayBuffer()));
  index.push({ file: name, id: im.id, src: im.src, status: r.status });
}
await fs.writeFile(cfg.outDir + "photos.json", JSON.stringify(index, null, 1), "utf8");
console.log("title", hits[0].title, "| logNo", hits[0].logNo, "| components", doc.document?.components?.length, "| images", images.length, "| failed", index.filter((x) => x.status !== 200).length);
