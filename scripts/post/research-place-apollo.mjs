// Save Naver Place structured data (__APOLLO_STATE__) for home + menu tabs and the
// expanded business-hours snapshot. Config: research.config.json { placeId, outDir }.
const fs = await import("node:fs/promises");
const cfg = JSON.parse(await fs.readFile("C:/Users/USER/Desktop/blog/scripts/post/research.config.json", "utf8"));
const SPACE_NAME = "eenoeyh post research";
let task;
try { task = await taskSpace(SPACE_NAME); } catch (e) {
  const mine = (await listTaskSpaces()).find((s) => s.name === SPACE_NAME);
  if (!mine) throw e;
  task = await takeOverTaskSpace(mine.id);
}
let page;
try { page = task.page("p1"); await page.url(); } catch { page = task.userPage(); }

const apollo = {};
for (const tab of ["home", "menu"]) {
  await page.goto(`https://m.place.naver.com/restaurant/${cfg.placeId}/${tab}`);
  await page.waitForLoadState();
  await page.waitForTimeout(3500);
  apollo[tab] = await page.evaluate(() => window.__APOLLO_STATE__ || null);
  console.log(tab, "apollo keys:", apollo[tab] ? Object.keys(apollo[tab]).length : 0);
}
await fs.writeFile(cfg.outDir + "place-apollo.json", JSON.stringify(apollo, null, 1), "utf8");

// expanded hours on the home tab
await page.goto(`https://m.place.naver.com/restaurant/${cfg.placeId}/home`);
await page.waitForLoadState();
await page.waitForTimeout(3000);
try { await page.click("text=펼쳐보기", { label: "expand business hours" }); } catch (e) { console.log("expand failed", e.message); }
await page.waitForTimeout(1200);
const snap = String(await page.snapshot({ scope: "full_page" }));
const i = snap.indexOf('"영업시간"');
console.log("===== HOURS SNAPSHOT =====");
console.log(snap.slice(Math.max(0, i - 200), i + 3500));
await fs.writeFile(cfg.outDir + "place-home-snapshot.txt", snap, "utf8");
console.log("SAVED", cfg.outDir);
