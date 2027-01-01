// What people really type: Naver autocomplete for each word. Usage: node keywords.mjs "금호역" "한양대 혼밥" ...
// Use it to pick the title's front words and the tags. Sends only the words given.
const ask = async (q) => {
  const u = `https://ac.search.naver.com/nx/ac?q=${encodeURIComponent(q)}&con=1&frm=nv&ans=2&r_format=json&r_enc=UTF-8&r_unicode=0&t_koreng=1&run=2&rev=4&q_enc=UTF-8&st=100`;
  const r = await fetch(u, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) return [`HTTP ${r.status}`];
  return ((await r.json()).items ?? []).flat().map((x) => x[0]);
};
const words = process.argv.slice(2);
const answers = await Promise.all(words.map((w) => ask(w).catch((e) => [String(e)])));
words.forEach((w, i) => console.log(`${w} → ${answers[i].join(" | ") || "(없음)"}`));
