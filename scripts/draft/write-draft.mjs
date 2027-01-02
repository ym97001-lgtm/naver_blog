// Save result.json as a separate temp-saved post. The user's own draft stays as it is. Never publishes.
// First run: a new temp-saved post, its number goes to saved.json. Later runs update that same post,
// and stop if the user edited it in the meantime (their version is kept in saved-by-user.json).
const fs = await import("node:fs/promises");
const { readConfig, openBlankEditor, getDocument, listTemp, openTemp, sleep } = await import("file:///C:/Users/user/Desktop/blog/scripts/draft/editor.mjs");
const cfg = await readConfig();
const result = JSON.parse(await fs.readFile(cfg.outDir + "result.json", "utf8"));
const page = await openBlankEditor({ listTaskSpaces, createTaskSpace, claimTaskSpace, takeOverTaskSpace, useTaskSpace }, cfg);

const texts = (c) => JSON.stringify(c, (k, v) => (k === "value" && typeof v === "string" ? v : typeof v === "string" && k !== "src" && k !== "@ctype" ? undefined : v)).match(/"(?:value|src)":"(?:[^"\\]|\\.)*"/g)?.join("\n") ?? "";
const saved = await fs.readFile(cfg.outDir + "saved.json", "utf8").then(JSON.parse, () => null);
const before = await listTemp(page, cfg.blogId);
if (saved) await openTemp(page, cfg.blogId, saved.logNo);
const doc = await getDocument(page); // keeps the post's own ids
if (saved && texts(doc.document.components) !== saved.texts && !cfg.overwriteUserEdits) {
  await fs.writeFile(cfg.outDir + "saved-by-user.json", JSON.stringify(doc, null, 1), "utf8");
  throw new Error("USER_EDITED_THE_POST nothing saved: merge saved-by-user.json into post.md first");
}
doc.document.components = result.components;
await page.evaluate((d) => window.SmartEditor._editors.blogpc001.setDocumentData(d), doc);
await sleep(3000);

const shape = (c) => c.map((x) => x["@ctype"]).join(",");
const live = await getDocument(page);
if (shape(live.document.components) !== shape(result.components)) {
  console.log("want", shape(result.components)); console.log("have", shape(live.document.components));
  throw new Error("EDITOR_CHANGED_THE_BLOCKS nothing saved");
}
// A loading cover can sit over the whole editor for a while and swallow the click
await page.waitForFunction(() => {
  const cover = document.getElementById("nbm-loading-overlay");
  return !cover || getComputedStyle(cover).display === "none" || cover.getBoundingClientRect().height === 0;
}, undefined, { timeout: 25000 });
await page.click("css:button[class*=save_btn]");
await sleep(3500);
const after = await listTemp(page, cfg.blogId);
const mine = after.find((t) => (saved ? t.logNo === saved.logNo : !before.some((o) => o.logNo === t.logNo)));
const was = before.find((t) => t.logNo === mine?.logNo);
if (!mine || mine.title !== result.title || (was && was.modiDate === mine.modiDate)) throw new Error("SAVE_NOT_CONFIRMED check the 임시저장 list");
await fs.writeFile(cfg.outDir + "saved.json", JSON.stringify({ logNo: mine.logNo, title: mine.title, texts: texts(live.document.components) }, null, 1), "utf8");
console.log(saved ? "updated" : "created", mine.logNo, mine.title, "| temp-saved posts", before.length, "->", after.length);

// Pictures of the saved post for the review
await fs.mkdir(cfg.outDir + "check", { recursive: true });
const scroller = `(() => { let e = document.querySelector(".se-components-wrap"); while (e && !(e.scrollHeight > e.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; return e; })()`;
const height = await page.evaluate(`${scroller}?.scrollHeight ?? 0`);
if (!height) throw new Error("SAVED, but no scroll area found for the pictures");
let n = 0;
for (let y = 0; y < height && n < 40; y += 700) {
  await page.evaluate(`${scroller}.scrollTop = ${y}`);
  await sleep(450);
  await page.screenshot({ path: `${cfg.outDir}check/${String(++n).padStart(2, "0")}.png` });
}
console.log("screens", n);
