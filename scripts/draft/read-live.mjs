// Read what is on Naver now for posts this tool wrote, to see what the user changed by hand. Saves nothing on Naver.
// Config live.config.json: { blogId, dirs: [draft dirs] }. Writes <dir>/live.json; edits.py compares it with result.json.
// A post that left the 임시저장 list was published: it is looked up by title and read on its public page.
const fs = await import("node:fs/promises");
const { openBlankEditor, getDocument, listTemp, openTemp, sleep } = await import("file:///C:/Users/user/Desktop/blog/scripts/draft/editor.mjs");
const { readPublished } = await import("file:///C:/Users/user/Desktop/blog/scripts/draft/published.mjs");
const cfg = JSON.parse(await fs.readFile("C:/Users/user/Desktop/blog/scripts/draft/live.config.json", "utf8"));
const ego = { listTaskSpaces, createTaskSpace, claimTaskSpace, takeOverTaskSpace, useTaskSpace };
for (const dir of cfg.dirs) {
  const saved = JSON.parse(await fs.readFile(dir + "saved.json", "utf8"));
  const page = await openBlankEditor(ego, { blogId: cfg.blogId, outDir: dir });
  const temp = (await listTemp(page, cfg.blogId)).find((t) => t.logNo === saved.logNo);
  let from = "temp", logNo = saved.logNo, doc;
  if (temp) await openTemp(page, cfg.blogId, logNo);
  else {
    const shop = saved.title.match(/['‘]([^'’]+)['’]/)?.[1];
    const list = await fetch(`https://m.blog.naver.com/api/blogs/${cfg.blogId}/post-list?categoryNo=0&itemCount=30&page=1&userId=`,
      { headers: { Referer: `https://m.blog.naver.com/${cfg.blogId}` } }).then((r) => r.json());
    const post = list.result.items.find((p) => p.logNo === logNo || (shop && p.titleWithInspectMessage.includes(shop)));
    if (!post) { console.log("NOT_FOUND", saved.title); continue; }
    from = "published"; logNo = post.logNo;
    doc = await readPublished(page, cfg.blogId, logNo);
  }
  await fs.writeFile(dir + "live.json", JSON.stringify({ from, logNo, ...(doc ?? await getDocument(page)) }, null, 1), "utf8");
  console.log(from, logNo, temp?.title ?? "");
}
