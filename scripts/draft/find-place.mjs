// Find the restaurant and save its map block plus address, hours and menu. Saves nothing on Naver.
// Config: placeQuery (shop name only: adding the area finds nothing), placeAddress (part of the address, picks one of several results)
// Output in outDir: place.json { component, info }
const fs = await import("node:fs/promises");
const { readConfig, openBlankEditor, getDocument, sleep } = await import("file:///C:/Users/user/Desktop/blog/scripts/draft/editor.mjs");
const cfg = await readConfig();
const page = await openBlankEditor({ listTaskSpaces, createTaskSpace, claimTaskSpace, takeOverTaskSpace, useTaskSpace }, cfg);

await page.click("css:.se-map-toolbar-button");
const input = 'css:input[placeholder="장소명을 입력하세요."]';
await page.waitForSelector(input, { timeout: 10000 });
await page.fill(input, cfg.placeQuery);
await page.press(input, "Enter");
await page.waitForSelector("css:li.se-place-map-search-result-item", { timeout: 10000 });
await sleep(1000);
const rows = await page.evaluate(() => [...document.querySelectorAll("li.se-place-map-search-result-item")].map((li) => li.innerText.replace(/\s+/g, " ").trim()));
const hits = rows.map((t, i) => ({ t, i })).filter((r) => !cfg.placeAddress || r.t.includes(cfg.placeAddress));
console.log(rows.join("\n"));
if (hits.length !== 1) throw new Error(`PLACE_NOT_UNIQUE ${hits.length}: set placeAddress`);
await page.evaluate((i) => { document.querySelectorAll("li.se-place-map-search-result-item")[i].querySelector(".se-place-map-search-result-link")?.click(); }, hits[0].i);
await sleep(800);
for (const label of ["추가", "확인"]) {
  const ok = await page.evaluate((t) => { const b = [...document.querySelectorAll("button")].filter((x) => x.innerText.trim() === t && x.offsetParent)[0]; b?.click(); return !!b; }, label);
  console.log(label, ok);
  await sleep(1200);
}
const component = (await getDocument(page)).document.components.find((c) => c["@ctype"] === "placesMap");
if (!component) throw new Error("NO_MAP_COMPONENT");
component.align = "center";
const place = component.places[0];

await page.goto(`https://m.place.naver.com/restaurant/${place.placeId}/home`, { timeout: 30000 });
await sleep(2500);
const info = await page.evaluate(() => {
  const state = window.__APOLLO_STATE__ || {};
  const pick = (type) => Object.entries(state).filter(([k]) => k.startsWith(type + ":")).map(([, v]) => v);
  const base = pick("PlaceDetailBase")[0] || {};
  const hours = Object.entries(state.ROOT_QUERY || {}).filter(([k]) => /placeDetail/.test(k))
    .flatMap(([, v]) => Object.entries(v || {}).filter(([k]) => /newBusinessHours/i.test(k)).flatMap(([, x]) => x || []))
    .flatMap((h) => h?.businessHours || [])
    .map((d) => [d.day, d.businessHours ? `${d.businessHours.start}-${d.businessHours.end}` : d.description || "휴무",
      ...(d.breakHours || []).map((b) => `브레이크 ${b.start}-${b.end}`), ...(d.lastOrderTimes || []).map((l) => `라스트오더 ${l.time}`)].join(" "));
  return {
    name: base.name, category: base.category, address: base.roadAddress || base.address, phone: base.phone || base.virtualPhone,
    road: base.road, conveniences: base.conveniences, hours,
    stations: pick("SubwayStationInfo").map((s) => ({ name: s.displayName || s.name, exit: s.nearestExit, walk: s.walkTime, distance: s.walkingDistance })),
    menus: pick("Menu").map((m) => ({ name: m.name, price: m.price })).slice(0, 60),
  };
});
await fs.writeFile(cfg.outDir + "place.json", JSON.stringify({ component, info }, null, 1), "utf8");
console.log(JSON.stringify({ place: { ...place, latlng: undefined }, info }, null, 1).slice(0, 4500));
