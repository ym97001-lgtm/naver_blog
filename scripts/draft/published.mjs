// Read a published post from its public page (never the edit form) into the same component shape as the editor document.
export async function readPublished(page, blogId, logNo) {
  await page.goto(`https://blog.naver.com/PostView.naver?blogId=${blogId}&logNo=${logNo}`, { timeout: 40000 });
  await page.waitForFunction(() => !!document.querySelector(".se-main-container"), undefined, { timeout: 20000 });
  const components = await page.evaluate(() => {
    const hex = (c) => { const m = (c ?? "").match(/\d+/g); return m ? "#" + m.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join("") : undefined; };
    const nodes = (p) => [...p.querySelectorAll("span")].filter((s) => !s.querySelector("span")).map((s) => ({
      value: s.textContent.replace(/\u200b/g, ""),
      style: { bold: !!s.querySelector("b") || !!s.closest("b") || undefined, fontColor: hex(s.style.color), backgroundColor: hex(s.style.backgroundColor),
        fontSizeCode: (s.className.match(/se-(fs\d+)/) ?? s.className.match(/(fs\d+)/))?.[1] } }));
    const paragraphs = (e) => [...e.querySelectorAll(".se-text-paragraph")].map((p) => ({ nodes: nodes(p) }));
    const image = (i) => { const src = i.dataset.lazySrc || i.src; let name = new URL(src).pathname.split("/").pop(); try { name = decodeURIComponent(name); } catch { /* keep the raw name */ } return { "@ctype": "image", src, fileName: name }; };
    // a GIF is served as a looping <video class="_gifmp4">
    const title = document.querySelector(".se-documentTitle .se-title-text");
    const out = [{ "@ctype": "documentTitle", title: [{ nodes: [{ value: title?.textContent.replace(/\u200b/g, "").trim() ?? "" }] }] }];
    for (const e of document.querySelectorAll(".se-main-container > .se-component")) {
      const is = (n) => e.classList.contains("se-" + n);
      const pictures = [...e.querySelectorAll("img.se-image-resource, video._gifmp4")].map(image);
      if (is("text")) out.push({ "@ctype": "text", value: paragraphs(e) });
      else if (is("quotation")) out.push({ "@ctype": "quotation", value: paragraphs(e) });
      else if (is("placesMap")) out.push({ "@ctype": "placesMap" });
      else if (is("video")) out.push({ "@ctype": "video" });
      else if (is("horizontalLine")) out.push({ "@ctype": "horizontalLine" });
      else if (is("sticker")) out.push({ "@ctype": "sticker" });
      else if (pictures.length > 1) out.push({ "@ctype": "imageStrip", images: pictures });
      else if (pictures.length) out.push(pictures[0]);
      else out.push({ "@ctype": e.className.replace(/se-component|se-l-\S+/g, "").trim() });
    }
    return out;
  });
  const tags = await page.evaluate(() => [...document.querySelectorAll("[id^=tagList] a, .post_tag a")].map((a) => a.textContent.trim()).filter(Boolean));
  return { document: { components }, tags };
}
