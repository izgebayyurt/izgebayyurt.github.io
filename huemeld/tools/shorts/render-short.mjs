#!/usr/bin/env node
/* Render one Huemeld YouTube Short (1080×1920, 30 fps, H.264 + AAC) from the real game.

   How: the game (huemeld/flow2.html) runs in headless Chromium on a FAKE clock. Each
   frame we advance the clock by 1/30 s, pin every CSS animation to that same clock, and
   take a screenshot, so the video is perfectly smooth however slow the machine is. The
   solve is played with real pointer events along the level's stored solution, with a
   finger dot drawn on top. Sound: every note the game plays goes through its voice()
   synth; we log each call with its fake-clock time, then render the very same synth
   offline (OfflineAudioContext) into a WAV and mux it with ffmpeg.

   Usage: node render-short.mjs [--date YYYY-MM-DD] [--format howto|mechanic|solve|daily]
                                [--level N] [--out DIR] [--stills]
   Writes DIR/short.mp4 and DIR/meta.json (title, description, tags for the uploader).
   Needs: playwright (with Chromium) and ffmpeg on PATH. */
import fs from "fs";
import http from "http";
import path from "path";
import { spawn } from "child_process";
import { createRequire } from "module";
import { fileURLToPath } from "url";
import { planFor, CTA } from "./plan.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../../..");
const FPS = 30, W = 432, H = 768, SCALE = 2.5;      // 432×768 CSS px → 1080×1920 video

function loadPlaywright() {
  const tries = [import.meta.url, "/opt/node22/lib/node_modules/"];
  for (const t of tries) { try { return createRequire(t)("playwright"); } catch (e) {} }
  throw new Error("playwright not found: npm install playwright && npx playwright install chromium");
}

function args() {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i] === "--stills") o.stills = true;
    else if (a[i].startsWith("--")) o[a[i].slice(2)] = a[++i];
  }
  o.date = o.date || new Date().toISOString().slice(0, 10);
  o.out = path.resolve(o.out || "shorts-out");
  return o;
}

// a tiny static server for the repo (fonts and data load over http like the live site)
function serve() {
  const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
    ".woff2": "font/woff2", ".png": "image/png", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".webmanifest": "application/manifest+json" };
  const srv = http.createServer((req, res) => {
    const p = path.join(REPO, decodeURIComponent(req.url.split("?")[0]));
    if (!p.startsWith(REPO) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": types[path.extname(p)] || "application/octet-stream" });
    fs.createReadStream(p).pipe(res);
  });
  return new Promise((r) => srv.listen(0, "127.0.0.1", () => r(srv)));
}

/* ---- injected into the page: overlay, animation pinning, sound log, offline render ---- */
function pageKit() {
  const S = (window.__shorts = { sfx: [], t0: performance.now(), anims: new WeakMap() });
  // pin CSS animations/transitions to the fake clock (they'd otherwise run on wall time)
  S.sync = () => {
    const now = performance.now();
    document.getAnimations().forEach((a) => {
      if (!S.anims.has(a)) S.anims.set(a, now - (a.currentTime || 0));
      a.pause(); a.currentTime = now - S.anims.get(a);
    });
  };
  // every game sound is voice(freq, dur, opts): log it instead of playing it
  window.__flow.sound.tap((f, d, o) => S.sfx.push([performance.now() - S.t0, f, d, JSON.parse(JSON.stringify(o || {}))]));
  S.note = (f, d, o) => S.sfx.push([performance.now() - S.t0, f, d, o || {}]);
  const css = document.createElement("style");
  css.textContent = `
    .top, #btnHelp, #btnPrev, #btnNext, .actionbar, #toast, #ovWin, .demoban { visibility:hidden !important; }
    #sh { position:fixed; inset:0; pointer-events:none; z-index:9999; font-family:var(--font-d); color:var(--ink); }
    #shHook { position:absolute; left:16px; right:16px; top:34px; text-align:center; }
    #shHook b { display:block; font-size:28px; min-height:64px; display:flex; align-items:flex-end; justify-content:center; line-height:1.12; font-weight:700; text-shadow:0 3px 0 var(--shadow); }
    #shHook i { display:inline-block; margin-top:10px; font-style:normal; font-size:15.5px; font-weight:700; opacity:.9;
      font-family:var(--font-u); padding:5px 12px; border-radius:99px; background:var(--card); border:2px solid var(--line); }
    #shHook i.cd { background:#ffd15c; color:#2c2733; opacity:1; font-size:17px; }
    #shHook.pop b { animation: shpop .35s cubic-bezier(.3,1.6,.5,1); }
    @keyframes shpop { from { transform:scale(.6); opacity:0; } to { transform:scale(1); opacity:1; } }
    #shFinger { position:absolute; width:34px; height:34px; margin:-17px 0 0 -17px; border-radius:50%;
      background:rgba(255,255,255,.55); border:3px solid rgba(255,255,255,.95); box-shadow:0 4px 14px rgba(0,0,0,.35);
      display:none; transition:none; }
    #shFinger.down { transform:scale(.82); background:rgba(255,255,255,.75); }
    #shEnd { position:absolute; inset:0; display:none; flex-direction:column; align-items:center; justify-content:center;
      background:color-mix(in srgb, var(--paper) 95%, transparent); text-align:center; padding:0 26px; }
    #shEnd.on { display:flex; animation: shfade .45s ease-out both; }
    @keyframes shfade { from { opacity:0; } to { opacity:1; } }
    #shEnd .lead { font-size:24px; font-weight:700; margin-bottom:18px; }
    #shEnd .logo { font-size:66px; font-weight:800; letter-spacing:1px; text-shadow:0 4px 0 var(--shadow); animation: shpop .5s .1s cubic-bezier(.3,1.6,.5,1) both; }
    #shEnd .tag { font-size:17px; margin-top:10px; opacity:.85; }
    #shEnd .cta { margin-top:26px; font-size:21px; font-weight:700; color:#2c2733; background:#ffd15c; padding:13px 24px;
      border-radius:16px; border:3px solid var(--line); box-shadow:0 4px 0 var(--shadow); animation: shpop .5s .35s cubic-bezier(.3,1.6,.5,1) both; }
    #shEnd .srch { margin-top:14px; font-size:16px; opacity:.8; }`;
  document.head.appendChild(css);
  const ov = document.createElement("div");
  ov.id = "sh";
  const L = ["#ef4a5a", "#f2913d", "#f6c445", "#57c268", "#3d8ee8", "#8f5bd8", "#e85fa8"];
  ov.innerHTML = `<div id="shHook"><b></b><i></i></div><div id="shFinger"></div>
    <div id="shEnd"><div class="lead"></div><div class="logo">${"Huemeld".split("").map((c, i) => `<span style="color:${L[i]}">${c}</span>`).join("")}</div>
    <div class="tag">The colour-mixing puzzle</div><div class="cta"></div><div class="srch">Search “Huemeld”</div></div>`;
  document.body.appendChild(ov);
  S.hook = (big, small, cls) => {
    const h = document.getElementById("shHook");
    if (big != null) { h.querySelector("b").textContent = big; h.classList.remove("pop"); void h.offsetWidth; h.classList.add("pop"); }
    const i = h.querySelector("i"); i.textContent = small || ""; i.style.display = small ? "" : "none"; i.className = cls || "";
  };
  S.finger = (x, y, down) => { const f = document.getElementById("shFinger"); if (x == null) { f.style.display = "none"; return; }
    f.style.display = "block"; f.style.left = x + "px"; f.style.top = y + "px"; f.classList.toggle("down", !!down); };
  S.end = (lead, cta) => { const e = document.getElementById("shEnd"); e.querySelector(".lead").textContent = lead || "";
    e.querySelector(".lead").style.display = lead ? "" : "none"; e.querySelector(".cta").textContent = cta; e.classList.add("on");
    document.getElementById("shHook").style.display = "none"; };
  S.ptr = (type, x, y) => document.getElementById("board").dispatchEvent(new PointerEvent(type,
    { clientX: x, clientY: y, isPrimary: true, pointerId: 7, bubbles: true, pointerType: "touch" }));
  // render every logged note offline through the game's own synth → 16-bit stereo WAV (base64)
  S.renderAudio = async (secs) => {
    const sr = 48000, Q = 128 / sr, off = new OfflineAudioContext(2, Math.ceil(secs * sr), sr);
    const m = off.createGain(); m.gain.value = 0.9;
    const comp = off.createDynamicsCompressor();
    comp.threshold.value = -6; comp.knee.value = 4; comp.ratio.value = 18; comp.attack.value = 0.002; comp.release.value = 0.18;
    m.connect(comp); comp.connect(off.destination);
    const groups = new Map();
    S.sfx.forEach((e) => { const q = Math.max(1, Math.round(e[0] / 1000 / Q)); (groups.get(q) || groups.set(q, []).get(q)).push(e); });
    [...groups.keys()].sort((a, b) => a - b).forEach((q) => {
      off.suspend(q * Q).then(() => { groups.get(q).forEach((e) => { try { window.__flow.sound.voiceInto(off, m, e[1], e[2], e[3]); } catch (x) {} }); off.resume(); });
    });
    const buf = await off.startRendering();
    const ch = [buf.getChannelData(0), buf.getChannelData(1)], n = buf.length;
    let peak = 1e-4; for (const c of ch) for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(c[i]));
    const gain = Math.min(6, 0.89 / peak);                     // normalise to about -1 dBFS
    const out = new DataView(new ArrayBuffer(44 + n * 4));
    const w = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
    w(0, "RIFF"); out.setUint32(4, 36 + n * 4, true); w(8, "WAVEfmt "); out.setUint32(16, 16, true); out.setUint16(20, 1, true);
    out.setUint16(22, 2, true); out.setUint32(24, sr, true); out.setUint32(28, sr * 4, true); out.setUint16(32, 4, true);
    out.setUint16(34, 16, true); w(36, "data"); out.setUint32(40, n * 4, true);
    for (let i = 0, o = 44; i < n; i++) for (const c of ch) { out.setInt16(o, Math.max(-1, Math.min(1, c[i] * gain)) * 32767, true); o += 2; }
    let s = ""; const u8 = new Uint8Array(out.buffer);
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  };
}

async function main() {
  const o = args();
  fs.mkdirSync(o.out, { recursive: true });
  const { chromium } = loadPlaywright();
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE, locale: "en-US" });
  const page = await ctx.newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(String(e)));
  // a paused fake clock: time only moves when we step it, one frame at a time
  const T0 = new Date(o.date + "T12:00:00").getTime();
  await page.clock.install({ time: T0 });
  await page.clock.pauseAt(T0 + 1000);

  // read the level data first, to plan the video
  await page.goto(`${base}/huemeld/flow-data.js`);
  const data = await page.evaluate(async (u) => { const t = await (await fetch(u)).text(); const w = {}; new Function("window", t)(w); return w.HUEMELD_FLOW; },
    `${base}/huemeld/flow-data.js`);
  const plan = planFor(o.date, data, { format: o.format, level: o.level != null ? +o.level : undefined });
  console.log(`[short] ${plan.date} · ${plan.format} · ${plan.theme} · ${JSON.stringify(plan.levels)}`);

  await page.addInitScript((theme) => {
    localStorage.clear();
    const mech = { gates: 1, ice: 1, brown: 1, arrows: 1, portals: 1, bridges: 1, prisms: 1, tally: 1 };
    Object.entries({ hm_flow2_seen: "1", hm_flow2_gatesmig: "1", hm_flow2_music: "0", hm_flow2_sound: "1", hm_flow2_lang: "en",
      hm_flow2_theme: theme, hm_flow2_mech: JSON.stringify(mech) }).forEach(([k, v]) => localStorage.setItem(k, v));
  }, plan.theme);
  await page.goto(`${base}/huemeld/flow2.html`);
  await page.clock.runFor(1500);
  await page.evaluate(() => { document.getElementById("btnMenuPlay").click(); window.__flow.sound.ensure(); });
  await page.clock.runFor(400);
  await page.evaluate(pageKit);

  /* ---- frame capture ---- */
  const vtmp = path.join(o.out, "video.tmp.mp4");
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", "" + FPS, "-c:v", "mjpeg", "-i", "-",
    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", "" + FPS, vtmp], { stdio: ["pipe", "inherit", "inherit"] });
  const ffDone = new Promise((r, j) => ff.on("close", (c) => (c ? j(new Error("ffmpeg exit " + c)) : r())));
  let frames = 0, clockMs = 0;
  const stills = new Set();
  async function frame(n = 1, each) {
    for (let k = 0; k < n; k++) {
      if (each) await each(k, n);
      const next = Math.round(((frames + 1) * 1000) / FPS);
      await page.clock.runFor(next - clockMs); clockMs = next;
      await page.evaluate(() => window.__shorts.sync());
      const jpg = await page.screenshot({ type: "jpeg", quality: 92 });
      if (o.stills && stills.has(frames)) fs.writeFileSync(path.join(o.out, `still-${frames}.jpg`), jpg);
      if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once("drain", r));
      frames++;
    }
  }
  const secs = (s) => Math.round(s * FPS);
  const ev = (fn, a) => page.evaluate(fn, a);
  const center = (r, c) => ev(([r, c]) => window.__flow.cellCenter(r, c), [r, c]);
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const tick = (f) => ev((f) => window.__shorts.note(f, 0.09, { type: "sine", g: 0.04, lp: 3000, atk: 0.003 }), f);

  async function load(L) {
    await ev((L) => {
      if (L.kind === "campaign") window.__flow.load(L.i);
      else if (L.kind === "pack") window.__flow.pack(L.p, L.k);
      else window.__flow.daily(0);
    }, L);
    await page.clock.runFor(30); clockMs += 0;   // let the board lay out (not a video frame)
    return ev(() => { const L = window.__flow.level(); return (L && (L.sol || L.demo)) || null; });
  }
  let fx = null, fy = null;                               // finger position
  async function moveFinger(x, y, ms) {
    const sx = fx == null ? x + 60 : fx, sy = fy == null ? y + 140 : fy, n = Math.max(1, Math.round((ms / 1000) * FPS));
    await frame(n, async (k) => { const t = ease((k + 1) / n); fx = sx + (x - sx) * t; fy = sy + (y - sy) * t; await ev(([x, y]) => window.__shorts.finger(x, y, false), [fx, fy]); });
  }
  // draw strokes along the solution: `speed` cells per second
  async function drawStrokes(strokes, speed) {
    for (const cells of strokes) {
      const pts = []; for (const [r, c] of cells) pts.push(await center(r, c));
      await moveFinger(pts[0].x, pts[0].y, 450);
      await ev(([x, y]) => { window.__shorts.finger(x, y, true); window.__shorts.ptr("pointerdown", x, y); }, [pts[0].x, pts[0].y]);
      await frame(secs(0.25));
      const total = (pts.length - 1) / speed, n = Math.max(1, Math.round(total * FPS));
      await frame(n, async (k) => {
        const u = ((k + 1) / n) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(u));
        // a portal hop (next cell not a neighbour): jump across instead of sliding over other cells
        const hop = Math.abs(cells[i][0] - cells[i + 1][0]) + Math.abs(cells[i][1] - cells[i + 1][1]) > 1;
        const t = hop ? (u - i < 0.5 ? 0 : 1) : u - i;
        fx = pts[i].x + (pts[i + 1].x - pts[i].x) * t; fy = pts[i].y + (pts[i + 1].y - pts[i].y) * t;
        await ev(([x, y]) => { window.__shorts.finger(x, y, true); window.__shorts.ptr("pointermove", x, y); }, [fx, fy]);
      });
      await ev(([x, y]) => { window.__shorts.ptr("pointerup", x, y); window.__shorts.finger(x, y, false); }, [fx, fy]);
      await frame(secs(0.3));
    }
  }
  const solved = () => ev(() => window.__flow.state().solved);
  async function endCard(lead) {
    await ev(([lead, cta]) => { window.__shorts.finger(null); window.__shorts.end(lead, cta); window.__flow.sound.done(); }, [lead, CTA]);
    await frame(secs(3.2));
  }

  /* ---- narration: captions read from the game's own state after every line ---- */
  const NAME = { R: "🔴 Red", Y: "🟡 Yellow", B: "🔵 Blue", O: "🟠 Orange", G: "🟢 Green", P: "🟣 Purple", N: "🟤 Brown" };
  const MIX = { O: "RY", G: "YB", P: "RB" };
  const RULES = "Mix colours · light every ✦ square · fill the board";
  const snap = () => ev(() => { const s = window.__flow.state(); return { j: s.junctions.map((j) => j.sec), t: s.tgts.map((t) => (t.done ? t.col : "")) }; });
  const say = async (big, small, hold, cls) => { await ev(([b, s, c]) => window.__shorts.hook(b, s, c), [big, small, cls || ""]); if (hold) await frame(secs(hold)); };
  const count = (a) => a.reduce((m, x) => ((m[x] = (m[x] || 0) + 1), m), {});
  async function playNarrated(sol, speed, { gates } = {}) {
    if (gates) await say("Outlined squares are gates 🚪", "Only their own colour can pass through", 2.4);
    let prev = await snap();
    for (let i = 0; i < sol.length; i++) {
      const last = i === sol.length - 1;
      if (i === 0) await say("Drag a line out of a circle 👆", RULES, 1.5);
      else if (i === 1) await say("Now bring in another colour…", RULES, 1.1);
      else if (last) await say("Last line: fill the board", RULES, 0.9);
      else await say("Next line…", RULES, 0.5);
      await drawStrokes([sol[i]], speed);
      const now = await snap();
      const pj = count(prev.j);
      const blends = Object.entries(count(now.j)).filter(([k, v]) => v > (pj[k] || 0)).map(([k]) => k);
      const lit = [...new Set(now.t.filter((c, k) => c && !prev.t[k]))];
      for (const X of blends) {
        await say(MIX[X] ? `${NAME[MIX[X][0]]} + ${NAME[MIX[X][1]]} = ${NAME[X]}!` : `All three colours make ${NAME.N}!`, "Lines mix where they meet", 2.1);
        stills.add(frames - secs(1));
      }
      for (const X of lit) await say(`${NAME[X]} square: lit ✅`, "Each ✦ square needs its own colour", 1.5);
      if (!blends.length && !lit.length) await frame(secs(0.4));
      prev = now;
    }
  }

  /* ---- the timeline for each format ---- */
  stills.add(secs(1.5));
  const L0 = plan.levels[0];
  const sol = await load(L0);
  if (!sol) throw new Error("level has no stored solution");
  const lvData = await ev(() => { const L = window.__flow.level(); return { gates: (L.gates || []).length }; });
  const speed = { howto: 3.4, mechanic: 3.8, solve: 4.2, daily: 3.8 }[plan.format] || 4;
  await say(plan.hook, plan.sub, plan.format === "howto" ? 2.4 : 1.8);
  if (plan.countdown) {
    await say(null, "✋ Try it first!", 1.2, "cd");
    for (const n of [3, 2, 1]) { await say(null, `⏱ Answer in ${n}…`, 0, "cd"); await tick(n === 1 ? 1318.5 : 987.77); await frame(secs(1)); }
  }
  // gates get explained on the gentle formats (they're new to most viewers)
  const explainGates = lvData.gates > 0 && plan.format !== "solve";
  if (plan.teaser) {
    const k = Math.max(1, Math.min(sol.length - 1, Math.round(sol.length * 0.4)));
    await playNarrated(sol.slice(0, k), speed, { gates: explainGates });
    await ev(() => window.__shorts.finger(null));
    await say("Your turn… 🤔", "Can you finish it?", 2.4, "cd");
    stills.add(frames - secs(1));
    await endCard("Finish today's puzzle 👇");
  } else {
    await playNarrated(sol, speed, { gates: explainGates });
    if (!(await solved())) throw new Error("level not solved: " + JSON.stringify(L0));
    await ev(() => window.__shorts.finger(null));
    await say("Solved! ✨", "Every square lit, every cell filled", 2.4);
    stills.add(frames - secs(1.2));
    await endCard("");
  }
  ff.stdin.end();
  await ffDone;

  /* ---- sound ---- */
  const dur = frames / FPS;
  const wav = path.join(o.out, "audio.tmp.wav");
  fs.writeFileSync(wav, Buffer.from(await ev((s) => window.__shorts.renderAudio(s), dur + 0.3), "base64"));
  const outMp4 = path.join(o.out, "short.mp4");
  await new Promise((r, j) => spawn("ffmpeg", ["-y", "-loglevel", "error", "-i", vtmp, "-i", wav, "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
    "-af", `loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=out:st=${Math.max(0, dur - 0.6).toFixed(2)}:d=0.6`, "-ar", "48000", "-shortest", "-movflags", "+faststart", outMp4], { stdio: "inherit" })
    .on("close", (c) => (c ? j(new Error("ffmpeg mux exit " + c)) : r())));
  fs.rmSync(vtmp); fs.rmSync(wav);

  const meta = { date: plan.date, format: plan.format, levels: plan.levels, seconds: +dur.toFixed(2),
    title: plan.title, description: plan.description, tags: plan.tags };
  fs.writeFileSync(path.join(o.out, "meta.json"), JSON.stringify(meta, null, 2));
  console.log(`[short] wrote ${outMp4} (${dur.toFixed(1)} s, ${frames} frames)`);
  if (errs.length) console.warn("[short] page errors:\n" + errs.join("\n"));
  await browser.close(); srv.close();
  if (errs.length) process.exit(2);
}

main().catch((e) => { console.error(e); process.exit(1); });
