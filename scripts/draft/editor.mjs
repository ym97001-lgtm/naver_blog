// Shared helpers for the temp-saved post tools. ego-browser passes its globals in because
// imported modules do not see them: open({ listTaskSpaces, createTaskSpace, ... }).
import fs from "node:fs/promises";

export const CONFIG = "C:/Users/user/Desktop/blog/scripts/draft/draft.config.json";
const SPACE = "eenoeyh draft writer";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const readConfig = async () => JSON.parse(await fs.readFile(CONFIG, "utf8"));

/** Opens an empty write form. An autosave found there is backed up to outDir, then declined. */
export async function openBlankEditor(ego, cfg) {
  const entry = (await ego.listTaskSpaces()).find((s) => s.name === SPACE);
  const task = !entry ? await ego.createTaskSpace(SPACE)
    : entry.ownership === "user" ? await ego.claimTaskSpace(SPACE)
    : entry.ownership === "agentDelegatedToUser" ? await ego.takeOverTaskSpace(SPACE)
    : await ego.useTaskSpace(SPACE);
  const page = (await task.pages())[0] ?? (await task.newPage());
  await page.goto(`https://blog.naver.com/${cfg.blogId}/postwrite`, { timeout: 40000 });
  const url = await page.evaluate(() => location.href);
  if (/nid\.naver\.com/.test(url)) throw new Error("LOGIN_REQUIRED");
  if (!url.includes(`/${cfg.blogId}/postwrite`)) throw new Error("WRONG_ACCOUNT " + url);
  await page.waitForFunction(() => !!window.SmartEditor?._editors?.blogpc001 && !!document.querySelector("button[class*=save_count_btn]"), undefined, { timeout: 20000 });

  // "작성 중인 글이 있습니다": keep a copy before declining it, it may be the user's own work
  try { await page.waitForSelector("css:.se-popup", { timeout: 6000 }); } catch { /* nothing was being written */ }
  const popup = await page.evaluate(() => document.querySelector(".se-popup")?.innerText ?? "");
  if (/작성 중인 글/.test(popup)) {
    const auto = await page.evaluate((id) => fetch(`/RabbitAutoSaveRead.naver?blogId=${id}`).then((r) => r.text()), cfg.blogId);
    await fs.mkdir(cfg.outDir, { recursive: true });
    await fs.writeFile(`${cfg.outDir}autosave-${Date.now()}.json`, auto, "utf8");
    await page.click("css:.se-popup .se-popup-button-cancel");
    await page.waitForSelector("css:.se-popup", { state: "hidden", timeout: 5000 });
  } else if (popup) throw new Error("UNKNOWN_POPUP " + popup.slice(0, 200));
  return page;
}

export const getDocument = async (page) =>
  JSON.parse(await page.evaluate(() => JSON.stringify(window.SmartEditor._editors.blogpc001.getDocumentData())));

/** Temp-saved posts, newest first: [{ logNo, title, modiDate }] in the order the editor lists them. */
export const listTemp = (page, blogId) => page.evaluate(async (id) => {
  const r = await fetch(`/TempPostList.naver?blogId=${id}&editorVersion=4&onlyCount=false`).then((x) => x.json());
  return r.result.tempPostList.map(({ logNo, title, modiDate }) => ({ logNo, title, modiDate }));
}, blogId);

/** Loads one temp-saved post into the editor. Loading alone changes nothing on Naver. */
export async function openTemp(page, blogId, logNo) {
  const list = await listTemp(page, blogId);
  const index = list.findIndex((t) => t.logNo === logNo);
  if (index < 0) throw new Error(`TEMP_POST_NOT_FOUND ${logNo}`);
  await page.click("css:button[class*=save_count_btn]");
  // rows first appear as empty placeholders
  await page.waitForFunction((n) => document.querySelectorAll("li[class*=item__] strong").length === n, list.length, { timeout: 15000 });
  const shown = await page.evaluate((i) => {
    const li = [...document.querySelectorAll("li[class*=item__]")].filter((x) => x.querySelector("strong") && x.querySelector("button[class*=article_button]"))[i];
    const title = li.querySelector("strong").innerText.trim();
    li.querySelector("button[class*=article_button]").click();
    return title;
  }, index);
  await page.waitForFunction(() => window.SmartEditor._editors.blogpc001.getDocumentData().document.components.length > 1
    && !document.querySelector("li[class*=item__] button[class*=article_button]"), undefined, { timeout: 20000 });
  await sleep(1500);
  return shown;
}
