// Reads licences (cards) or a printed list on a photo, on this phone only: the photo is never sent anywhere nor kept.
let worker = null;
const start = () => (worker ||= new Promise((ok, no) => {   // about 3 MB the first time: a weak signal must end with a message, not wait for ever
  setTimeout(() => no(new Error("connexion trop lente")), 60000); load(() => no(new Error("connexion trop faible"))).then(ok, () => no(new Error("connexion trop faible")));
}).catch((e) => { worker = null; throw e; }));
async function load(errorHandler) {
  const T = (await import("./ocr.js")).default, at = (p) => new URL(p, import.meta.url).href;
  return T.createWorker("fra", 1, { workerPath: at("ocr-worker.js"), corePath: at("ocr-core.js"), langPath: at(".").replace(/\/$/, ""), workerBlobURL: false, errorHandler });
}
export const warm = () => start().catch(() => { /* tried again with the photo */ });

/* ---------- words ---------- */
const LETTER = { 0: "O", 1: "I", 5: "S", 8: "B" }, plain = (s) => s.normalize("NFD").replace(/[^a-z]/gi, "").toUpperCase(), mean = (l) => l.reduce((a, b) => a + b, 0) / (l.length || 1);
function word(t) {                                      // letters only; a digit inside a word is a misread letter
  if (/\p{L}.*\p{L}/u.test(t)) t = t.replace(/[0158]/g, (c) => LETTER[c]); t = t.replace(/[^\p{L}'’-]+/gu, "").replace(/^['’-]+|['’-]+$/g, "");
  const up = (t.match(/\p{Lu}/gu) || []).length, low = (t.match(/\p{Ll}/gu) || []).length; return up > low && up > 1 ? t.replace(/l/g, "I").toUpperCase() : t;
}
const figures = (t) => { const d = t.replace(/[|!\][lI]/g, "1").replace(/[Ss§]/g, "5").replace(/[OoQ]/g, "0").replace(/[.,:;'"’`°_-]/g, ""); return /^\d+$/.test(d) && (/\d/.test(t) || /^[|!\][lI]$/.test(t)) ? d : ""; };
const distance = (a, b) => { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } return p[b.length]; };

/* ---------- cards: "M DUPONT Pablo", and below it "N° : 0123456". Several cards may lie side by side ---------- */
const CARD = /licence\s+20|assurance|genre|valid[eé]|omnisport|pratiques/i, OVER = /\boN\b|HOdS|O39|[3J][O0]N/;       // OVER: upside down, where digits still look like digits
export function readCards(lines, card) {
  const parts = [], N = /(?:^|\s)[NM]\s*[°ºo*"'’”e]{1,2}\s*[:.;]*\s*((?:\d[\s.]?){5,8})(?!\d|\s*\/)/, numbers = [], names = [];
  for (const words of lines) { let cur = null; for (const w of words) { const h = w.y1 - w.y0; if (cur && w.x0 - cur.x1 < 2.2 * Math.max(h, cur.h)) { cur.words.push(w); cur.x1 = w.x1; cur.y0 = Math.min(cur.y0, w.y0); cur.y1 = Math.max(cur.y1, w.y1); cur.h = Math.max(cur.h, h); } else parts.push(cur = { words: [w], x0: w.x0, x1: w.x1, y0: w.y0, y1: w.y1, h }); } }
  for (const p of parts) {
    const text = p.words.map((w) => w.text).join(" "), mark = text.match(N), n = mark || (card && !/\//.test(text) && text.match(/(?:^|\s)(0\d{6})(?!\d)/)); if (n) { numbers.push({ ...p, lic: n[1].replace(/\D/g, "") }); continue; }
    if (/licence|fsgt|valid|assur|genre|omnisport|pratiq|comp[ée]titi|sports?\b|club/i.test(text)) continue;
    let l = p.words.map((w) => ({ t: word(w.text), c: w.conf, x: w.x0 })).filter((w) => w.t); const k = l.findLastIndex((w, i) => i < l.length - 1 && /^M(me|lle)?$/i.test(w.t)), title = k >= 0; if (title) l = l.slice(k + 1);
    while (l.length && !/^\p{Lu}{2}/u.test(l[0].t)) l.shift(); while (l.length && !/^\p{Lu}[\p{L}'’-]+$/u.test(l.at(-1).t)) l.pop(); if (l.length < 2 || !/\p{Ll}/u.test(l.at(-1).t)) continue;
    names.push({ ...p, x0: title ? p.x0 : l[0].x, l, title });
  }
  return numbers.map((n) => {                           // the closest name above the number, a "M" or "Mme" in front being the surest sign
    const far = (a) => n.y0 - a.y1 + Math.abs(a.x0 - n.x0) + (a.title ? 0 : 4 * n.h), a = names.filter((x) => !x.used && x.y0 < n.y0 && Math.abs(x.x0 - n.x0) < 10 * n.h && n.y0 - x.y1 < 9 * n.h).sort((x, y) => far(x) - far(y))[0]; let name = "";
    if (a) { a.used = true; const w = a.l.map((x) => x.t); if (!a.title && Math.abs(a.x0 - n.x0) < n.h && /^M\p{Lu}{2}/u.test(w[0])) w[0] = w[0].slice(1); name = w.join(" "); }      // "MDUPONT": the title stuck to the name
    return { n: "", name, conf: a ? mean(a.l.map((x) => x.c)) : 0, lic: n.lic };
  });
}

/* ---------- lists: "7 DUPONT Pablo 0123456" on one line, two teams side by side included ---------- */
export function readRows(lines) {
  const out = [];
  for (const words of lines) {
    const items = []; for (const w of words) { const d = figures(w.text), h = w.y1 - w.y0, last = items.at(-1); if (d && last?.d && w.x0 - last.x1 < 0.8 * Math.max(h, last.h)) { last.l.push({ d, bar: !/\d/.test(w.text), c: w.conf }); last.x1 = w.x1; last.h = Math.max(last.h, h); } else items.push(d ? { d: true, l: [{ d, bar: !/\d/.test(w.text), c: w.conf }], x1: w.x1, h } : { t: word(w.text), c: w.conf }); }
    let name = [], n = "";
    for (const i of items) {
      if (!i.d) { if (i.t && !/^(capitaine|noms?|et|pr[ée]noms?|licences?|m|mme|mlle)$/i.test(i.t) && (i.t.length > 1 || (name.length && i.c > 60))) name.push(i); continue; }
      while (i.l.length && i.l[0].bar) i.l.shift(); while (i.l.length && i.l.at(-1).bar) i.l.pop(); const d = i.l.map((x) => x.d).join(""); if (!d) continue;      // table lines look like 1
      if (d.length >= 5 && d.length <= 8) { const c = mean(name.map((x) => x.c)), t = name.map((x) => x.t).join(" "); if (plain(t).length > 3 && c >= 50 && mean(i.l.map((x) => x.c)) >= 50) out.push({ n, name: t, conf: c, lic: d }); name = []; n = ""; } else if (d.length < 3 && !name.length) n = d; else if (d.length > 8) { name = []; n = ""; }
    }
  }
  return out;
}

/* ---------- several readings of the same photo ---------- */
const top = (l) => { const n = {}; for (const [x, c] of l) if (x) { n[x] ||= [0, 0]; n[x][0]++; n[x][1] = Math.max(n[x][1], c); } return Object.entries(n).map(([x, [k, c]]) => [x, k, c]).sort((a, b) => b[1] - a[1] || b[2] - a[2])[0] || ["", 0, 0]; };
// for names, a reading that lost a letter at the edge or a space also speaks for the full one
const best = (l) => { const n = {}; for (const [x, c] of l) if (x) { n[x] ||= [0, 0]; n[x][0]++; n[x][1] = Math.max(n[x][1], c); } const all = Object.entries(n), gaps = (x) => x.split(" ").length, full = (a, b) => (plain(a) === plain(b) ? gaps(a) > gaps(b) && a.split(" ").every((w) => w.length > 1) : plain(a).length > plain(b).length && plain(a).length < plain(b).length + 5 && plain(a).includes(plain(b)));
  return all.map(([x, [k, c]]) => [x, k + 0.7 * all.filter(([y]) => y !== x && full(x, y)).reduce((s, [, [m]]) => s + m, 0), c, k]).sort((a, b) => b[1] - a[1] || b[2] - a[2])[0] || ["", 0, 0, 0]; };
export function agree(groups, found) {                  // puts the readings of the same player together
  for (const r of found) {
    const name = plain(r.name), g = groups.find((x) => x.lics.some(([l]) => l === r.lic)) || (name && groups.find((x) => x.names.some(([n]) => plain(n) === name))) || (name && groups.find((x) => x.names.some(([n]) => distance(plain(n), name) <= Math.max(2, name.length / 4)) && x.lics.some(([l]) => distance(l, r.lic) <= 2)));
    if (g) { g.lics.push([r.lic, 0]); if (r.name) g.names.push([r.name, r.conf || 0]); g.n ||= r.n; } else groups.push({ lics: [[r.lic, 0]], names: r.name ? [[r.name, r.conf || 0]] : [], n: r.n || "" });
  }
  return groups;
}
export function verdict(groups, card = true) {          // a number is sure once two readings agree; on a card it always has 7 digits
  const l = groups.map((g) => { const whole = card ? g.lics.filter(([x]) => x.length === 7) : g.lics, [lic, k] = top(whole.length ? whole : g.lics), [name, , , m] = best(g.names); return { n: g.n, name, lic, sure: whole.length > 0 && k > 1 && k > whole.length / 2, nameSure: m > 1 && m > g.names.length / 2 && /^\p{Lu}\P{Ll}\S* \S/u.test(name) }; }), good = l.some((r) => r.sure && r.name);
  return l.filter((r) => (r.sure || r.name || !good) && !l.some((x) => x !== r && !r.sure && ((x.lic.length > r.lic.length && x.lic.includes(r.lic)) || (x.sure && (x.lic === r.lic || plain(x.name) === plain(r.name))))));
}

/* ---------- the photo ---------- */
// the lines of a table: long dark strokes, far longer than any letter. They are painted white.
function ruled(a, W, H) {
  const dark = new Uint8Array(W * H); for (let i = 0; i < dark.length; i++) dark[i] = a[i * 4] < 185 ? 1 : 0; const kill = new Uint8Array(W * H);
  for (const across of [true, false]) {
    const n = across ? W : H, m = across ? H : W, at = across ? (u, v) => v * W + u : (u, v) => u * W + v, fw = new Uint16Array(W * H), bw = new Uint16Array(W * H), min = across ? W * 0.11 : Math.min(W, H) * 0.09;
    for (let u = 0; u < n; u++) for (let v = 0; v < m; v++) { const i = at(u, v); if (dark[i] || (u && u < n - 1 && dark[at(u - 1, v)] && dark[at(u + 1, v)])) fw[i] = 1 + (u ? Math.max(fw[at(u - 1, v)], v ? fw[at(u - 1, v - 1)] : 0, v < m - 1 ? fw[at(u - 1, v + 1)] : 0) : 0); }
    for (let u = n - 1; u >= 0; u--) for (let v = 0; v < m; v++) { const i = at(u, v); if (fw[i]) bw[i] = 1 + (u < n - 1 ? Math.max(bw[at(u + 1, v)], v ? bw[at(u + 1, v - 1)] : 0, v < m - 1 ? bw[at(u + 1, v + 1)] : 0) : 0); if (fw[i] + bw[i] > min) kill[i] = 1; }
  }
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (kill[y * W + x]) for (const i of [y * W + x, y * W + x - 1, y * W + x + 1, y * W - W + x, y * W + W + x]) a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = 235;
}
async function picture(file, turn, side, flat) {
  const url = URL.createObjectURL(file);
  try {
    const i = new Image(); i.src = url; await i.decode(); const z = Math.min(4, side / Math.max(i.naturalWidth, i.naturalHeight)), w = Math.round(i.naturalWidth * z), h = Math.round(i.naturalHeight * z), c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: !!flat }), r = (Math.abs(turn) * Math.PI) / 180, s = Math.abs(Math.sin(r)), k = Math.abs(Math.cos(r));
    c.width = Math.round(w * k + h * s); c.height = Math.round(w * s + h * k); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = "high"; g.translate(c.width / 2, c.height / 2); g.rotate((turn * Math.PI) / 180); g.drawImage(i, -w / 2, -h / 2, w, h); if (!flat) return c;
    // glare and shadow: each point is compared with the light around it
    const W = c.width, H = c.height, f = 32, q = document.createElement("canvas"); q.width = Math.ceil(W / f); q.height = Math.ceil(H / f); const p = q.getContext("2d", { willReadFrequently: true }); p.imageSmoothingQuality = "high"; p.drawImage(c, 0, 0, q.width, q.height);
    const b = p.getImageData(0, 0, q.width, q.height).data, L = new Float32Array(q.width * q.height); for (let j = 0; j < L.length; j++) L[j] = b[j * 4] * 0.3 + b[j * 4 + 1] * 0.59 + b[j * 4 + 2] * 0.11;
    const d = g.getImageData(0, 0, W, H), a = d.data; for (let y = 0; y < H; y++) { const v = Math.min(q.height - 1.001, Math.max(0, y / f - 0.5)), y0 = v | 0, fy = v - y0, y1 = Math.min(q.height - 1, y0 + 1); for (let x = 0; x < W; x++) { const u = Math.min(q.width - 1.001, Math.max(0, x / f - 0.5)), x0 = u | 0, fx = u - x0, x1 = Math.min(q.width - 1, x0 + 1), light = (L[y0 * q.width + x0] * (1 - fx) + L[y0 * q.width + x1] * fx) * (1 - fy) + (L[y1 * q.width + x0] * (1 - fx) + L[y1 * q.width + x1] * fx) * fy, o = (y * W + x) * 4, e = a[o] * 0.3 + a[o + 1] * 0.59 + a[o + 2] * 0.11 - light, t = e > -10 ? 235 : Math.max(0, 235 + (e + 5) * 2.2); a[o] = a[o + 1] = a[o + 2] = t; } }
    if (flat === "table") ruled(a, W, H);
    g.setTransform(1, 0, 0, 1, 0, 0); g.putImageData(d, 0, 0); return c;
  } finally { URL.revokeObjectURL(url); }
}
// [page layout, threshold, size, even light, tilt]
const CARDS = [["3", "2", 3000], ["11", "0", 2600, true], ["3", "0", 2200, true], ["11", "0", 2600], ["11", "0", 2000, false, 7], ["11", "0", 2000, false, -7]];
function lists(slopes) {                                // in a photo every row leans a little differently: read it at each of these angles
  slopes.sort((a, b) => a - b); const q = (k) => -(slopes[Math.min(slopes.length - 1, Math.floor(slopes.length * k))] || 0), [m, a, b] = [q(0.5), q(0.1), q(0.9)];
  return [["6", "0", 2200, "table", m], ["6", "0", 2200, "table"], ["6", "0", 2200], ["6", "0", 2200, "table", a], ["6", "0", 2200, "table", b], ["6", "0", 2800, false, m], ["6", "0", 2800, "table", m], ["4", "0", 2400, "table", m], ["6", "0", 2600, "table", (m + a) / 2], ["6", "0", 2600, "table", (m + b) / 2]];
}
export async function readPhoto(file, log) {
  const w = await start();
  const look = async (turn, [psm, method, side, flat, tilt = 0]) => {
    const c = await picture(file, turn + tilt, side, flat); await w.setParameters({ tessedit_pageseg_mode: psm, thresholding_method: method, user_defined_dpi: "200" });
    const { data } = await w.recognize(c, {}, { text: true, blocks: true }); c.width = c.height = 0; log?.(turn + tilt, psm, data.text); const l = (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));
    return { text: data.text, lines: l.map((x) => x.words.map((y) => ({ text: y.text, conf: y.confidence, ...y.bbox }))), slopes: l.filter((x) => x.confidence > 50 && x.baseline.x1 - x.baseline.x0 > 3.5 * (x.bbox.y1 - x.bbox.y0)).map((x) => (Math.atan2(x.baseline.y1 - x.baseline.y0, x.baseline.x1 - x.baseline.x0) * 180) / Math.PI).filter((x) => Math.abs(x) < 20) };
  };
  for (const turn of [0, 90, 270, 180]) {
    const first = await look(turn, ["11", "0", 2000]), over = OVER.test(first.text), card = !over && CARD.test(first.text), groups = []; if (!card && (over || !(/licence|pr[ée]nom/i.test(first.text) || (!turn && /\d{5,8}/.test(first.text))))) continue;      // nothing here looks like a list
    if (card) agree(groups, readCards(first.lines, true)); let looks = 0, quiet = 0;
    for (const l of card ? CARDS : lists(first.slopes)) {
      const now = verdict(groups, card), all = now.length && now.every((r) => r.sure && r.nameSure); if (all && (card || (looks > 5 && quiet > 1))) break; if (card && l[4] && now.some((r) => r.sure && r.name)) break; if (looks > (card ? 3 : 2) && !now.length) break;
      const s = await look(turn, l), n = groups.length; agree(groups, card ? readCards(s.lines, CARD.test(s.text)) : readRows(s.lines)); looks++; quiet = groups.length === n ? quiet + 1 : 0;      // a list is finished when two more readings bring nobody new
    }
    const out = verdict(groups, card).filter((r) => card || r.sure || r.nameSure); if (out.length) return out;
  }
  return [];
}
