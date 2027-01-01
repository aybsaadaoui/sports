import { buildView, unknownVoters, openView, newCode, codeFrom, migrate, displayName, slug, KIT_STATUS, ANSWERS, kickoffMs, openBytes, FORMATIONS, SQUAD, spotsOf, lineupOf, shirtsOf, seasonDates } from "./shared.js";
import { DEPS, project } from "./idf.js";
import qrcode from "./qr.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
const store = {
  get(k) { try { return localStorage.getItem("clamart-" + k); } catch { return null; } },
  set(k, v) { try { v === null ? localStorage.removeItem("clamart-" + k) : localStorage.setItem("clamart-" + k, v); } catch { /* private mode */ } },
};

let V = null;               // what everyone sees
let me = null;              // player id of this phone
let DB = null, LEAGUE = null, dbSha = null;   // admin only
let admin = null;           // { repo, token }
try { admin = JSON.parse(store.get("admin") || "null"); } catch { /* ignore */ }
let page = "home", matchTab = "games", failed = "", teamId = null, tourId = null, viewAs = false;
let archive = null;          // a finished season is on screen: { V, DB, page } to come back to
const trail = [];            // pages behind a team page, for "Retour"

/* ---------- dates ---------- */
const D = (s) => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d); };
const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fmt = (s, o) => D(s).toLocaleDateString("fr-FR", o);
const longDay = (s) => fmt(s, { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase());
const shortDay = (s) => fmt(s, { day: "numeric", month: "short" });
const daysTo = (s) => Math.round((D(s) - today()) / 864e5);
const inDays = (s) => { const n = daysTo(s); return n === 0 ? "Aujourd'hui" : n === 1 ? "Demain" : n > 0 ? `Dans ${n} jours` : `Il y a ${-n} j`; };
const hour = (t) => (t ? t.replace(":", "h") : "Heure à confirmer");
const euro = (n) => `${Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} €`;

/* ---------- pieces ---------- */
const player = (id) => V.players.find((p) => p.id === id);
const byName = (a, b) => a.name.localeCompare(b.name, "fr");
let uid = 0;
function jersey(num, kind = "home") {
  const c = { home: ["#1a1f9e", "#2239ff", "#fff", "#1a1f9e"], away: ["#fff", "#fff", "#1c2fa0", "#1c2fa0"], gk: ["#0e5a30", "#77c443", "#fff", "#0e5a30"], tbd: ["none", "none", "#fff", "none"] }[kind];
  const id = "j" + ++uid, body = "M31 9 8 21l8 23 11-5v54h46V39l11 5 8-23L69 9c-6 9-32 9-38 0Z";
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><clipPath id="${id}"><path d="${body}"/></clipPath><g clip-path="url(#${id})">
    <path d="M0 0h100v100H0z" fill="${c[0]}"/><path d="M24 0h20l11 47-31-12zM52 60l26 11v26H72z" fill="${c[1]}"/>
    ${kind === "away" ? `<path d="M31 9c6 9 32 9 38 0M6 15.200 18 49.800M94 15.200 82 49.800" fill="none" stroke="${c[3]}" stroke-width="5.500"/>` : ""}</g>
    <text x="50" y="68" text-anchor="middle" font-family="Saira Extra Condensed,Arial Narrow,sans-serif" font-weight="800" font-size="42" fill="${c[2]}">${esc(num ?? "")}</text>${kind === "tbd" ? `<path d="${body}" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="9 6"/>` : ""}</svg>`;
}
/* portraits: encrypted files, opened on this phone; the jersey shows until then, or if there is none */
const faces = {};                          // player id -> picture address, or null when it could not be opened
const face = (p, cls = "") => `<span class="face ${cls}" data-face="${esc(p.id)}">${faces[p.id] ? `<img src="${faces[p.id]}" alt="">` : jersey(p.gk ? p.gk_number : p.number, p.gk ? "gk" : "home")}</span>`;
async function loadFaces() {
  const ph = V?.portraits; if (!ph) return;
  await Promise.all([...new Set([...document.querySelectorAll("[data-face]")].map((e) => e.dataset.face))].filter((id) => ph.files[id] && faces[id] === undefined).map(async (id) => {
    faces[id] = null;
    try {
      const r = await fetch(`p/${ph.files[id]}.bin`); if (!r.ok) throw new Error(r.status);
      faces[id] = URL.createObjectURL(new Blob([await openBytes(ph.key, new Uint8Array(await r.arrayBuffer()))], { type: "image/webp" }));
      for (const e of document.querySelectorAll(`[data-face="${CSS.escape(id)}"]`)) e.innerHTML = `<img src="${faces[id]}" alt="">`;
    } catch { faces[id] = undefined; /* try again next time */ }
  }));
}
const JERSEY = { home: "Maillot bleu", away: "Maillot blanc" };
/* an opponent's shirt: plain, striped, or half and half */
function theirShirt({ colours: [a = "#7d88a8", b], stripes, label }) {
  const id = "o" + ++uid, body = "M31 9 8 21l8 23 11-5v54h46V39l11 5 8-23L69 9c-6 9-32 9-38 0Z", dark = [a, b].filter(Boolean).every((c) => { const n = parseInt(c.slice(1), 16); return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 < 120; });
  return `<span class="tee"><span class="kt ${dark ? "home" : ""}"><svg viewBox="0 0 100 100" aria-hidden="true"><clipPath id="${id}"><path d="${body}"/></clipPath><g clip-path="url(#${id})"><path d="M0 0h100v100H0z" fill="${a}"/>${b ? `<path d="${stripes ? "M14 0h9v100h-9zM32 0h9v100h-9zM50 0h9v100h-9zM68 0h9v100h-9zM86 0h9v100h-9z" : "M50 0h50v100H50z"}" fill="${b}"/>` : ""}</g><path d="${body}" fill="none" stroke="#8a93ad" stroke-width="2.500"/></svg></span><small>${esc(label)}</small></span>`;
}
// our shirt (the admin taps the one we wear, and taps it again to undo) next to theirs, for information
function shirtRow(m, attr) {
  const ours = attr ? ["home", "away"].map((k) => `<button class="tee" ${attr(m.jersey === k ? "" : k)} aria-pressed="${m.jersey === k}" aria-label="${JERSEY[k]}"><span class="kt ${k}">${jersey("", k)}</span><small>${k === "home" ? "Bleu" : "Blanc"}</small></button>`).join("")
    : `<span class="tee"><span class="kt ${m.jersey || "tbd"}">${jersey(m.jersey ? "" : "?", m.jersey || "tbd")}</span><small>${m.jersey === "home" ? "Bleu" : m.jersey ? "Blanc" : "À confirmer"}</small></span>`, theirs = shirtsOf(m.opp_colours);
  return `<div class="shirts"><div><div class="lab">Notre maillot${attr && !m.jersey ? " : à choisir" : ""}</div><div class="tees ${m.jersey ? "set" : ""}">${ours}</div></div>
    <div><div class="lab">Maillot adversaire</div>${theirs.length ? `<div class="tees">${theirs.map(theirShirt).join("")}</div>` : `<p class="small muted">Non indiqué par la FSGT</p>`}</div></div>`;
}
const tick = `<svg viewBox="0 0 24 24"><path d="m5 13 5 5 9-11"/></svg>`;
const form = (f) => `<span class="form" aria-label="Derniers résultats">${f.map((r) => `<i class="${r}">${r}</i>`).join("")}</span>`;
const nameTag = (p, cls, extra = "") => `<${extra ? "button" : "span"} class="name ${cls}${p.id === me ? " me" : ""}" ${extra}>${esc(p.name)}</${extra ? "button" : "span"}>`;
const meter = (n, t) => `<div class="meter"><i style="width:${t ? Math.round((100 * n) / t) : 0}%"></i></div>`;
const head = (t, right = "") => `<div class="h"><h2>${t}</h2>${right}</div>`;
const go = (l) => `<div class="acts"><a class="btn ghost" href="${esc(l.waze)}" target="_blank" rel="noopener">Waze</a><a class="btn ghost" href="${esc(l.maps)}" target="_blank" rel="noopener">Google Maps</a></div>`;
function toast(m, ms = 2600) { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), ms); }

/* ---------- pages ---------- */
const PAGES = [
  ["home", "Accueil", `<path d="m3 11 9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>`],
  ["games", "Matchs", `<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>`],
  ["squad", "Équipe", `<path d="M8 4 3 7l2 5 2.5-1V20h9v-9l2.500 1 2-5-5-3c-1.500 2.500-6.500 2.500-8 0Z"/>`],
  ["tour", "Tournois", `<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3.500 5M17 6h3c0 3-1 5-3.500 5M12 14v4M8 21h8M10 18h4v3h-4z"/>`],
  ["more", "Plus", `<path d="M4 7h16M4 12h16M4 17h16"/>`],
];
const SUB = { fees: "more", venues: "more", kit: "more", settings: "more", team: "games", lineup: "games", fdm: "games" };

const record = (l) => `${l.filter((m) => m.res === "V").length} V, ${l.filter((m) => m.res === "N").length} N, ${l.filter((m) => m.res === "D").length} D`;
const when = (t) => (t ? new Date(t).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

function pageSquad() {
  const list = [...V.players].sort((a, b) => (b.gk - a.gk) || (a.number ?? 99) - (b.number ?? 99));
  return `<div class="h span"><h2>Équipe</h2>${DB ? `<button class="btn gold" data-act="add-player">Ajouter un joueur</button>` : `<span class="muted">${list.length} joueurs</span>`}</div>
    <div class="squad span">${list.map((p) => `<button class="pl${p.id === me ? " me" : ""}" data-player="${esc(p.id)}">${face(p)}<b>${esc(p.name)} <i>${esc(p.gk ? p.gk_number : p.number ?? "")}</i></b>
      <span>${esc(POS[p.position] || p.position || "Poste à définir")}</span></button>`).join("")}</div>${DB ? licenceTable() : ""}`;
}
// admin only: licence numbers are not in the data the players receive
function licenceTable() {
  const l = DB.players.filter((p) => p.active !== false).sort((a, b) => String(a.last || "").localeCompare(String(b.last || ""), "fr") || String(a.first || "").localeCompare(String(b.first || ""), "fr"));
  return `<section class="card flush span">${head("Licences", `<span class="small muted">Visible par toi seul</span>`)}<table class="lics"><thead><tr><th>Nom</th><th>Prénom</th><th>N° de licence</th></tr></thead><tbody>${l.map((p) => `<tr data-player="${esc(p.id)}" tabindex="0"><td>${esc(p.last || "–")}</td><td>${esc(p.first || "–")}</td><td>${p.licence ? esc(p.licence) : `<span class="gold">Manquant</span>`}</td></tr>`).join("")}</tbody></table></section>`;
}
const POS = { "Goalkeeper": "Gardien", "Right back": "Arrière droit", "Left back": "Arrière gauche", "Center back": "Défenseur central", "Midfielder": "Milieu", "Forward": "Attaquant" };

const SPOTS = ["#ffb21c", "#36d08a", "#ff7a82", "#6fb4ff", "#ff8fc4", "#bda0ff", "#4fdde6", "#ff9a55", "#d7f04a", "#ffffff"];
let mapZone = "near";
function regionMap(list) {
  const spots = list.map(([k, v], i) => ({ k, v, i, p: v.lat ? project(v.lon, v.lat) : null })).filter((s) => s.p);
  if (!spots.length) return "";
  let box = [0, 0, 160, 132];                           // the whole region, in km
  if (mapZone === "near") {
    const X = spots.map((s) => s.p[0]), Y = spots.map((s) => s.p[1]), w = Math.max(24, Math.max(...X) - Math.min(...X) + 12, (Math.max(...Y) - Math.min(...Y) + 9) / 0.9);
    box = [(Math.min(...X) + Math.max(...X) - w) / 2, (Math.min(...Y) + Math.max(...Y) - w * 0.9) / 2, w, w * 0.9];
  }
  const u = box[2] / 360, near = mapZone === "near";     // u: one screen pixel, so dots keep their size
  if (near) for (let r = 0; r < 20; r++) for (const a of spots) for (const b of spots) {      // nudge apart dots that would overlap
    const dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1], d = Math.hypot(dx, dy), gap = 21 * u;
    if (a !== b && d < gap) { const k = (gap - d) / 2, x = d ? dx / d : 1, y = d ? dy / d : 0; a.p = [a.p[0] - x * k, a.p[1] - y * k]; b.p = [b.p[0] + x * k, b.p[1] + y * k]; }
  }
  const seen = (c) => c[0] > box[0] + 14 * u && c[0] < box[0] + box[2] - 14 * u && c[1] > box[1] + 12 * u && c[1] < box[1] + box[3] - 12 * u;
  const names = DEPS.filter((d) => seen(d.c)).map((d) => `<text x="${d.c[0]}" y="${d.c[1]}" font-size="${(d.code === "75" ? 13 : 12) * u}">${near || ["77", "78", "91", "95"].includes(d.code) ? esc(d.name) : d.code}</text>`).join("");
  const dots = [...spots].reverse().map((s) => `<g data-spot="${esc(s.k)}" tabindex="0" role="button" aria-label="${esc(s.v.name)}"><circle cx="${s.p[0]}" cy="${s.p[1]}" r="${16 * u}" fill="transparent"/><circle cx="${s.p[0]}" cy="${s.p[1]}" r="${(near ? 9 : 4.5) * u}" fill="${SPOTS[s.i % SPOTS.length]}" stroke="#050b24" stroke-width="${1.6 * u}"/>${near ? `<text class="n" x="${s.p[0]}" y="${s.p[1]}" font-size="${12 * u}">${s.i + 1}</text>` : ""}</g>`).join("");
  return `<section class="card span mapcard"><div class="bar">${toggle("zone", mapZone, [["near", "Autour de Paris"], ["all", "Île-de-France"]])}</div>
    <svg class="region" viewBox="${box.map((x) => x.toFixed(2)).join(" ")}" role="group" aria-label="Carte des terrains">${DEPS.map((d) => `<path d="${d.d}" class="${d.code === "75" ? "paris" : ""}" stroke-width="${1.3 * u}"/>`).join("")}${names}${dots}</svg>
    <p class="small muted">Touche un point pour voir le terrain. Fond de carte : IGN.</p></section>`;
}
function pageVenues() {
  const list = Object.entries(V.venues).sort((a, b) => a[1].name.localeCompare(b[1].name, "fr"));
  const next = (k) => V.matches.find((m) => m.venue === k && !m.res);
  return `<div class="h span"><h2>Terrains</h2>${DB ? `<button class="btn gold" data-act="add-venue">Ajouter</button>` : ""}</div>${regionMap(list)}
    ${list.map(([k, v], i) => { const n = next(k); return `<section class="card" id="v-${esc(k)}"><div class="vh"><span class="spot" style="background:${SPOTS[i % SPOTS.length]}">${i + 1}</span><div><div class="t" style="font-weight:700;font-size:18px">${esc(v.name)}</div><p class="muted">${esc(v.address)}</p></div></div>
      ${v.surface || n ? `<p class="small">${[v.surface && `Surface : ${v.surface.toLowerCase()}`, n && `Prochain match : ${shortDay(n.date)}, ${n.opp}`].filter(Boolean).map(esc).join("<br>")}</p>` : ""}${v.notes ? `<p>${esc(v.notes)}</p>` : ""}
      ${go(v)}${DB ? `<button class="link" data-venue="${esc(k)}">Modifier l'adresse ou ajouter une note</button>` : ""}</section>`; }).join("")}`;
}
/* who comes, and how early they answer */
function presenceCards(list) {
  const rate = V.players.map((p) => { const y = list.filter((m) => m.res && m.presence.yes.includes(p.id)).length, n = list.filter((m) => m.res && m.presence.no.includes(p.id)).length; return { p, y, t: y + n, r: y + n ? y / (y + n) : 0 }; }).filter((x) => x.t).sort((a, b) => b.r - a.r || b.y - a.y || byName(a.p, b.p));
  const tracked = list.filter((m) => Object.keys(m.when).length), over = (m) => m.res || daysTo(m.date) < 0;
  const ans = V.players.map((p) => ({ p, c: ANSWERS.map(([k]) => tracked.filter((m) => m.when[p.id] === k).length), none: tracked.filter((m) => over(m) && !m.when[p.id]).length })).sort((a, b) => b.c[0] - a.c[0] || b.c[1] - a.c[1] || a.none - b.none || b.c[2] - a.c[2] || byName(a.p, b.p));
  return `<section class="card flush">${head("Présence")}${rate.length ? rate.map((x) => `<div class="att${x.p.id === me ? " me" : ""}"><b>${esc(x.p.name)}</b>${meter(x.y, x.t)}<span class="num">${x.y}/${x.t}</span></div>`).join("") + `<p class="small muted" style="padding:10px 16px 14px">Matchs où le joueur était présent, sur ceux où sa présence est connue.</p>` : `<p class="empty">Aucune présence saisie.</p>`}</section>
    <section class="card flush">${head("Rapidité de réponse")}${tracked.length ? `<div class="tablewrap"><table><thead><tr><th></th><th>Joueur</th>${ANSWERS.map(([, l]) => `<th>${l}</th>`).join("")}<th>Rien</th></tr></thead><tbody>${ans.map((x, i) => `<tr class="${x.p.id === me ? "us" : ""}"><td>${i + 1}</td><td>${esc(x.p.name)}</td>${x.c.map((n) => `<td>${n}</td>`).join("")}<td>${x.none}</td></tr>`).join("")}</tbody></table></div><p class="small muted" style="padding:10px 16px 14px">Combien de temps avant le coup d'envoi chacun a répondu. Le dernier changement compte.</p>`
      : `<p class="empty">Démarre avec le prochain match : plus de 48h avant, entre 24h et 48h, ou moins de 24h.</p>`}</section>`;
}

/* ---------- admin pages ---------- */

/* ---------- render ---------- */
function locked() {
  return `<div class="lock span"><img src="logo-512.png" alt="Écusson SLB Clamart Sports"><h1>Espace équipe</h1>
    <p>${failed ? esc(failed) : "Ouvre le lien personnel que tu as reçu sur WhatsApp pour entrer."}</p><button class="link" data-act="admin">Administration</button></div>`;
}

/* ---------- sheet + forms ---------- */
let onSave = null;
function sheet(title, body) {
  $("#sheet").innerHTML = `<div class="h"><h2>${title}</h2><button data-act="close" aria-label="Fermer">×</button></div>${body}`;
  loadFaces();
  $("#sheet").classList.add("on"); $("#scrim").classList.add("on"); $("#sheet").scrollTop = 0;
}
function closeSheet() { $("#sheet").classList.remove("on"); $("#scrim").classList.remove("on"); onSave = null; }
function field([k, label, type, val, extra]) {
  const id = "f-" + k.replace(/\W/g, "-");
  if (type === "check") return `<div class="f sw full"><label for="${id}">${label}</label><input type="checkbox" id="${id}" name="${k}" ${val ? "checked" : ""}></div>${extra?.hint ? `<p class="small muted full">${extra.hint}</p>` : ""}`;
  const cls = `f${extra?.full || type === "area" ? " full" : ""}`;
  if (type === "select") return `<div class="${cls}"><label for="${id}">${label}</label><select id="${id}" name="${k}">${extra.options.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(val ?? "") ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>`;
  if (type === "area") return `<div class="${cls}"><label for="${id}">${label}</label><textarea id="${id}" name="${k}" rows="3">${esc(val)}</textarea></div>`;
  return `<div class="${cls}"><label for="${id}">${label}</label><input id="${id}" name="${k}" type="${type}" value="${esc(val)}" ${type === "number" ? `inputmode="decimal" step="any"` : ""} autocomplete="off"></div>`;
}
function formSheet(title, groups, save, danger) {
  sheet(title, `<form id="form" style="display:grid;gap:18px">${groups.map(([t, fs]) => (t ? `<fieldset><legend>${t}</legend><div class="fields">${fs.map(field).join("")}</div></fieldset>` : `<div class="fields">${fs.map(field).join("")}</div>`)).join("")}
    <div class="acts"><button class="btn main" style="flex:1">Enregistrer</button>${danger ? `<button type="button" class="btn bad" data-act="danger">${danger[0]}</button>` : ""}</div></form>`);
  onSave = (data) => save(data); onSave.danger = danger?.[1];
}

/* ---------- match, player ---------- */
// 06 12 34 56 78, +33 6 12 34 56 78 or 0033612345678 -> 33612345678
function phoneOf(s) { const n = String(s || "").replace(/\(0\)/g, "").replace(/[^\d+]/g, "").replace(/^\+/, "").replace(/^00/, ""); return /^0\d{9}$/.test(n) ? "33" + n.slice(1) : n; }
function mark(what, id, on) {
  const s = ((DB[what] ||= {})[DB.settings.season] ||= {});
  if (on) s[id] ||= iso(new Date()); else delete s[id];
}

function pageHome() {
  const next = V.matches.find((m) => !m.res && m.date && daysTo(m.date) >= 0);
  const last = [...V.matches].reverse().find((m) => m.res);
  const us = V.table.find((t) => t.us);
  let h = next ? hero(next) : `<div class="card span"><p>Aucun match à venir pour le moment.</p></div>`;
  if (us) {
    const i = V.table.indexOf(us), from = Math.max(0, Math.min(i - 2, V.table.length - 5));
    h += `<section class="card flush">${head("Classement", `<button class="link" data-page="games" data-mt="champ">Tout voir</button>`)}
      ${tableHtml(V.table.slice(from, from + 5), true)}</section>`;
  }
  if (last) h += `<section class="card flush">${head("Dernier match")}${matchRow(last)}
    ${us ? `<div class="row two"><div><div class="t">Notre forme en championnat</div><div class="s">${us.w} V, ${us.d} N, ${us.l} D${us.f ? `, ${us.f} forfait${us.f > 1 ? "s" : ""}` : ""}</div></div>${form(us.form)}</div>` : ""}</section>`;
  return h + feesCard(true) + upcomingTours();
}
function hero(m) {
  const opp = V.table.find((t) => t.id === m.opp_id), v = V.venues[m.venue];
  const p = m.presence, answered = p.yes.length + m.waiting.length + p.no.length + p.maybe.length;
  return `<section class="hero span"><div class="when"><span>${esc(longDay(m.date))}, ${esc(hour(m.time))}</span><b>${esc(inDays(m.date))}</b></div>
    <div><span class="tag ${m.type}">${esc(compLabel(m))}</span></div>
    <h1 class="vs"><small>${m.home ? "On reçoit" : "On se déplace chez"}</small>${esc(m.opp)}</h1>
    <div class="facts">${m.rdv ? `<span class="rdv">RDV ${esc(hour(m.rdv))}</span>` : ""}${opp ? `<span>${opp.rank}<sup>e</sup>, ${opp.pts} pts</span>${form(opp.form)}` : ""}<span>${p.yes.length} présent${p.yes.length > 1 ? "s" : ""}${m.waiting.length ? `, ${m.waiting.length} en attente` : ""}, ${V.players.length - answered} sans réponse</span></div>
    <div class="kitline"><span class="kt ${m.jersey || "tbd"}">${jersey(m.jersey ? "" : "?", m.jersey || "tbd")}</span><span>${m.jersey ? esc(JERSEY[m.jersey]) : "Couleur du maillot à confirmer"}</span></div>
    <div class="facts"><span>${esc(place(m))}</span></div>
    <div class="acts">${v ? `<a class="btn ghost" href="${esc(v.waze)}" target="_blank" rel="noopener">Waze</a><a class="btn ghost" href="${esc(v.maps)}" target="_blank" rel="noopener">Google Maps</a>` : ""}<button class="btn main" data-game="${esc(m.key)}">Voir le match</button></div></section>`;
}
const compLabel = (m) => (m.type === "champ" ? [m.comp, m.round] : [m.type === "coupe" && !/coupe/i.test(m.comp) ? `Coupe, ${m.comp}` : m.comp, m.round]).filter(Boolean).join(", ");
function place(m) {
  const v = V.venues[m.venue];
  if (!v) return m.pitch || "Lieu à confirmer";
  return m.pitch && !v.name.toLowerCase().includes(m.pitch.toLowerCase()) ? `${v.name}, terrain ${m.pitch}` : v.name;
}
function matchRow(m) {
  return `<button class="row" data-game="${esc(m.key)}"><div class="day"><b>${D(m.date).getDate()}</b><span>${esc(fmt(m.date, { month: "short" }))}</span></div>
    <div><div class="t">${esc(m.opp)}</div><div class="s"><i class="dot ${m.type}"></i>${esc(compLabel(m))}, ${m.home ? "domicile" : "extérieur"}${m.res ? "" : `, ${esc(hour(m.time))}`}${m.ff ? ", forfait" : ""}${m.note ? `, ${esc(m.note)}` : ""}</div></div>
    ${m.res ? `<span class="score ${m.res}">${m.gf}-${m.ga}</span>` : `<span class="small muted">${esc(inDays(m.date))}</span>`}</button>`;
}
function tableHtml(rows, short) {
  return `<div class="tablewrap"><table><thead><tr><th></th><th>Équipe</th><th>Pts</th><th>J</th>${short ? "" : `<th>V</th><th>N</th><th>D</th><th title="Forfaits">F</th><th class="big">BP</th><th class="big">BC</th>`}<th>Diff</th>${short ? "" : "<th>Forme</th>"}</tr></thead><tbody>
    ${rows.map((t) => `<tr class="${t.us ? "us" : ""}" data-team="${esc(t.id)}" tabindex="0"><td>${t.rank}</td><td>${esc(t.team)}</td><td class="pts">${t.pts}</td><td>${t.played}</td>${short ? "" : `<td>${t.w}</td><td>${t.d}</td><td>${t.l}</td><td>${t.f}</td><td class="big">${t.gf}</td><td class="big">${t.ga}</td>`}<td>${t.diff > 0 ? "+" : ""}${t.diff}</td>${short ? "" : `<td>${form(t.form)}</td>`}</tr>`).join("")}</tbody></table></div>`;
}
function pageGames() {
  const seg = `<div class="seg span">${[["games", "Calendrier"], ["champ", "Championnat"], ["cups", "Coupes"], ["stats", "Stats"]].map(([k, l]) => `<button data-mt="${k}" aria-pressed="${matchTab === k}">${l}</button>`).join("")}</div>`;
  return seg + ({ champ: champView, cups: cupsView, stats: statsView }[matchTab] || calendarView)();
}
const toggle = (attr, cur, opts) => `<div class="seg small">${opts.map(([k, l]) => `<button data-${attr}="${k}" aria-pressed="${cur === k}">${l}</button>`).join("")}</div>`;
let calMode = store.get("cal") || "list", calRef = null, roundN = null, statType = "all";
function calendarView() {
  const bar = `<div class="bar span">${toggle("cal", calMode, [["list", "Liste"], ["month", "Mois"]])}${DB ? `<button class="btn gold" data-act="add-friendly">Ajouter un match</button>` : ""}</div>`;
  if (calMode === "month") return bar + monthView();
  const done = V.matches.filter((m) => m.res).reverse(), todo = V.matches.filter((m) => !m.res);
  return bar + `<section class="card flush">${head("À venir")}<div class="rows">${todo.map(matchRow).join("") || `<p class="empty">Aucun match programmé.</p>`}</div></section>
    <section class="card flush">${head("Résultats")}<div class="rows">${done.map(matchRow).join("") || `<p class="empty">Aucun résultat pour l'instant.</p>`}</div></section>`;
}
function monthView() {
  if (!calRef) { const t = archive ? D(V.matches.at(-1)?.date || iso(today())) : today(); calRef = new Date(t.getFullYear(), t.getMonth(), 1); }
  const y = calRef.getFullYear(), mo = calRef.getMonth(), start = new Date(y, mo, 1 - ((new Date(y, mo, 1).getDay() + 6) % 7));
  const days = Math.ceil(((new Date(y, mo + 1, 0) - start) / 864e5 + 1) / 7) * 7, now = iso(today());
  const cells = Array.from({ length: days }, (_, i) => { const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), k = iso(d);
    const ev = V.matches.filter((m) => m.date === k).map((m) => `<button class="ev ${m.type}" data-game="${esc(m.key)}" title="${esc(m.opp)}"><b>${m.res ? `${m.gf}-${m.ga}` : esc(m.time ? hour(m.time) : "")}</b> ${esc(m.opp)}</button>`).join("")
      + V.tournaments.filter((t) => t.start && t.start <= k && (t.end || t.start) >= k).map((t) => `<button class="ev tour" data-tour="${esc(t.id)}">${esc(t.name)}</button>`).join("");
    return `<div class="cell${d.getMonth() !== mo ? " out" : ""}${k === now ? " now" : ""}"><span>${d.getDate()}</span>${ev}</div>`; }).join("");
  const inMonth = V.matches.filter((m) => String(m.date).startsWith(iso(calRef).slice(0, 7)));
  return `<section class="card span"><div class="h"><h2>${esc(calRef.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }))}</h2><div class="acts"><button class="btn sq" data-mo="-1" aria-label="Mois précédent">‹</button><button class="btn" data-mo="0">Auj.</button><button class="btn sq" data-mo="1" aria-label="Mois suivant">›</button></div></div>
      <div class="month">${["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."].map((d) => `<div class="dow">${d}</div>`).join("")}${cells}</div>
      <div class="legend">${[["champ", "Championnat"], ["coupe", "Coupe"], ["amical", "Amical"], ["tour", "Tournoi"]].map(([k, l]) => `<span><i class="dot ${k}"></i>${l}</span>`).join("")}</div></section>
    ${inMonth.length ? `<section class="card flush span">${head("Matchs du mois")}<div class="rows">${inMonth.map(matchRow).join("")}</div></section>` : ""}`;
}
function gameLine(m, dated = true, forTeam = null) {          // forTeam: colour the score for this team                              // any two teams, ours included
  const side = (n, id, cls) => `<button class="tm ${cls}${id === "us" ? " we" : ""}" data-team="${esc(id)}">${esc(n)}</button>`;
  return `<div class="line">${side(m.home, m.hid, "a")}<span class="sc${forTeam && m.hg !== null ? ` ${m.hg === m.ag ? "N" : (m.hg > m.ag) === (m.hid === forTeam) ? "V" : "D"}` : ""}">${m.hg !== null ? `${m.hg}-${m.ag}` : m.time ? esc(hour(m.time)) : "–"}</span>${side(m.away, m.aid, "b")}
    ${m.hg === null || m.ff ? `<span class="under">${m.ff ? "Forfait" : esc([dated && shortDay(m.date), m.note || m.pitch].filter(Boolean).join(", "))}</span>` : ""}</div>`;
}
function champView() {
  const games = V.all.filter((m) => m.group), rounds = [...new Set(games.map((m) => m.n))].sort((a, b) => a - b);
  if (roundN === null || !rounds.includes(roundN)) roundN = [...rounds].reverse().find((n) => games.some((m) => m.n === n && m.hg !== null)) ?? rounds[0];
  const i = rounds.indexOf(roundN);
  return `<section class="card flush span">${head("Classement", `<span class="small muted">Mis à jour ${esc(when(V.updated))}</span>`)}${tableHtml(V.table)}<p class="small muted" style="padding:12px 16px">Touche une équipe pour voir ses matchs et nos confrontations.</p></section>
    ${rounds.length ? `<section class="card flush span"><div class="h"><h2>Journée ${roundN}</h2><div class="acts"><button class="btn sq" data-round="${rounds[i - 1] ?? ""}" ${i ? "" : "disabled"} aria-label="Journée précédente">‹</button><button class="btn sq" data-round="${rounds[i + 1] ?? ""}" ${i < rounds.length - 1 ? "" : "disabled"} aria-label="Journée suivante">›</button></div></div>
      <div class="rows">${games.filter((m) => m.n === roundN).map((m) => gameLine(m)).join("")}</div></section>` : ""}`;
}
function cupsView() {
  const comps = [...new Set(V.matches.filter((m) => m.type === "coupe").map((m) => m.comp))];
  const cards = comps.map((c) => ({ c, l: V.matches.filter((m) => m.type === "coupe" && m.comp === c) })).sort((a, b) => String(b.l.at(-1).date).localeCompare(String(a.l.at(-1).date)));
  return cards.map(({ c, l }) => `<section class="card flush">${head(esc(c), `<span class="muted">${esc(record(l))}</span>`)}<div class="rows">${l.map(matchRow).join("")}</div></section>`).join("")
    + (cards.length ? `<p class="small muted span">Les prochaines coupes apparaissent ici dès que la FSGT publie le calendrier.</p>` : `<p class="card span">Pas de coupe cette saison pour l'instant.</p>`);
}
/* ---------- drawn figures: the Stats page and the team pages ---------- */
const VND = ["V", "N", "D"], WORDS = { V: ["victoire", "victoires"], N: ["nul", "nuls"], D: ["défaite", "défaites"] };
const tallyOf = (l) => ({ n: l.length, ...Object.fromEntries(VND.map((k) => [k, l.filter((m) => m.res === k).length])) });
const onField = (l) => l.filter((m) => !m.ff);                // a forfeit is a result, not goals
const mean = (l, k) => (onField(l).length ? onField(l).reduce((a, m) => a + m[k], 0) / onField(l).length : null);
const wins = (l) => (l.length ? (100 * tallyOf(l).V) / l.length : null);
const dec = (x) => (x === null ? "–" : x.toFixed(1).replace(".", ",")), perc = (x) => (x === null ? "–" : `${Math.round(x)}%`);
function divisionCard(name, us) {
  const own = V.table.some((t) => slug(t.team) === slug(name));
  const d = (V.divisions || []).find((x) => x.rows.some((r) => slug(r.team) === slug(name))) || (own ? { name: "", list: [], rows: V.table } : null);
  if (!d) return "";
  const r = d.rows.find((x) => slug(x.team) === slug(name)), word = /^groupe/i.test(d.name) ? "groupe" : "division", short = (n) => n.replace(/^(division|groupe)\s+/i, "");
  return `<section class="card flush">${head(`${us ? "Notre" : "Leur"} ${word}`, d.list.length > 1 ? `<span class="muted">${d.list.length} ${word}s dans le ${esc(d.dept)}</span>` : "")}
    ${d.list.length > 5 || d.list.length === 1 ? `<div class="k-divs"><span class="on">${esc(d.name)}</span></div>` : d.list.length ? `<div class="k-divs">${d.list.map((n) => `<span class="${n === d.name ? "on" : ""}">${esc(short(n))}</span>`).join("")}</div>` : ""}
    <div class="k-rank"><p><b>${r.rank}<sup>${r.rank === 1 ? "er" : "e"}</sup></b><span>sur ${d.rows.length} équipes</span></p><p><b>${r.pts}</b><span>points</span></p></div>
    <div class="k-strip" aria-hidden="true">${d.rows.map((x) => `<i class="${x === r ? "on" : ""}">${x.rank}</i>`).join("")}</div></section>`;
}
function ringOf(l, middle) {
  const t = tallyOf(l), some = VND.filter((k) => t[k]), R = 52, T = 2 * Math.PI * R, gap = some.length > 1 ? 3 : 0; let at = 0;
  const arcs = some.map((k) => { const len = (t[k] / t.n) * T, c = `<circle class="${k}" cx="65" cy="65" r="${R}" stroke-dasharray="${(len - gap).toFixed(1)} ${(T - len + gap).toFixed(1)}" stroke-dashoffset="${(-at).toFixed(1)}"/>`; at += len; return c; }).join("");
  return `<div class="k-top"><div class="k-ring"><svg viewBox="0 0 130 130" aria-hidden="true"><g transform="rotate(-90 65 65)">${arcs}</g></svg><p>${middle}</p></div>
    <div class="k-vnd">${VND.map((k) => `<p><i class="${k}"></i><b>${t[k]}</b><span>${WORDS[k][+(t[k] > 1)]}</span></p>`).join("")}</div></div>`;
}
function goalBars(l) {
  const a = mean(l, "gf"), b = mean(l, "ga"); if (a === null) return "";
  const line = (t, v, c) => `<div class="k-line"><span>${t}</span><span class="k-goal"><i class="${c}" style="width:${((v / Math.max(a, b, 0.1)) * 80).toFixed(1)}%"></i><b>${dec(v)}</b></span></div>`;
  return `<div class="k-part"><h3>Buts par match</h3>${line("Marqués", a, "for")}${line("Encaissés", b, "against")}</div>`;
}
function placeBars(l) {
  const line = (t, x) => { const r = tallyOf(x); return r.n ? `<div class="k-line"><span>${t}</span><span class="k-split">${VND.filter((k) => r[k]).map((k) => `<i class="${k}" style="flex:${r[k]}">${r[k]}${k}</i>`).join("")}</span></div>` : ""; };
  return `<div class="k-part"><h3>Résultats selon le lieu</h3>${line("Domicile", l.filter((m) => m.home))}${line("Extérieur", l.filter((m) => !m.home))}</div>`;
}
const LAST = 14;                            // more columns would be too thin on a phone
function gameChart(all) {
  const l = all.slice(-LAST), up = Math.max(0, ...onField(l).map((m) => m.gf)), dn = Math.max(0, ...onField(l).map((m) => m.ga)), px = 70 / Math.max(1, up, dn), months = [], kinds = { coupe: "🏆", amical: "🤝" };
  for (const m of l) { const k = fmt(m.date, { month: "short" }); if (months.at(-1)?.k === k) months.at(-1).n++; else months.push({ k, n: 1 }); }
  return `<div class="k-part k-games"><h3>Match par match${all.length > LAST ? `, les ${LAST} derniers` : ""}</h3>
    <p class="k-key"><span><i class="for"></i>buts marqués</span><span><i class="against"></i>buts encaissés</span>${Object.entries(kinds).map(([t, e]) => (l.some((m) => m.type === t) ? `<span>${e} ${t}</span>` : "")).join("")}</p>
    <div class="k-cols">${l.map((m) => `<div title="${esc(`${shortDay(m.date)} : ${m.opp}, ${m.ff ? "forfait" : `${m.gf}-${m.ga}`}`)}"><span class="up" style="height:${Math.round(up * px) + 22}px">${m.ff ? "" : `<em>${m.gf}</em><i class="for" style="height:${Math.round(m.gf * px)}px"></i>`}</span><b class="${m.res}">${m.res}</b><span class="dn" style="height:${Math.max(Math.round(dn * px) + 22, l.some((x) => x.ff) ? 62 : 0)}px">${m.ff ? `<em class="ff">forfait</em>` : `<i class="against" style="height:${Math.round(m.ga * px)}px"></i><em>${m.ga}</em>`}</span>${l.some((x) => kinds[x.type]) ? `<s>${kinds[m.type] || ""}</s>` : ""}</div>`).join("")}</div>
    <div class="k-months">${months.map((m) => `<span style="flex:${m.n}">${esc(m.k)}</span>`).join("")}</div></div>`;
}
const count = (n) => `${n} match${n > 1 ? "s" : ""}`;
function ourFigures(done) {
  const best = [...done].sort((a, b) => b.gf - b.ga - (a.gf - a.ga))[0];
  return `<section class="card flush">${head("Nos chiffres", `<span class="muted">${count(done.length)}</span>`)}${done.length ? `${ringOf(done, `<b>${perc(wins(done))}</b><span>de victoires</span>`)}${goalBars(done)}${placeBars(done)}${gameChart(done)}
    ${best.res === "V" ? `<div class="row two"><span class="t">Plus belle victoire</span><span class="num">${best.gf}-${best.ga} ${esc(best.opp)}</span></div>` : ""}` : `<p class="empty">Pas encore de match joué.</p>`}</section>`;
}
function faceOff(name, them, us) {
  const at = (l, h) => l.filter((m) => m.home === h), top = Math.max(0.1, ...[them, us].flatMap((l) => [mean(l, "gf"), mean(l, "ga")]));
  const small = (l) => { const r = tallyOf(l); return `${r.V}V ${r.N}N ${r.D}D`; }, last = (l) => `<span>${l.slice(-5).map((m) => `<i class="${m.res}">${m.res}</i>`).join("")}</span>`;
  const line = (t, a, b, max, show, sub) => `<div class="k-duel"><h3>${t}</h3><b>${show(a)}</b><span class="k-bars"><span><i class="them" style="width:${(((a || 0) / max) * 100).toFixed(1)}%"></i></span><span><i class="ours" style="width:${(((b || 0) / max) * 100).toFixed(1)}%"></i></span></span><b>${show(b)}</b>${sub ? `<p><span>${small(sub[0])}</span><span>${small(sub[1])}</span></p>` : ""}</div>`;
  return `<section class="card flush">${head("Face à face")}<div class="k-who"><b><i class="them"></i>${esc(name)}</b><b>${esc(V.team)}<i class="ours"></i></b></div>
    ${line("Victoires", wins(them), wins(us), 100, perc)}${line("Buts marqués par match", mean(them, "gf"), mean(us, "gf"), top, dec)}${line("Buts encaissés par match", mean(them, "ga"), mean(us, "ga"), top, dec)}
    ${[["Victoires à domicile", true], ["Victoires à l'extérieur", false]].map(([t, h]) => line(t, wins(at(them, h)), wins(at(us, h)), 100, perc, [at(them, h), at(us, h)])).join("")}
    <div class="k-duel k-last"><h3>5 derniers matchs</h3><p>${last(them)}${last(us)}</p></div></section>`;
}
const played = (p, l) => l.filter((m) => m.res && (m.presence.yes.includes(p) || m.stats[p]));
const stars = (p, l) => l.filter((m) => m.motm?.ids.includes(p)).length;
const total = (p, l, k) => l.reduce((a, m) => a + (m.stats[p]?.[k] || 0), 0);
function statsView() {
  const list = V.matches.filter((m) => statType === "all" || m.type === statType), done = list.filter((m) => m.res);
  const bar = `<div class="bar span">${toggle("st", statType, [["all", "Tout"], ["champ", "Championnat"], ["coupe", "Coupes"], ["amical", "Amicaux"]])}</div>`;
  if (!done.length) return bar + `<p class="card span">Pas encore de match joué.</p>`;
  const rows = V.players.map((p) => ({ p, m: played(p.id, done).length, g: total(p.id, done, "g"), a: total(p.id, done, "a") })).sort((x, y) => y.g - x.g || y.a - x.a || y.m - x.m || byName(x.p, y.p));
  const any = rows.some((r) => r.m || r.g || r.a), voted = done.some((m) => m.motm);
  return bar + `<div class="stack">${["all", "champ"].includes(statType) ? divisionCard(V.team, true) : ""}${ourFigures(done)}</div>
    <div class="stack"><section class="card flush">${head("Joueurs")}${any ? `<div class="tablewrap"><table><thead><tr><th></th><th>Joueur</th><th>Matchs</th><th>Buts</th><th>Passes</th>${voted ? `<th aria-label="Homme du match" title="Homme du match">⭐</th>` : ""}</tr></thead><tbody>${rows.map((r, i) => `<tr class="${r.p.id === me ? "us" : ""}"><td>${i + 1}</td><td>${esc(r.p.name)}</td><td>${r.m}</td><td class="pts">${r.g}</td><td>${r.a}</td>${voted ? `<td>${stars(r.p.id, done)}</td>` : ""}</tr>`).join("")}</tbody></table></div>`
      : `<p class="empty">Buts, passes et présences apparaissent ici dès qu'ils sont saisis après un match.</p>`}</section>
    ${presenceCards(list)}</div>`;
}
/* ---------- poster preview (admin) ---------- */
const drawn = {};                               // poster pictures already fetched from the private repo
async function drawing(name) {
  if (!drawn[name]) {
    const base = LOCAL && ["local", "readonly"].includes(admin.token) ? "/api" : `https://api.github.com/repos/${admin.repo}`, r = await fetch(`${base}/contents/football/posters/${name}.webp`, { headers: { Authorization: `Bearer ${admin.token}`, Accept: "application/vnd.github.raw+json" } });
    if (!r.ok) throw new Error("image introuvable");
    drawn[name] = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: "image/webp" }));
  }
  return drawn[name];
}
let posterRun = 0, posterNow = null, posterFiles = null;      // posterFiles: names of the pictures in the private repo
const pictureNames = async () => (posterFiles ||= await gh("/contents/football/posters").then((l) => l.map((x) => x.name.replace(/\.webp$/, ""))).catch(() => null));
const posesOf = (id, kind = "action") => { const l = (posterFiles || []).filter((n) => n.startsWith(`${id}-${kind}`) && /^\d*$/.test(n.slice(id.length + 1 + kind.length))).map((n) => n.slice(id.length + 1)).sort(); return l.length ? l : [kind]; };
const isSent = (key, kind) => Object.entries(WA).some(([box, s]) => s?.games?.[key]?.[kind] && box === (DB.settings.wa_live ? "live" : "test"));
const shapes = {};                              // picture name -> width / height, known once it has been fetched
async function shapeOf(name) { const i = new Image(); i.src = await drawing(name); await i.decode(); shapes[name] = i.naturalWidth / i.naturalHeight; }
// draw: (pictures) => HTML of the poster. Shapes it needs and does not know yet are fetched, then it is drawn again
async function withShapes(draw) {
  const here = new URL(".", location.href).href.split("#")[0], used = new Set(), a = { poses: posesOf, has: (id, pose) => !!posterFiles?.includes(`${id}-${pose}`), ratio: (id, pose) => { const n = `${id}-${pose}`; if (!shapes[n]) throw { shape: n }; return shapes[n]; }, img: (id, pose) => { used.add(`${id}-${pose}`); return `@@${id}-${pose}@@`; }, logo: here + "logo-512.png", font: (f) => `${here}fonts/${f}` };
  for (let i = 0; ; i++) { used.clear(); try { return { out: draw(a), used }; } catch (e) { if (!e.shape || i > 12) throw e; await shapeOf(e.shape); } }
}
async function showPoster(run, draw) {
  try {
    let { out: html, used } = await withShapes(draw); for (const n of used) html = html.replaceAll(`@@${n}@@`, await drawing(n));
    const box = document.querySelector("#sheet .poster"); if (!box || run !== posterRun) return;                   // closed or changed meanwhile
    const f = document.createElement("iframe"); f.title = "Aperçu de l'affiche"; f.srcdoc = html; f.style.transform = `scale(${box.clientWidth / 1080})`; box.replaceChildren(f);
  } catch (e) { const box = document.querySelector("#sheet .poster"); if (box && run === posterRun) box.innerHTML = `<p class="muted">Aperçu impossible : ${esc(e.message || "image")}</p>`; }
}
async function posterSheet(key) {
  const run = ++posterRun; await pictureNames(); if (run !== posterRun) return;
  const P = await import("./posters.js"), m = V.matches.find((x) => x.key === key), now = P.posterChoice(V, m, { poses: posesOf });
  const sent = isSent(key, "invite"), auto = !m.poster;
  posterNow = { star: now.star.id, pose: now.pose, mate: now.mate.id, pose2: now.pose2 };
  const names = [...V.players].sort(byName), who = (n, field, p, pf, pose) => `<div class="f"><label for="p${field}">Joueur ${n}</label><select id="p${field}" data-star="${esc(key)}" data-field="${field}">${names.map((x) => `<option value="${esc(x.id)}" ${x.id === p.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>
      ${now.layout === 1 ? "" : `<div class="seg" role="group" aria-label="Action de ${esc(p.name)}">${posesOf(p.id).map((x, i) => `<button data-pose="${esc(key)}|${pf}|${x}" aria-pressed="${x === pose}" aria-label="Action ${i + 1}">${i + 1}</button>`).join("")}</div>`}</div>`;
  sheet("Affiche du match", `<div class="poster"><p class="muted">Préparation de l'affiche…</p></div>
    <div class="f"><span>Modèle</span><div class="seg">${P.LAYOUTS.map((l, i) => `<button data-pl="${esc(key)}|${i}" aria-pressed="${now.layout === i}">${l}</button>`).join("")}</div></div>
    <div class="fields">${who(1, "star", now.star, "pose", now.pose)}${who(2, "mate", now.mate, "pose2", now.pose2)}</div>
    ${now.layout === 1 ? `<p class="small muted">Le troisième visage est choisi automatiquement.</p>` : `<p class="small muted">1, 2, 3 : les actions de chaque joueur. Les deux joueurs se placent d'eux-mêmes face à face.</p>`}
    ${auto ? `<p class="small muted">Choix automatique : chaque match change de modèle, de joueurs et d'actions.</p>` : `<button class="link" data-act="poster-auto" data-key="${esc(key)}">Revenir au choix automatique</button>`}
    <p class="small muted">${sent ? "Cette affiche est déjà partie : un changement ne la renverra pas." : `Envoi prévu 5 jours avant le match, à 18h${DB.settings.wa_live ? "" : " (test, au robot seulement)"}.`}</p>`);
  await showPoster(run, (a) => P.matchPoster(V, m, a));
}
/* the victory poster: two or three players and their celebrations */
let cheerNow = [];
async function cheerSheet(key) {
  const run = ++posterRun; await pictureNames(); const P = await import("./posters.js"), m = V.matches.find((x) => x.key === key), rank = m.type === "champ" ? V.table.find((t) => t.us) : null;
  let now; try { now = (await withShapes((a) => P.cheers(V, m, a))).out; } catch (e) { return toast(`Aperçu impossible : ${e.message || "image"}`); } if (run !== posterRun) return;
  cheerNow = now.map(([p, pose]) => ({ id: p.id, pose })); const here = V.players.filter((p) => m.presence.yes.includes(p.id) || cheerNow.some((c) => c.id === p.id)), names = [...(m.presence.yes.length ? here : V.players)].sort(byName), auto = !m.cheer;
  const slot = (k) => { const c = cheerNow[k]; return `<div class="f"><label for="ch${k}">Joueur ${k + 1}${k === 0 && cheerNow.length > 2 ? " (au centre)" : ""}</label><select id="ch${k}" data-cheerer="${esc(key)}" data-slot="${k}">${k === 2 ? `<option value="">Aucun</option>` : ""}${names.map((x) => `<option value="${esc(x.id)}" ${x.id === c?.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>
      ${c ? `<div class="seg" role="group" aria-label="Célébration de ${esc(V.names[c.id])}">${posesOf(c.id, "celebrate").map((x, i) => `<button data-cheer="${esc(key)}|${k}|${x}" aria-pressed="${x === c.pose}" aria-label="Célébration ${i + 1}">${i + 1}</button>`).join("")}</div>` : ""}</div>`; };
  const goals = Object.values(m.stats || {}).reduce((x, s) => x + (s.g || 0), 0), old = !isSent(key, "invite") || Date.now() - kickoffMs(m.date, m.time) > 5 * 864e5;      // same rule as the robot (plan.mjs)
  sheet("Affiche de la victoire", `<div class="poster"><p class="muted">Préparation de l'affiche…</p></div>
    <div class="fields">${slot(0)}${slot(1)}${slot(2)}</div>
    <p class="small muted">1, 2 : les célébrations de chaque joueur. Choisis deux ou trois joueurs.</p>
    ${auto ? `<p class="small muted">Choix automatique : les buteurs d'abord, et une célébration différente d'une victoire à l'autre.</p>` : `<button class="link" data-act="cheer-auto" data-key="${esc(key)}">Revenir au choix automatique</button>`}
    <p class="small muted">${isSent(key, "result") ? "Cette affiche est déjà partie : un changement ne la renverra pas." : old ? "Aperçu seulement : le robot n'enverra pas l'affiche de ce match (match ancien ou jamais annoncé)." : `Envoi au prochain passage du robot (toutes les 2 heures, de 8h à 22h)${goals === m.gf || m.ff ? "" : ", une fois tous les buteurs saisis ou 12 heures après le score"}.`}</p>`);
  await showPoster(run, (a) => P.resultPoster(V, m, a, { rank }));
}
function chooseCheer(key, list) {
  const g = game(key), top = $("#sheet").scrollTop; if (list) g.cheer = list; else delete g.cheer;
  save("Affiche de la victoire", true, 1500); cheerSheet(key).then(() => { $("#sheet").scrollTop = top; });
}
function choosePoster(key, change) {
  const g = game(key), top = $("#sheet").scrollTop; g.poster = change ? { ...(g.poster || {}), ...change } : undefined;
  save("Affiche du match", true, 1500); posterSheet(key).then(() => { $("#sheet").scrollTop = top; });
}

/* ---------- lineup on the pitch ---------- */
let lineKey = null, pick = null;                // pick: { spot } or { pid } waiting for the second tap
const kitOf = (m) => m.jersey || "home";
function shirt(p, m, spot) {                    // the picture in the colour of the day; the jersey when we have no such picture
  const files = V.portraits?.files || {}, keeper = spot === 0, away = kitOf(m) === "away";
  const id = keeper ? (p.gk ? p.id : "") : p.gk ? "" : away ? `${p.id}-white` : p.id, num = keeper && p.gk ? p.gk_number : p.number;
  const svg = jersey(num, keeper ? "gk" : away ? "away" : "home");
  return `<span class="tok${!keeper && away ? " dark" : ""}" ${files[id] ? `data-face="${esc(id)}"` : ""}>${faces[id] ? `<img src="${faces[id]}" alt="">` : svg}</span>`;
}
function pitch(m, edit) {
  const l = m.lineup || { spots: [], formation: FORMATIONS[7][0], size: 7 }, el = edit ? "button" : "div";
  return `<div class="pitch${edit ? " edit" : ""}"><svg viewBox="0 0 300 400" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2"><path d="M8 8h284v384H8zM8 200h284M85 8v54h130V8M85 392v-54h130v54M118 8v20h64V8M118 392v-20h64v20"/><circle cx="150" cy="200" r="38"/></g></svg>
    ${spotsOf(l.formation).map((s, i) => { const p = l.spots[i] && player(l.spots[i]); return `<${el} class="spot2${p ? "" : " free"}${edit && pick?.spot === i ? " on" : ""}" style="left:${s.x}%;top:${s.y}%" ${edit ? `data-ls="${i}" aria-label="${s.role}${p ? `, ${esc(p.name)}` : ", libre"}"` : ""}>${p ? shirt(p, m, i) : `<span class="tok">${s.role}</span>`}<b>${p ? `${esc(p.name)} <i>${esc(i === 0 && p.gk ? p.gk_number : p.number ?? "")}</i>` : edit ? "+" : ""}</b></${el}>`; }).join("")}</div>`;
}
const mini = (p, m, attr = "", on = false) => `<${attr ? "button" : "span"} class="sub${on ? " on" : ""}" ${attr}>${shirt(p, m, p.gk ? 0 : 1)}<b>${esc(p.name)}</b><small>${esc(POS[p.position] || "")}</small></${attr ? "button" : "span"}>`;
const bench = (m) => { const l = m.lineup; return l.bench.length ? `<div class="lab">Remplaçants (${l.bench.length})</div><div class="subs">${l.bench.map((id) => mini(player(id), m)).join("")}</div>` : ""; };

const lineDb = () => { const g = game(lineKey); return (g.lineup ||= { size: 7, formation: FORMATIONS[7][0], spots: [], shown: false }); };
const lineSaved = (msg, wait = 2500) => { const m = V.matches.find((x) => x.key === lineKey); return save(`${msg} : ${m.opp}`, true, wait); };
function pageLineup() {
  const m0 = V.matches.find((x) => x.key === lineKey), l = m0.lineup || lineupOf({ lineup: { size: 7 } }, m0.squad), m = { ...m0, lineup: l };
  const full = l.spots.every(Boolean), chosen = pick?.spot !== undefined && l.spots[pick.spot];
  const seg = (attr, cur, opts) => `<div class="seg">${opts.map(([k, t]) => `<button data-${attr}="${k}" aria-pressed="${String(cur) === String(k)}">${t}</button>`).join("")}</div>`;
  return `<div class="span"><button class="link" data-act="back">‹ Retour</button><h1 class="title">Composition</h1><p class="muted">${esc(m.opp)}, ${esc(longDay(m.date))}</p></div>
    <section class="card span two"><div class="f"><span>Format</span>${seg("size", l.size, [[7, "7 contre 7"], [8, "8 contre 8"]])}</div>
        <div class="f"><span>Formation</span><div class="chips">${FORMATIONS[l.size].map((x) => `<button class="chip" data-form="${x}" aria-pressed="${x === l.formation}">${x}</button>`).join("")}</div></div></section>
    <section class="card">${pitch(m, true)}<p class="small muted">${pick ? (chosen ? "Touche un autre poste pour échanger, ou un joueur pour le remplacer." : pick.pid ? "Touche maintenant le poste où il joue." : "Touche maintenant un joueur.") : "Touche un poste puis un joueur, ou l'inverse."}</p>
      ${chosen ? `<button class="btn" data-act="line-out">Mettre ${esc(player(chosen).name)} sur le banc</button>` : ""}
      <div class="acts"><button class="btn" data-act="line-auto" ${m.squad.length && !full ? "" : "disabled"}>Compléter automatiquement</button><button class="btn" data-act="line-clear" ${l.spots.some(Boolean) ? "" : "disabled"}>Vider</button></div></section>
    <div class="stack"><section class="card"><div class="lab">${full ? "Remplaçants" : "À placer"} (${l.bench.length})</div>${l.bench.length ? `<div class="subs">${l.bench.map((id) => mini(player(id), m, `data-lp="${esc(id)}"`, pick?.pid === id)).join("")}</div>` : `<p class="muted">${m.squad.length ? "Tous les présents sont sur le terrain." : "Personne n'est encore présent pour ce match."}</p>`}
        ${m.waiting.length ? `<div class="lab">Liste d'attente (${m.waiting.length})</div><div class="names">${m.waiting.map((id) => nameTag(player(id), "wait")).join("")}</div><p class="small muted">${SQUAD} joueurs maximum. Le premier de la liste entre dès qu'un présent se désiste.</p>` : ""}</section>
      <section class="card">${shirtRow(m, (k) => `data-lj="${k}"`)}
        <p>${l.shown || m.res ? "Les joueurs voient cette composition." : "Brouillon : toi seul vois cette composition."}</p><button class="btn ${l.shown ? "" : "main"}" data-act="line-show" ${l.shown || l.spots.some(Boolean) ? "" : "disabled"}>${l.shown ? "Masquer aux joueurs" : "Publier pour les joueurs"}</button>${!l.shown && !full && l.spots.some(Boolean) ? `<p class="small muted">Il reste ${l.spots.filter((x) => !x).length} poste${l.spots.filter((x) => !x).length > 1 ? "s" : ""} libre${l.spots.filter((x) => !x).length > 1 ? "s" : ""}.</p>` : ""}</section></div>`;
}
// New shape: everyone goes to the closest spot (the goalkeeper stays in goal), always starting from the last
// arrangement made by hand: trying several formations in a row does not scatter the team.
let anchor = null;
function reshape(l, size, formation) {
  anchor ||= { formation: l.formation, spots: [...l.spots] };
  const was = anchor.spots, from = spotsOf(anchor.formation), to = spotsOf(formation), next = Array(size).fill(null), done = new Set();
  next[0] = was[0] || null;
  const pairs = was.flatMap((id, i) => (id && i ? to.map((q, j) => ({ id, j, d: Math.hypot(q.x - from[i].x, 1.6 * (q.y - from[i].y)) })) : [])).filter((x) => x.j).sort((a, b) => a.d - b.d);
  for (const x of pairs) if (!next[x.j] && !done.has(x.id)) { next[x.j] = x.id; done.add(x.id); }
  Object.assign(l, { size, formation, spots: next });
}
function lineupTap(d) {
  const m = V.matches.find((x) => x.key === lineKey);
  if (d.lj !== undefined) { game(lineKey).jersey = d.lj || null; return lineSaved("Couleur du maillot"); }
  const l = lineDb(); l.spots = [...lineupOf({ lineup: l }, m.squad).spots];
  if (d.size) { if (+d.size === l.size) return; reshape(l, +d.size, FORMATIONS[+d.size][0]); pick = null; return lineSaved("Composition"); }
  if (d.form) { reshape(l, l.size, d.form); pick = null; return lineSaved("Composition"); }
  const put = (i, pid) => { anchor = null; const j = l.spots.indexOf(pid); if (j >= 0) l.spots[j] = l.spots[i] || null; l.spots[i] = pid; pick = null; return lineSaved("Composition"); };
  if (d.ls) {
    const i = +d.ls;
    if (pick?.pid) return put(i, pick.pid);
    if (pick?.spot === i) pick = null;
    else if (pick && l.spots[pick.spot]) return put(i, l.spots[pick.spot]);
    else if (pick && l.spots[i]) return put(pick.spot, l.spots[i]);
    else pick = { spot: i };
    return render();
  }
  if (pick?.spot !== undefined) return put(pick.spot, d.lp);
  pick = pick?.pid === d.lp ? null : { pid: d.lp };
  render();
}
// Fills the free spots from the players' usual positions; anyone already placed stays.
const FIT = { "Goalkeeper": { G: 9 }, "Right back": { DD: 6, DC: 3, DG: 2, MD: 1 }, "Left back": { DG: 6, DC: 3, DD: 2, MG: 1 }, "Center back": { DC: 6, DD: 4, DG: 4, MC: 1 }, "Midfielder": { MC: 6, MG: 5, MD: 5, AG: 3, AD: 3, BU: 2, DC: 1 }, "Forward": { BU: 6, AG: 5, AD: 5, MG: 3, MD: 3, MC: 1 } };
function lineupAuto() {
  const m = V.matches.find((x) => x.key === lineKey), l = lineDb(), cur = lineupOf({ lineup: l }, m.squad), spots = [...cur.spots], roles = spotsOf(cur.formation);
  const pairs = cur.bench.flatMap((id, n) => roles.map((r, i) => ({ id, i, s: (FIT[player(id).position]?.[r.role] || 0) - n / 100 + (r.role === "G" || player(id).gk ? 0 : 0.2) }))).filter((x) => !spots[x.i] && x.s > (roles[x.i].role === "G" ? 1 : -9) && !(player(x.id).gk && x.i > 0)).sort((a, b) => b.s - a.s), used = new Set();
  for (const x of pairs) if (!spots[x.i] && !used.has(x.id)) { spots[x.i] = x.id; used.add(x.id); }
  Object.assign(l, { size: cur.size, formation: cur.formation, spots }); pick = anchor = null;
  if (!spots[0]) toast("Pas de gardien parmi les présents : choisis qui va au but");
  return lineSaved("Composition");
}

// The club's two contacts, from its FSGT page; a tap on a number calls it.
function contactsCard() {
  const l = V.contacts?.[teamId] || [];
  return `<section class="card flush contacts">${head("Contacts")}${l.map((c) => `<div class="row two"><span class="t">${esc(c.name)}</span><span class="tels">${c.tels.map((n) => `<a class="num" href="tel:${esc(n.replace(/[^\d+]/g, ""))}" aria-label="Appeler ${esc(c.name)} au ${esc(n)}">${esc(n)}</a>`).join("") || `<span class="muted">Pas de numéro</span>`}</span></div>`).join("") || `<p class="empty">Aucun contact connu pour ce club.</p>`}</section>`;
}
/* our games against a team: this season, then all the past ones */
function pastRow(g) {
  return `<div class="row"><div class="day"><b>${D(g.date).getDate()}</b><span>${esc(fmt(g.date, { month: "short" }))}</span></div>
    <div><div class="t">${esc(g.opp)}</div><div class="s"><i class="dot ${g.type}"></i>${esc(compLabel(g))}, ${g.home ? "domicile" : "extérieur"}${g.ff ? ", forfait" : ""}</div></div><span class="score ${g.res}">${g.gf}-${g.ga}</span></div>`;
}
function confrontations(name) {
  const now = V.matches.filter((m) => m.opp_id === teamId), past = (V.past || []).filter((g) => g.club === slug(name)).map((g) => ({ ...g, res: g.gf > g.ga ? "V" : g.gf < g.ga ? "D" : "N" })).sort((a, b) => b.date.localeCompare(a.date));
  const all = [...now.filter((m) => m.res), ...past], r = tallyOf(all), goals = (k) => onField(all).reduce((a, m) => a + m[k], 0), first = past.at(-1)?.season.slice(0, 4), SHOW = 5;
  const rows = (l, before) => l.map((g, i) => `${g.season !== (l[i - 1]?.season ?? before) ? `<div class="k-season">Saison ${esc(g.season)}</div>` : ""}${pastRow(g)}`).join("");
  return `<section class="card flush">${head("Nos confrontations", all.length ? `<span class="muted">${esc(record(all))}</span>` : "")}
    ${past.length ? `<div class="k-part k-total"><p><b>${count(all.length)}</b> depuis ${first}</p><span class="k-split">${VND.filter((k) => r[k]).map((k) => `<i class="${k}" style="flex:${r[k]}">${r[k]}${k}</i>`).join("")}</span><p class="small muted">${onField(all).length ? `${goals("gf")} buts marqués, ${goals("ga")} encaissés${all.some((m) => m.ff) ? ", hors forfaits" : ""}` : "Par forfait, sans match joué"}</p></div>` : ""}
    <div class="rows">${now.length && past.length ? `<div class="k-season">Cette saison</div>` : ""}${now.map(matchRow).join("")}${rows(past.slice(0, SHOW))}${all.length || now.length ? "" : `<p class="empty">Aucun match contre eux.</p>`}</div>
    ${past.length > SHOW ? `<details class="k-more"><summary>Voir les ${past.length - SHOW} matchs plus anciens</summary><div class="rows">${rows(past.slice(SHOW), past[SHOW - 1].season)}</div></details>` : ""}</section>`;
}
function pageTeam() {
  const t = V.table.find((x) => x.id === teamId), games = V.all.filter((m) => m.hid === teamId || m.aid === teamId);
  const name = t?.team || (games[0] ? (games[0].hid === teamId ? games[0].home : games[0].away) : "Équipe");
  const mine = games.filter((m) => m.hg !== null).map((m) => { const h = m.hid === teamId; return { gf: h ? m.hg : m.ag, ga: h ? m.ag : m.hg, home: h, date: m.date, type: m.type, ff: !!m.ff, opp: h ? m.away : m.home }; }).map((x) => ({ ...x, res: x.gf > x.ga ? "V" : x.gf < x.ga ? "D" : "N" }));
  const list = (title, l, cls = "") => (l.length ? `<section class="card flush ${cls}">${head(title)}<div class="rows">${l.map((m) => `<div class="tg"><span class="small muted"><i class="dot ${m.type}"></i>${esc(shortDay(m.date))}, ${esc(compLabel(m))}</span>${gameLine(m, false, teamId)}</div>`).join("")}</div></section>` : "");
  const duel = teamId === "us" ? [] : V.matches.filter((m) => m.opp_id === teamId);
  const division = divisionCard(name, teamId === "us"), ours = V.matches.filter((m) => m.res && m.type !== "amical"), known = !!t || duel.length > 0;      // known: we read their whole calendar
  const theirs = `<section class="card flush">${head("Leurs chiffres")}${mine.length ? `${ringOf(mine, `<b>${mine.length}</b><span>match${mine.length > 1 ? "s" : ""}</span>`)}${gameChart(mine)}` : `<p class="empty">Pas encore de match joué.</p>`}${known ? "" : `<p class="small muted foot">Seulement leurs matchs contre les équipes que nous suivons.</p>`}</section>${known && mine.length && ours.length ? faceOff(name, mine, ours) : ""}`;
  return `<div class="span"><button class="link" data-act="back">‹ Retour</button><h1 class="title">${esc(name)}</h1>${division ? "" : `<p class="muted">Équipe hors de notre championnat</p>`}</div>
    <div class="stack teamcol">${division}${teamId === "us" ? "" : confrontations(name)}
    ${teamId === "us" ? ourFigures(V.matches.filter((m) => m.res)) : theirs}
    ${teamId === "us" ? "" : contactsCard()}
    ${list(teamId === "us" ? "Nos prochains matchs" : "Leurs prochains matchs", games.filter((m) => m.hg === null && daysTo(m.date) >= 0), "nextup")}</div>
    ${list(teamId === "us" ? "Nos résultats" : "Leurs résultats", games.filter((m) => m.hg !== null).reverse())}`;
}
function feesCard(short) {
  const ok = V.players.filter((p) => p.paid).sort(byName), no = V.players.filter((p) => !p.paid).sort(byName);
  const tag = (p, c) => nameTag(p, c, DB ? `data-fee="${esc(p.id)}"` : "");
  return `<section class="card${short ? "" : " span"}">${head("Cotisations", `<span class="muted">${esc(euro(V.fee))}</span>`)}
    <div class="count">${ok.length}<small>/${V.players.length} à jour</small></div>${meter(ok.length, V.players.length)}
    ${no.length ? `<div class="lab">On attend</div><div class="names">${no.map((p) => tag(p, "wait")).join("")}</div>` : `<p>Tout le monde est à jour. Bravo !</p>`}
    ${ok.length && !(short && !no.length) ? `<div class="lab">À jour</div><div class="names">${ok.map((p) => tag(p, "ok")).join("")}</div>` : ""}
    ${short ? "" : `<p class="small muted">Virement de ${esc(euro(V.fee))} sur le compte ${esc(V.payee)}, saison ${esc(V.season)}.${DB ? " Touche un nom pour changer son statut." : ""}</p>`}</section>`;
}
const itemDone = (i, T) => (i.per_player ? T.participants.length > 0 && i.done_by.length >= T.participants.length : !!i.done);
const tourOver = (t) => (t.end || t.start) && daysTo(t.end || t.start) < 0;
const tourDates = (t) => (t.start ? (t.end && t.end !== t.start ? `${shortDay(t.start)} au ${fmt(t.end, { day: "numeric", month: "short", year: "numeric" })}` : fmt(t.start, { day: "numeric", month: "long", year: "numeric" })) : "Dates à définir");
function tourRow(t) {
  const n = t.items.filter((i) => itemDone(i, t)).length;
  return `<button class="tr" data-tour="${esc(t.id)}"><span class="h"><b>${esc(t.name)}</b>${t.start && !tourOver(t) ? `<span class="when">${esc(inDays(t.start))}</span>` : ""}</span><span class="small muted">${esc([t.place, tourDates(t)].filter(Boolean).join(", "))}</span>
    ${t.items.length ? `${meter(n, t.items.length)}<span class="small muted">${n}/${t.items.length} étapes prêtes</span>` : ""}</button>`;
}
function upcomingTours() {
  const l = V.tournaments.filter((t) => !tourOver(t));
  return `<section class="card flush">${head("Prochains tournois")}<div class="rows">${l.map(tourRow).join("") || `<p class="empty">Aucun tournoi prévu pour l'instant.</p>`}</div></section>`;
}
function pageTour() {
  const T = V.tournaments.find((t) => t.id === tourId);
  if (!T) {
    const past = V.tournaments.filter(tourOver).reverse();
    return `<div class="h span"><h2>Tournois</h2>${DB ? `<button class="btn gold" data-act="add-tour">Ajouter un tournoi</button>` : ""}</div>${upcomingTours()}
      ${past.length ? `<section class="card flush">${head("Tournois passés")}<div class="rows">${past.map(tourRow).join("")}</div></section>` : ""}`;
  }
  const n = T.items.filter((i) => itemDone(i, T)).length, people = T.participants.map(player).filter(Boolean).sort(byName);
  const spent = T.costs.reduce((a, c) => a + Number(c.amount || 0), 0), el = DB ? "button" : "div";
  return `<div class="span"><button class="link" data-act="all-tours">‹ Tous les tournois</button><h1 class="title">${esc(T.name)}</h1><div class="facts"><span>${esc([T.place, tourDates(T)].filter(Boolean).join(", "))}</span>${T.start && !tourOver(T) ? `<b class="gold">${esc(inDays(T.start))}</b>` : ""}${DB ? `<button class="link" data-act="edit-tour">Modifier</button>` : ""}</div></div>
    <section class="card flush">${head("Préparation")}<div style="padding:0 16px 14px;display:grid;gap:10px"><div class="count">${n}<small>/${T.items.length} étapes prêtes</small></div>${meter(n, T.items.length)}</div>
      ${T.items.map((i, x) => { const ok = itemDone(i, T), late = i.per_player ? people.filter((p) => !i.done_by.includes(p.id)) : [], did = i.per_player ? people.filter((p) => i.done_by.includes(p.id)) : [];
        const info = [i.per_player && people.length ? `${did.length}/${people.length}` : "", i.due && !ok ? `avant le ${shortDay(i.due)}` : "", i.note || ""].filter(Boolean).join(", ");
        const tag = (p, c) => nameTag(p, c, DB ? `data-did="${x}|${esc(p.id)}"` : "");
        return `<div class="step1"><${el} class="check" ${DB ? `data-item="${x}"` : ""}><span class="tick${ok ? " ok" : ""}">${tick}</span><span><span class="t" style="font-weight:600">${esc(i.label)}</span>${info ? `<br><span class="small muted">${esc(info)}</span>` : ""}</span><span class="small muted">${ok ? "Prêt" : "En cours"}</span></${el}>
          ${i.per_player && (DB || late.length) ? `<div class="who">${people.length ? `<div class="names">${late.map((p) => tag(p, "wait")).join("")}${DB ? did.map((p) => tag(p, "ok")).join("") : ""}</div>${DB ? `<p class="small muted">Touche un nom quand c'est fait.</p>` : ""}` : DB ? `<p class="small muted">Choisis d'abord les participants pour suivre cette étape joueur par joueur.</p><button class="btn" data-act="tour-people">Choisir les participants</button>` : ""}</div>` : ""}</div>`; }).join("")}
      ${DB ? `<div class="foot"><button class="btn" data-act="add-item">Ajouter une étape</button></div>` : ""}</section>
    <div class="stack"><section class="card">${head("Participants", `<span class="muted">${people.length}</span>`)}${people.length ? `<div class="names">${people.map((p) => nameTag(p, "ok")).join("")}</div>` : `<p class="muted">La liste des participants n'est pas encore remplie.</p>`}
      ${DB ? `<button class="btn" data-act="tour-people">Choisir les participants</button>` : ""}</section>
    <section class="card flush">${head("Budget", `<span class="num">${esc(euro(spent))}</span>`)}${T.costs.map((c, x) => `<${el} class="row two" ${DB ? `data-cost="${x}"` : ""}><span><span class="t">${esc(c.label)}</span>${c.note ? `<br><span class="s">${esc(c.note)}</span>` : ""}</span><span class="num">${esc(euro(c.amount))}</span></${el}>`).join("") || `<p class="empty">Aucune dépense saisie.</p>`}
      ${people.length && spent ? `<div class="row two"><span class="t">Par participant</span><b class="num">${esc(euro(spent / people.length))}</b></div>` : ""}
      ${DB ? `<div class="foot"><button class="btn" data-act="add-cost">Ajouter une dépense</button></div>` : ""}</section></div>`;
}
function pageMore() {
  const got = V.players.filter((p) => p.kit.status === "received").length;
  const rows = [["fees", "Cotisations", `${V.players.filter((p) => p.paid).length}/${V.players.length} à jour`], ["kit", "Équipement", `${got}/${V.players.length} joueurs équipés`], ["venues", "Terrains", "Adresses, Waze et Google Maps"]];
  if (DB) rows.push(["settings", "Réglages", "Saison, cotisation, licences, liens des joueurs"]);
  return `<section class="card flush menu span">${rows.map(([k, t, s]) => `<button class="row two" data-page="${k}"><span><span class="t">${t}</span><br><span class="s">${s}</span></span><span class="muted">›</span></button>`).join("")}
    ${DB || archive ? "" : `<button class="row two" data-act="admin"><span class="t">Administration</span><span class="muted">›</span></button>`}</section>
    ${!archive && V.seasons?.past.length ? `<section class="card flush menu span">${head("Saisons précédentes")}${V.seasons.past.map((s) => `<button class="row two" data-act="season" data-season="${esc(s.season)}"><span><span class="t">Saison ${esc(s.season)}</span><br><span class="s">${s.results} matchs joués</span></span><span class="muted">›</span></button>`).join("")}</section>` : ""}
    <p class="small muted span">Calendrier et classement : <a href="${esc(V.source)}" target="_blank" rel="noopener">site FSGT Île-de-France</a>, lus ${esc(when(V.updated))}.</p>`;
}
function pageKit() {
  const ps = [...V.players].sort(byName), of = (s) => ps.filter((p) => p.kit.status === s);
  const mark = (p) => `<span class="st k-${p.kit.status}">${KIT_STATUS.find((s) => s[0] === p.kit.status)[1]}</span>${p.kit.status === "partial" && p.kit.missing ? `<br><span class="small muted">Manque : ${esc(p.kit.missing)}</span>` : ""}`;
  return `<div class="h span"><h2>Équipement</h2>${DB ? `<button class="btn gold" data-act="copy-order" ${of("none").length ? "" : "disabled"}>Copier la commande</button>` : ""}</div>
    <section class="card span"><div class="count">${of("received").length}<small>/${ps.length} joueurs équipés</small></div>${meter(of("received").length, ps.length)}
      ${KIT_STATUS.filter(([s]) => s !== "received" && of(s).length).map(([s, l]) => `<div class="lab">${l}</div><div class="names">${of(s).map((p) => nameTag(p, s === "none" ? "no" : "wait", DB ? `data-player="${esc(p.id)}"` : "")).join("")}</div>`).join("")}</section>
    <section class="card flush span">${head("Un équipement par joueur")}<div class="tablewrap"><table class="kit"><thead><tr><th>N°</th><th>Joueur</th><th>Statut</th><th>Flocage</th><th>Initiales</th><th>Maillot</th><th>Short</th><th>Haut</th><th>Bas</th></tr></thead><tbody>
    ${ps.map((p) => { const k = p.kit; return `<tr class="${p.id === me ? "us" : ""}" ${DB ? `data-player="${esc(p.id)}" tabindex="0"` : ""}><td>${esc(p.number ?? "")}</td><td>${esc(p.name)}</td><td>${mark(p)}</td>${[k.print, k.initials, k.jersey, k.shorts, k.track_top, k.track_bottom].map((x) => `<td>${esc(x || "–")}</td>`).join("")}</tr>${p.gk ? `<tr ${DB ? `data-player="${esc(p.id)}"` : ""}><td>${esc(p.gk_number ?? "")}</td><td>${esc(p.name)}<br><span class="small muted">Maillot gardien</span></td><td>${mark(p)}</td><td>${esc(k.print)}</td><td>–</td><td>${esc(k.gk || "–")}</td><td>–</td><td>–</td><td>–</td></tr>` : ""}`; }).join("")}</tbody></table></div>
    <p class="small muted" style="padding:12px 16px">Un équipement : maillots domicile et extérieur, short, survêtement.</p></section>`;
}
function orderText(p) {
  const k = p.kit || {};
  return `${displayName(p)} : flocage ${k.print || "?"}, n° ${k.number ?? "?"}, initiales ${k.initials || "?"}, maillots ${k.jersey || "?"}, short ${k.shorts || "?"}, survêtement haut ${k.track_top || "?"} et bas ${k.track_bottom || "?"}${p.kit_gk ? `, maillot gardien ${p.kit_gk.jersey || "?"} n° ${p.kit_gk.number ?? "?"}` : ""}`;
}
function pageSettings() {
  const S = DB.settings, lic = (DB.licences || {})[S.season] || {}, ps = DB.players.filter((p) => p.active !== false).sort((a, b) => displayName(a).localeCompare(displayName(b), "fr")), off = DB.players.filter((p) => p.active === false), strangers = unknownVoters(DB, WA);
  const row = (a, b) => `<div class="row two"><span class="t">${a}</span><span class="muted">${esc(b)}</span></div>`;
  return `<section class="card flush">${head("Réglages", `<button class="link" data-act="edit-settings">Modifier</button>`)}${row("Saison", S.season)}${row("Cotisation", euro(S.fee))}${row("Rendez-vous", `${S.rdv} min avant le match`)}${row("Groupe WhatsApp", S.wa_group)}${row("Championnat FSGT", `n° ${S.fsgt_group}`)}
      ${row("Envois WhatsApp", S.wa_live ? "Dans le groupe" : "Test, au robot seulement")}</section>
    <section class="card">${head("Archives")}${SEASONS?.current?.season === S.season ? `<p><b>Saison ${esc(S.season)}</b> : ${SEASONS.current.games} de nos matchs, ${SEASONS.current.all} avec ceux des autres équipes. Dernière copie : ${esc(when(SEASONS.current.saved_at))}.</p>` : `<p class="gold">La saison ${esc(S.season)} n'a pas encore de copie.</p>`}${(SEASONS?.past || []).map((s) => `<button class="link" data-act="season" data-season="${esc(s.season)}">Ouvrir la saison ${esc(s.season)}</button>`).join("")}
      <p class="small muted">La copie se met à jour toute seule. Quand tu changes de saison dans les réglages, elle reste consultable par tous dans « Plus ».</p></section>
    <section class="card">${head("Licences", `<span class="muted">${ps.filter((p) => lic[p.id]).length}/${ps.length}</span>`)}<div class="names">${ps.map((p) => `<button class="name ${lic[p.id] ? "ok" : "wait"}" data-lic="${esc(p.id)}">${esc(displayName(p))}</button>`).join("")}</div><p class="small muted">Touche un nom quand sa licence ${esc(S.season)} est validée.</p></section>
    <section class="card flush span">${head("Liens personnels")}<p class="small muted" style="padding:0 16px 12px">Envoie à chacun son lien en message privé. Celui qui a le lien est connecté à sa place.</p>
      ${ps.map((p) => `<div class="row two"><span class="t">${esc(displayName(p))}</span><span class="acts"><button class="btn" data-as="${esc(p.id)}">Voir</button><button class="btn" data-link="${esc(p.id)}">Copier</button><button class="btn" data-renew="${esc(p.id)}">Nouveau</button></span></div>`).join("")}</section>
    ${strangers.length ? `<section class="card">${head("Votes à associer", `<span class="muted">${strangers.length}</span>`)}<p class="muted">Ces personnes ont voté dans le sondage. Dis qui c'est, une seule fois.</p>${strangers.map((s, n) => `<div class="f"><label for="who-${n}">${esc(s.name || "Sans nom")}${s.id.endsWith("@lid") ? "" : `, numéro finissant par ${esc(s.id.slice(-4))}`}</label><select id="who-${n}" data-who="${esc(s.id)}"><option value="">Choisir un joueur</option>${ps.map((p) => `<option value="${esc(p.id)}">${esc(displayName(p))}</option>`).join("")}</select></div>`).join("")}</section>` : ""}
    ${off.length ? `<section class="card">${head("Anciens joueurs")}<div class="names">${off.map((p) => `<button class="name" data-revive="${esc(p.id)}">${esc(displayName(p))}</button>`).join("")}</div><p class="small muted">Touche un nom pour le réactiver.</p></section>` : ""}
    <section class="card">${head("Mon téléphone")}<p class="muted">Connecte ton téléphone en scannant un code, sans recopier la clé.</p><button class="btn main" data-act="qr">Connecter mon téléphone</button></section>
    <section class="card">${head("Cet appareil")}<button class="btn bad" data-act="logout">Quitter l'administration</button></section>`;
}
function render() {
  const main = $("#main");
  $("#badge").hidden = !DB;
  $("#asbar").hidden = !viewAs;
  if (!V) { $("#nav").hidden = true; main.className = ""; main.innerHTML = locked(); return; }
  if (viewAs) $("#asname").textContent = V.names[me] || "un joueur";
  $("#sub").textContent = `Football, saison ${V.season}`;
  $("#nav").hidden = false;
  $("#nav").innerHTML = PAGES.map(([k, l, i]) => `<button data-page="${k}" ${k === (SUB[page] || page) ? `aria-current="page"` : ""}><svg viewBox="0 0 24 24" aria-hidden="true">${i}</svg>${l}</button>`).join("");
  main.className = "cols";
  main.innerHTML = (archive ? `<div class="asbar span old"><span>Saison ${esc(V.season)}, terminée</span><button class="btn main" data-act="season-back">Revenir à la saison en cours</button></div>` : "") + ({ home: pageHome, games: pageGames, squad: pageSquad, tour: pageTour, team: pageTeam, more: pageMore, fees: () => feesCard(false), venues: pageVenues, kit: pageKit, lineup: DB ? pageLineup : pageGames, fdm: DB ? () => `<div id="fdm" class="span cols2"></div>` : pageGames, settings: DB ? pageSettings : pageMore }[page])();
  loadFaces(); if (page === "fdm" && DB) openSheet();
}
// the official match sheet: its code and the PDF tools are only fetched here, by the admin
let fdmKey = null;
async function openSheet() {
  try { await Promise.all(["fdm.js", "scan.js"].map((f) => fetch(f, { cache: "no-cache" }).catch(() => {}))); const F = await import("./fdm.js"), el = $("#fdm"), m = V.matches.find((x) => x.key === fdmKey); if (el) await F.mount(el, { m, V, DB, esc, store, toast, copy, gh, slug, kick: kickoffMs(m.date, m.time) }); }
  catch (e) { toast(`Feuille de match : ${e.message}`, 6000); }
}
function gameSheet(key) {
  const m = V.matches.find((x) => x.key === key), v = V.venues[m.venue], opp = V.table.find((t) => t.id === m.opp_id), P = m.presence;
  const none = V.players.filter((p) => ![...P.yes, ...m.waiting, ...P.no, ...P.maybe].includes(p.id)).sort(byName);
  const group = (l, ids, c) => (ids.length ? `<div class="lab">${l} (${ids.length})</div><div class="names">${ids.map((x) => (typeof x === "string" ? player(x) : x)).map((p) => nameTag(p, c, DB ? `data-pres="${esc(key)}|${esc(p.id)}"` : "")).join("")}</div>` : "");
  const who = (k) => Object.entries(m.stats).filter(([, s]) => s[k]).sort((a, b) => b[1][k] - a[1][k]).map(([id, s]) => `${V.names[id] || id}${s[k] > 1 ? ` ×${s[k]}` : ""}`).join(", ");
  const goals = Object.values(m.stats).reduce((a, s) => a + (s.g || 0), 0);
  sheet(esc(m.opp), `<div><span class="tag ${m.type}">${esc(compLabel(m))}</span></div>
    <p>${esc(longDay(m.date))}, ${m.home ? "à domicile" : "à l'extérieur"}</p>
    ${m.res ? `<div class="count">${m.gf}-${m.ga} <small>${{ V: "Victoire", N: "Match nul", D: "Défaite" }[m.res]}${m.ff ? " par forfait" : ""}</small></div>` : `<div class="times"><span><small>Rendez-vous</small>${esc(m.rdv ? hour(m.rdv) : "–")}</span><span><small>Coup d'envoi</small>${esc(m.time ? hour(m.time) : "–")}</span></div>`}
    ${who("g") ? `<div><div class="lab">Buts</div>${esc(who("g"))}</div>` : ""}${who("a") ? `<div><div class="lab">Passes décisives</div>${esc(who("a"))}</div>` : ""}
    ${m.motm ? `<div><div class="lab">${m.motm.ids.length > 1 ? "Hommes du match" : "Homme du match"}</div>⭐ ${esc(m.motm.ids.map((x) => V.names[x] || x).join(", "))} <span class="muted">(${m.motm.votes} voix${m.motm.ids.length > 1 ? " chacun" : ""} sur ${m.motm.total})</span></div>` : ""}
    ${DB && m.res && !m.ff ? `<button class="btn gold" data-act="edit-stats" data-key="${esc(key)}">${goals ? `Buts et passes (${goals}/${m.gf} buts attribués)` : "Saisir les buts et les passes"}</button>` : ""}
    ${opp ? `<div class="kitline"><span>${opp.rank}<sup>e</sup>, ${opp.pts} pts</span>${form(opp.form)}</div>` : ""}
    <button class="link" data-team="${esc(m.opp_id)}">Matchs et stats de ${esc(m.opp)}</button>
    ${m.note ? `<p>${esc(m.note)}</p>` : ""}
    ${v ? `<div><b>${esc(place(m))}</b><p class="muted">${esc(v.address)}</p>${v.notes ? `<p>${esc(v.notes)}</p>` : ""}</div>${go(v)}` : m.res ? "" : `<p class="muted">${esc(place(m))}</p>`}
    ${!m.res ? shirtRow(m, DB && ((k) => `data-jersey="${esc(key)}|${k}"`))
      : m.jersey ? `<div class="kitline"><span class="kt ${m.jersey}">${jersey("", m.jersey)}</span>${esc(JERSEY[m.jersey])}, short bleu</div>` : ""}
    ${m.lineup ? `<div class="h"><h2>Composition</h2><span class="muted">${m.lineup.formation}${m.lineup.shown || m.res ? "" : ", brouillon"}</span></div>${pitch(m)}${bench(m)}` : ""}
    ${DB && P.yes.length ? `<button class="btn gold" data-lineup="${esc(key)}">${m.lineup ? "Modifier la composition" : "Faire la composition"}</button>` : ""}
    ${DB && m.type !== "amical" && !m.ff && daysTo(m.date) >= -10 ? `<button class="btn gold" data-act="fdm" data-key="${esc(key)}">Feuille de match FSGT</button>` : ""}
    ${DB && !m.res ? `<button class="btn" data-act="poster" data-key="${esc(key)}">Voir et choisir l'affiche</button>` : DB && m.res === "V" ? `<button class="btn" data-act="cheer" data-key="${esc(key)}">Voir et choisir l'affiche de la victoire</button>` : ""}
    ${group("Présents", P.yes, "ok")}${m.waiting.length ? group("Liste d'attente", m.waiting, "wait") + `<p class="small muted">${SQUAD} joueurs maximum par match : les premiers à répondre jouent.</p>` : ""}${group("Peut-être", P.maybe, "")}${group("Absents", P.no, "no")}${m.res && !P.yes.length && !DB ? "" : group(m.res ? "Présence non saisie" : "Sans réponse", none, "wait")}
    ${DB ? `<p class="small muted">Touche un nom pour changer sa réponse : présent, absent, sans réponse.</p><button class="btn" data-act="${m.own ? "edit-friendly" : "edit-game"}" data-key="${esc(key)}">${m.own ? "Modifier le match ou le score" : daysTo(m.date) <= 0 ? "Saisir le score, modifier l'heure ou la note" : "Modifier l'heure, le rendez-vous, le lieu ou la note"}</button>` : ""}`);
}
function editStats(key) {
  const m = V.matches.find((x) => x.key === key), g = game(key);
  const list = [...V.players].sort((a, b) => m.presence.yes.includes(b.id) - m.presence.yes.includes(a.id) || byName(a, b));
  const step = (id, k, l) => `<span class="step" role="group" aria-label="${l}"><button type="button" data-step="${esc(id)}|${k}|-1" aria-label="Moins">−</button><output data-val="${esc(id)}|${k}">${m.stats[id]?.[k] || 0}</output><button type="button" data-step="${esc(id)}|${k}|1" aria-label="Plus">+</button></span>`;
  sheet(`${esc(m.opp)} ${m.gf}-${m.ga}`, `<form id="form" style="display:grid;gap:12px"><div class="gs head"><span></span><span>Buts</span><span>Passes</span></div>${list.map((p) => `<div class="gs"><b>${esc(p.name)}</b>${step(p.id, "g", `Buts ${esc(p.name)}`)}${step(p.id, "a", `Passes ${esc(p.name)}`)}</div>`).join("")}
    <p class="small muted">Un but contre son camp de l'adversaire ne se saisit pas. Un joueur avec un but ou une passe est compté présent.</p><button class="btn main">Enregistrer</button></form>`);
  onSave = () => {
    const out = {};
    for (const o of document.querySelectorAll("[data-val]")) { const [id, k] = o.dataset.val.split("|"), n = +o.textContent; if (n) (out[id] ||= {})[k] = n; }
    const sum = Object.values(out).reduce((a, s) => a + (s.g || 0), 0), as = Object.values(out).reduce((a, s) => a + (s.a || 0), 0);
    if (sum > m.gf) return toast(`${sum} buts saisis, mais nous en avons marqué ${m.gf}`);
    if (as > m.gf) return toast(`${as} passes saisies pour ${m.gf} buts`);
    g.stats = out; for (const id of Object.keys(out)) (g.presence ||= {})[id] = "yes";
    return save(`Buts et passes ${m.opp}`).then(() => 0);
  };
}
function editFriendly(id) {
  const f = id ? DB.friendlies.find((x) => x.id === id) : { type: "amical", home: true };
  formSheet(id ? esc(f.opp) : "Nouveau match", [["", [["opp", "Adversaire", "text", f.opp, { full: 1 }], ["type", "Type", "select", f.type, { options: [["amical", "Amical"], ["coupe", "Coupe"]] }], ["comp", "Nom de la compétition", "text", f.comp], ["date", "Date", "date", f.date], ["time", "Coup d'envoi", "time", f.time],
    ["home", "On joue", "select", f.home === false ? "0" : "1", { options: [["1", "À domicile"], ["0", "À l'extérieur"]] }], ["venue", "Terrain", "select", f.venue, { options: [["", "À confirmer"], ...Object.entries(V.venues).map(([k, v]) => [k, v.name])] }]]],
    ["Score, après le match", [["gf", "Nos buts", "number", f.gf], ["ga", "Leurs buts", "number", f.ga]]]],
    (d) => {
      if (!d.opp.trim() || !d.date) return toast("Il faut un adversaire et une date");
      if ((d.gf === "") !== (d.ga === "")) return toast("Saisis les deux scores, ou aucun");
      Object.assign(f, d, { opp: d.opp.trim(), comp: d.comp.trim(), home: d.home === "1", gf: d.gf === "" ? null : +d.gf, ga: d.ga === "" ? null : +d.ga });
      if (!id) { f.id = `m-${Date.now().toString(36)}`; DB.friendlies.push(f); }
      return save(`Match ${f.opp}`);
    }, id ? ["Supprimer", () => { DB.friendlies = DB.friendlies.filter((x) => x.id !== id); delete DB.games[id]; return save(`Match ${f.opp} supprimé`); }] : null);
}
function playerSheet(id) {
  if (DB) return editPlayer(DB.players.find((p) => p.id === id));
  const p = player(id), done = V.matches.filter((m) => m.res);
  const line = (l, v) => `<div class="row two" style="padding-inline:0"><span class="t">${l}</span><span>${v}</span></div>`, st = (ok, a, b) => `<span class="st${ok ? " ok" : ""}">${ok ? a : b}</span>`;
  sheet(`${esc(p.name)} <span class="muted">${esc(p.gk ? p.gk_number : p.number ?? "")}</span>`, `${V.portraits?.files[p.id] ? face(p, "big") : ""}<p>${esc(POS[p.position] || p.position)}${p.gk && p.number ? `, n° ${esc(p.number)} dans le champ` : ""}</p>
    <div>${line("Matchs joués", played(id, done).length)}${line("Buts", total(id, done, "g"))}${line("Passes décisives", total(id, done, "a"))}${stars(id, done) ? line("Homme du match", `⭐ ${stars(id, done)}`) : ""}
    ${line("Cotisation", st(p.paid, "À jour", "En attente"))}${line("Licence", st(p.licence, "Validée", "En attente"))}${line("Équipement", `<span class="st k-${p.kit.status}">${KIT_STATUS.find((s) => s[0] === p.kit.status)[1]}</span>`)}</div>
    ${V.tournaments.filter((t) => !tourOver(t) && t.participants.includes(id)).map((t) => `<div><div class="lab">${esc(t.name)}</div>${t.items.filter((i) => i.per_player).map((i) => line(esc(i.label), st(i.done_by.includes(id), "Fait", "En attente"))).join("") || line("Participant", st(true, "Oui", ""))}</div>`).join("")}`);
}
function editPlayer(p) {
  const isNew = !p; p = p || { kit: { status: "none" } };
  const k = p.kit || {}, g = p.kit_gk, S = DB.settings, lic = ((DB.licences || {})[S.season] || {})[p.id], fee = ((DB.fees || {})[S.season] || {})[p.id];
  const tours = DB.tournaments.filter((t) => !tourOver(t));
  const sizes = { options: ["", "XS", "S", "M", "L", "XL", "XXL"].map((s) => [s, s || "–"]) };
  formSheet(isNew ? "Nouveau joueur" : esc(displayName(p)), [
    ["", [["first", "Prénom", "text", p.first], ["last", "Nom", "text", p.last], ["display", "Surnom affiché", "text", p.display], ["position", "Poste", "select", p.position, { options: [["", "–"], ...Object.entries(POS)] }], ["captain", "Capitaine", "check", p.captain]]],
    ["Licence et cotisation", [["licence", "Numéro de licence", "text", p.licence], ["born", "Date de naissance", "date", p.born], ["phone", "Téléphone WhatsApp", "tel", p.phone, { full: 1 }], ["lic_ok", `Licence ${esc(S.season)} validée`, "check", lic], ["fee_ok", `Cotisation ${esc(S.season)} payée`, "check", fee]]],
    ["Équipement", [["status", "Statut", "select", k.status || "none", { options: KIT_STATUS }], ["missing", "Ce qui manque", "text", k.missing], ["number", "Numéro", "number", k.number], ["print", "Flocage", "text", k.print], ["initials", "Initiales", "text", k.initials], ["jersey", "Taille maillots", "select", k.jersey, sizes], ["shorts", "Taille short", "select", k.shorts, sizes], ["track_top", "Haut survêtement", "select", k.track_top, sizes], ["track_bottom", "Bas survêtement", "select", k.track_bottom, sizes],
      ["note", "Remarque (visible par toi seul)", "text", k.note, { full: 1 }], ["is_gk", "Gardien (maillot vert en plus)", "check", g],
      ...(g ? [["gk_number", "Numéro gardien", "number", g.number], ["gk_jersey", "Taille gardien", "select", g.jersey, sizes]] : [])]],
    ...(isNew ? [] : tours.map((t) => [esc(t.name), [[`t_${t.id}`, "Participe au tournoi", "check", (t.participants || []).includes(p.id)], ...t.items.flatMap((i, x) => (i.per_player ? [[`i_${x}_${t.id}`, esc(i.label), "check", (i.done_by || []).includes(p.id)]] : []))]])),
  ], (d) => {
    if (!d.first.trim()) return toast("Le prénom est obligatoire");
    if (isNew) { let id = slug(d.first), n = 2; while (DB.players.some((x) => x.id === id)) id = `${slug(d.first)}-${n++}`; p.id = id; p.active = true; p.code = newCode(); DB.players.push(p); }
    Object.assign(p, { first: d.first.trim(), last: d.last.trim().toUpperCase(), display: d.display.trim() || undefined, position: d.position, captain: d.captain, licence: d.licence.trim(), born: d.born, phone: phoneOf(d.phone) || undefined });
    p.kit = { ...k, number: d.number === "" ? null : +d.number, print: d.print, initials: d.initials, jersey: d.jersey, shorts: d.shorts, track_top: d.track_top, track_bottom: d.track_bottom, note: d.note, status: d.status, missing: d.status === "partial" ? d.missing.trim() : "" };
    p.kit_gk = d.is_gk ? { print: d.print, ...(g || {}), number: d.gk_number === undefined ? 1 : d.gk_number === "" ? null : +d.gk_number, jersey: d.gk_jersey ?? d.jersey } : undefined;
    mark("licences", p.id, d.lic_ok); mark("fees", p.id, d.fee_ok);
    const put = (l, on) => (on ? [...new Set([...(l || []), p.id])] : (l || []).filter((y) => y !== p.id));
    if (!isNew) for (const t of tours) { const steps = t.items.map((i, x) => [i, d[`i_${x}_${t.id}`]]).filter(([i]) => i.per_player); t.participants = put(t.participants, d[`t_${t.id}`] || steps.some(([, on]) => on)); for (const [i, on] of steps) i.done_by = put(i.done_by, on); }
    return save(`${displayName(p)} : fiche mise à jour`);
  }, isNew ? null : ["Désactiver", () => { p.active = false; return save(`${displayName(p)} désactivé`); }]);
}
const tourDb = () => DB.tournaments.find((t) => t.id === tourId);
const TOUR_STEPS = ["Liste de participants", "Inscription", "Transport", "Hébergement", "Transport local", "Acompte", "Adhésion SCS"];
function editTour(isNew) {
  const T = isNew ? { items: TOUR_STEPS.map((label) => ({ label, done: false, per_player: false, done_by: [] })), participants: [], costs: [] } : tourDb();
  formSheet(isNew ? "Nouveau tournoi" : "Tournoi", [["", [["name", "Nom", "text", T.name, { full: 1 }], ["place", "Lieu", "text", T.place, { full: 1 }], ["start", "Début", "date", T.start], ["end", "Fin", "date", T.end]]]],
    (d) => {
      if (!d.name.trim()) return toast("Le nom est obligatoire");
      if (d.start && d.end && d.end < d.start) return toast("La fin est avant le début");
      Object.assign(T, d, { name: d.name.trim() });
      if (isNew) { let id = slug(d.name) || "tournoi", n = 2; while (DB.tournaments.some((x) => x.id === id)) id = `${slug(d.name)}-${n++}`; T.id = id; DB.tournaments.push(T); tourId = id; page = "tour"; }
      return save(`Tournoi ${T.name}`);
    }, isNew ? null : ["Supprimer", () => { DB.tournaments = DB.tournaments.filter((t) => t !== T); tourId = null; return save(`Tournoi ${T.name} supprimé`); }]);
}
function editItem(x) {
  const T = tourDb(), i = x === null ? { label: "", done_by: [] } : T.items[x];
  formSheet(x === null ? "Nouvelle étape" : esc(i.label), [["", [["label", "Étape", "text", i.label, { full: 1 }], ["due", "À faire avant le", "date", i.due], ["note", "Précision", "text", i.note], ["per_player", "À suivre joueur par joueur", "check", i.per_player, { hint: "Les participants s'affichent sous l'étape : tu touches le nom de chacun quand il l'a fait." }], ...(i.per_player ? [] : [["done", "C'est fait", "check", i.done]])]],
    ],
    (d) => { if (!d.label.trim()) return toast("Donne un nom à l'étape"); Object.assign(i, { label: d.label.trim(), due: d.due, note: d.note, per_player: d.per_player, done: !!d.done }); i.done_by ||= []; if (x === null) T.items.push(i); return save(`${T.name} : ${i.label}`); },
    x === null ? null : ["Supprimer", () => { T.items.splice(x, 1); return save(`${T.name} : étape supprimée`); }]);
}
function editCost(x) {
  const T = tourDb(), c = x === null ? {} : T.costs[x];
  formSheet(x === null ? "Nouvelle dépense" : esc(c.label), [["", [["label", "Dépense", "text", c.label, { full: 1 }], ["amount", "Montant (€)", "number", c.amount], ["note", "Payé par, remarque", "text", c.note]]]],
    (d) => { if (!d.label.trim()) return toast("Donne un nom à la dépense"); Object.assign(c, { label: d.label.trim(), amount: +d.amount || 0, note: d.note }); if (x === null) (T.costs ||= []).push(c); return save(`${T.name} : ${c.label}`); },
    x === null ? null : ["Supprimer", () => { T.costs.splice(x, 1); return save(`${T.name} : dépense supprimée`); }]);
}

/* ---------- admin data (GitHub, or the local preview server) ---------- */
const b64dec = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, "")), (c) => c.charCodeAt(0)));
const b64enc = (s) => { let o = ""; for (const x of new TextEncoder().encode(s)) o += String.fromCharCode(x); return btoa(o); };
const DATA = "football/data";              // folder in the private repo
async function gh(path, opts = {}) {
  const base = LOCAL && ["local", "readonly"].includes(admin.token) ? "/api" : `https://api.github.com/repos/${admin.repo}`;
  const r = await fetch(base + path, { cache: "no-store", ...opts, headers: { Authorization: `Bearer ${admin.token}`, Accept: "application/vnd.github+json" } });
  if (!r.ok) throw Object.assign(new Error(r.status === 401 ? "Clé refusée" : r.status === 404 ? "Données introuvables avec cette clé" : `Erreur GitHub ${r.status}`), { status: r.status });
  return r.json();
}
// A key may be able to read but not to save. Asking to replace a version that does not exist tells which: nothing is ever written.
async function canSave() {
  const r = await fetch((LOCAL && ["local", "readonly"].includes(admin.token) ? "/api" : `https://api.github.com/repos/${admin.repo}`) + `/contents/${DATA}/db.json`, { method: "PUT", headers: { Authorization: `Bearer ${admin.token}`, Accept: "application/vnd.github+json" }, body: JSON.stringify({ message: "test", content: "e30=", sha: "0".repeat(40) }) });
  return r.status === 409 || r.status === 422;
}
const READONLY = "Cette clé peut lire mais pas enregistrer. Utilise « court robot phone », ou connecte ce téléphone depuis ton ordinateur (Réglages).";
async function enter(repo, token) {              // connects as admin only with a key that can save
  admin = { repo, token };
  try { await loadAdmin(); if (!await canSave()) throw new Error(READONLY); admin.ok = true; store.set("admin", JSON.stringify(admin)); }
  catch (e) { admin = null; DB = null; store.set("admin", null); throw e; }
}
async function loadAdmin() {
  const [d, l] = await Promise.all([gh(`/contents/${DATA}/db.json`), gh(`/contents/${DATA}/league.json`)]);
  DB = migrate(JSON.parse(b64dec(d.content))); dbSha = d.sha; LEAGUE = JSON.parse(b64dec(l.content));
  try { PORTRAITS = JSON.parse(b64dec((await gh("/contents/football/portraits/index.json")).content)); } catch { PORTRAITS = null; }
  try { SEASONS = JSON.parse(b64dec((await gh(`/contents/${DATA}/seasons/index.json`)).content)); } catch { SEASONS = null; }
  try { WA = JSON.parse(b64dec((await gh(`/contents/${DATA}/wa.json`)).content)); } catch { WA = {}; }
  V = adminView();
}
let writing = null, lastMsg = "", due = 0;
window.addEventListener("beforeunload", (e) => { if (writing) e.preventDefault(); });     // unsaved changes: ask before leaving
let PORTRAITS = null, WA = {}, SEASONS = null;
const adminView = () => ({ ...buildView(DB, LEAGUE, { drafts: true, wa: WA }), seasons: SEASONS?.past.length ? SEASONS : null, portraits: PORTRAITS });
function save(msg, keepSheet, wait = 700) {
  V = adminView(); lastMsg = msg; due = Date.now() + wait;
  if (!keepSheet) closeSheet();
  render();
  writing ||= (async () => {
    while (due) {
      while (Date.now() < due) await new Promise((r) => setTimeout(r, 60));
      due = 0;
      try {
        const j = await gh(`/contents/${DATA}/db.json`, { method: "PUT", body: JSON.stringify({ message: lastMsg, content: b64enc(JSON.stringify(DB, null, 1) + "\n"), sha: dbSha }) });
        dbSha = j.content.sha; if (!due) toast("Enregistré");
      } catch (e) {
        due = 0; toast(e.status === 409 ? "Modifié ailleurs entre-temps : recommence" : e.status === 403 ? READONLY : `Pas enregistré : ${e.message}`, 6000);
        try { await loadAdmin(); render(); } catch { /* keep what is on screen */ }
      }
    }
    writing = null;
  })();
  return writing;
}

/* ---------- actions ---------- */
const askAdmin = () => formSheet("Administration", [["", [["repo", "Dépôt privé", "text", admin?.repo || "aybsaadaoui/tcpr-robot", { full: 1 }], ["token", "Clé GitHub", "password", "", { full: 1 }]]]], async (d) => {
    try { await enter(d.repo.trim(), d.token.trim()); closeSheet(); render(); } catch (e) { toast(e.message, 7000); }
  });

const ACT = {
  close: closeSheet,
  danger: (b) => { if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = "Toucher encore pour confirmer"; return; } onSave.danger(); },
  admin: async () => {
    // same address as the tennis app: if its key is on this phone, use it instead of asking again
    try { const s = JSON.parse(localStorage.getItem("tcpr-robot-settings") || "{}"); if (s.token) { await enter(s.repo, s.token); location.hash ? ACT["as-admin"]() : render(); return; } } catch { admin = null; }
    askAdmin();
  },
  qr: () => {
    const q = qrcode(0, "M"); q.addData(`${location.origin}${location.pathname}#admin-${admin.token}`); q.make();
    sheet("Connecter mon téléphone", `<div class="qr">${q.createSvgTag({ cellSize: 6, margin: 18, scalable: true })}</div><ol><li>Ouvre l'appareil photo du téléphone et vise ce code.</li><li>Touche le lien qui apparaît : tu es connecté en admin.</li><li>Dans Safari : <b>Partager</b>, puis <b>Sur l'écran d'accueil</b>.</li></ol><p class="err">Ce code donne tous tes droits d'administration. Ne le montre à personne et n'en fais pas de capture d'écran.</p>`);
  },
  logout: () => { store.set("admin", null); history.replaceState(null, "", location.pathname); location.reload(); },
  "add-player": () => editPlayer(null),
  "edit-game": (b) => {
    const key = b.dataset.key, m = V.matches.find((x) => x.key === key), g = DB.games[key] || {};
    formSheet(esc(m.opp), [["", [["time", "Coup d'envoi (vide : heure FSGT)", "time", g.time], ["rdv", `Rendez-vous (vide : ${DB.settings.rdv} min avant)`, "time", g.rdv], ["venue", "Terrain", "select", g.venue, { full: 1, options: [["", "Celui du site FSGT"], ...Object.entries(V.venues).map(([k, v]) => [k, v.name])] }], ["note", "Note pour l'équipe", "area", g.note]]], ...(daysTo(m.date) <= 0 && (!m.res || g.score) ? [["Score, avant la FSGT", [["gf", "Nos buts", "number", g.score?.gf], ["ga", "Leurs buts", "number", g.score?.ga]]]] : [])],
      (d) => { (DB.games ||= {})[key] = { ...g, time: d.time, rdv: d.rdv, venue: d.venue, note: d.note.trim() }; if ("gf" in d) { if ((d.gf === "") !== (d.ga === "")) return toast("Saisis les deux scores, ou aucun"); DB.games[key].score = d.gf === "" ? undefined : { gf: +d.gf, ga: +d.ga }; } return save(`Match ${m.opp} modifié`); });
  },
  "edit-settings": () => {
    const S = DB.settings;
    formSheet("Réglages", [["", [["season", "Saison", "text", S.season], ["fee", "Cotisation (€)", "number", S.fee], ["rdv", "Rendez-vous (minutes avant)", "number", S.rdv], ["payee", "Compte à créditer", "text", S.payee, { full: 1 }], ["wa_group", "Groupe WhatsApp", "text", S.wa_group], ["fsgt_group", "N° championnat FSGT (g=)", "text", S.fsgt_group], ["team", "Nom de l'équipe sur le site FSGT", "text", S.team, { full: 1 }], ["wa_live", "Envoyer dans le groupe (sinon : test)", "check", S.wa_live]]]],
      (d) => {
        d.season = d.season.trim();
        if (d.season !== S.season) {              // a new season: only once the old one is safely kept
          if (!seasonDates(d.season)) return toast("Écris la saison comme ceci : 2027-2028", 6000);
          if (d.season > S.season && SEASONS?.current?.season !== S.season) return toast(`La saison ${S.season} n'est pas encore archivée. Réessaie dans quelques minutes.`, 7000);
          if (d.season < S.season) return toast("Pour revoir une ancienne saison, ouvre-la dans « Plus »", 6000);
        }
        Object.assign(S, d, { fee: +d.fee || 0, rdv: Math.max(0, +d.rdv || 0) }); return save("Réglages modifiés"); });
  },
  season: async (b) => {                         // read only: the admin's tools are put aside meanwhile
    const s = V.seasons.past.find((x) => x.season === b.dataset.season);
    try {
      if (writing) await writing;
      const r = await fetch(`s/${s.file}.bin`); if (!r.ok) throw new Error(r.status);
      const old = JSON.parse(new TextDecoder().decode(await openBytes(V.seasons.key, new Uint8Array(await r.arrayBuffer()))));
      archive = { V, DB, page }; V = { ...old, portraits: V.portraits }; DB = null; page = "games"; matchTab = "games"; teamId = tourId = calRef = roundN = null; trail.length = 0; closeSheet(); render(); window.scrollTo(0, 0);
    } catch { toast("Impossible d'ouvrir cette saison. Vérifie ta connexion et réessaie.", 6000); }
  },
  "season-back": () => { ({ V, DB, page } = archive); archive = null; matchTab = "games"; teamId = tourId = calRef = roundN = null; trail.length = 0; closeSheet(); render(); window.scrollTo(0, 0); },
  "add-tour": () => editTour(true),
  "edit-tour": () => editTour(false),
  "all-tours": () => { tourId = null; render(); window.scrollTo(0, 0); },
  "edit-stats": (b) => editStats(b.dataset.key),
  "add-friendly": () => editFriendly(null),
  "edit-friendly": (b) => editFriendly(b.dataset.key),
  poster: (b) => posterSheet(b.dataset.key),
  fdm: (b) => { trail.push({ page, teamId, y: window.scrollY }); page = "fdm"; fdmKey = b.dataset.key; closeSheet(); render(); window.scrollTo(0, 0); },
  cheer: (b) => cheerSheet(b.dataset.key),
  "cheer-auto": (b) => chooseCheer(b.dataset.key, null),
  "poster-auto": (b) => choosePoster(b.dataset.key, null),
  "line-auto": () => lineupAuto(),
  "line-clear": () => { const l = lineDb(); l.spots = []; pick = anchor = null; lineSaved("Composition vidée"); },
  "line-out": () => { const l = lineDb(); l.spots[pick.spot] = null; pick = anchor = null; lineSaved("Composition"); },
  "line-show": () => { const l = lineDb(); l.shown = !l.shown; if (l.shown) l.at = Date.now(); lineSaved(l.shown ? "Composition publiée" : "Composition masquée", 0); },
  back: () => { const p = trail.pop(); page = p?.page || "games"; teamId = p?.teamId || null; render(); window.scrollTo(0, p?.y || 0); },
  "as-admin": () => { store.set("code", null); history.replaceState(null, "", location.pathname); location.reload(); },
  "add-item": () => editItem(null),
  "tour-people": () => {
    const T = tourDb();
    formSheet(`Participants <button type="button" class="link" data-act="check-all">Tout cocher</button>`, [["", DB.players.filter((p) => p.active !== false).map((p) => ["p_" + p.id, esc(displayName(p)), "check", T.participants?.includes(p.id)])]],
      (d) => { T.participants = Object.keys(d).filter((k) => d[k]).map((k) => k.slice(2)); return save("Participants du tournoi modifiés"); });
  },
  "check-all": () => { const l = [...document.querySelectorAll("#form input[type=checkbox]")], on = l.some((c) => !c.checked); l.forEach((c) => { c.checked = on; }); },
  "add-cost": () => editCost(null),
  "add-venue": () => editVenue(null),
  "copy-order": () => copy(`Commande SLB Clamart Sports\n${DB.players.filter((p) => p.active !== false && (p.kit?.status || "none") === "none").map((p) => `- ${orderText(p)}`).join("\n")}`, "Commande copiée"),
};
async function copy(t, msg) { try { await navigator.clipboard.writeText(t); toast(msg); } catch { sheet("À copier", `<code style="white-space:pre-wrap">${esc(t)}</code>`); } }
function editVenue(k) {
  const v = k ? V.venues[k] : {};
  formSheet(k ? esc(v.name) : "Nouveau terrain", [["", [["name", "Nom", "text", v.name, { full: 1 }], ["address", "Adresse", "text", v.address, { full: 1 }], ["surface", "Surface", "text", v.surface, { full: 1 }], ["notes", "Parking, code d'entrée, vestiaires…", "area", v.notes]]]],
    (d) => { if (!d.name.trim()) return toast("Le nom est obligatoire"); (DB.venues ||= {})[k || slug(d.name)] = d; return save(`Terrain ${d.name} modifié`); });
}
const game = (key) => ((DB.games ||= {})[key] ||= {});

document.addEventListener("click", (e) => {
  if (e.target.id === "scrim") return closeSheet();
  const b = e.target.closest("[data-page],[data-mt],[data-game],[data-player],[data-act],[data-fee],[data-lic],[data-pres],[data-jersey],[data-item],[data-cost],[data-venue],[data-link],[data-renew],[data-as],[data-revive],[data-team],[data-tour],[data-cal],[data-mo],[data-round],[data-st],[data-step],[data-zone],[data-spot],[data-lineup],[data-size],[data-form],[data-ls],[data-lp],[data-lj],[data-did],[data-pl],[data-pose],[data-cheer]");
  if (!b) return;
  const d = b.dataset;
  if (d.mt) matchTab = d.mt;
  if (d.step) { const [id, k, n] = d.step.split("|"), o = document.querySelector(`[data-val="${id}|${k}"]`); o.textContent = Math.min(20, Math.max(0, +o.textContent + +n)); return; }
  if (d.lineup) { trail.push({ page, teamId, y: window.scrollY }); page = "lineup"; lineKey = d.lineup; pick = anchor = null; closeSheet(); render(); window.scrollTo(0, 0); return; }
  if (page === "lineup" && DB && (d.size || d.form || d.ls || d.lp || d.lj !== undefined)) return lineupTap(d);
  if (d.zone) { mapZone = d.zone; return render(); }
  if (d.spot) { const c = document.getElementById(`v-${d.spot}`); c?.scrollIntoView({ behavior: "smooth", block: "center" }); c?.classList.add("flash"); setTimeout(() => c?.classList.remove("flash"), 1600); return; }
  if (d.cal) { calMode = d.cal; store.set("cal", d.cal); return render(); }
  if (d.mo) { calRef = d.mo === "0" ? null : new Date(calRef.getFullYear(), calRef.getMonth() + +d.mo, 1); return render(); }
  if (d.round) { roundN = +d.round; return render(); }
  if (d.st) { statType = d.st; return render(); }
  if (d.team) { trail.push({ page, teamId, y: window.scrollY }); page = "team"; teamId = d.team; closeSheet(); render(); window.scrollTo(0, 0); return; }
  if (d.tour) { page = "tour"; tourId = d.tour; closeSheet(); render(); window.scrollTo(0, 0); return; }
  if (d.page || d.mt) { if (d.page) { page = d.page; tourId = null; trail.length = 0; } render(); window.scrollTo(0, 0); return; }
  if (d.game) return gameSheet(d.game);
  if (d.player) return playerSheet(d.player);
  if (d.act) return ACT[d.act](b);
  if (!DB) return;
  const nm = (id) => displayName(DB.players.find((p) => p.id === id));
  if (d.fee) { const p = player(d.fee); mark("fees", p.id, !p.paid); return save(`Cotisation ${p.name} : ${p.paid ? "en attente" : "payée"}`); }
  if (d.lic) { const p = player(d.lic); mark("licences", p.id, !p.licence); return save(`Licence ${p.name} : ${p.licence ? "en attente" : "validée"}`); }
  if (d.pres) {
    const [key, id] = d.pres.split("|"), g = game(key), P = (g.presence ||= {}), pr = V.matches.find((x) => x.key === key), cur = [...pr.presence.yes, ...pr.waiting].includes(id) ? "yes" : ["no", "maybe"].find((k) => pr.presence[k].includes(id));      // what the screen shows, votes included
    const nxt = { undefined: "yes", yes: "no", no: "none", maybe: "yes" }[cur], voted = Object.values(WA).some((b) => Object.keys(b?.votes?.[key] || {}).length);
    if (nxt !== "none" || voted) P[id] = nxt; else delete P[id];
    // before kick-off, remember when the answer was given (the last change counts)
    const m = V.matches.find((x) => x.key === key), now = Date.now();
    if (!m.res && now < kickoffMs(m.date, m.time)) { if (P[id]) (g.answers ||= {})[id] = new Date(now).toISOString(); else if (g.answers) delete g.answers[id]; }
    save(`Présence ${nm(id)}`, true); return gameSheet(key);
  }
  if (d.jersey !== undefined) { const [key, j] = d.jersey.split("|"); game(key).jersey = j || null; save("Couleur du maillot", true); return gameSheet(key); }
  if (d.cheer) { const [key, k, pose] = d.cheer.split("|"); return chooseCheer(key, cheerNow.map((c, i) => (i === +k ? { ...c, pose } : c))); }
  if (d.pose) { const [key, field, pose] = d.pose.split("|"); return choosePoster(key, { ...posterNow, [field]: pose }); }
  if (d.pl) { const [key, l] = d.pl.split("|"); return choosePoster(key, { layout: +l }); }
  if (d.did) { const [x, id] = d.did.split("|"), i = tourDb().items[+x], l = (i.done_by ||= []); i.done_by = l.includes(id) ? l.filter((y) => y !== id) : [...l, id]; return save(`${tourDb().name}, ${i.label} : ${nm(id)}`, true); }
  if (d.item) return editItem(+d.item);
  if (d.cost) return editCost(+d.cost);
  if (d.venue) return editVenue(d.venue);
  if (d.as) { const p = DB.players.find((x) => x.id === d.as); location.hash = `${p.id}-${p.code}`; return; }
  if (d.revive) { const p = DB.players.find((x) => x.id === d.revive); p.active = true; return save(`${displayName(p)} réactivé`); }
  if (d.link) { const p = DB.players.find((x) => x.id === d.link); return copy(`${location.origin}${location.pathname}#${p.id}-${p.code}`, `Lien de ${displayName(p)} copié`); }
  if (d.renew) {
    if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = "Confirmer ?"; return; }
    const p = DB.players.find((x) => x.id === d.renew); p.code = newCode(); return save(`Nouveau lien pour ${displayName(p)}`);
  }
});
document.addEventListener("change", (e) => {
  if (e.target.dataset?.cheerer && DB) {                 // someone already on the poster: the two swap places
    const k = +e.target.dataset.slot, id = e.target.value, l = cheerNow.map((c) => ({ ...c })), other = l.findIndex((c) => c.id === id);
    if (!id) l.splice(k, 1); else if (other >= 0 && l[k]) [l[k], l[other]] = [l[other], l[k]]; else if (other < 0) l[k] = { id, pose: "celebrate" };
    return chooseCheer(e.target.dataset.cheerer, l);
  }
  if (e.target.dataset?.star && DB) { const f = e.target.dataset.field; return choosePoster(e.target.dataset.star, { ...posterNow, [f]: e.target.value, [f === "star" ? "pose" : "pose2"]: undefined }); }
  const id = e.target.dataset?.who, p = id && e.target.value && DB?.players.find((x) => x.id === e.target.value); if (!p) return;
  p.wa = [...new Set([...(p.wa || []), id])]; save(`Votes WhatsApp de ${displayName(p)}`);
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!onSave) return;
  const d = {};
  for (const el of e.target.elements) if (el.name) d[el.name] = el.type === "checkbox" ? el.checked : el.value;
  await onSave(d);
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); else if (e.key === "Enter" && e.target.matches("tr[tabindex],g[tabindex]")) e.target.dispatchEvent(new MouseEvent("click", { bubbles: true })); });

/* ---------- start ---------- */
async function start() {
  // the phone link from the QR code. It stays in the address, so the Home Screen icon opens as admin too
  const key = (location.hash.match(/^#admin-([A-Za-z0-9_]{5,})$/) || [])[1];
  if (key && key !== admin?.token) { try { await enter("aybsaadaoui/tcpr-robot", key); render(); toast("Téléphone connecté en admin"); return; } catch (e) { toast(e.message, 7000); } }
  // keys saved before this check existed
  else if (admin && !admin.ok) { try { await enter(admin.repo, admin.token); } catch (e) { if (e.message === READONLY) toast(READONLY, 9000); else try { admin = JSON.parse(store.get("admin") || "null"); } catch { /* none */ } } }
  const given = key ? null : codeFrom(location.hash), code = given || (admin ? null : store.get("code"));
  viewAs = !!(admin && given);                      // the admin opened a player's link: show exactly what the player sees
  if (code) {
    try {
      const r = await fetch(`data.json?t=${Date.now()}`);
      const o = r.ok ? await openView(await r.json(), code) : null;
      if (o) {
        V = o.view; me = o.me; if (!viewAs) store.set("code", code);
        // keep the code in the address: "Add to Home Screen" then saves a working icon
        if (!given) history.replaceState(null, "", `#${me}-${code}`);
      } else if (r.ok) failed = "Ce lien ne fonctionne plus. Demande un nouveau lien au responsable de l'équipe.";
      else failed = "Le site n'est pas encore prêt. Réessaie plus tard.";
    } catch { failed = "Impossible de charger les données. Vérifie ta connexion et réessaie."; }
  }
  if (admin && !viewAs) { try { await loadAdmin(); } catch (e) { toast(`Administration : ${e.message}`); } }
  render();
}
// Android: installs like an app and shares the browser's storage. Not on iPhone: there the icon must keep the
// personal code of the current address, and a manifest would replace it with the bare address.
if (/android|linux/i.test(navigator.userAgent))   /* linux: Android showing the "computer version" */ document.head.append(Object.assign(document.createElement("link"), { rel: "manifest", href: "app.webmanifest" }));
if (navigator.standalone === true) document.documentElement.classList.add("ios-app");
window.addEventListener("hashchange", () => location.reload());
start();
