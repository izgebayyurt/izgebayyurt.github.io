#!/usr/bin/env node
/* Draw every picture that isn't the game itself, from the game's own pieces and the real game:
     node huemeld/tools/brand.mjs icons     app icon (web, iOS, Android, store) + Pro promo image
     node huemeld/tools/brand.mjs splash    launch screens, light and dark
     node huemeld/tools/brand.mjs store [iphone|android|ipad12|ipad13|banner ...]   store pictures
   Same file names and sizes every time, so the stores and Xcode need no changes. Run `store`
   again whenever the game's look or the copy changes. Needs playwright (with Chromium). */
import fs from "fs";
import path from "path";
import { createRequire } from "module";
import { fileURLToPath } from "url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), GAME = path.resolve(HERE, ".."), APP = path.resolve(HERE, "../../huemeld-app");
const RES = path.join(APP, "android/app/src/main/res"), XC = path.join(APP, "ios/App/App/Assets.xcassets"), STORE = path.join(APP, "store-assets");
function loadPlaywright() {
  for (const t of [import.meta.url, "/opt/node22/lib/node_modules/"]) { try { return createRequire(t)("playwright"); } catch (e) {} }
  throw new Error("playwright not found: npm install playwright && npx playwright install chromium");
}
const { chromium } = loadPlaywright();
const INK = "#2c2733", PAPER = "#f3ead6", COAL = "#211e1b";
const C = { R: "#ef4a5a", O: "#f2913d", Y: "#f6c445", G: "#57c268", B: "#3d8bdf", P: "#9b62d6", N: "#a8703f" };
const STAR = "M12 3l2.75 5.9 6.45.8-4.75 4.45 1.25 6.35L12 17.4 6.3 20.5l1.25-6.35L2.8 9.7l6.45-.8z";   // STAR_D in flow2.html

/* ---------- pieces ---------- */
const sh = (w) => `transform="translate(${w * 0.28} ${w * 0.55})" opacity=".3"`;
function circle(x, y, r, c, w) { const a = `cx="${x}" cy="${y}" r="${r}" stroke="${INK}" stroke-width="${w}"`; return `<circle ${a} fill="${INK}" ${sh(w)}/><circle ${a} fill="${c}"/>`; }
function star(x, y, size, w) { const k = size / 18.4; const p = (f, s) => `<path d="${STAR}" fill="${f}" stroke="${f}" stroke-width="${s}" stroke-linejoin="round"/>`;
  return `<g transform="translate(${x} ${y}) scale(${k}) translate(-12 -11.9)">${w ? p(INK, 2.8 + (w * 1.9) / k) : ""}${p("#fff", 2.8)}</g>`; }
function tile(x, y, s, c, w, starInk) {   // the goal: a hand-cut square with a star
  const h = s / 2, a = 0.27 * s, b = 0.31 * s, e = 0.28 * s, f = 0.32 * s, l = x - h, r = x + h, t = y - h, u = y + h;
  const d = `M${l + a} ${t}H${r - b}Q${r} ${t} ${r} ${t + a}V${u - f}Q${r} ${u} ${r - e} ${u}H${l + f}Q${l} ${u} ${l} ${u - e}V${t + b}Q${l} ${t} ${l + a} ${t}Z`;
  return `<path d="${d}" fill="${INK}" stroke="${INK}" stroke-width="${w}" ${sh(w)}/><path d="${d}" fill="${c}" stroke="${INK}" stroke-width="${w}"/>${star(x, y, s * 0.62, starInk)}`; }
let gid = 0;
/* lines: [path, color] or [path, [x1, x2, from, mix, to, "down"?]] for a stretch where two colors meet */
function lines(all, list, w, ink) { let defs = "", s = "";
  for (const [d, c] of list) { let col = c;
    if (Array.isArray(c)) { const id = "g" + ++gid; col = `url(#${id})`; const o = [[0, c[2]], [0.2, c[2]], [0.5, c[3]], [0.8, c[4]], [1, c[4]]];
      defs += `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" ${c[5] ? `x1="0" y1="${c[0]}" x2="0" y2="${c[1]}"` : `x1="${c[0]}" y1="0" x2="${c[1]}" y2="0"`}>${o.map((q) => `<stop offset="${q[0]}" stop-color="${q[1]}"/>`).join("")}</linearGradient>`; }
    s += `<path d="${d}" stroke="${col}" stroke-width="${w}"/>`; }
  return `<defs>${defs}</defs><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${all}" stroke="${INK}" stroke-width="${w + 2 * ink}" ${sh(ink)}/><path d="${all}" stroke="${INK}" stroke-width="${w + 2 * ink}"/>${s}</g>`; }
/* the app icon: red and yellow meet, and orange runs into its star */
const ICON = () => lines("M196 770V404H828V196M590 404V720", [["M590 404V720", C.O], ["M196 404H828", [196, 828, C.R, C.O, C.Y]], ["M196 770V404", C.R], ["M828 404V196", C.Y]], 156, 37)
  + circle(196, 782, 116, C.R, 37) + circle(828, 196, 116, C.Y, 37) + tile(610, 752, 392, C.O, 37, 18);
const PRO = () => { let s = ""; const n = 72, seq = ["R", "O", "Y", "G", "B", "P", "R"], mixc = (a, b, t) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
  for (let i = 0; i < n; i++) { const a0 = (i / n) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1.25) / n) * 2 * Math.PI - Math.PI / 2, q = (i / n) * 6, j = Math.floor(q), p = (a) => `${512 + 350 * Math.cos(a)} ${512 + 350 * Math.sin(a)}`; s += `<path d="M${p(a0)}A350 350 0 0 1 ${p(a1)}" stroke="${mixc(C[seq[j]], C[seq[j + 1]], q - j)}"/>`; }
  return `<circle cx="522" cy="532" r="350" fill="none" stroke="${INK}" stroke-width="222" opacity=".3"/><circle cx="512" cy="512" r="350" fill="none" stroke="${INK}" stroke-width="222"/><g fill="none" stroke-width="148">${s}</g>` + tile(512, 512, 330, C.R, 37, 16); };
const svg = (inner, size, bg, extra = "") => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024" style="display:block">${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ""}${extra ? `<g transform="${extra}">${inner}</g>` : inner}</svg>`;
const mid = (k, dx = 0) => `translate(${512 + dx} 512) scale(${k}) translate(-512 -512)`;

/* ---------- rendering ---------- */
const browser = await chromium.launch({ args: ["--mute-audio"] });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".woff2": "font/woff2" };
async function context(o) {
  const c = await browser.newContext({ serviceWorkers: "block", locale: "en-US", ...o });
  await c.route("http://huemeld.test/**", (r) => { const f = path.join(GAME, new URL(r.request().url()).pathname);
    if (r.request().url().endsWith("/blank")) return r.fulfill({ contentType: "text/html", body: "<!doctype html>" });
    return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || "application/octet-stream" }) : r.abort(); });
  return c;
}
const FONTS = [500, 600, 700].map((w) => `@font-face{font-family:Fredoka;font-weight:${w};src:url(/fonts/fredoka-${w}.woff2)}`).join("");
/* html at w x h to a file. alpha: keep the background clear. Fails if the game's font didn't load. */
async function shot(html, w, h, file, { alpha = false, quality = 93 } = {}) {
  const c = await context({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }), p = await c.newPage(); await p.goto("http://huemeld.test/blank");
  await p.setContent(`<!doctype html><style>${FONTS}*{margin:0;box-sizing:border-box}body{width:${w}px;height:${h}px;overflow:hidden;font-family:Fredoka;position:relative}</style>${html}`);
  await p.evaluate(() => Promise.all([500, 600, 700].map((x) => document.fonts.load(x + " 20px Fredoka"))));
  if (!(await p.evaluate(() => document.fonts.check("700 20px Fredoka") && [...document.fonts].every((f) => f.status === "loaded")))) throw new Error("font not loaded");
  await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await p.screenshot(/\.jpg$/.test(file) ? { path: file, type: "jpeg", quality } : { path: file, omitBackground: alpha });
  await c.close(); console.log(path.relative(path.resolve(APP, ".."), file));
}
const pool = async (jobs, n = 3) => { const q = [...jobs]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); };
const LOGO = (px) => `<div style="font-weight:700;font-size:${px}px;line-height:1;letter-spacing:.018em;text-shadow:0 .055em 0 rgba(0,0,0,.3);white-space:nowrap">${[..."Huemeld"].map((l, i) => `<span style="color:${C["ROYGBPN"[i]]}">${l}</span>`).join("")}</div>`;

async function icons() {
  const jobs = [], put = (f, px, o = {}) => jobs.push(() => shot(o.wrap ? o.wrap(px) : svg(ICON(), px, PAPER), px, px, f, { alpha: !!o.alpha }));
  for (const s of [180, 192, 512]) put(path.join(GAME, `icon-${s}.png`), s);
  put(path.join(XC, "AppIcon.appiconset/AppIcon-512@2x.png"), 1024); put(path.join(STORE, "appicon-1024.png"), 1024); put(path.join(APP, "assets/icon-only.png"), 1024);
  // Android: the launcher cuts its own shape out of the middle 72 of 108 units, so the drawing stays inside that circle
  const fore = (px) => svg(ICON(), px, "", mid(0.56)), back = (px) => `<div style="width:${px}px;height:${px}px;background:${PAPER}"></div>`;
  put(path.join(APP, "assets/icon-foreground.png"), 1024, { wrap: fore, alpha: true }); put(path.join(APP, "assets/icon-background.png"), 1024, { wrap: back });
  for (const [d, k] of [["mdpi", 1], ["hdpi", 1.5], ["xhdpi", 2], ["xxhdpi", 3], ["xxxhdpi", 4]]) { const m = (n) => path.join(RES, `mipmap-${d}/${n}.png`);
    put(m("ic_launcher_foreground"), 108 * k, { wrap: fore, alpha: true }); put(m("ic_launcher_background"), 108 * k, { wrap: back });
    put(m("ic_launcher"), 48 * k, { alpha: true, wrap: (px) => `<div style="border-radius:22%;overflow:hidden;width:${px}px;height:${px}px">${svg(ICON(), px, PAPER, mid(0.92))}</div>` });
    put(m("ic_launcher_round"), 48 * k, { alpha: true, wrap: (px) => `<div style="border-radius:50%;overflow:hidden;width:${px}px;height:${px}px">${svg(ICON(), px, PAPER, mid(0.8))}</div>` }); }
  jobs.push(() => shot(svg(PRO(), 1024, PAPER), 1024, 1024, path.join(STORE, "iap-everything-1024.png")));
  await pool(jobs);
}
async function splash() {
  const jobs = [], one = (f, w, h, bg, px) => jobs.push(() => shot(`<div style="width:100%;height:100%;background:${bg};display:flex;align-items:center;justify-content:center">${LOGO(px)}</div>`, w, h, f));
  const P = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
  for (const [night, bg] of [["", PAPER], ["-night", COAL]]) {
    for (const n of ["", "-1", "-2"]) one(path.join(XC, `Splash.imageset/splash-2732x2732${n}${night ? "-dark" : ""}.png`), 2732, 2732, bg, 260);
    for (const d in P) { const [w, h] = P[d]; one(path.join(RES, `drawable-port${night}-${d}/splash.png`), w, h, bg, w * 0.18); one(path.join(RES, `drawable-land${night}-${d}/splash.png`), h, w, bg, w * 0.18); }
    one(path.join(RES, `drawable${night}/splash.png`), 480, 320, bg, 58);
  }
  await pool(jobs);
}

/* ---------- store pictures: the real game on a line that runs on from one picture to the next ---------- */
const day = (d) => d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(), NOW = new Date(2027, 0, 29, 10, 0, 0);
function played() { const done = {}, daily = {}, packdone = {}; for (let i = 0; i < 118; i++) done[i] = 1;
  for (let i = 1; i < 60; i++) if (![17, 31, 38].includes(i)) { const d = new Date(NOW); d.setDate(d.getDate() - i); daily[day(d)] = 1; }
  [["brown", 31], ["arrows", 18], ["ice", 24], ["portals", 30], ["bridges", 35], ["prisms", 12], ["tally", 9], ["mix", 40]].forEach(([k, n]) => { packdone[k] = {}; for (let i = 0; i < n; i++) packdone[k][i] = 1; });
  return { core: "1", seen: "1", forktip: "1", erasetip: "1", music: "0", theme: "light", lang: "en", i: "118", discovered: '{"O":1,"G":1,"P":1,"N":1}', mech: JSON.stringify({ gates: 1, brown: 1, arrows: 1, ice: 1, portals: 1, bridges: 1, prisms: 1, tally: 1 }),
    done: JSON.stringify(done), daily: JSON.stringify(daily), streak: JSON.stringify(daily), beststreak: "23", packdone: JSON.stringify(packdone) }; }
/* load a level and draw part of its solution: stroke numbers, or [number, how many cells of it] */
const board = (load, strokes) => async (p) => { await p.click("#btnMenuPlay"); await p.evaluate(load); await p.waitForTimeout(150);
  const pts = await p.evaluate((k) => { const s = window.__flow.level().sol; return (k == null ? s : k.map((i) => (Array.isArray(i) ? s[i[0]].slice(0, i[1]) : s[i]))).map((q) => q.map(([r, c]) => window.__flow.cellCenter(r, c))); }, strokes);
  for (const s of pts) { await p.mouse.move(s[0].x, s[0].y); await p.mouse.down(); for (const q of s.slice(1)) await p.mouse.move(q.x, q.y, { steps: 2 }); await p.mouse.up(); }
  await p.waitForTimeout(strokes == null ? 3300 : 900); };
const PACK = (pi, k) => `window.__flow.entFull(1); window.__flow.pack(${pi},${k})`;
const SHOTS = [
  { n: "01-hero", t: "Mix colors and drag the lines to their matching star!", go: board("window.__flow.load(118)", [0, 1, 2, [3, 19]]) },
  { n: "02-levels", t: "250+ levels with different board sizes", go: board("window.__flow.entFull(1); window.__flow.load(214)", null) },
  { n: "03-packs", pad: "03-medley", t: "Try custom packs with 8+ unique mechanics: bridges, portals, prisms and more!", go: async (p) => { await p.click("#btnMenuLevels"); await p.evaluate(() => { const q = document.querySelector("#ovPick .panel"); q.scrollTop = 9999; }); await p.waitForTimeout(400); }, set: { ent_full: "1" } },
  { n: "04-portals", t: "Warp through portals", go: board(PACK(3, 30), [0, [1, 21]]) },
  { n: "05-bridges", t: "Cross over bridges", go: board(PACK(4, 35), [0, [1, 15]]) },
  { n: "06-prisms", t: "Split mixed colors with prisms", go: board(PACK(5, 34), [0, 1, [2, 11]]) },
  { n: "07-numbers", t: "Crack the number clues", go: board(PACK(6, 32), [0, [1, 20]]) },
  { n: "08-daily", t: "A new puzzle every day!", go: async (p) => { await p.click("#btnMenuLevels"); await p.click("#btnArch"); await p.waitForTimeout(400); }, set: { ent_full: "1" } },
  { n: "10-premium", t: "No ads. Every pack. One purchase.", phone: 1, go: async (p) => { await p.click("#btnMenuPro"); await p.waitForTimeout(400); } },
];
const SETS = {
  iphone: { dir: "", w: 1284, h: 2778, vw: 390, vh: 756, pw: 1034, top: 560, cap: 100 },
  android: { dir: "android", w: 1080, h: 1920, vw: 390, vh: 700, pw: 828, top: 352, cap: 74 },
  ipad12: { dir: "ipad-12_9", w: 2048, h: 2732, vw: 768, vh: 940, pw: 1690, top: 500, cap: 124 },
  ipad13: { dir: "ipad-13", w: 2064, h: 2752, vw: 768, vh: 940, pw: 1704, top: 504, cap: 124 },
};
async function screen(o, S) {
  const c = await context({ viewport: { width: S.vw, height: S.vh }, deviceScaleFactor: S.pw / S.vw }), p = await c.newPage(); p.on("pageerror", (e) => { throw e; });
  await p.clock.setFixedTime(NOW).catch(() => {});
  await p.addInitScript((set) => { for (const k in set) if (localStorage.getItem("hm_flow2_" + k) == null) localStorage.setItem("hm_flow2_" + k, set[k]); window.Capacitor = { isNativePlatform: () => true }; window.HuemeldNative = { rewarded() {}, buyFull() {}, restore() {}, haptic() {} }; }, { ...played(), ...(o.set || {}) });
  await p.goto("http://huemeld.test/flow2.html"); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300); await o.go(p);
  const b = await p.screenshot(); await c.close(); return "data:image/png;base64," + b.toString("base64");
}
function poster(o, i, S, img) {
  const wheel = ["R", "O", "Y", "G", "B", "P"], a = C[wheel[i % 6]], b = C[wheel[(i + 1) % 6]], ph = (S.pw * S.vh) / S.vw, x = (S.w - S.pw) / 2, y = S.top + ph * 0.42, u = S.w / 1284, t = 118 * u, k = 17 * u;
  const line = (x0, x1, c) => `<path d="M${x0} ${y}H${x1}" stroke="${INK}" stroke-width="${t + 2 * k}" transform="translate(0 ${9 * u})" opacity=".3"/><path d="M${x0} ${y}H${x1}" stroke="${INK}" stroke-width="${t + 2 * k}"/><path d="M${x0} ${y}H${x1}" stroke="${c}" stroke-width="${t}"/>`;
  return `<div style="position:absolute;inset:0;background:${PAPER}"></div>
   <svg width="${S.w}" height="${S.h}" style="position:absolute;inset:0">${line(-50, x + 40, a)}${line(S.w - x - 40, S.w + 50, b)}</svg>
   <div style="position:absolute;left:${S.w * 0.06}px;right:${S.w * 0.06}px;top:0;height:${S.top}px;display:flex;align-items:center;justify-content:center;text-align:center;font-weight:700;font-size:${S.cap * (o.t.length > 60 ? 0.74 : o.t.length > 44 ? 0.88 : 1)}px;line-height:1.13;color:${INK};text-wrap:balance">${o.t}</div>
   <div style="position:absolute;left:${x}px;top:${S.top}px;width:${S.pw}px;height:${ph}px;border-radius:${84 * u}px ${94 * u}px ${82 * u}px ${91 * u}px;overflow:hidden;box-shadow:0 0 0 ${k}px ${INK},${7 * u}px ${34 * u}px 0 ${8 * u}px rgba(44,39,51,.3)"><img src="${img}" style="width:100%;height:100%;display:block"></div>`;
}
async function store(names) {
  const jobs = [];
  for (const n of names) { if (n === "banner") { jobs.push(banner); continue; } const S = SETS[n]; if (!S) throw new Error("unknown set " + n);
    SHOTS.forEach((o, i) => { if (o.phone && n !== "iphone") return; jobs.push(async () => shot(poster(o, i, S, await screen(o, S)), S.w, S.h, path.join(STORE, S.dir, `screen-${S.dir.startsWith("ipad") ? o.pad || o.n : o.n}.jpg`))); });
    if (n === "iphone") jobs.push(async () => { const M = { vw: 428, vh: 926, pw: 1284 }, img = await screen({ go: async () => {} }, M); await shot(`<img src="${img}" style="width:1284px;height:2778px;display:block">`, 1284, 2778, path.join(STORE, "menu-gopro-1284.jpg")); }); }
  await pool(jobs);
}
/* Google Play's banner */
function banner() {
  const art = lines("M58 70H150V150H58V350H150V430H58M58 250H160", [["M58 250H160", C.P], ["M58 70H150V150H58", C.R], ["M58 350H150V430H58", C.B], ["M58 150V350", [165, 335, C.R, C.P, C.B, "down"]]], 26, 6) + circle(58, 70, 24, C.R, 6) + circle(58, 430, 24, C.B, 6) + tile(178, 250, 62, C.P, 6, 0);
  const art2 = lines("M966 70H874V150H966V350H874V430H966M966 250H864", [["M966 250H864", C.G], ["M966 70H874V150H966", C.Y], ["M966 350H874V430H966", C.B], ["M966 150V350", [165, 335, C.Y, C.G, C.B, "down"]]], 26, 6) + circle(966, 70, 24, C.Y, 6) + circle(966, 430, 24, C.B, 6) + tile(846, 250, 62, C.G, 6, 0);
  const low = lines("M290 378H374V440H448V378H576V440H650V378H734M512 378V430", [["M512 378V430", C.O], ["M290 378H374V440H448V378", C.R], ["M576 378V440H650V378H734", C.Y], ["M448 378H576", [452, 572, C.R, C.O, C.Y]]], 26, 6) + circle(290, 378, 24, C.R, 6) + circle(734, 378, 24, C.Y, 6) + tile(512, 446, 58, C.O, 6, 0);
  return shot(`<div style="position:absolute;inset:0;background:${PAPER}"></div><svg width="1024" height="500" style="position:absolute;inset:0">${art}${art2}${low}</svg>
   <div style="position:absolute;left:0;right:0;top:112px;display:flex;flex-direction:column;align-items:center;gap:22px">${LOGO(130)}<div style="font-weight:600;font-size:35px;color:${INK}">Mix the colors, solve the board!</div></div>`, 1024, 500, path.join(STORE, "android/feature-graphic-1024x500.jpg"));
}

const [what, ...rest] = process.argv.slice(2);
try {
  if (what === "icons") await icons(); else if (what === "splash") await splash(); else if (what === "store") await store(rest.length ? rest : [...Object.keys(SETS), "banner"]);
  else { console.log("usage: brand.mjs icons | splash | store [iphone android ipad12 ipad13 banner]"); process.exitCode = 1; }
} finally { await browser.close(); }
