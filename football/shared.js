// Shared by the website (browser) and the robot (Node): what players may see, and its encryption.
// Private fields (licence numbers, birth dates, personal codes) never enter buildView().

const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const displayName = (p) => p.display || p.first;
export const KIT_STATUS = [["none", "Pas commandé"], ["ordered", "Commandé"], ["partial", "Partiellement reçu"], ["received", "Reçu"]];
export const TYPES = { champ: "Championnat", coupe: "Coupe", amical: "Amical" };

// "COUPE DEPARTEMENTALE - COUPE 92 - 1er tour" -> { type: "coupe", comp: "Coupe 92", round: "1er tour" }
const nice = (s) => { const t = String(s || "").toLowerCase().replace(/\bile de france\b/, "Île-de-France").replace(/\bde finale - /, "de finale "); return t.charAt(0).toUpperCase() + t.slice(1); };
export function competition(title) {
  const parts = String(title || "").split(/\s+-\s+/).map((x) => x.trim()).filter(Boolean);
  if (/championnat/i.test(parts[0])) { const n = (parts[1] || "").match(/(\d+)/); return { type: "champ", comp: "Championnat", round: n ? `Journée ${n[1]}` : nice(parts[1]), n: n ? +n[1] : null }; }
  const type = /amical/i.test(title) ? "amical" : "coupe", at = /challenge|coupe/i.test(parts[1] || "") ? 1 : 0;
  return { type, comp: nice(parts[at]) || TYPES[type], round: nice(parts.slice(at + 1).join(" ").replace(/^T(\d+)$/i, "Tour $1")), n: null };
}
// Championship games keep the short key; other competitions add theirs (two teams can meet in both).
export const gameKey = (m) => `${/championnat/i.test(m.round) ? "" : slug(m.round) + ":"}${m.home_id || slug(m.home)}-${m.away_id || slug(m.away)}`;

// Seasons run from 1 August to 31 July. Games of the first season keep their plain key; later seasons put theirs in
// front: the same two teams can meet again next year, and must not inherit this year's answers, goals or posts.
const FIRST = "2026-2027";
export const seasonDates = (s) => { const m = /^(\d{4})-(\d{4})$/.exec(s || ""); return m && +m[2] === +m[1] + 1 ? [`${m[1]}-08-01`, `${m[2]}-07-31`] : null; };
export const inSeason = (date, s) => { const w = seasonDates(s); return !w || !date || (date >= w[0] && date <= w[1]); };
const notPast = (date, s) => !date || date >= (seasonDates(s)?.[0] || "");      // typed in by the admin: a tournament of next September shows at once
export const leagueSeason = (l) => l?.season || FIRST;
export const seasonKey = (s, key) => (!s || s === FIRST ? key : `${s}:${key}`);
// FSGT data of another season than the one in the settings: keep only the stadiums and the clubs' details
export const leagueFor = (l, s) => (!s || leagueSeason(l) === s ? l : { ...l, season: s, title: "", matches: [], others: [], standings: [], cup_no: {}, divisions: [] });

export function mapLinks(address) {
  const q = encodeURIComponent(address || "");
  return { maps: `https://www.google.com/maps/search/?api=1&query=${q}`, waze: `https://waze.com/ul?q=${q}&navigate=yes` };
}

// The FSGT site has one entry per pitch/slot: merge the ones at the same place.
export function mergeVenues(db, league) {
  const out = {}, byId = {};
  for (const [id, v] of Object.entries(league.venues || {})) {
    if (!v || !v.name) continue;
    const key = slug(v.name);
    byId[id] = key;
    out[key] = { name: v.name, address: String(v.address || "").replace(/\s*-?\s*T[ée]l\s*:.*$/i, "").trim(),
      surface: v.surface || "", notes: "" };
  }
  for (const [key, v] of Object.entries(db.venues || {})) out[key] = { ...(out[key] || {}), ...v };
  for (const [key, v] of Object.entries(out)) {
    Object.assign(v, mapLinks(v.address || v.name));
    const g = (league.geo || {})[key];
    if (g && g.q === String(v.address || "").trim()) Object.assign(v, { lat: g.lat, lon: g.lon });
  }
  return { venues: out, byId };
}

// Brings an older data file up to date (safe to run again).
export function migrate(db) {
  if (db.tournament !== undefined) { if (db.tournament) (db.tournaments ||= []).push(db.tournament); delete db.tournament; }
  db.tournaments ||= []; db.friendlies ||= []; db.games ||= {}; db.venues ||= {};
  for (const t of db.tournaments) t.id ||= slug(t.name) || "tournoi";
  db.settings.rdv ??= 45;
  for (const p of db.players) {
    const s = p.kit?.status;
    if (s && typeof s === "object") {
      const v = Object.values(s), all = (x) => v.every((y) => y === x);
      p.kit.status = all("received") ? "received" : all("none") ? "none" : v.some((x) => x === "received") ? "partial" : "ordered";
    }
  }
  return db;
}

const minus = (t, min) => { const [h, m] = t.split(":").map(Number), n = (h * 60 + m - min + 1440) % 1440; return `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`; };

// Lineups. Formations are written without the goalkeeper; the first of each list is the most used.
export const SQUAD = 12;                       // players allowed in one game
export const FORMATIONS = { 7: ["2-3-1", "3-2-1", "2-2-2", "3-1-2", "2-1-3"], 8: ["3-3-1", "2-4-1", "3-2-2", "2-3-2", "3-1-3"] };
const ACROSS = { 1: [50], 2: [30, 70], 3: [19, 50, 81], 4: [13, 37.500, 62.500, 87] };
const ROLES = [{ 1: ["DC"], 2: ["DG", "DD"], 3: ["DG", "DC", "DD"], 4: ["DG", "DC", "DC", "DD"] }, { 1: ["MC"], 2: ["MC", "MC"], 3: ["MG", "MC", "MD"], 4: ["MG", "MC", "MC", "MD"] }, { 1: ["BU"], 2: ["BU", "BU"], 3: ["AG", "BU", "AD"], 4: ["AG", "BU", "BU", "AD"] }];
export function spotsOf(formation) {           // x, y in % of the pitch, our goal at the bottom; spot 0 is the goalkeeper
  const lines = formation.split("-").map(Number), out = [{ role: "G", x: 50, y: 90 }];
  lines.forEach((n, i) => { const kind = i === 0 ? 0 : i === lines.length - 1 ? 2 : 1, y = 71 - (i * 56) / (lines.length - 1); ACROSS[n].forEach((x, j) => out.push({ role: ROLES[kind][n][j], x, y })); });
  return out;
}
// The first 12 who said yes are in the squad, in the order they answered; the others wait.
export function squadOf(g, ids) {
  const at = (id) => (g.answers?.[id] ? Date.parse(g.answers[id]) : 0);
  const yes = Object.entries(g.presence || {}).filter(([id, v]) => v === "yes" && ids.has(id)).map(([id]) => id).sort((a, b) => at(a) - at(b));
  return { squad: yes.slice(0, SQUAD), waiting: yes.slice(SQUAD) };
}
export function lineupOf(g, squad) {           // only players of the squad count: someone who drops out leaves the pitch
  const l = g.lineup; if (!l) return null;
  const size = l.size === 8 ? 8 : 7, formation = FORMATIONS[size].includes(l.formation) ? l.formation : FORMATIONS[size][0], used = new Set();
  const spots = Array.from({ length: size }, (_, i) => { const id = l.spots?.[i]; if (!id || used.has(id) || !squad.includes(id)) return null; used.add(id); return id; });
  return { size, formation, shown: !!l.shown, at: l.at || 0, spots, bench: squad.filter((id) => !used.has(id)) };
}

// Kick-off as an absolute time, whatever the clock of the machine (Paris time on the site).
export function kickoffMs(date, time) {
  const g = Date.parse(`${date}T${time || "20:30"}:00Z`);
  return g - (Date.parse(new Date(g).toLocaleString("sv-SE", { timeZone: "Europe/Paris" }).replace(" ", "T") + "Z") - g);
}
// How long before the game someone answered: more than 48 h, 24 to 48 h, less than 24 h.
export const ANSWERS = [["early", "+48h"], ["mid", "24-48h"], ["late", "-24h"]];
const answered = (at, kick) => { const h = (kick - Date.parse(at)) / 36e5; return h >= 48 ? "early" : h >= 24 ? "mid" : "late"; };

// Votes from the WhatsApp poll, kept apart from the admin's file. For each player the latest word counts, his or the admin's.
export const voterOf = (db, id, vote) => db.players.find((p) => (p.phone && p.phone === id) || (p.wa || []).includes(id) || (vote?.lid && (p.wa || []).includes(vote.lid)))?.id || null;
const boxes = (db, wa) => (db.settings.wa_live ? [wa?.live] : [wa?.demo, wa?.test]).filter(Boolean);
export function mergeVotes(db, wa) {
  for (const box of boxes(db, wa)) for (const [key, votes] of Object.entries(box.votes || {})) for (const [id, v] of Object.entries(votes)) {
    const pid = voterOf(db, id, v); if (!pid) continue;
    const g = (db.games[key] ||= {}); if ((g.presence?.[pid] && !g.answers?.[pid]) || Date.parse(g.answers?.[pid] || 0) >= v.at) continue;      // set by hand, or changed since
    (g.presence ||= {})[pid] = v.v; (g.answers ||= {})[pid] = new Date(v.at).toISOString();
  }
}
export function unknownVoters(db, wa) {
  const out = {};
  for (const box of boxes(db, wa)) for (const votes of Object.values(box.votes || {})) for (const [id, v] of Object.entries(votes)) if (!voterOf(db, id, v)) out[id] = v.name || "";
  return Object.entries(out).map(([id, name]) => ({ id, name }));
}

// Man of the match: an open WhatsApp poll, 24 hours. Equal votes share it; three at most (then goals, then assists decide).
export function tally(votes, stats = {}, until = Infinity) {
  const n = {}; for (const v of Object.values(votes || {})) if (v.v && v.v !== "none" && v.at <= until) n[v.v] = (n[v.v] || 0) + 1;
  const max = Math.max(0, ...Object.values(n)), s = (id, k) => stats[id]?.[k] || 0;
  return { ids: Object.keys(n).filter((id) => n[id] === max).sort((a, b) => s(b, "g") - s(a, "g") || s(b, "a") - s(a, "a") || a.localeCompare(b)).slice(0, 3), votes: max, total: Object.values(n).reduce((a, b) => a + b, 0) };
}

/* Shirts of a team, from the free text of the FSGT site: "Jaune ou noir", "1 BLANC - 2 EARTH GOLD", "1- NOIR RAYE BLANC", "Rouge et noir".
   At most two, each { label, colours: [one or two], stripes }. Unknown words give a grey shirt with the club's own words. */
const TINTS = [["bleu ?(?:marine|fonce|nuit)|marine", "#14204f"], ["bleu ?(?:royal|roi)|royal", "#1d43d8"], ["bleu ?(?:ciel|clair)|ciel", "#7cc4f5"], ["turquoise|cyan", "#22b8c5"], ["bleue?|blue", "#1f55d6"], ["noire?|black", "#15171c"], ["blanc(?:he)?|white", "#ffffff"], ["bordeaux|grenat", "#7a1630"], ["rouge|red", "#d8222f"], ["vert(?:e)? ?(?:fonce|bouteille)", "#0f5130"], ["vert(?:e)? ?(?:fluo|clair|pomme)", "#7ddc3a"], ["verte?|green", "#1f9a4b"], ["jaune|yellow", "#ffd91f"], ["orange", "#ff7a1a"], ["rose|pink", "#ff6fae"], ["violet(?:te)?|mauve|purple", "#7a3bc4"], ["gris(?:e)?|argent|grey|gray", "#9aa3b5"], ["marron|brun", "#6f4426"], ["beige|creme", "#e6d3a8"], ["earth gold|gold|doree?|or", "#c99a35"]];
const TINT = new RegExp(`\\b(?:${TINTS.map(([w]) => `(${w})`).join("|")})(?:es|s)?\\b`, "g");
export function shirtsOf(raw) {
  const t = String(raw || "").replace(/\s+/g, " ").trim(); if (!t) return [];
  const parts = /(^|\s)1\s*[-.:)]?\s*\S/.test(t) ? t.split(/(?:^|[\s,;/-]+)[1-9](?=[\s.:)-])\s*[-.:)]*\s*/) : t.split(/\s+ou\s+|\s*[/;,]\s*/i);
  return parts.map((p) => p.replace(/^[\s-]+|[\s-]+$/g, "")).filter(Boolean).slice(0, 2).map((p) => {
    const plain = p.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), found = [...plain.matchAll(TINT)].map((m) => TINTS[m.slice(1).findIndex(Boolean)][1]);
    const label = p.toLowerCase().replace(/\bray[eé]e?s?\b/, "rayé"); return { label: label.charAt(0).toUpperCase() + label.slice(1), colours: [...new Set(found)].slice(0, 2), stripes: /ray|bande/.test(plain) };
  });
}

export function buildView(db, league, { drafts = false, wa = null } = {}) {      // drafts: lineups not published yet (admin only)
  migrate(db);
  if (wa) { db = structuredClone(db); mergeVotes(db, wa); }
  const motm = Object.assign({}, ...boxes(db, wa).map((b) => Object.fromEntries(Object.entries(b.games || {}).filter(([, g]) => g.motm?.ids?.length).map(([k, g]) => [k, { ids: g.motm.ids, votes: g.motm.votes, total: g.motm.total }]))));
  const S = db.settings, season = S.season; league = leagueFor(league, season);
  const fees = (db.fees || {})[season] || {}, lic = (db.licences || {})[season] || {};
  const { venues, byId } = mergeVenues(db, league);
  const isUs = (n) => norm(n) === norm(S.team);
  const active = db.players.filter((p) => p.active !== false);
  const ids = new Set(active.map((p) => p.id));

  const players = active.map((p) => { const k = p.kit || {}; return {
    id: p.id, name: displayName(p), last: p.last, number: k.number ?? null, position: p.position || "",
    captain: !!p.captain, gk: !!p.kit_gk, gk_number: p.kit_gk?.number ?? null, paid: !!fees[p.id], licence: !!lic[p.id],
    kit: { status: k.status || "none", missing: k.missing || "", print: k.print || "", initials: k.initials || "", jersey: k.jersey || "",
      shorts: k.shorts || "", track_top: k.track_top || "", track_bottom: k.track_bottom || "", gk: p.kit_gk?.jersey || "" } }; });

  // every game we know of, ours and the others', in one shape
  const tid = (name, id) => (isUs(name) ? "us" : id || slug(name));
  const real = (m) => m.home && m.away && !/^exempt$/i.test(m.home) && !/^exempt$/i.test(m.away);
  const raw = [...(league.matches || []).map((m) => [m, true]), ...(league.others || []).map((m) => [m, false])].filter(([m]) => real(m));
  const all = raw.map(([m, group]) => { const c = competition(m.round); return { key: seasonKey(season, gameKey(m)), date: m.date, time: m.kickoff || null, type: c.type, comp: c.comp, round: c.round, n: c.n, group,
    home: m.home, hid: tid(m.home, m.home_id), away: m.away, aid: tid(m.away, m.away_id), hg: m.home_goals ?? null, ag: m.away_goals ?? null, ff: m.forfeit || "", note: m.note || "",
    pitch: m.venue || "", vid: byId[m.venue_id] || null }; });
  for (const f of db.friendlies.filter((x) => notPast(x.date, season))) {
    const them = tid(f.opp), H = f.home !== false, done = f.gf !== null && f.gf !== undefined && f.ga !== null && f.ga !== undefined;
    all.push({ key: f.id, date: f.date, time: f.time || null, type: f.type || "amical", comp: f.comp || TYPES[f.type || "amical"], round: "", n: null, group: false, own: true,
      home: H ? S.team : f.opp, hid: H ? "us" : them, away: H ? f.opp : S.team, aid: H ? them : "us", hg: done ? (H ? f.gf : f.ga) : null, ag: done ? (H ? f.ga : f.gf) : null, ff: "", note: "", pitch: "", vid: f.venue || null });
  }
  all.sort((a, b) => String(a.date).localeCompare(String(b.date)));

  // our games of the past seasons, and the last one against each club
  const pastOnes = (league.history || []).filter((g) => !season || g.season < season), met = {};
  for (const g of pastOnes) if (!(met[g.club]?.date > g.date)) met[g.club] = { date: g.date, season: g.season, gf: g.gf, ga: g.ga };
  const matches = all.filter((m) => m.hid === "us" || m.aid === "us").map((m) => {
    const home = m.hid === "us", g = db.games[m.key] || {}, hand = m.hg === null && g.score, played = m.hg !== null || !!hand;      // hand: score typed in before FSGT publishes it
    const gf = hand ? g.score.gf : played ? (home ? m.hg : m.ag) : null, ga = hand ? g.score.ga : played ? (home ? m.ag : m.hg) : null;
    const pres = { yes: [], no: [], maybe: [] };
    for (const [pid, v] of Object.entries(g.presence || {})) if (ids.has(pid) && pres[v]) pres[v].push(pid);
    const time = g.time || m.time, kick = kickoffMs(m.date, time);
    const when = Object.fromEntries(Object.entries(g.answers || {}).filter(([pid]) => ids.has(pid) && g.presence?.[pid]).map(([pid, at]) => [pid, answered(at, kick)]));
    const { squad, waiting } = squadOf(g, ids), line = lineupOf(g, squad);
    pres.yes = squad;
    return { no: league.cup_no?.[`${m.hid === "us" ? league.us : m.hid}-${m.aid === "us" ? league.us : m.aid}`] ?? null, squad, waiting, lineup: line && (line.shown || drafts || played || Date.now() > kick) ? line : null, key: m.key, type: m.type, comp: m.comp, round: m.round, own: !!m.own, date: m.date, time, rdv: g.rdv || (time ? minus(time, +S.rdv || 0) : null), home,
      opp: home ? m.away : m.home, before: met[slug(home ? m.away : m.home)] || null, opp_id: home ? m.aid : m.hid, gf, ga, res: played ? (gf > ga ? "V" : gf < ga ? "D" : "N") : null, ff: !!m.ff,
      venue: g.venue || m.vid, pitch: g.venue ? "" : m.pitch, note: g.note || "", fsgt_note: m.note, jersey: g.jersey || null, poster: g.poster || null, cheer: g.cheer || null, opp_colours: league.colours?.[home ? m.aid : m.hid]?.text || "", presence: pres, when, stats: g.stats || {}, motm: (played && motm[m.key]) || null };
  });

  // last 5 championship results of every team, oldest first
  const form = {};
  for (const m of all) if (m.group && m.hg !== null) {
    const d = m.hg - m.ag;
    (form[m.hid] ||= []).push(d > 0 ? "V" : d < 0 ? "D" : "N");
    (form[m.aid] ||= []).push(d < 0 ? "V" : d > 0 ? "D" : "N");
  }
  const idOf = {}; for (const m of all) if (m.group) { idOf[slug(m.home)] = m.hid; idOf[slug(m.away)] = m.aid; }
  const table = (league.standings || []).map((t) => { const id = idOf[slug(t.team)] || slug(t.team); return { rank: t.rank, team: t.team, id, us: isUs(t.team), pts: t.pts,
    played: t.played, w: t.won, d: t.drawn, l: t.lost, f: (t.forfeits || 0) + (t.penalties || 0), gf: t.goals_for, ga: t.goals_against, diff: t.goal_diff ?? t.goals_for - t.goals_against,
    form: (form[id] || []).slice(-5) }; });

  const tournaments = db.tournaments.filter((t) => notPast(t.start, season)).map((t) => ({ ...t, participants: (t.participants || []).filter((i) => ids.has(i)), costs: t.costs || [],
    items: (t.items || []).map((i) => ({ ...i, done_by: (i.done_by || []).filter((x) => ids.has(x)) })) }))
    .sort((a, b) => String(a.start || "9999").localeCompare(String(b.start || "9999")));

  return { v: 2, updated: league.fetched_at, team: S.team, season, fee: S.fee, payee: S.payee || "", division: league.title || "", source: league.source || "",
    players, names: Object.fromEntries(db.players.map((p) => [p.id, displayName(p)])), matches, table, venues, tournaments,
    contacts: Object.fromEntries(Object.entries(league.colours || {}).filter(([, c]) => c.contacts?.length).map(([id, c]) => [id, c.contacts])),
    divisions: league.divisions || [], past: pastOnes,
    all: all.map(({ key, vid, own, ...m }) => m) };
}

/* ---------- personal codes and encryption (WebCrypto, same in Node and browser) ---------- */
const te = new TextEncoder(), td = new TextDecoder();
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b64 = (u8) => { let s = ""; for (const b of u8) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function newCode() {                     // 26 characters = 130 random bits
  return [...crypto.getRandomValues(new Uint8Array(26))].map((b) => B32[b & 31]).join("");
}
export const codeFrom = (s) => (String(s || "").match(/([A-Z2-7]{26})$/) || [])[1] || null;

async function keysFor(code) {                  // code -> public lookup id + private AES key
  const ikm = await crypto.subtle.importKey("raw", te.encode(code), "HKDF", false, ["deriveKey", "deriveBits"]);
  const h = (info) => ({ name: "HKDF", hash: "SHA-256", salt: te.encode("slb-clamart-sports"), info: te.encode(info) });
  const id = b64(new Uint8Array(await crypto.subtle.deriveBits(h("id"), ikm, 96)));
  const key = await crypto.subtle.deriveKey(h("key"), ikm, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  return { id, key };
}
async function enc(key, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: b64(iv), ct: b64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes))) };
}
const dec = async (key, o) => new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(o.iv) }, key, unb64(o.ct)));
const aes = (raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);

// Portraits: their own lasting key, so the pictures are not encrypted and uploaded again at every update.
export const newKey = () => b64(crypto.getRandomValues(new Uint8Array(32)));
export async function sealBytes(key, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aes(unb64(key)), bytes)), out = new Uint8Array(12 + ct.length);
  out.set(iv); out.set(ct, 12); return out;
}
export const openBytes = async (key, b) => new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, await aes(unb64(key)), b.slice(12)));

// A fresh data key each time: a player removed or given a new code cannot open later versions.
export async function sealView(view, players) {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const doors = {};
  for (const p of players) {
    if (p.active === false || !p.code) continue;
    const { id, key } = await keysFor(p.code);
    doors[id] = await enc(key, te.encode(JSON.stringify({ k: b64(raw), p: p.id })));
  }
  return { v: 1, data: await enc(await aes(raw), te.encode(JSON.stringify(view))), doors };
}
export async function openView(sealed, code) {
  const { id, key } = await keysFor(code);
  if (!sealed.doors[id]) return null;
  const { k, p } = JSON.parse(td.decode(await dec(key, sealed.doors[id])));
  return { me: p, view: JSON.parse(td.decode(await dec(await aes(unb64(k)), sealed.data))) };
}
