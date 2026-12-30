// WhatsApp posters as 1080 x 1080 HTML pages (WhatsApp shows squares whole). render.mjs turns them into pictures.
// Each game gets its own look: featured players, side, headline and rays all follow from the game's key.
// Also runs in the browser (deployed as football/posters.js) for the admin's preview: no Node module here.

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// same seed, same numbers, in Node and in the browser (mulberry32)
const rng = (seed) => { let h = 1779033703 ^ seed.length; for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const pick = (l, r) => l[Math.floor(r() * l.length)];
const day = (s, o) => new Date(`${s}T12:00:00Z`).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", ...o });
const h = (t) => (t ? t.replace(":", "h") : "à confirmer");
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const compName = (m) => (m.type === "champ" ? m.round : [/^amical$/i.test(m.comp) ? "" : m.comp, m.round].filter(Boolean).join(", "));
const short = (m) => (m.type === "champ" ? "Championnat" : m.type === "coupe" ? "Match de coupe" : "Match amical");

/* Speed lines: thin triangles rushing to the point where the action is */
function rays(r, x, y, color, n = 70, inner = 330, opacity = 0.5) {
  let p = "";
  for (let i = 0; i < n; i++) { const a = ((i + r() * 0.8) / n) * Math.PI * 2, w = 0.004 + r() * 0.021, d = inner + r() * 260, q = (b, k) => `${(x + Math.cos(b) * k).toFixed(0)},${(y + Math.sin(b) * k * 0.92).toFixed(0)}`; p += `<polygon points="${q(a, d)} ${q(a - w, 1700)} ${q(a + w, 1700)}"/>`; }
  return `<svg class="bg" viewBox="0 0 1080 1080"><g fill="${color}" opacity="${opacity}">${p}</g></svg>`;
}
const shards = (list) => `<svg class="bg" viewBox="0 0 1080 1080">${list.map(([pts, c, o = 1]) => `<polygon points="${pts}" fill="${c}" opacity="${o}"/>`).join("")}</svg>`;
const dots = (c, mask) => `<div class="bg" style="background:radial-gradient(circle,${c} 26%,transparent 28%) 0 0/22px 22px;-webkit-mask-image:${mask}"></div>`;

const CSS = (a) => `@font-face{font-family:S;font-weight:800;src:url("${a.font("SairaExtraCondensed-ExtraBold.ttf")}")}@font-face{font-family:S;font-weight:700;src:url("${a.font("SairaExtraCondensed-Bold.ttf")}")}
@font-face{font-family:B;font-weight:600;src:url("${a.font("Barlow-SemiBold.ttf")}")}@font-face{font-family:B;font-weight:500;src:url("${a.font("Barlow-Medium.ttf")}")}
*{box-sizing:border-box;margin:0}body{width:1080px;height:1080px;overflow:hidden;position:relative;font:600 34px/1.2 B;color:#fff}.bg{position:absolute;inset:0;width:1080px;height:1080px}
.abs{position:absolute}.t{font-family:S;font-weight:800;text-transform:uppercase;line-height:.86}.sk{transform:skewX(-9deg)}
.head{color:#fff;-webkit-text-stroke:22px var(--k,#050b24);paint-order:stroke fill;filter:drop-shadow(9px 11px 0 var(--s,#ffb21c))}
img.p{position:absolute;object-fit:contain}.badge{position:absolute;width:112px;height:140px;object-fit:contain;filter:drop-shadow(0 5px 10px #0008)}
.tag{display:inline-block;font:700 38px/1 S;text-transform:uppercase;letter-spacing:.02em;padding:9px 18px 10px;border-radius:8px;background:#fff;color:#101a6e}
.tag.coupe{background:#ffb21c;color:#1c1300}.tag.amical{background:#36d08a;color:#04271a}
.form{display:inline-flex;gap:7px;vertical-align:middle}.form i{font:800 30px/44px S;width:44px;height:44px;text-align:center;border-radius:9px;background:#666f86}.form .V{background:#0f8a58}.form .D{background:#b0283f}
.score{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:26px;position:absolute;left:0;right:0}.score .n{font:800 210px/.8 S}.score .tm{font:800 54px/.95 S;text-transform:uppercase}`;
const FIT = `<script>document.fonts.ready.then(async()=>{for(const e of document.querySelectorAll("[data-fit]")){let s=+e.dataset.fit;const H=+e.dataset.h||1e9;e.style.fontSize=s+"px";while(s>26&&(e.scrollWidth>e.clientWidth+1||e.offsetHeight>H)){s-=2;e.style.fontSize=s+"px"}}const D=document.querySelector("[data-duo]");if(D){const I=[...D.children];await Promise.all(I.map(i=>i.complete||new Promise(r=>{i.onload=i.onerror=r})));const W=D.clientWidth,H=D.clientHeight,R=I.map(i=>i.naturalWidth/i.naturalHeight||.7);let w=R.map(q=>Math.min(H,Math.sqrt(.78/q)*H)*q);const over=w[0]+w[1]-W*1.06;if(over>0){const b=w[0]>w[1]?0:1,d=Math.min(over,w[b]-w[1-b]);w[b]-=d;w=w.map(x=>x-(over-d)/2)}const s=W-w[0]-w[1],X=[s>0?s*.3:s/4,s>0?s*.7+w[0]:s*.75+w[0]];I.forEach((i,k)=>{const h=w[k]/R[k];i.style.width=w[k]+"px";i.style.left=X[k]+"px";i.style.top=(H-h)*.62+"px"})}document.body.dataset.ready=1})</script>`;
const page = (a, body, vars = "") => `<!doctype html><meta charset="utf-8"><style>${CSS(a)}</style><body style="${vars}">${body}${FIT}</body>`;
const form = (f) => `<span class="form">${f.map((x) => `<i class="${x}">${x}</i>`).join("")}</span>`;
const fit = (t, size, w, hmax, cls = "") => `<div class="t ${cls}" data-fit="${size}" data-h="${hmax}" style="width:${w}px;overflow-wrap:break-word">${t}</div>`;

// Someone new on the poster for each game of the season, and three layouts that take turns
const turn = (V, m) => V.matches.findIndex((x) => x.key === m.key);
export function featured(V, m, k = 0) { const l = [...V.players].sort((a, b) => a.id.localeCompare(b.id)); return l[(turn(V, m) * 4 + 2 + k * 5) % l.length]; }
const infoBand = (V, m) => { const opp = V.table.find((t) => t.id === m.opp_id), v = V.venues[m.venue], past = V.matches.filter((x) => x.opp_id === m.opp_id && x.res).at(-1);
  return `<div class="abs" style="left:0;right:0;bottom:0;height:300px;background:#050b24;clip-path:polygon(0 34px,100% 0,100% 100%,0 100%)"></div>
    <div class="abs" style="left:44px;right:44px;bottom:36px;display:grid;gap:16px"><div class="t" style="font-size:92px">${esc(day(m.date, { weekday: "long", day: "numeric", month: "long" }))}</div>
      <div style="display:flex;gap:44px;align-items:baseline"><span><span style="color:#ffb21c">Rendez-vous</span> <b class="t" style="font-size:62px;text-transform:none">${esc(h(m.rdv))}</b></span><span><span style="color:#ffb21c">Coup d'envoi</span> <b class="t" style="font-size:62px;text-transform:none">${esc(h(m.time))}</b></span></div>
      <div style="display:flex;justify-content:space-between;gap:24px;align-items:center;font-size:30px"><span>${esc(v?.name || m.pitch || "Lieu à confirmer")}</span><span style="white-space:nowrap">${opp ? `Eux : ${opp.rank}<sup style="font-size:.6em">e</sup> ${form(opp.form.slice(-4))}` : past ? `Dernier match : ${past.gf}-${past.ga}` : "Première rencontre"}</span></div></div>`; };
const labels = (m, st) => `<div class="abs" style="${st}"><span class="tag ${m.type}">${esc(short(m))}</span><div style="margin-top:12px;font-size:32px">${esc(compName(m))}</div></div>`;

// What the admin chose for this game, or whose turn it is
export const LAYOUTS = ["Nom en bas", "Trois visages", "Nom en haut"];
// where each action looks: the two players face each other when possible (not listed = straight ahead)
const LOOKS_LEFT = "colin-action tarek-action jean-loup-action2 jeremy-action2 leonardo-action2 mouty-action2 nicolas-action2 remi-action2 tarek-action2 elias-action3 jean-loup-action3 khaled-action3 leonardo-action3".split(" ");
const LOOKS_RIGHT = "ayoub-action carl-action jean-loup-action khaled-action mouty-action remi-action amir-action2 ayoub-action2 carl-action2 colin-action2 khaled-action2 ziad-action2 carl-action3 jeremy-action3 nicolas-action3 tarek-action4".split(" ");
const looks = (p, pose) => (LOOKS_LEFT.includes(`${p.id}-${pose}`) ? 1 : LOOKS_RIGHT.includes(`${p.id}-${pose}`) ? -1 : 0);
export function posterChoice(V, m, a) {
  const n = Math.max(0, turn(V, m)), c = m.poster || {}, P = (id) => V.players.find((p) => p.id === id), autos = [0, 1, 2, 3, 4].map((k) => featured(V, m, k)), poses = (p) => a?.poses?.(p.id) || ["action"];
  const star = P(c.star) || autos.find((p) => p.id !== c.mate), mate = P(c.mate) || autos.find((p) => p.id !== star.id);
  const of = (p, wanted, chosen) => { const l = poses(p); return l.includes(wanted) ? wanted : chosen ? l[0] : l[(n + V.players.indexOf(p)) % l.length]; };
  const pose = of(star, c.pose, P(c.star)); let pose2 = of(mate, c.pose2, P(c.mate)); if (mate === star && pose2 === pose) { const l = poses(star); pose2 = l[(l.indexOf(pose) + 1) % l.length]; }
  return { layout: c.layout ?? n % 3, star, pose, mate, pose2, trio: [...new Set([star, mate, ...autos])].slice(0, 3) };
}

export function matchPoster(V, m, a) {
  const r = rng(m.key), n = Math.max(0, turn(V, m)), choice = posterChoice(V, m, a), { layout, trio } = choice, C = { champ: ["#14198a", "#1b2fe8", "#3d56ff"], coupe: ["#241a5e", "#3a2bb8", "#ffb21c"], amical: ["#0b4a47", "#0d6d63", "#36d08a"] }[m.type], glow = m.type === "coupe" ? 0.42 : 0.7, where = m.home ? "On reçoit" : "On va chez";
  if (layout === 1) {                                      // manga panels: three determined faces above the name
    const who = trio, cut = ["0 0,100% 0,86% 100%,0 100%", "14% 0,100% 0,86% 100%,0 100%", "14% 0,100% 0,100% 100%,0 100%"], bg = [C[1], "#ffb21c", C[1]], x = [-6, 337, 680];
    return page(a, `<div class="bg" style="background:#050b24"></div>${who.map((p, k) => `<div class="abs" style="left:${x[k]}px;top:0;width:406px;height:480px;clip-path:polygon(${cut[k]});background:${bg[k]}">${rays(r, 200, 300, k === 1 ? "#fff" : C[2] === "#ffb21c" ? "#8f80ff" : C[2], 40, 150, 0.6).replace('class="bg"', 'class="abs" style="left:0;top:0;width:1080px"')}<img class="abs" src="${a.img(p.id, "face")}" style="left:${k === 1 ? -20 : k ? -8 : -32}px;top:6px;width:446px"></div>`).join("")}
      <img class="badge" src="${a.logo}" style="left:44px;top:508px">${labels(m, "left:176px;top:524px")}
      <div class="abs t sk" style="right:52px;top:536px;font-size:64px;color:#ffb21c">${where}</div><div class="abs" style="left:44px;top:660px;text-align:center">${fit(esc(m.opp), 168, 992, 150, "sk head")}</div>${infoBand(V, m).replace("height:300px", "height:270px").replace('font-size:92px', 'font-size:78px')}`);
  }
  const two = [[choice.star, choice.pose], [choice.mate, choice.pose2]]; if (looks(...two[0]) > looks(...two[1])) two.reverse();
  const duo = (st) => `<div class="abs" data-duo style="left:0;width:1080px;${st}">${two.map(([p, pose], k) => `<img class="abs" src="${a.img(p.id, pose)}" style="filter:drop-shadow(0 0 0 #fff) drop-shadow(${k ? "-" : ""}12px 14px 0 #050b2477)">`).join("")}</div>`;
  const band = infoBand(V, m) + `<img class="badge" src="${a.logo}" style="right:44px;bottom:96px;width:108px;height:135px">`, comp = compName(m);
  if (layout === 2) {                                      // the name across the top, the two players under it
    return page(a, `<div class="bg" style="background:radial-gradient(circle at 50% 55%,${C[1]},${C[0]} 70%)"></div>${rays(r, 540, 560, C[2], 90, 330, glow)}${dots("#ffffff38", "radial-gradient(circle at 50% 55%,transparent 45%,#000)")}
      <div class="abs t sk" style="left:52px;top:44px;font-size:66px;color:#ffb21c">${where}</div><div class="abs" style="right:44px;top:42px;display:flex;gap:18px;align-items:center;text-align:right"><span style="font-size:29px;line-height:1.1;max-width:330px">${esc(comp)}</span><span class="tag ${m.type}" style="white-space:nowrap">${esc(short(m))}</span></div>
      <div class="abs" style="left:40px;top:128px;text-align:center">${fit(esc(m.opp), 186, 1000, 172, "sk head")}</div>${duo("top:276px;height:556px")}${band}`);
  }
  // two halves, one player each, and the name across their legs
  return page(a, `<div class="bg" style="background:${C[1]}"></div>${rays(r, 270, 330, C[2] === "#ffb21c" ? "#8f80ff" : C[2], 70, 280, 0.6)}<div class="bg" style="clip-path:polygon(600px 0,1080px 0,1080px 1080px,440px 1080px)"><div class="bg" style="background:#ffb21c"></div>${rays(r, 810, 330, "#fff", 70, 280, 0.6)}</div>${shards([["594,0 612,0 452,1080 434,1080", "#fff"]])}${dots("#050b2433", "linear-gradient(0deg,#000,transparent 70%)")}
    ${duo("top:22px;height:630px")}
    <div class="abs" style="left:44px;right:44px;top:528px;display:flex;justify-content:space-between;align-items:center"><span class="tag" style="background:#050b24;color:#ffb21c;font-size:50px;transform:skewX(-9deg)">${where}</span><span style="display:flex"><span class="tag" style="background:#050b24;color:#fff;border-radius:8px 0 0 8px;font:600 29px/38px B;text-transform:none;letter-spacing:0">${esc(comp || short(m))}</span>${comp ? `<span class="tag ${m.type}" style="border-radius:0 8px 8px 0;white-space:nowrap${m.type === "coupe" ? ";background:#fff;color:#101a6e" : ""}">${esc(short(m))}</span>` : ""}</span></div>
    <div class="abs" style="left:40px;top:604px;text-align:center">${fit(esc(m.opp), 186, 1000, 172, "sk head")}</div>${band}`);
}

export function lineupPoster(V, m, a, spots) {
  const L = m.lineup, white = m.jersey === "away", P = (id) => V.players.find((p) => p.id === id);
  const face = (p, i, w) => `<div style="width:${w}px;height:${w}px;border-radius:50%;overflow:hidden;background:${white && i ? "#0a1238" : "#e6edff"};box-shadow:0 0 0 5px #fff,0 8px 16px #0007;margin:auto"><img src="${a.face(i === 0 && p.gk ? p.id : white && !p.gk ? `${p.id}-white` : p.id)}" style="width:100%;height:100%;object-fit:cover;transform:scale(1.28);transform-origin:50% 6%"></div>`;
  const name = (p, i, s) => `<div style="margin-top:7px;text-align:center"><span class="t" style="display:inline-block;font-size:${s}px;line-height:1;background:#050b24;border-radius:7px;padding:4px 11px;white-space:nowrap">${esc(p.name)} <span style="color:#ffb21c">${i === 0 && p.gk ? p.gk_number : p.number ?? ""}</span></span></div>`;
  return page(a, `<div class="bg" style="background:#050b24"></div>${shards([["0,0 520,0 250,330 0,240", "#1b2fe8"], ["1080,700 1080,1080 640,1080", "#14198a"]])}
    <img class="badge" src="${a.logo}" style="left:34px;top:28px"><div class="abs" style="left:166px;top:36px"><div class="t" style="font-size:88px">Le onze de départ</div></div>
    <div class="abs" style="left:166px;top:36px;background:none"></div>
    <div class="abs" style="left:34px;top:190px;width:760px;height:856px;border-radius:22px;overflow:hidden;background:repeating-linear-gradient(0deg,#1f7a4c 0 107px,#1b6d43 107px 214px)"><svg width="760" height="856" viewBox="0 0 300 338" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2" style="position:absolute;inset:0"><path d="M7 7h286v324H7zM7 169h286M85 7v46h130V7M85 331v-46h130v46"/><circle cx="150" cy="169" r="36"/></svg>
      ${spots.map((s, i) => { const p = L.spots[i] && P(L.spots[i]); return p ? `<div class="abs" style="left:${s.x}%;top:${i ? 11.5 + (s.y - 15) * 0.93 : 89.5}%;transform:translate(-50%,-50%)">${face(p, i, 124)}${name(p, i, 38)}</div>` : ""; }).join("")}</div>
    <div class="abs" style="left:822px;right:28px;top:190px;display:grid;gap:20px"><div><span class="tag ${m.type}">${L.formation}</span></div><div><div style="font-size:27px;color:#9dabdb">Contre</div>${fit(esc(m.opp), 54, 230, 150)}</div>
      <div style="font-size:29px;line-height:1.3">${esc(cap(day(m.date, { weekday: "short", day: "numeric", month: "short" })))}<br>RDV ${esc(h(m.rdv))}<br><span style="color:#ffb21c">Maillot ${white ? "blanc" : "bleu"}</span></div>
      <div><div class="t" style="font-size:42px;margin-bottom:12px">Remplaçants</div>${L.bench.map((id) => P(id)).map((p) => `<div style="display:grid;grid-template-columns:76px 1fr;gap:13px;align-items:center;margin-bottom:18px">${face(p, p.gk ? 0 : 1, 72)}<span class="t" style="font-size:37px;line-height:1">${esc(p.name)}</span></div>`).join("")}</div></div>`).replace("Le onze de départ", L.size === 8 ? "Le huit de départ" : "Le sept de départ");
}

const KEEP_RIGHT = ["elias-celebrate2", "ziad-celebrate2"];          // on the left, the club badge would hide the face or the hands (worst first)
const UPSIDE_DOWN = ["mouty-celebrate2"];                     // the face is at the bottom: show the whole figure above the headline
// two celebrations per player, taking turns from one victory to the next (other: the one NOT on this game's victory poster)
const celebration = (V, m, p, a, other = false) => { const mine = m.cheer?.find((c) => c.id === p.id)?.pose; if (mine) return !other ? mine : (a.poses?.(p.id, "celebrate") || [mine]).find((x) => x !== mine) || mine; const win = V.matches.filter((x) => x.res === "V").findIndex((x) => x.key === m.key), second = (win + V.players.indexOf(p) + (other ? 1 : 0)) % 2; return second && a.has?.(p.id, "celebrate2") ? "celebrate2" : "celebrate"; };
// man of the match: the hero pose, or a celebration too when we won
const starPose = (V, m, p, a) => (m.res === "V" && rng(`${m.key}${p.id}star`)() < 0.5 ? celebration(V, m, p, a, true) : "hero");
const scorers = (V, m, k) => Object.entries(m.stats || {}).filter(([, s]) => s[k]).sort((x, y) => y[1][k] - x[1][k]).map(([id, s]) => `${V.names[id]}${s[k] > 1 ? ` ×${s[k]}` : ""}`).join(", ");
// the scorers first, then players who were there
const ranked = (V, m, r) => {
  const here = m.presence.yes.map((id) => V.players.find((p) => p.id === id)).filter(Boolean), list = here.length ? here : V.players;
  const best = Object.entries(m.stats || {}).sort((x, y) => (y[1].g || 0) * 3 + (y[1].a || 0) - (x[1].g || 0) * 3 - (x[1].a || 0)).map(([id]) => list.find((p) => p.id === id)).filter(Boolean), rest = list.filter((p) => !best.includes(p)).map((p) => [r(), p]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  return [...best, ...rest].slice(0, 3);
};
// Victory: two or three players, the most important first (in the middle when there are three). [[player, celebration]...]
export function cheers(V, m, a, who = ranked(V, m, rng(m.key + "result"))) {
  const mine = (m.cheer || []).map((c) => [V.players.find((p) => p.id === c.id), a.poses?.(c.id, "celebrate").includes(c.pose) === false ? "celebrate" : c.pose]).filter((x) => x[0]);
  if (mine.length > 1) return mine.slice(0, 3);
  const l = who.map((p) => [p, celebration(V, m, p, a)]);
  return l.length > 2 && l.reduce((x, [p, c]) => x + a.ratio(p.id, c), 0) < 1.62 ? l : l.slice(0, 2);      // wide gestures need room: two panels
}
export function resultPoster(V, m, a, { rank = null } = {}) {
  const r = rng(m.key + "result"), who = ranked(V, m, r);
  const gap = Math.abs(m.gf - m.ga), goals = scorers(V, m, "g"), assists = scorers(V, m, "a"), next = V.matches.find((x) => !x.res && x.date > m.date);
  const teams = m.home ? [V.team, m.gf, m.ga, m.opp] : [m.opp, m.ga, m.gf, V.team], us = (t) => (t === V.team ? "#fff" : "#c3cdf0");
  const foot = (bg) => `<div class="abs" style="left:0;right:0;bottom:0;height:392px;background:${bg};clip-path:polygon(0 40px,100% 0,100% 100%,0 100%)"></div>
    <div class="score" style="bottom:${goals ? 172 : 148}px;padding:0 40px"><div class="tm" style="text-align:right;color:${us(teams[0])}">${fit(esc(teams[0]), 58, 300, 160)}</div><div class="n">${teams[1]}<span style="opacity:.55;padding:0 14px">-</span>${teams[2]}</div><div class="tm" style="color:${us(teams[3])}">${fit(esc(teams[3]), 58, 300, 160)}</div></div>
    <div class="abs" style="left:44px;right:44px;bottom:34px;text-align:center;display:grid;gap:7px;font-size:31px">${goals ? `<div><span style="color:#ffb21c">Buts</span> ${esc(goals)}${assists ? `&ensp; <span style="color:#ffb21c">Passes</span> ${esc(assists)}` : ""}</div>` : ""}<div style="color:#c3cdf0;font-size:29px">${[esc(compName(m)), rank && `${rank.rank}<sup style="font-size:.6em">e</sup> avec ${rank.pts} points`, next && `Prochain match ${esc(day(next.date, { day: "numeric", month: "long" }))}`].filter(Boolean).join("&ensp;•&ensp;")}</div></div>`;
  const im = (p, pose, st) => `<img class="p" src="${a.img(p.id, pose)}" style="${st}">`, badge = `<img class="badge" src="${a.logo}" style="left:40px;top:36px">`;
  if (m.res === "V") {                                   // two or three panels, one celebration each, in the club blue, yellow and grey (no light blue: the user does not want it)
    const word = gap >= 4 ? pick(["Quelle démo !", "Festival !", "Carton plein !"], r) : gap === 1 ? pick(["À l'arraché !", "Ça passe !"], r) : pick(["Victoire !", "On l'a fait !"], r);
    const cast = cheers(V, m, a, who), pose = new Map(cast), cel = (p) => pose.get(p), flip = (p) => UPSIDE_DOWN.includes(`${p.id}-${cel(p)}`);
    const size = (p) => a.ratio(p.id, cel(p)), trio = cast.length > 2, on = trio ? [cast[1][0], cast[0][0], cast[2][0]] : cast.map((x) => x[0]);
    const bad = (p) => { const i = KEEP_RIGHT.indexOf(`${p.id}-${cel(p)}`); return i < 0 ? 9 : i; }, z = on.length - 1; if (bad(on[0]) < bad(on[z])) [on[0], on[z]] = [on[z], on[0]];
    const Y = "#ffb21c", B = "#1b2fe8", G = "#6a748f", tint = trio ? pick([[B, Y, G], [G, Y, B], [Y, B, G], [G, B, Y]], r) : pick([[Y, B], [B, Y], [G, Y], [Y, G]], r), share = on.map((p) => Math.min(0.72, Math.max(0.46, size(p)))), all = share.reduce((x, y) => x + y, 0), X = [0]; share.forEach((s, k) => X.push(X[k] + (1080 * s) / all));
    const edge = (k) => (k === 0 ? [-60, -60] : k === on.length ? [1140, 1140] : [X[k] + 42, X[k] - 42]), H = 705;
    return page(a, `<div class="bg" style="background:#050b24"></div>${on.map((p, k) => { const [t0, b0] = edge(k), [t1, b1] = edge(k + 1), w = X[k + 1] - X[k], c = (X[k] + X[k + 1]) / 2, iw = flip(p) ? 560 * size(p) : Math.min(w * 1.06, 1000 * size(p)), s = m.stats?.[p.id] || {}, g = s.g ? `${s.g} but${s.g > 1 ? "s" : ""}` : s.a ? `${s.a} passe${s.a > 1 ? "s" : ""}` : "";
      return `<div class="bg" style="clip-path:polygon(${t0 + 6}px 0,${t1 - 6}px 0,${b1 - 6}px ${H}px,${b0 + 6}px ${H}px)"><div class="bg" style="background:${tint[k]}"></div>${rays(r, c, 330, tint[k] === B ? "#5a72ff" : tint[k] === G ? "#9aa5c2" : "#fff", 64, 230, 0.55)}${dots(tint[k] === Y ? "#14198a26" : "#ffffff2e", "linear-gradient(0deg,#000,transparent 62%)")}
        <img class="abs" src="${a.img(p.id, cel(p))}" style="left:${c - iw / 2}px;top:${flip(p) ? 18 : Math.max(22, 330 - iw / size(p) / 2)}px;width:${iw}px;filter:drop-shadow(0 0 0 #fff) drop-shadow(10px 12px 0 #050b2455)"></div>
        <div class="abs" style="left:${c - 170}px;width:340px;top:${flip(p) ? 158 : 448}px;text-align:center"><span class="t" style="display:inline-block;font-size:46px;line-height:1;background:#050b24;border-radius:8px;padding:6px 14px;white-space:nowrap">${esc(p.name)}${g ? ` <span style="color:#ffb21c">${g}</span>` : ""}</span></div>`; }).join("")}
      ${foot("#050b24")}<img class="badge" src="${a.logo}" style="left:26px;top:24px;width:96px;height:120px"><div class="abs" style="left:30px;right:30px;top:580px;transform:rotate(-2deg);text-align:center">${fit(esc(word), 172, 1020, 160, "sk head")}</div>`);
  }
  if (m.res === "D") {                                   // the captain takes it for the team: nobody is singled out
    const word = m.ff ? "Forfait" : gap === 1 ? pick(["Si près…", "Ça s'est joué à rien"], r) : pick(["Défaite", "On se relève", "Soirée difficile"], r); let rain = ""; for (let i = 0; i < 130; i++) { const x = r() * 1300, y = r() * 900 - 80, l = 40 + r() * 90; rain += `M${x.toFixed(0)} ${y.toFixed(0)}l${(-l * 0.32).toFixed(0)} ${l.toFixed(0)}`; }
    return page(a, `<div class="bg" style="background:linear-gradient(160deg,#28304f,#0b1026 70%)"></div>${shards([["0,0 420,0 140,820 0,820", "#7a1f35", 0.85], ["1080,150 1080,760 700,760", "#7a1f35", 0.5]])}<svg class="bg" viewBox="0 0 1080 1080"><path d="${rain}" stroke="#b9c6ee" stroke-opacity=".32" stroke-width="3.500" stroke-linecap="round"/></svg>
      ${im(V.players.find((p) => p.captain) || who[0], "sad", "right:20px;top:60px;width:600px;height:800px;object-position:60% 100%;filter:saturate(.72) brightness(.94) drop-shadow(-16px 10px 0 #05081a99)")}
      ${foot("#070a1a")}${badge}<div class="abs" style="left:44px;top:210px">${fit(esc(word), 178, 560, 400, "sk head")}</div>`, "--s:#b0283f");
  }
  const word = pick(["Match nul", "Dos à dos", "Un point chacun"], r).replace("Un point chacun", m.type === "champ" ? "Un point chacun" : "Match nul"), pose = m.jersey === "away" ? "neutral-white" : "neutral", two = who.filter((p) => !p.gk || pose === "neutral").slice(0, 2);
  return page(a, `<div class="bg" style="background:#5b647d"></div>${shards([["0,0 660,0 420,1080 0,1080", "#1b2fe8"], ["0,0 330,0 150,1080 0,1080", "#14198a"], ["1080,0 900,0 760,1080 1080,1080", "#474f66"]])}${rays(r, 540, 460, "#ffffff", 60, 420, 0.22)}${dots("#ffffff38", "linear-gradient(180deg,#000,transparent 46%)")}
    ${two[0] ? im(two[0], pose, "left:40px;top:200px;width:480px;height:1180px;object-fit:cover;object-position:50% 0;filter:drop-shadow(12px 10px 0 #050b2466)") : ""}${two[1] ? im(two[1], pose, "right:40px;top:200px;width:480px;height:1180px;object-fit:cover;object-position:50% 0;filter:drop-shadow(-12px 10px 0 #050b2466)") : ""}
    ${foot("#050b24")}${badge}<div class="abs" style="left:176px;right:36px;top:44px;text-align:center">${fit(esc(word), 180, 860, 170, "sk head")}</div>`, "--s:#666f86");
}

// ids: the winner, or the two or three players who share it
export function motmPoster(V, m, a, ids, votes, total) {
  const l = [ids].flat(), id = l[0], r = rng(m.key + "motm");
  if (l.length > 1) {
    const w = 1080 / l.length, B = "#1b2fe8", Y = "#ffb21c", G = "#6a748f", tint = l.length > 2 ? [B, Y, G] : [Y, B];
    return page(a, `<div class="bg" style="background:#050b24"></div>${l.map((x, k) => { const t0 = k ? k * w + 40 : -60, b0 = k ? k * w - 40 : -60, last = k === l.length - 1, t1 = last ? 1140 : (k + 1) * w + 40, b1 = last ? 1140 : (k + 1) * w - 40, c = (k + 0.5) * w, pose = starPose(V, m, V.players.find((q) => q.id === x), a), size = a.ratio(x, pose), iw = UPSIDE_DOWN.includes(`${x}-${pose}`) ? 530 * size : Math.min(w * 1.15, 940 * size);
      return `<div class="bg" style="clip-path:polygon(${t0 + 6}px 0,${t1 - 6}px 0,${b1 - 6}px 830px,${b0 + 6}px 830px)"><div class="bg" style="background:${tint[k]}"></div>${rays(r, c, 420, tint[k] === B ? "#5a72ff" : tint[k] === G ? "#9aa5c2" : "#fff", 64, 230, 0.55)}<img class="abs" src="${a.img(x, pose)}" style="left:${c - iw / 2}px;top:170px;width:${iw}px;filter:drop-shadow(10px 12px 0 #050b2455)"></div>
        <div class="abs" style="left:${c - w / 2}px;width:${w}px;top:716px;text-align:center"><span class="t" style="display:inline-block;font-size:${l.length > 2 ? 62 : 84}px;line-height:1;background:#050b24;border-radius:10px;padding:8px 20px;white-space:nowrap">${esc(V.names[x])}</span></div>`; }).join("")}
      <div class="abs" style="left:0;right:0;bottom:0;height:270px;background:#050b24;clip-path:polygon(0 34px,100% 0,100% 100%,0 100%)"></div><div class="abs" style="left:150px;right:30px;top:26px;text-align:center">${fit("Hommes du match", 150, 890, 140, "sk head")}</div><img class="badge" src="${a.logo}" style="left:26px;top:24px;width:96px;height:120px">
      <div class="abs" style="left:44px;right:44px;bottom:48px;text-align:center"><div class="t" style="font-size:84px;color:#ffb21c">Ex æquo, ${votes} voix chacun</div><div style="font-size:34px;margin-top:20px">${total} votes, ${{ V: "victoire", N: "match nul", D: "défaite" }[m.res]} ${m.gf}-${m.ga} contre ${esc(m.opp)}</div></div>`);
  }
  const p = V.players.find((x) => x.id === id), s = m.stats?.[id] || {};
  return page(a, `<div class="bg" style="background:radial-gradient(circle at 68% 45%,#ffd34d,#ffb21c 38%,#e07d00 90%)"></div>${rays(r, 740, 480, "#fff3c4", 72, 330, 0.75)}${shards([["0,0 470,0 250,1080 0,1080", "#14198a"], ["0,0 300,0 90,1080 0,1080", "#1b2fe8"]])}${dots("#1a100055", "linear-gradient(300deg,#000,transparent 40%)")}
    <img class="p" src="${a.img(id, starPose(V, m, p, a))}" style="right:10px;top:36px;width:640px;height:1010px;object-position:60% 100%;filter:drop-shadow(-16px 12px 0 #050b2488)"><img class="badge" src="${a.logo}" style="left:44px;top:40px">
    <div class="abs" style="left:44px;top:226px;width:520px"><div class="t sk" style="font-size:86px">Homme<br>du match</div><div style="height:22px"></div>${fit(esc(p.name), 230, 540, 230, "sk head")}</div>
    <div class="abs" style="left:0;bottom:44px;width:560px;padding:26px 60px 28px 44px;display:grid;gap:14px;background:#050b24;clip-path:polygon(0 0,100% 0,91% 100%,0 100%)">${s.g || s.a ? `<div class="t" style="font-size:66px">${[s.g && `${s.g} but${s.g > 1 ? "s" : ""}`, s.a && `${s.a} passe${s.a > 1 ? "s" : ""}`].filter(Boolean).join(", ")}</div>` : ""}<div style="font-size:36px">${votes} voix sur ${total}</div><div style="font-size:32px;line-height:1.3">${{ V: "Victoire", N: "Match nul", D: "Défaite" }[m.res]} ${m.gf}-${m.ga}<br>contre ${esc(m.opp)}</div></div>`, "--s:#1b2fe8");
}

// Who has not answered yet: everybody sees the faces
export function reminderPoster(V, m, a) {
  const P = m.presence, said = new Set([...P.yes, ...m.waiting, ...P.no, ...P.maybe]), wait = V.players.filter((p) => !said.has(p.id)).sort((x, y) => x.name.localeCompare(y.name, "fr")), n = V.players.length - wait.length, r = rng(m.key + "rappel" + wait.length);
  const cols = wait.length <= 3 ? wait.length : wait.length <= 8 ? 4 : 5, w = { 1: 300, 2: 280, 3: 260, 4: 190, 5: 150 }[cols] || 150;
  return page(a, `<div class="bg" style="background:radial-gradient(circle at 50% 60%,#ffc94a,#ffb21c 45%,#e88a00)"></div>${rays(r, 540, 620, "#fff0bd", 80, 420, 0.6)}${shards([["0,0 1080,0 1080,250 0,330", "#14198a"], ["0,0 520,0 300,300 0,330", "#1b2fe8"]])}
    <img class="badge" src="${a.logo}" style="left:40px;top:36px"><div class="abs" style="left:176px;right:30px;top:40px"><div class="t sk" style="font-size:112px">On vous attend !</div><div style="font-size:35px;margin-top:14px">${esc(m.opp)}, ${esc(day(m.date, { weekday: "long", day: "numeric", month: "long" }))}</div></div>
    <div class="abs" style="left:30px;right:30px;top:350px;height:510px;display:grid;grid-template-columns:repeat(${cols},auto);justify-content:space-evenly;align-content:center;gap:${wait.length > 10 ? 14 : 26}px 10px">${wait.map((p) => `<div style="text-align:center"><div style="width:${w}px;height:${w}px;border-radius:50%;overflow:hidden;background:#e6edff;box-shadow:0 0 0 6px #fff,0 10px 18px #0005;margin:auto"><img src="${a.face(p.id)}" style="width:100%;height:100%;object-fit:cover;transform:scale(1.28);transform-origin:50% 6%"></div><span class="t" style="display:inline-block;margin-top:10px;font-size:${cols < 4 ? 58 : 42}px;line-height:1;background:#050b24;border-radius:7px;padding:4px 12px">${esc(p.name)}</span></div>`).join("")}</div>
    <div class="abs" style="left:0;right:0;bottom:0;height:206px;background:#050b24;clip-path:polygon(0 30px,100% 0,100% 100%,0 100%)"></div>
    <div class="abs" style="left:44px;right:44px;bottom:36px;display:grid;grid-template-columns:auto 1fr;gap:34px;align-items:center"><div class="t" style="font-size:128px">${n}<span style="color:#9dabdb;font-size:74px">/${V.players.length}</span></div><div style="font-size:35px;line-height:1.35">${n > 1 ? "ont répondu" : "a répondu"}, ${P.yes.length} présent${P.yes.length > 1 ? "s" : ""}<br><span style="color:#ffb21c">Votez dans le sondage épinglé</span></div></div>`);
}
