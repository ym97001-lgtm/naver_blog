// Fill the Naver SmartEditor ONE write form from draft.md, then press 임시저장.
// Reads scripts/post/upload.config.json: { blogId, folder, title, stickerIntro, stickerOutro }.
// Never presses 발행. Run:
//   ego-browser nodejs -e "await import('file:///C:/Users/USER/Desktop/blog/scripts/post/write-body.mjs')"
const fs = await import("node:fs/promises");
const cfg = JSON.parse(await fs.readFile("C:/Users/USER/Desktop/blog/scripts/post/upload.config.json", "utf8"));
const SPACE_NAME = "eenoeyh post upload";
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

let task;
try { task = await taskSpace(SPACE_NAME); } catch (e) {
  const mine = (await listTaskSpaces()).find((s) => s.name === SPACE_NAME);
  if (!mine) throw e;
  task = await takeOverTaskSpace(mine.id);
}
let page;
try { page = task.page(cfg.pageLabel || "p5"); await page.url(); } catch { page = await task.newPage(); }
log({ spaceId: task.spaceId, page: page.label });

// ---------- helpers ----------
const EMOJI = /(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*)/u;
async function typeLine(line) {
  // insertText drops the text before an emoji when both are in one call, so send segments separately
  for (const seg of line.split(EMOJI).filter(Boolean)) await page.keyboard.insertText(seg);
}
const comps = () => page.evaluate(() => [...document.querySelector("article.se-components-wrap").querySelectorAll(":scope > .se-component")].map((c) => (c.className.match(/se-component (se-[\w-]+)/)?.[1] || "?")));
async function appendText() {
  // "본문 추가" at the canvas bottom adds a fresh text component at the end and focuses it
  const bb = await page.evaluate(() => { const b = document.querySelector(".se-canvas-bottom-button"); b.scrollIntoView({ block: "center" }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 20 }; });
  await page.mouse.click(bb.x, bb.y, { label: "append text component" });
  await page.waitForTimeout(400);
}
async function closeDialogIfAny() { try { await page.acceptDialog(); log("accepted a dialog"); } catch {} }

// ---------- open a fresh editor ----------
try { await page.goto(`https://blog.naver.com/${cfg.blogId}/postwrite`); await page.waitForLoadState(); }
catch (e) { if (/dialog/i.test(String(e))) { await closeDialogIfAny(); await page.waitForTimeout(1500); } else throw e; }
await page.waitForTimeout(4000);
await closeDialogIfAny();
log("url", await page.url());
if (!/postwrite/.test(await page.url())) throw new Error("editor did not open: " + (await page.url()));
// a leftover popup (e.g. 임시저장 글 불러오기) -> cancel it; help panel -> close
await page.evaluate(() => { for (const p of document.querySelectorAll(".se-popup")) { const b = [...p.querySelectorAll("button")].find((b) => /취소|팝업 닫기|닫기/.test(b.innerText)); b && b.click(); } });
try { await page.click("text=닫기", { label: "close help panel" }); } catch {}
await page.waitForTimeout(500);

// ---------- title ----------
await page.click("loc=css:.se-title-text", { label: "focus title" });
await page.waitForTimeout(300);
await typeLine(cfg.title);
log("title typed");

// ---------- body ----------
await page.click("loc=css:article.se-components-wrap .se-component.se-text .se-placeholder", { label: "focus body" });
await page.waitForTimeout(300);

const draft = await fs.readFile(cfg.folder + "draft.md", "utf8");
const bodyIdx = draft.indexOf("# 본문");
const body = bodyIdx >= 0 ? draft.slice(bodyIdx + "# 본문".length) : draft;
const lines = body.replace(/\r/g, "").split("\n");
// drop leading blank lines
while (lines.length && !lines[0].trim()) lines.shift();
while (lines.length && !lines[lines.length - 1].trim()) lines.pop();

let i = 0, photos = 0, stickers = 0;
while (i < lines.length) {
  const line = lines[i];
  const m = line.match(/^\[(사진|지도|인용구|\/인용구|구분선|스티커)(?::\s*(.*))?\s*(\d\d)?\]$/);
  if (!m) {
    await typeLine(line);
    if (i < lines.length - 1) await page.keyboard.press("Enter");
    i++; continue;
  }
  const kind = m[1];
  if (kind === "사진") {
    const n = m[3];
    const file = `${cfg.folder}${n}.jpg`;
    const before = (await comps()).filter((c) => c === "se-image").length;
    const chooser = page.waitForFileChooser({ timeout: 15000 });
    await page.click("loc=css:.se-image-toolbar-button", { label: "open photo chooser" });
    const fc = await chooser;
    const res = await fc.setFiles([file]);
    if (res && res.dialog) { await closeDialogIfAny(); }
    try { await page.waitForFunction((b) => document.querySelector("article.se-components-wrap").querySelectorAll(":scope > .se-component.se-image").length > b, before, { timeout: 60000 }); }
    catch { log("WARN image did not appear:", n); }
    await page.waitForTimeout(1200);
    photos++; log(`photo ${n} inserted (${photos})`);
    await appendText();
    i++; continue;
  }
  if (kind === "지도") {
    const query = cfg.placeQuery || m[2];
    await page.click("loc=css:.se-map-toolbar-button", { label: "open place popup" });
    await page.waitForTimeout(1500);
    await page.fill('input[placeholder="장소명을 입력하세요."]', query);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(2500);
    const want = cfg.placeMatch || m[2];
    const r1 = await page.evaluate((w) => { const p = document.querySelector(".se-popup-placesMap"); const li = [...p.querySelectorAll("li.se-place-map-search-result-item")].find((l) => l.innerText.includes(w)); if (!li) return null; const r = li.getBoundingClientRect(); return { x: r.left + 60, y: r.top + r.height / 2, txt: li.innerText.replace(/\n/g, " | ") }; }, want);
    if (!r1) { log("WARN place not found:", want); await page.evaluate(() => { const p = document.querySelector(".se-popup-placesMap"); const b = [...p.querySelectorAll("button")].find((b) => /팝업 닫기/.test(b.innerText)); b && b.click(); }); }
    else {
      await page.mouse.click(r1.x, r1.y, { label: "select place result" });
      await page.waitForTimeout(1200);
      const added = await page.evaluate(() => { const p = document.querySelector(".se-popup-placesMap"); const b = [...p.querySelectorAll("button")].find((b) => b.innerText.trim() === "추가"); if (!b) return false; b.click(); return true; });
      await page.waitForTimeout(800);
      const ok = await page.evaluate(() => { const p = document.querySelector(".se-popup-placesMap"); const b = [...p.querySelectorAll("button")].find((b) => b.innerText.trim() === "확인"); if (!b) return false; b.click(); return true; });
      await page.waitForTimeout(2000);
      log("place:", r1.txt, "| 추가", added, "| 확인", ok, "| popup still open:", await page.evaluate(() => !!document.querySelector(".se-popup-placesMap")));
    }
    await appendText();
    i++; continue;
  }
  if (kind === "인용구") {
    await page.click("loc=css:.se-insert-quotation-default-toolbar-button", { label: "insert quote" });
    await page.waitForTimeout(800);
    i++;
    const qlines = [];
    while (i < lines.length && lines[i].trim() !== "[/인용구]") { qlines.push(lines[i]); i++; }
    i++; // skip [/인용구]
    while (qlines.length && !qlines[0].trim()) qlines.shift();
    while (qlines.length && !qlines[qlines.length - 1].trim()) qlines.pop();
    for (let k = 0; k < qlines.length; k++) { await typeLine(qlines[k]); if (k < qlines.length - 1) await page.keyboard.press("Enter"); }
    log("quote inserted", qlines.length, "lines");
    await appendText();
    continue;
  }
  if (kind === "구분선") {
    await page.click("loc=css:.se-insert-horizontal-line-default-toolbar-button", { label: "insert divider" });
    await page.waitForTimeout(800);
    // the editor creates and focuses a new text component after the divider
    log("divider inserted");
    i++; continue;
  }
  if (kind === "스티커") {
    const pick = stickers === 0 ? cfg.stickerIntro : cfg.stickerOutro;
    await page.click("loc=css:.se-sticker-toolbar-button", { label: "open sticker panel" });
    await page.waitForTimeout(1800);
    const target = await page.evaluate((pt) => { const el = document.elementFromPoint(pt.x, pt.y); const ok = el && el.closest(".se-sidebar-container-sticker"); return ok ? { tag: el.tagName, cls: el.className.toString().slice(0, 40) } : null; }, pick);
    if (!target) { log("WARN sticker panel not at expected point; skipping sticker"); try { await page.keyboard.press("Escape"); } catch {} }
    else {
      const before = (await comps()).filter((c) => c === "se-sticker").length;
      await page.mouse.click(pick.x, pick.y, { label: "pick sticker" });
      await page.waitForTimeout(1500);
      const after = (await comps()).filter((c) => c === "se-sticker").length;
      log("sticker", stickers + 1, "inserted:", after > before, target);
      // close the panel if still open (toggle)
      if (await page.evaluate(() => !!document.querySelector(".se-sidebar-container-sticker"))) { try { await page.click("loc=css:.se-sticker-toolbar-button", { label: "close sticker panel" }); } catch {} await page.waitForTimeout(500); }
    }
    stickers++;
    await appendText();
    i++; continue;
  }
}
log("body done. components:", JSON.stringify((await comps()).reduce((a, c) => (a[c] = (a[c] || 0) + 1, a), {})));

// ---------- 임시저장 ----------
const saved = await page.evaluate(() => { const b = [...document.querySelectorAll(".se-header button")].find((b) => /^저장/.test(b.innerText.trim())); if (!b) return false; b.click(); return true; });
await page.waitForTimeout(2500);
log("clicked 저장:", saved, "| toast:", await page.evaluate(() => [...document.querySelectorAll("[class*='toast']")].map((e) => e.innerText.trim()).filter(Boolean).join(" / ")));

// ---------- screenshots for checkpoint ② ----------
await page.evaluate(() => window.scrollTo(0, 0));
const total = await page.evaluate(() => document.querySelector(".se-content") ? document.querySelector(".se-content").scrollHeight : document.body.scrollHeight);
log("content height", total);
for (let k = 0, y = 0; k < 12 && y < total; k++, y += 800) {
  await page.evaluate((yy) => { const c = document.querySelector(".se-content"); if (c) c.scrollTop = yy; else window.scrollTo(0, yy); }, y);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${cfg.folder}editor-check-${String(k + 1).padStart(2, "0")}.png` });
}
log("DONE");
