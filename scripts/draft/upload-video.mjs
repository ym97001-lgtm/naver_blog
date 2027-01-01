// Upload one video file and keep its block in videos.json, so that build.py can place it as [영상 n]
// after the draft's own videos. Config: videoFile (in outDir), videoTitle. Saves no post on Naver.
const fs = await import("node:fs/promises");
const { readConfig, openBlankEditor, getDocument, sleep } = await import("file:///C:/Users/user/Desktop/blog/scripts/draft/editor.mjs");
const cfg = await readConfig();
const page = await openBlankEditor({ listTaskSpaces, createTaskSpace, claimTaskSpace, takeOverTaskSpace, useTaskSpace }, cfg);
const buttons = () => page.evaluate(() => [...document.querySelectorAll("button, input")].filter((b) => b.offsetParent && /video|nvu|popup/i.test(b.className + (b.closest("[class*=popup],[class*=nvu]")?.className ?? ""))).map((b) => `${b.tagName}.${b.className} | ${(b.innerText || b.placeholder || "").trim()}`));

await page.click("css:.se-video-toolbar-button");
await page.waitForSelector("css:.nvu_btn_append.nvu_local", { timeout: 10000 }).catch(async () => { throw new Error("VIDEO_POPUP_CHANGED " + JSON.stringify(await buttons())); });
const waiting = page.waitForFileChooser({ timeout: 10000 });
await page.click("css:.nvu_btn_append.nvu_local");
await (await waiting).setFiles([cfg.outDir + cfg.videoFile]);
await page.waitForSelector("css:#nvu_inp_box_title", { timeout: 20000 }).catch(async () => { throw new Error("NO_TITLE_BOX " + JSON.stringify(await buttons())); });
await page.fill("css:#nvu_inp_box_title", cfg.videoTitle);
// the button looks enabled before the upload is over, but a click then does nothing
const ready = `/업로드 완료/.test(document.querySelector(".nvu_btn_select")?.innerText ?? "")`;
for (let i = 0; i < 60 && !(await page.evaluate(ready)); i++) await sleep(1000);
await sleep(1000);
await page.click("css:.nvu_btn_submit");
let video;
for (let i = 0; i < 25 && !video; i++) {
  await sleep(1000);
  video = (await getDocument(page)).document.components.find((c) => c["@ctype"] === "video" && c.vid);
}
if (!video) throw new Error("UPLOAD_INCOMPLETE " + JSON.stringify(await buttons()));
await fs.writeFile(cfg.outDir + "videos.json", JSON.stringify([video], null, 1), "utf8");
console.log("video", video.vid ? "uploaded" : "?", video.playTime, video.originalWidth, video.originalHeight);
