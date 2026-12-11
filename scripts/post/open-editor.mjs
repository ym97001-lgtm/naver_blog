// Open the Naver blog write form in the upload task space, report login state,
// and print an accessibility snapshot of the editor so selectors can be chosen.
const fs = await import("node:fs/promises");
const BLOG_ID = "eenoeyh";
const SPACE_NAME = "eenoeyh post upload";
const OUT = "C:/Users/USER/Desktop/blog/inbox/2026-09-06_맛집_꽃게집/";
let task;
try { task = await taskSpace(SPACE_NAME); } catch (e) {
  const mine = (await listTaskSpaces()).find((s) => s.name === SPACE_NAME);
  if (!mine) throw e;
  task = await takeOverTaskSpace(mine.id);
}
let page;
try { page = task.page("p1"); await page.url(); } catch { page = task.userPage(); }
if (!page) page = await task.newPage();
console.log({ spaceId: task.spaceId, page: page.label });

// Any alert left from a previous round blocks evaluate(); clear it first.
try { await page.acceptDialog(); console.log("cleared a leftover dialog"); } catch {}

async function tryOpen(url) {
  try {
    await page.goto(url);
    await page.waitForLoadState();
  } catch (e) {
    if (/dialog/i.test(String(e))) {
      try { await page.acceptDialog(); } catch {}
      console.log("DIALOG on", url, "->", String(e).match(/\("([^"]*)"\)/)?.[1]);
      await page.waitForTimeout(1500);
    } else { throw e; }
  }
  await page.waitForTimeout(3500);
  const u = await page.url();
  console.log({ tried: url, landed: u, title: await page.title() });
  return u;
}

let landed = await tryOpen(`https://blog.naver.com/${BLOG_ID}/postwrite`);
if (!/postwrite|PostWriteForm/i.test(landed) && !/nid\.naver\.com/.test(landed)) {
  landed = await tryOpen(`https://blog.naver.com/PostWriteForm.naver?blogId=${BLOG_ID}&Redirect=Write&redirect=Write&widgetTypeCall=true&noTrackingCode=true&directAccess=false`);
}
const other = landed.match(/^https:\/\/blog\.naver\.com\/([A-Za-z0-9_-]+)\/?$/);
if (/nid\.naver\.com/.test(landed)) {
  console.log("LOGIN_REQUIRED");
} else if (other && other[1] !== BLOG_ID) {
  // The write form bounces to the logged-in account's own blog when that
  // account does not own BLOG_ID. Nothing to do until the user switches accounts.
  console.log("WRONG_ACCOUNT logged in as", other[1], "but target blog is", BLOG_ID);
} else {
  const snap = String(await page.snapshot({ scope: "full_page" }));
  await fs.writeFile(OUT + "editor-snapshot.txt", snap, "utf8");
  console.log("SNAPSHOT_CHARS", snap.length);
  console.log(snap.slice(0, 12000));
}
