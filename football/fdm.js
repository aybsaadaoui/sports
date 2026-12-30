// Feuille de match (admin): fills the official FSGT 92 sheet (fdm-92.pdf) and shows the screen to prepare it.
// Everything typed or signed stays on this phone until the PDF is shared; the shared PDF is also kept in the private repo.

/* ---------- the PDF ---------- */
const WORDS = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf", "vingt"];
export const inWords = (n) => WORDS[n] ?? String(n);
export const SQUAD_MAX = 12;
// s: { cup, season, date, day, group, home, away, score: [h, a], pens: [h, a], rows: [home, away] of { n, name, lic } (captain first),
//      checks: [home, away] of { shown, checked, why }, fair: [h, a], obs, signs: [home, away] of { w, h, lines } }
export async function fillSheet(L, template, s) {
  const doc = await L.PDFDocument.load(template), p = doc.getPage(0), F = L.StandardFonts, [font, bold, times] = await Promise.all([F.Helvetica, F.HelveticaBold, F.TimesRoman].map((f) => doc.embedFont(f)));
  const ink = L.rgb(0.06, 0.13, 0.5), black = L.rgb(0, 0, 0), known = new Set(font.getCharacterSet());
  const clean = (t) => [...String(t ?? "").replace(/[\r\n\t]+/g, " ").replace(/[łŁđĐı]/g, (c) => ({ ł: "l", Ł: "L", đ: "d", Đ: "D", ı: "i" })[c])].map((c) => (known.has(c.codePointAt(0)) ? c : c.normalize("NFD")[0])).filter((c) => known.has(c.codePointAt(0))).join("");
  // one line of text, made smaller when the box is too narrow. at: "l" from x, "c" centred on x, "r" ending at x
  const put = (t, x, y, { size = 9, max = 999, at = "l", f = font, color = ink } = {}) => { t = clean(t); if (!t) return; let z = size; while (z > 5 && f.widthOfTextAtSize(t, z) > max) z -= 0.25; while (t.length > 1 && f.widthOfTextAtSize(t, z) > max) t = t.slice(0, -1); const w = f.widthOfTextAtSize(t, z); p.drawText(t, { x: at === "c" ? x - w / 2 : at === "r" ? x - w : x, y, size: z, font: f, color }); };
  const wrap = (t, size, max, f = font) => { const out = [""]; for (const w of clean(t).split(/\s+/).filter(Boolean)) { const n = out.at(-1) ? `${out.at(-1)} ${w}` : w; if (f.widthOfTextAtSize(n, size) <= max || !out.at(-1)) out[out.length - 1] = n; else out.push(w); } return out; };
  const hide = (x, y, w, h, c) => p.drawRectangle({ x, y, width: w, height: h, color: c });
  if (s.cup) {                                       // the committee has no cup sheet online: same sheet, with the cup's own boxes
    const yellow = L.rgb(1, 0.9019607843, 0.4862745098);
    hide(216, 720.5, 355, 20.5, L.rgb(0.5803921568, 0.7019607843, 0.8392156862)); put(`COUPE DEPARTEMENTALE ${s.season || ""}`.trim(), 393, 727.3, { size: 12, at: "c", f: bold, color: black });
    hide(215, 689.5, 174, 26, yellow); put("Tour :", 217.6, 696.7, { size: 14, color: black }); hide(394.5, 689.5, 177, 26, yellow); put("Match n° :", 396.4, 696.7, { size: 14, color: black });
    hide(226, 599.6, 164, 13, L.rgb(1, 1, 1)); put("Tirs au but", 302.3, 601.7, { size: 10, at: "c", f: times, color: black }); for (const [a, b] of [[226, 274], [331, 379]]) p.drawLine({ start: { x: a, y: 601 }, end: { x: b, y: 601 }, thickness: 0.6, dashArray: [1, 1.6], color: black });
  }
  put(s.date, 95, 696.9, { size: 13 }); put(s.day, s.cup ? 264 : 310, 696.7, { size: 13, max: s.cup ? 126 : 80 }); put(s.group, s.cup ? 466 : 460, 696.7, { size: 13, max: s.cup ? 104 : 111 });
  [[s.home, 124.8], [s.away, 483]].forEach(([t, x]) => { const l = wrap(t, 14, 164, bold).slice(0, 3); l.forEach((k, i) => put(k, x, 626 + (l.length - 1) * 8 - i * 16, { size: 14, max: 166, at: "c", f: bold })); });
  [240, 360.5].forEach((x, i) => {
    if (s.score?.[i] != null) { put(s.score[i], x, 640.5, { size: 21, at: "c", f: bold }); if (!s.cup) put(inWords(s.score[i]), i ? 358 : 252, 604, { size: 10, at: "c" }); }
    if (s.cup && s.pens?.[i] != null) put(s.pens[i], i ? 355 : 250, 604, { size: 12, at: "c", f: bold });
  });
  (s.rows || []).forEach((rows, k) => rows.slice(0, SQUAD_MAX).forEach((r, i) => {
    const o = k ? [322.4, 344.2, 523.1, 548.3] : [52.3, 73.5, 249.3, 277.6], y = i ? 543.6 - 17.74 * (i - 1) + 5.2 : 574, x = i ? o[1] : o[1] + 45;
    put(r.n, o[0], y, { size: 10, at: "c", max: 28 }); put(r.name, x, y, { size: 10, max: o[2] - x - 3 }); put(r.lic, o[3], y, { size: 9.5, at: "c", max: 51 });
  }));
  (s.checks || []).forEach((c, k) => { const dx = k * 269.65, x = (v, y) => { if (v === true || v === false) put("X", (v ? 166.2 : 195.2) + dx, y, { size: 10, at: "c", f: bold }); }; x(c?.shown, 347.2); x(c?.checked, 322.8); if (c?.why) wrap(c.why, 8, 128).slice(0, 2).forEach((t, i) => put(t, (i ? 40.4 : 176) + dx, 313.2 - i * 10.5, { size: 8, max: i ? 260 : 126 })); });
  wrap(s.obs, 9, 526).slice(0, 4).forEach((t, i) => put(t, 42, 249.2 - i * 12.65, { size: 9, max: 528 }));
  [362, 487.5].forEach((x, i) => { if (s.fair?.[i] != null) put(s.fair[i], x, 143.6, { size: 13, at: "r", f: bold }); });
  (s.signs || []).forEach((g, k) => {
    const pts = g?.lines?.flat() || []; if (!pts.length) return;
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x0), h = Math.max(1, Math.max(...ys) - y0), z = Math.min(112 / w, 25 / h, 0.5), left = (k ? 244.5 : 119.8) - (w * z) / 2, top = 151.2 + (h * z) / 2;
    for (const l of g.lines) p.drawSvgPath(l.map((q, i) => `${i ? "L" : "M"}${((q[0] - x0) * z).toFixed(1)} ${((q[1] - y0) * z).toFixed(1)}`).join(" ") + (l.length === 1 ? " l0.4 0.4" : ""), { x: left, y: top, borderColor: ink, borderWidth: 1.1, borderLineCap: L.LineCapStyle.Round });
  });
  doc.setTitle(clean(["Feuille de match", s.home && `${s.home} - ${s.away}`, s.date].filter(Boolean).join(", "))); return doc.save();
}

/* ---------- their list, scanned or pasted ---------- */
// "7 DUPONT Pablo 55504469" in any order; a scan by columns (all the names, then all the numbers) is put back together.
export function readList(raw) {
  const out = [], names = [], lics = [], cards = (String(raw).match(/N\s*[°ºo]\s*\d{5,8}/g) || []).length > 1;
  for (let l of String(raw || "").split(/\r?\n/)) {
    l = l.replace(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, " ").replace(/capitaine|licence|\bnoms?\b|pr[ée]noms?/gi, " ").replace(/\b(\d{2,3})[ .](\d{3})[ .](\d{3})\b/g, "$1$2$3");
    if (cards && !/N\s*[°ºo]\s*\d{5,8}/.test(l) && /nationalit|n[ée]\(?e?\)? le|omnisport|saison|collectif|\bfoot|^\s*\d{5,}/i.test(l)) continue;
    const lic = (l.match(/(?<!\d)\d{5,8}(?!\d)/g) || []).at(-1) || "", rest = lic ? l.replace(lic, " ") : l;
    const name = rest.replace(/\bN\s*[°º]/g, " ").replace(/[^\p{L}' -]+/gu, " ").replace(/^\s*(?:M|Mr|Mme|Mlle|C)\s+(?=\p{L}{2})/u, "").replace(/\s+/g, " ").replace(/^[\s'-]+|[\s'-]+$/g, ""), n = (rest.match(/(?<!\d)\d{1,2}(?!\d)/) || [])[0] || "", ok = name.replace(/[^\p{L}]/gu, "").length > 2;
    if (ok && lic) out.push({ n, name, lic }); else if (ok) names.push({ n, name, lic: "" }); else if (lic) lics.push(lic);
  }
  names.forEach((x, i) => { x.lic = lics[i] || ""; }); return [...out, ...names];
}

// handwriting: the photo is shared with the admin's own Claude app, and the answer is pasted back. "7 ; DUPONT Pablo ; 0123456 ?"
export const question = (team) => `Voici la photo d'une feuille de match de football, peut-être écrite à la main. Recopie la liste des joueurs, un par ligne, exactement sous cette forme :
NUMÉRO DE MAILLOT ; NOM Prénom ; LICENCE
S'il y a deux équipes, recopie seulement ${team}. Mets le capitaine en premier. Laisse vide ce qui n'est pas écrit. Une licence a en général 7 chiffres, parfois 5 à 8. Ajoute un ? juste après un nom ou une licence que tu lis mal, et n'invente rien. Réponds seulement avec la liste, sans commentaire.`;
export function readAnswer(raw) {
  const l = String(raw || "").split(/\r?\n/).map((x) => x.replace(/^[\s>*•`|-]+|[\s`|]+$/g, "").split(/\s*[;|]\s*/)).filter((x) => x.length >= 3 && /\p{L}{2}/u.test(x[1]) && !/^pr[ée]nom|nom pr[ée]nom/i.test(x[1])); if (!l.length) return readList(raw).map((r) => ({ ...r, sure: true, nameSure: true }));
  return l.map(([n, name, lic]) => { const d = lic.replace(/\D/g, ""); return { n: (n.match(/\d{1,2}/) || [""])[0], name: name.replace(/\?/g, "").trim(), lic: d, sure: !!d && !/\?/.test(lic) && d.length >= 5 && d.length <= 8, nameSure: !/\?/.test(name) }; });
}

/* ---------- who sends it ---------- */
export function sender(home, us, them, pens) {       // the winner, or the home team after a draw
  if (us == null || them == null) return null;
  if (us !== them) return us > them ? "us" : "them";
  if (pens && pens[0] != null && pens[1] != null && pens[0] !== pens[1]) return pens[0] > pens[1] ? "us" : "them";
  return home ? "us" : "them";
}
export const MAIL = "foot@fsgt92.org";

/* ---------- the screen ---------- */
let L = null, template = null, timer = 0, file = null, url = "", run = 0;
const reader = () => import("./scan.js");               // reads the licences on a photo, on this phone
export async function mount(el, X) {                  // X: { m, V, DB, esc, store, toast, copy, gh, slug, kick }
  const { m, V, DB, esc, store, toast } = X, id = `fdm-${m.key}`, cup = m.type === "coupe", opp = m.opp, db = (x) => DB.players.find((p) => p.id === x);
  const num = (p) => (p.kit_gk ? p.kit_gk.number : p.kit?.number) ?? "", full = (p) => `${p.last || ""} ${p.first || ""}`.trim();
  let d; try { d = JSON.parse(store.get(id) || "null"); } catch { /* start again */ }
  d ||= { date: m.date.split("-").reverse().join("/"), day: (String(m.round).match(/\d+\s*(?:er|re|e|ème)?/i) || [m.round || ""])[0].trim(), group: cup ? String(m.no ?? "") : String(V.division || "").split(" - ").at(-1).trim(), ours: null, nums: {}, cap: null, opp: [], score: [null, null], pens: [null, null], checks: {}, fair: {}, obs: "", signs: {} };
  if (!d.opp.length) try { d.opp = JSON.parse(store.get(`fdm-opp-${m.opp_id}`) || "[]"); } catch { /* none */ }
  if (cup && !d.group && m.no) d.group = String(m.no);
  const shots = [], end = X.kick + 48 * 36e5, late = () => Date.now() > end, until = new Date(end).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const active = DB.players.filter((p) => p.active !== false), going = m.squad.slice(0, SQUAD_MAX);
  const ours = () => (d.ours || going).filter(db), captain = () => (ours().includes(d.cap) ? d.cap : ours().find((x) => db(x).captain) || ours()[0]);
  const sorted = () => { const c = captain(); return ours().sort((a, b) => (b === c) - (a === c) || (+numOf(a) || 99) - (+numOf(b) || 99)); }, numOf = (x) => d.nums[x] ?? num(db(x));
  const pair = (us, them) => (m.home ? [us, them] : [them, us]), who = () => sender(m.home, d.score[0], d.score[1], cup ? d.pens : null);
  const data = () => ({ cup, season: V.season, date: d.date, day: d.day, group: d.group, home: m.home ? V.team : opp, away: m.home ? opp : V.team, score: pair(...d.score), pens: d.score[0] === d.score[1] ? pair(...d.pens) : null, rows: pair(sorted().map((x) => ({ n: numOf(x), name: full(db(x)), lic: db(x).licence })), d.opp.filter((r) => r.name || r.lic)), checks: pair(d.checks.us, d.checks.them), fair: pair(d.fair.us, d.fair.them), obs: d.obs, signs: pair(d.signs.us, d.signs.them) });
  const keep = () => { store.set(id, JSON.stringify(d)); if (d.opp.length) store.set(`fdm-opp-${m.opp_id}`, JSON.stringify(d.opp)); later(); };
  // what the captains signed must stay what they signed
  const changed = () => { if (d.signs.us || d.signs.them) { d.signs = {}; toast("La feuille a changé : signatures à refaire", 4500); for (const c of el.querySelectorAll("canvas")) paint(c); } };
  const missing = () => { const l = [], n = ours().length, o = d.opp.filter((r) => r.name || r.lic); if (n < 5) l.push("au moins 5 de nos joueurs"); const nl = ours().filter((x) => !db(x).licence); if (nl.length) l.push(`licence de ${nl.map((x) => db(x).first).join(", ")}`); if (d.score[0] == null || d.score[1] == null) l.push("le score"); else if (cup && d.score[0] === d.score[1] && (d.pens[0] == null || d.pens[1] == null || d.pens[0] === d.pens[1])) l.push("les tirs au but");
    if (d.checks.us?.shown == null || d.checks.us?.checked == null) l.push("notre contrôle des licences"); if (d.fair.us == null) l.push("notre note de fair-play"); if (!d.signs.us) l.push("notre signature");
    if (who() !== "them") { if (o.length < 5) l.push("les joueurs adverses"); else if (o.some((r) => !r.lic || !r.name)) l.push("un nom ou une licence adverse"); if (d.checks.them?.shown == null || d.checks.them?.checked == null) l.push("leur contrôle des licences"); if (d.fair.them == null) l.push("leur note de fair-play"); if (!d.signs.them) l.push("la signature adverse"); } return l; };

  const seg = (k, cur, opts, label) => `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button data-f="set|${k}|${v}" aria-pressed="${String(cur) === String(v)}">${t}</button>`).join("")}</div>`;
  const step = (k, v, label) => `<span class="step" role="group" aria-label="${label}"><button data-f="step|${k}|-1" aria-label="Moins">−</button><output>${v ?? "–"}</output><button data-f="step|${k}|1" aria-label="Plus">+</button></span>`;
  const input = (k, v, label, extra = "") => `<div class="f"><label for="fd-${k}">${label}</label><input id="fd-${k}" data-i="${k}" value="${esc(v)}" ${extra}></div>`;
  const yes = [["true", "Oui"], ["false", "Non"]], five = [0, 1, 2, 3, 4, 5].map((n) => [n, n]);
  const side = (k, title, them) => { const c = d.checks[k] || {}; return `<div class="fd-side"><div class="lab">${title}</div><div class="f"><span>${them} ont présenté leurs licences ?</span>${seg(`shown.${k}`, c.shown, yes, "Licences présentées")}</div><div class="f"><span>Licences vérifiées ?</span>${seg(`checked.${k}`, c.checked, yes, "Licences vérifiées")}</div>${c.shown === false || c.checked === false ? input(`why.${k}`, c.why || "", "Pour quelle raison ?") : ""}<div class="f"><span>Note de fair-play, sur 5</span>${seg(`fair.${k}`, d.fair[k], five, "Fair-play")}</div></div>`; };
  function sendCard() {
    const w = who(), l = missing(), tels = (V.contacts?.[m.opp_id] || []).flatMap((c) => c.tels.filter((t) => /^0[67]/.test(t.replace(/\s/g, ""))).slice(0, 1).map((t) => [c.name, t.replace(/\D/g, "").replace(/^0/, "33")]));
    const hello = `Bonjour, voici la feuille de match ${data().home} - ${data().away} du ${d.date} (${pair(...d.score).join("-")}) avec notre équipe complétée. Il vous reste à remplir votre partie et à la déposer sur le site de la FSGT dans les 48 heures. Merci, bonne soirée ! SLB Clamart`;
    return `<h2 class="fd-h">Envoi</h2>${w === null ? `<p>Saisis le score : je te dirai qui doit envoyer la feuille.</p>` : w === "us" ? (late() ? `<p><b>Les 48 heures sont passées</b> (${esc(until)}). Essaie d'abord le site de la FSGT. S'il ne l'accepte plus, envoie la feuille par e-mail.</p>` : `<p><b>C'est à nous de la déposer</b> sur le site de la FSGT, avant le ${esc(until)}.</p>`) : `<p><b>C'est à ${esc(opp)} de la déposer</b> sur le site de la FSGT. Donne-leur notre partie.</p>`}
      ${l.length ? `<p class="fd-miss">Il manque : ${esc(l.join(", "))}.</p>` : `<p class="st ok">La feuille est complète</p>`}
      ${w === "them" && tels.length ? `<div class="f"><span>1. Ouvre la conversation WhatsApp</span><div class="acts">${tels.map(([n, t]) => `<a class="btn" href="https://wa.me/${t}?text=${encodeURIComponent(hello)}" target="_blank" rel="noopener">${esc(n)}</a>`).join("")}</div></div><div class="lab">2. Envoie-lui le PDF</div>` : w === "us" ? `<div class="lab">1. Enregistre le PDF sur ton téléphone</div><p class="small muted">Sur iPhone : « Enregistrer dans Fichiers ».</p>` : ""}
      <button class="btn ${w ? "gold" : ""}" data-f="share" disabled>Préparation du PDF…</button><a class="link" data-pdf target="_blank" rel="noopener" hidden>Voir le PDF</a>
      ${w === "us" ? `<div class="f"><span>2. Saisis le score et dépose la feuille</span><a class="btn" href="https://www.footfsgtidf.org/connect.php" target="_blank" rel="noopener">Ouvrir le site de la FSGT</a></div>${late() ? `<div class="f"><span>Le site ne l'accepte plus ? Copie l'adresse, puis partage le PDF avec Mail</span><button class="btn" data-f="mail">${MAIL}</button></div>` : ""}` : ""}
      <p class="small muted">Une copie du PDF partagé est gardée dans ton espace privé jusqu'à la fin de la saison.</p>`;
  }
  function draw() {
    const list = ours(), c = captain(), us = pair(0, 1)[0] === 0;
    const pts = (k, arr, l) => { const a = `<div><div class="lab">${esc(V.team)}</div>${step(`${k}.0`, arr[0], `${l} ${esc(V.team)}`)}</div>`, b = `<div><div class="lab">${esc(opp)}</div>${step(`${k}.1`, arr[1], `${l} ${esc(opp)}`)}</div>`; return `<div class="fd-score">${us ? a + b : b + a}</div>`; };
    el.innerHTML = `<div class="stack"><div><button class="link" data-act="back">‹ Retour</button><h1 class="title">Feuille de match</h1><p class="muted">${esc(data().home)} – ${esc(data().away)}</p></div>
      ${cup && !/92|d[ée]partement/i.test(m.comp + m.round) ? `<p class="err">Cette coupe n'est pas la Coupe 92 : la FSGT a peut-être une autre feuille pour elle.</p>` : ""}
      <section class="card"><h2 class="fd-h">Match</h2><div class="fields">${input("date", d.date, "Date")}${input("day", d.day, cup ? "Tour" : "Journée n°")}${input("group", d.group, cup ? "Match n°" : "Groupe")}</div></section>
      <section class="card"><div class="h"><h2 class="fd-h">Nos joueurs</h2><span class="muted">${list.length} sur ${SQUAD_MAX} maximum</span></div>
        <div class="names">${[...active].sort((a, b) => a.first.localeCompare(b.first, "fr")).map((p) => `<button class="name ${list.includes(p.id) ? "ok" : "off"}" data-f="us|${esc(p.id)}" aria-pressed="${list.includes(p.id)}">${esc(p.display || p.first)}</button>`).join("")}</div>
        <p class="small muted">${d.ours ? `<button class="link" data-f="reset">Reprendre les présents du site</button>` : "Repris des présents du site. Touche un nom pour l'ajouter ou l'enlever."}</p>
        ${list.length ? `<div class="f"><label for="fd-cap">Capitaine</label><select id="fd-cap" data-cap>${list.map((x) => `<option value="${esc(x)}" ${x === c ? "selected" : ""}>${esc(full(db(x)))}</option>`).join("")}</select></div>
        <div class="fd-list">${sorted().map((x) => `<div class="fd-us"><input inputmode="numeric" data-i="n.${esc(x)}" value="${esc(numOf(x))}" aria-label="Numéro de ${esc(full(db(x)))}"><b>${esc(full(db(x)))}</b><span class="${db(x).licence ? "muted" : "fd-miss"}">${esc(db(x).licence || "sans licence")}</span></div>`).join("")}</div>` : ""}</section>
      <section class="card"><div class="h"><h2 class="fd-h">Joueurs adverses</h2><span class="muted">${d.opp.length}</span></div>
        <div class="acts"><label class="btn gold">Prendre une photo<input class="vh" type="file" accept="image/*" capture="environment" data-photo></label><label class="btn">Choisir des images<input class="vh" type="file" accept="image/*" multiple data-photo></label></div>
        <p class="small muted">Photographie leurs licences ou leur liste imprimée, bien droite et nette : tout se remplit tout seul, sans quitter ton téléphone. Pour une liste écrite à la main, prends la photo puis touche « Lire avec Claude ».</p>
        <div id="fd-shots">${shotList()}</div>
        ${d.opp.length ? `<div class="fd-list"><div class="fd-row fd-top"><span>N°</span><span>Nom et prénom</span><span>Licence</span><span></span></div>${d.opp.map((r, i) => `<div class="fd-row${r.v ? " fd-doubt" : ""}${r.vn ? " fd-doubtn" : ""}"><input inputmode="numeric" data-i="o.${i}.n" value="${esc(r.n)}" aria-label="Numéro"><input data-i="o.${i}.name" value="${esc(r.name)}" aria-label="Nom et prénom"><input inputmode="numeric" data-i="o.${i}.lic" value="${esc(r.lic)}" aria-label="Licence"><button data-f="del|${i}" aria-label="Enlever">×</button></div>`).join("")}</div>${d.opp.some((r) => r.v || r.vn) ? `<p class="fd-miss">En jaune : lecture incertaine. Compare avec la photo et corrige si besoin. Touche la case une fois vérifiée.</p>` : ""}<p class="small muted">Vérifie chaque licence. La première ligne est leur capitaine. <button class="link" data-f="cap">Choisir un autre capitaine</button></p>` : ""}
        <button class="link" data-f="add">+ Ajouter un joueur à la main</button>
        <details class="fd-paste"><summary>Coller une liste en texte</summary><div class="f"><label for="fd-scan">Un joueur par ligne</label><textarea id="fd-scan" rows="3" placeholder="NOM Prénom 0123456"></textarea></div><button class="btn" data-f="read">Lire la liste</button></details></section>
      <section class="card"><h2 class="fd-h">Score</h2>${pts("score", d.score, "Buts")}${cup && d.score[0] != null && d.score[0] === d.score[1] ? `<div class="lab">Tirs au but</div>${pts("pens", d.pens, "Tirs au but")}` : ""}</section></div>
    <div class="stack"><section class="card"><h2 class="fd-h">Contrôle et fair-play</h2>${side("us", `Rempli par nous`, "Les adversaires")}${side("them", `Rempli par ${esc(opp)}`, "Nos joueurs")}</section>
      <section class="card"><h2 class="fd-h">Observations</h2><div class="f"><label for="fd-obs">Réclamations, réserves (facultatif)</label><textarea id="fd-obs" data-i="obs" rows="2">${esc(d.obs)}</textarea></div></section>
      <section class="card"><h2 class="fd-h">Signatures</h2>${[["us", `Notre capitaine${c ? `, ${esc(full(db(c)))}` : ""}`], ["them", `Capitaine de ${esc(opp)}`]].map(([k, t]) => `<div><div class="h"><span class="lab">${t}</span><button class="link" data-f="clear|${k}">Effacer</button></div><canvas class="fd-sign" data-sign="${k}" aria-label="Signature : ${t}"></canvas></div>`).join("")}<p class="small muted">Signe avec le doigt. Si le score ou une équipe change ensuite, il faudra signer à nouveau.</p></section>
      <section class="card" id="fd-send">${sendCard()}</section></div>`;
    for (const cv of el.querySelectorAll("canvas")) { paint(cv); pen(cv); }
    later();
  }
  /* photos of their licences: read here, shown for checking, never kept */
  function shotList() { return shots.map((s, i) => `<div class="fd-photo"><button class="fd-shot ${s.big ? "big" : ""}" data-f="shot|${i}" aria-label="Agrandir la photo"><img src="${s.url}" alt=""><span class="${s.bad ? "fd-miss" : ""}">${esc(s.text)}</span></button><button class="fd-drop" data-f="drop|${i}" aria-label="Supprimer la photo">×</button>${s.busy ? "" : s.sent ? `<div class="fd-ask"><p class="small">Dans Claude : colle la consigne (déjà copiée), envoie, puis copie la réponse et reviens ici.</p><div class="acts"><button class="btn gold" data-f="answer|${i}">Coller la réponse</button><button class="link" data-f="claude|${i}">Recommencer</button></div></div>` : `<div class="fd-ask"><button class="${s.none ? "btn gold" : "link"}" data-f="claude|${i}">${s.none ? "Lire avec Claude" : "Mal lu ? Lire avec Claude"}</button></div>`}</div>`).join(""); }
  const showShots = () => { const b = el.querySelector("#fd-shots"); if (b) b.innerHTML = shotList(); };
  function take(l) {                                    // adds what was read, without doubling a player already there
    const same = (a, b) => a && b && a.normalize("NFD").replace(/[^a-z]/gi, "").toUpperCase() === b.normalize("NFD").replace(/[^a-z]/gi, "").toUpperCase(); let added = 0, full = false;
    const mine = new Set(DB.players.map((p) => p.licence).filter(Boolean)); if (l.some((r) => !mine.has(r.lic))) l = l.filter((r) => !mine.has(r.lic));      // a sheet with both teams: ours is already there
    for (const r of l) {
      const old = d.opp.find((x) => (r.lic && x.lic === r.lic) || same(x.name, r.name));
      if (old) { if (!old.name || (old.vn && r.nameSure)) { old.name = r.name; if (r.nameSure) delete old.vn; } old.n ||= r.n || ""; if (!old.lic || (old.v && r.sure)) { old.lic = r.lic; if (r.sure) delete old.v; else old.v = 1; } else if (r.sure && old.lic === r.lic) delete old.v; }
      else if (d.opp.length >= SQUAD_MAX) full = true; else { d.opp.push({ n: r.n || "", name: r.name, lic: r.lic, ...(r.sure ? {} : { v: 1 }), ...(r.nameSure ? {} : { vn: 1 }) }); added++; }
    }
    return { added, full };
  }
  const tell = (s, l) => { const k = l.filter((r) => !r.sure || !r.nameSure || !r.name).length; s.none = false; s.bad = k > 0; s.text = l.length > 2 ? `${l.length} joueurs lus${k ? `, dont ${k} à vérifier` : ""}` : l.map((r) => `${r.name || "Nom illisible"}, ${r.lic}${r.sure && r.nameSure ? "" : " (à vérifier)"}`).join(" · "); };
  function answer(raw, s) {                             // what Claude wrote, pasted back
    if (/Recopie la liste des joueurs/.test(raw)) return toast("C'est la consigne : copie d'abord la réponse de Claude", 4500); const l = readAnswer(raw).filter((r) => r.name || r.lic); if (!l.length) return toast("Aucun joueur reconnu dans ce texte", 4000);
    const { added, full } = take(l); if (s) { s.sent = false; tell(s, l); } changed(); keep(); const y = window.scrollY; draw(); window.scrollTo(0, y); toast(full ? `${SQUAD_MAX} joueurs maximum` : `${added} joueur${added > 1 ? "s" : ""} ajouté${added > 1 ? "s" : ""} : vérifie les licences`, 4000);
  }
  let queue = Promise.resolve();
  function photos(files, again) {
    for (const f of files) {
      const s = again || { url: URL.createObjectURL(f) }; s.text = "Lecture en cours…"; s.bad = false; s.retry = null; s.busy = true; s.file = f; if (!again) shots.push(s); showShots();
      queue = queue.then(async () => {
        if (s.gone) return;
        let l = []; try { l = await (await reader()).readPhoto(f); } catch (e) { s.bad = true; s.retry = f; s.text = `Lecture impossible : ${e?.message || e}. Touche la photo pour réessayer.`; }
        s.busy = false;
        if (!el.isConnected || s.gone) return;            // deleted while it was being read: nothing is added
        if (!l.length) { s.bad = true; if (/en cours/.test(s.text)) { s.none = true; s.text = "Rien de lisible ici. Photo floue : reprends-la de plus près, bien droite. Écriture à la main : utilise Claude."; } return showShots(); }
        const before = JSON.stringify(d.opp), { full } = take(l); tell(s, l);
        if (before !== JSON.stringify(d.opp)) { changed(); keep(); const y = window.scrollY; draw(); window.scrollTo(0, y); } else showShots(); if (full) toast(`${SQUAD_MAX} joueurs maximum`);
      });
    }
  }
  const refreshSend = () => { const s = el.querySelector("#fd-send"); if (s) s.innerHTML = sendCard(); ready(); };
  /* signatures: strokes, not pictures, so they stay sharp in the PDF */
  function paint(cv) {
    const w = cv.clientWidth, h = cv.clientHeight, z = window.devicePixelRatio || 1; cv.width = w * z; cv.height = h * z; const g = cv.getContext("2d"), s = d.signs[cv.dataset.sign]; g.scale(z, z); g.lineWidth = 2.4; g.lineCap = g.lineJoin = "round"; g.strokeStyle = "#101a6e";
    if (!s) return; const k = Math.min(w / s.w, h / s.h); for (const l of s.lines) { g.beginPath(); l.forEach((q, i) => g[i ? "lineTo" : "moveTo"](q[0] * k, q[1] * k)); if (l.length === 1) g.lineTo(l[0][0] * k + 0.5, l[0][1] * k); g.stroke(); }
  }
  function pen(cv) {
    let line = null; const at = (e) => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * 10) / 10, Math.round((e.clientY - r.top) * 10) / 10]; }, k = cv.dataset.sign;
    cv.addEventListener("pointerdown", (e) => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch { /* fine without */ } let s = d.signs[k]; if (!s || s.w !== cv.clientWidth) s = d.signs[k] = { w: cv.clientWidth, h: cv.clientHeight, lines: [] }; s.lines.push(line = [at(e)]); paint(cv); });
    cv.addEventListener("pointermove", (e) => { if (!line) return; const q = at(e), a = line.at(-1); if (Math.hypot(q[0] - a[0], q[1] - a[1]) < 1.5) return; line.push(q); const g = cv.getContext("2d"); g.beginPath(); g.moveTo(...a); g.lineTo(...q); g.stroke(); });
    for (const t of ["pointerup", "pointercancel"]) cv.addEventListener(t, () => { if (!line) return; line = null; keep(); refreshSend(); });
  }
  /* the PDF is made ahead of time: iPhones only open the share window straight after a tap */
  function ready() {
    const b = el.querySelector('[data-f="share"]'), a = el.querySelector("[data-pdf]"); if (!b) return; const share = file && navigator.canShare?.({ files: [file] });
    b.disabled = !file; b.textContent = file ? (share ? (who() === "us" ? "Enregistrer ou partager le PDF" : "Envoyer le PDF") : "Télécharger le PDF") : "Préparation du PDF…"; if (a) { a.hidden = !file; if (file) a.href = url; }
  }
  function later() {
    clearTimeout(timer); file = null; ready(); const mine = ++run;
    timer = setTimeout(async () => {
      try {
        L ||= await import("./pdf-lib.js"); template ||= await fetch("fdm-92.pdf").then((r) => { if (!r.ok) throw new Error("modèle introuvable"); return r.arrayBuffer(); });
        const bytes = await fillSheet(L, template, data()); if (mine !== run || !el.isConnected) return;
        file = new File([bytes], `FDM_${X.slug(data().home)}_${X.slug(data().away)}_${d.date.replace(/\D+/g, "-")}.pdf`, { type: "application/pdf" }); if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(file); ready();
      } catch (e) { const b = el.querySelector('[data-f="share"]'); if (b && mine === run) b.textContent = `PDF impossible : ${e.message}`; }
    }, 450);
  }
  async function archive(f) {                          // the regulation asks to keep the sheet until the end of the season
    try {
      const path = `/contents/football/fdm/${X.slug(`${m.date}-${opp}`)}.pdf`, b = new Uint8Array(await f.arrayBuffer()); let s = "", sha; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
      try { sha = (await X.gh(path)).sha; } catch (e) { if (e.status !== 404) throw e; }
      await X.gh(path, { method: "PUT", body: JSON.stringify({ message: `Feuille de match ${opp}`, content: btoa(s), ...(sha ? { sha } : {}) }) }); toast("Copie gardée dans ton espace privé");
    } catch (e) { toast(`Copie non gardée : ${e.message}`, 5000); }
  }
  el.onclick = async (e) => {
    const b = e.target.closest("[data-f]"); if (!b) return; const [k, a, v] = b.dataset.f.split("|"), y = window.scrollY, again = () => { keep(); draw(); window.scrollTo(0, y); };
    if (k === "us") { const l = [...ours()]; if (!l.includes(a) && l.length >= SQUAD_MAX) return toast(`${SQUAD_MAX} joueurs maximum`); d.ours = l.includes(a) ? l.filter((x) => x !== a) : [...l, a]; changed(); return again(); }
    if (k === "reset") { d.ours = null; changed(); return again(); }
    if (k === "read") return answer(el.querySelector("#fd-scan").value);
    if (k === "claude") {
      const s = shots[+a], ask = question(opp), copied = navigator.clipboard?.writeText(ask).then(() => true, () => false); s.sent = true;
      if (navigator.canShare?.({ files: [s.file] })) { try { await navigator.share({ files: [s.file] }); } catch (x) { if (x.name === "AbortError") s.sent = false; else toast(`Partage impossible : ${x.message}`, 5000); } } else window.open("https://claude.ai/new", "_blank", "noopener");
      if (!(await copied)) X.copy(ask, "Consigne copiée"); return showShots();
    }
    if (k === "answer") { let raw; try { raw = await navigator.clipboard.readText(); } catch { const p = el.querySelector(".fd-paste"); p.open = true; p.querySelector("textarea").focus(); return toast("Colle la réponse dans ce cadre, puis « Lire la liste »", 5000); } return answer(raw, shots[+a]); }
    if (k === "drop") { const [s] = shots.splice(+a, 1); s.gone = true; URL.revokeObjectURL(s.url); return showShots(); }      // the players already read stay in the list
    if (k === "shot") { if (shots[+a].retry) return photos([shots[+a].retry], shots[+a]); shots[+a].big = !shots[+a].big; return showShots(); }
    if (k === "add") { if (d.opp.length >= SQUAD_MAX) return toast(`${SQUAD_MAX} joueurs maximum`); d.opp.push({ n: "", name: "", lic: "" }); again(); return el.querySelector(`[data-i="o.${d.opp.length - 1}.name"]`)?.focus(); }
    if (k === "del") { d.opp.splice(+a, 1); if (!d.opp.length) store.set(`fdm-opp-${m.opp_id}`, null); changed(); return again(); }
    if (k === "cap") { d.opp.push(d.opp.shift()); changed(); return again(); }
    if (k === "step") { const [f, i] = a.split("."), cur = d[f][+i]; d[f][+i] = cur == null ? (+v > 0 ? 1 : 0) : Math.min(30, Math.max(0, cur + +v)); if (f === "score") for (const j of [0, 1]) d.score[j] ??= 0; if (d.score[0] !== d.score[1]) d.pens = [null, null]; changed(); return again(); }
    if (k === "set") { const [f, w] = a.split("."); if (f === "fair") d.fair[w] = d.fair[w] === +v ? null : +v; else { const c = (d.checks[w] ||= {}), n = v === "true"; c[f] = c[f] === n ? null : n; } return again(); }
    if (k === "clear") { delete d.signs[a]; paint(el.querySelector(`[data-sign="${a}"]`)); keep(); return refreshSend(); }
    if (k === "mail") return X.copy(MAIL, "Adresse copiée");
    if (k === "share" && file) {
      const f = file; if (!navigator.canShare?.({ files: [f] })) { Object.assign(document.createElement("a"), { href: url, download: f.name }).click(); return archive(f); }
      try { await navigator.share({ files: [f] }); } catch (x) { if (x.name === "AbortError") return; return toast(`Partage impossible : ${x.message}`, 5000); } return archive(f);
    }
  };
  el.oninput = (e) => {
    const k = e.target.dataset.i; if (!k) return; const v = e.target.value, [a, b, c] = k.split(".");
    if (a === "o") { d.opp[+b][c] = v.trim(); if (c === "lic") delete d.opp[+b].v; if (c === "name") delete d.opp[+b].vn; changed(); } else if (a === "n") { d.nums[b] = v.trim(); changed(); } else if (a === "why") (d.checks[b] ||= {}).why = v; else d[a] = v;
    keep(); refreshSend();
  };
  el.addEventListener("focusin", (e) => { const [, i, c] = /^o\.(\d+)\.(lic|name)$/.exec(e.target.dataset?.i || "") || [], r = i && d.opp[+i], v = c === "lic" ? "v" : "vn"; if (r?.[v]) { delete r[v]; e.target.closest(".fd-row").classList.remove(c === "lic" ? "fd-doubt" : "fd-doubtn"); keep(); } });      // looked at: no longer in yellow
  el.onchange = (e) => { if (e.target.dataset.photo !== undefined) { const l = [...e.target.files]; e.target.value = ""; return photos(l); } if (e.target.dataset.cap === undefined) return; d.cap = e.target.value; changed(); keep(); const y = window.scrollY; draw(); window.scrollTo(0, y); };
  draw(); reader().then((r) => r.warm()).catch(() => { /* tried again with the first photo */ });
}
