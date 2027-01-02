// Upload the blurred copies (faces/blurred/*) and the GIFs made from videos (photos/videoNN.gif) once, all together,
// and keep their image blocks in blurred.json so that build.py can place them. Saves no post on Naver.
// A GIF that needed blurring is taken from faces/blurred/, never from photos/.
// One file dialog per run: a second one opens the real Windows dialog and freezes the browser.
const fs = await import("node:fs/promises");
const { readConfig, openBlankEditor, getDocument, sleep } = await import("file:///C:/Users/user/Desktop/blog/scripts/draft/editor.mjs");
const cfg = await readConfig();
const dir = cfg.outDir + "faces/blurred/";
const blurred = (await fs.readdir(dir).catch(() => [])).filter((f) => /\.(jpe?g|png|gif)$/i.test(f));
const gifs = (await fs.readdir(cfg.outDir + "photos").catch(() => [])).filter((f) => /^video\d+\.gif$/.test(f) && !blurred.includes(f));
const files = [...blurred, ...gifs].sort();
if (!files.length) throw new Error("NOTHING_TO_UPLOAD");
const page = await openBlankEditor({ listTaskSpaces, createTaskSpace, claimTaskSpace, takeOverTaskSpace, useTaskSpace }, cfg);

const waiting = page.waitForFileChooser({ timeout: 10000 });
await page.click("css:.se-image-toolbar-button");
await (await waiting).setFiles(files.map((f) => (gifs.includes(f) ? cfg.outDir + "photos/" : dir) + f));

const images = async () => {
  const out = [];
  const walk = (o) => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === "object") { if (o["@ctype"] === "image") out.push(o); Object.values(o).forEach(walk); } };
  walk((await getDocument(page)).document.components);
  return out;
};
let got = [];
for (let i = 0; i < 30 && got.length < files.length; i++) {
  await sleep(1000);
  // several photos at once: the editor asks how to lay them out, "개별사진" = one by one
  const asked = await page.evaluate(() => { const b = [...document.querySelectorAll(".se-popup button, .se-popup label")].find((x) => /개별\s*사진/.test(x.innerText)); b?.click(); return !!b; });
  if (asked) console.log("layout: one by one");
  got = (await images()).filter((im) => /pstatic\.net/.test(im.src ?? ""));
}
const byName = {};
for (const f of files) {
  const im = got.find((g) => (g.fileName ?? g.src).includes(f.replace(/\.\w+$/, "")) );
  if (im) byName[f] = im;
}
console.log("uploaded", got.length, "of", files.length, got.map((g) => g.fileName ?? g.src.slice(-60)));
if (Object.keys(byName).length !== files.length) throw new Error("UPLOAD_INCOMPLETE");
await fs.writeFile(cfg.outDir + "blurred.json", JSON.stringify(byName, null, 1), "utf8");
