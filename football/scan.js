// Reads licences on a photo, on this phone only: the photo is never sent anywhere nor kept.
import { readList } from "./fdm.js";
let worker = null;
const start = () => (worker ||= new Promise((ok, no) => {   // about 3 MB the first time: a weak signal must end with a message, not wait for ever
  setTimeout(() => no(new Error("connexion trop lente")), 60000); load(() => no(new Error("connexion trop faible"))).then(ok, () => no(new Error("connexion trop faible")));
}).catch((e) => { worker = null; throw e; }));
async function load(errorHandler) {
  const T = (await import("./ocr.js")).default, at = (p) => new URL(p, import.meta.url).href;
  return T.createWorker("fra", 1, { workerPath: at("ocr-worker.js"), corePath: at("ocr-core.js"), langPath: at(".").replace(/\/$/, ""), workerBlobURL: false, errorHandler });
}
export const warm = () => start().catch(() => { /* tried again with the photo */ });
export async function stop() { const w = worker; worker = null; if (w) try { await (await w).terminate(); } catch { /* already gone */ } }

// lines: [{ words: [{ text, x0, y0, x1, y1 }] }]. A card: "M DUPONT Pablo", and below it "N° : 0123456". Several cards may lie side by side.
export function readCards(lines) {
  const parts = [];
  for (const { words } of lines) { let cur = null; for (const w of words) { const h = w.y1 - w.y0; if (cur && w.x0 - cur.x1 < 2.2 * Math.max(h, cur.h)) { cur.text += ` ${w.text}`; cur.x1 = w.x1; cur.y0 = Math.min(cur.y0, w.y0); cur.y1 = Math.max(cur.y1, w.y1); cur.h = Math.max(cur.h, h); } else parts.push(cur = { text: w.text, x0: w.x0, x1: w.x1, y0: w.y0, y1: w.y1, h }); } }
  const N = /(?:^|\s)[NM]\s*[°ºo*"'’”e]{1,2}\s*[:.;]*\s*((?:\d[\s.]?){5,8})(?!\d|\s*\/)/, numbers = [], names = [], NAME = /(?:^|\s)((?:\p{Lu}[\p{Lu}'’-]+\s+)+\p{Lu}[\p{L}'’-]*\p{Ll}(?:[\s-]\p{Lu}[\p{L}'’-]*\p{Ll})*)/u;
  for (const p of parts) {
    const mark = p.text.match(N), n = mark || (!/\//.test(p.text) && p.text.match(/(?:^|\s)(0\d{6})(?!\d)/)); if (n) { numbers.push({ ...p, lic: n[1].replace(/\D/g, ""), mark: !!mark }); continue; }
    if (/licence|fsgt|valid|assur|genre|omnisport|pratiq|comp[ée]titi|sports?\b|club\s*:/i.test(p.text)) continue;
    const t = p.text.replace(/[^\p{L}'’ -]+/gu, " ").replace(/\s+/g, " ").trim().replace(/^.*\s(?=M(?:me|lle)?\s+\p{Lu}{2})/u, ""), title = /^M(?:me|lle|r)?\s+(?=\p{Lu})/u.test(t), m = t.replace(/^M(?:me|lle|r)?\s+(?=\p{Lu})/u, "").match(NAME); if (m) names.push({ ...p, name: m[1].trim(), title });
  }
  return numbers.map((n) => {                          // the closest name above the number, a "M" or "Mme" in front being the surest sign
    const far = (a) => n.y0 - a.y1 + Math.abs(a.x0 - n.x0) + (a.title ? 0 : 4 * n.h), l = names.filter((a) => !a.used && a.y0 < n.y0 && Math.abs(a.x0 - n.x0) < 10 * n.h && n.y0 - a.y1 < 9 * n.h).sort((a, b) => far(a) - far(b));
    if (l[0]) l[0].used = true; return { n: "", name: l[0]?.name || "", lic: n.lic, mark: n.mark };
  });
}

async function picture(file, turn = 0, side = 2000) {
  const url = URL.createObjectURL(file);
  try {
    const i = new Image(); i.src = url; await i.decode(); const z = Math.min(2, side / Math.max(i.naturalWidth, i.naturalHeight)), w = Math.round(i.naturalWidth * z), h = Math.round(i.naturalHeight * z), c = document.createElement("canvas"), g = c.getContext("2d");
    const r = (Math.abs(turn) * Math.PI) / 180, s = Math.abs(Math.sin(r)), k = Math.abs(Math.cos(r)); c.width = Math.round(w * k + h * s); c.height = Math.round(w * s + h * k); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = "high"; g.translate(c.width / 2, c.height / 2); g.rotate((turn * Math.PI) / 180); g.drawImage(i, -w / 2, -h / 2, w, h); return c;
  } finally { URL.revokeObjectURL(url); }
}
// Every photo is read at least twice, set up differently. A number counts as sure once two readings agree on it.
const LOOKS = [[0, "11", "0"], [0, "3", "2", 3000], [0, "11", "0", 2600], [7, "11", "0"], [-7, "11", "0"], [90, "11", "0"], [270, "11", "0"], [180, "11", "0"]];
const plain = (s) => s.normalize("NFD").replace(/[^\p{L}]/gu, "").toUpperCase(), top = (l) => { const n = {}; for (const x of l) if (x) n[x] = (n[x] || 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1])[0] || ["", 0]; };
export function agree(groups, found) {                // puts the readings of the same player together
  for (const r of found) { const g = groups.find((x) => x.lics.includes(r.lic)) || (r.name && groups.find((x) => x.names.some((n) => plain(n) === plain(r.name)))); if (g) { g.lics.push(r.lic); if (r.name) g.names.push(r.name); if (r.n) g.n = r.n; } else groups.push({ lics: [r.lic], names: r.name ? [r.name] : [], n: r.n || "" }); }
  return groups;
}
export function verdict(groups) {
  const l = groups.map((g) => { const whole = g.lics.filter((x) => x.length === 7), [lic, k] = top(whole.length ? whole : g.lics); return { n: g.n, name: top(g.names)[0], lic, sure: whole.length > 0 && k > 1 && k > whole.length / 2 }; }), good = l.some((r) => r.sure && r.name);
  return l.filter((r) => (r.sure || r.name || !good) && !l.some((x) => x !== r && !r.sure && ((x.lic.length > r.lic.length && x.lic.includes(r.lic)) || (x.sure && (x.lic === r.lic || x.name === r.name)))));   // a lone or cut number is noise when the others are clear
}
export async function readPhoto(file, log) {
  const w = await start(), groups = []; let turned = null;
  for (const [turn, psm, method, side] of LOOKS) {
    const out = verdict(groups); if (Math.abs(turn) >= 90 && out.some((r) => r.name) && turned === null) break;
    const c = await picture(file, turn, side); await w.setParameters({ tessedit_pageseg_mode: psm, thresholding_method: method, user_defined_dpi: "200" });
    const { data } = await w.recognize(c, {}, { text: true, blocks: true }); c.width = c.height = 0; log?.(turn, psm, data.text);
    const lines = (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).map((l) => ({ words: l.words.map((x) => ({ text: x.text, ...x.bbox })) }));
    const card = /licence|assurance|genre|valid|omnisport/i.test(data.text), over = /\boN\b|HOdS|O39|[3J][O0]N/.test(data.text);      // over: upside down, digits still look like digits
    let l = over ? [] : readCards(lines).filter((r) => card || r.mark); if (!l.length && !card && !over) l = readList(data.text).filter((r) => r.lic);
    agree(groups, l); const now = verdict(groups);
    if (Math.abs(turn) >= 90 && turned === null && l.some((r) => r.name)) {      // the photo lies on its side: read it again that way
      turned = turn; const c2 = await picture(file, turn); await w.setParameters({ tessedit_pageseg_mode: "3", thresholding_method: "2" }); const { data: d2 } = await w.recognize(c2, {}, { text: true, blocks: true }); c2.width = c2.height = 0; log?.(turn, "3", d2.text);
      agree(groups, readCards((d2.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).map((x) => ({ words: x.words.map((y) => ({ text: y.text, ...y.bbox })) })))); break;
    }
    if (now.length && now.every((r) => r.sure && r.name)) break;
  }
  return verdict(groups);
}
