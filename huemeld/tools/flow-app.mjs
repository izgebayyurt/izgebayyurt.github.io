/* Produce the full app dataset: a ramped campaign + a daily-puzzle pool.
   Writes ../flow-data.js -> window.HUEMELD_FLOW = {campaign,daily}.

   Run: node huemeld/tools/flow-app.mjs [--seed N] */
import { writeFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { genGate, mulberry32 } from "./flow-gen2.mjs";
import { genPacks } from "./flow-packs.mjs";
import { countSolutions, findOneSolution } from "./flow-solve.mjs";

const __dir = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const seed = +(args.indexOf("--seed") >= 0 ? args[args.indexOf("--seed") + 1] : 20260712) || 20260712;
const rng = mulberry32(seed);

/* Clean single-emitter boards (one R/Y/B square each, free to fork) with secondary
   circles as objectives and COLOUR GATES for challenge. "junction" = 2 emitters +
   1 mix; "fork" = 3 emitters + 2 mixes. Boards are (near-)full — walls stay sparse. */
const SOL = { campaign: [], daily: [], calendar: [] };   // constructed solution edges, per level (for the verifier)
function makeLevel(base, r = rng) {
  const g = genGate({ tries: 6000, ...base }, r);
  if (!g) return null;
  const L = g.L;
  return { lv: { n: L.n, sq: L.sq, ci: L.ci, walls: L.walls || [], gates: L.gates }, edges: g.edges, gest: g.gest };
}

function buildSet(ramp, label) {
  const set = []; const sigs = new Set();
  const t0 = Date.now();
  for (const [count, base] of ramp) {
    let made = 0, attempts = 0;
    while (made < count && attempts < count * 120) {
      attempts++;
      const r = makeLevel(base);
      if (!r) continue;
      const lv = r.lv;
      const sig = JSON.stringify([lv.n, lv.sq, lv.ci, lv.walls, lv.gates]);
      if (sigs.has(sig)) continue;
      sigs.add(sig); set.push(lv); SOL[label].push({ lv, edges: r.edges, gest: r.gest }); made++;
    }
    if (made < count) process.stderr.write(`  (${label} tier short ${made}/${count} n${base.n} ${base.type})\n`);
  }
  const walls = set.reduce((a, l) => a + l.walls.length, 0) / (set.length || 1);
  process.stderr.write(`${label}: ${set.length} levels, avg walls ${walls.toFixed(1)}, ${Math.round((Date.now() - t0) / 1000)}s\n`);
  return set;
}

// campaign — 250 levels in five 50-level chapters; gates and boards scale up
const CAMPAIGN = [
  // Chapter 1 — MIX (50): one junction, full boards. Levels 1-10 have NO gates
  // (just mixing); gates are introduced at level 11 (1 each), then ease up.
  // Lowering a tier's gate count never changes the RNG stream, so every board
  // (and the daily pool after it) stays identical - only the gates differ.
  [10, { n: 5, type: "junction", minOpen: 25, gates: 0 }],
  [10, { n: 5, type: "junction", minOpen: 24, gates: 1 }],
  [10, { n: 6, type: "junction", minOpen: 34, looseness: 0.9, gates: 2 }],
  [10, { n: 6, type: "junction", minOpen: 33, looseness: 0.9, gates: 3 }],
  [10, { n: 6, type: "junction", minOpen: 33, looseness: 1.0, gates: 4 }],
  // Chapter 2 — FORK (50): one square feeds two mixes
  [10, { n: 6, type: "fork", minOpen: 32, looseness: 1.0, gates: 2 }],
  [15, { n: 6, type: "fork", minOpen: 31, looseness: 1.0, gates: 3 }],
  [15, { n: 7, type: "fork", minOpen: 45, looseness: 1.0, gates: 3 }],
  [10, { n: 6, type: "fork", minOpen: 31, looseness: 1.0, gates: 4 }],
  // Chapter 3 — PRESSURE (50): 7×7, gates stack up
  [15, { n: 7, type: "fork", minOpen: 45, looseness: 1.0, gates: 4 }],
  [15, { n: 7, type: "fork", minOpen: 45, looseness: 1.0, gates: 5 }],
  [10, { n: 7, type: "junction", minOpen: 46, looseness: 1.0, gates: 5 }],
  [10, { n: 7, type: "fork", minOpen: 46, looseness: 1.0, gates: 6 }],
  // Chapter 4 — BIG BOARDS (50): 8×8 arrives
  [10, { n: 7, type: "fork", minOpen: 46, looseness: 1.0, gates: 6 }],
  [10, { n: 8, type: "junction", minOpen: 59, looseness: 1.0, gates: 4 }],
  [10, { n: 8, type: "junction", minOpen: 58, looseness: 1.0, gates: 5 }],
  [10, { n: 8, type: "fork", minOpen: 58, looseness: 1.0, gates: 5 }],
  [10, { n: 8, type: "fork", minOpen: 58, looseness: 1.0, gates: 6 }],
  // Chapter 5 — MASTERY (50): dense gates on the largest clean boards
  [15, { n: 8, type: "fork", minOpen: 58, looseness: 1.0, gates: 6 }],
  [15, { n: 8, type: "fork", minOpen: 58, looseness: 1.0, gates: 7 }],
  [10, { n: 8, type: "fork", minOpen: 59, looseness: 1.0, gates: 8 }],
  [10, { n: 8, type: "junction", minOpen: 59, looseness: 1.0, gates: 8 }],
];

// daily pool — a spread of self-contained medium puzzles
const DAILY = [
  [30, { n: 6, type: "junction", minOpen: 35, looseness: 0.9, gates: 2 }],
  [30, { n: 6, type: "fork", minOpen: 32, looseness: 1.0, gates: 3 }],
  [30, { n: 7, type: "fork", minOpen: 45, looseness: 1.0, gates: 3 }],
];

const campaign = buildSet(CAMPAIGN, "campaign");
const daily = buildSet(DAILY, "daily");

/* DAILY CALENDAR — one unique puzzle per date from launch day (2026-11-01).
   The first 90 days keep the legacy rotation (daily[dayNumber % 90] is distinct for 90
   consecutive days, so every day already played keeps its puzzle); from day 91 each date
   gets its own new puzzle (`calendar.more`), 3 years' worth, difficulty by weekday
   (Mon gentlest -> Sun hardest). Own rng stream: campaign/daily/packs stay byte-identical,
   and appending more days later never changes earlier ones. */
const CAL_EPOCH = Date.UTC(2026, 10, 1) / 86400000;   // day number of 2026-11-01
const CAL_DAYS = 3 * 365 + 1;
const WEEKDAY = [   // indexed by getUTCDay(): 0 = Sunday
  { n: 8, type: "fork", minOpen: 58, looseness: 1.0, gates: 5 },       // Sun
  { n: 6, type: "junction", minOpen: 35, looseness: 0.9, gates: 2 },   // Mon
  { n: 6, type: "fork", minOpen: 32, looseness: 1.0, gates: 3 },       // Tue
  { n: 7, type: "fork", minOpen: 45, looseness: 1.0, gates: 3 },       // Wed
  { n: 7, type: "fork", minOpen: 45, looseness: 1.0, gates: 4 },       // Thu
  { n: 7, type: "junction", minOpen: 46, looseness: 1.0, gates: 5 },   // Fri
  { n: 8, type: "junction", minOpen: 59, looseness: 1.0, gates: 4 },   // Sat
];
function buildCalendar() {
  const r = mulberry32(seed + 4242), more = [], sigs = new Set(daily.map((l) => JSON.stringify([l.n, l.sq, l.ci, l.walls, l.gates])));
  const t0 = Date.now();
  for (let i = daily.length; i < CAL_DAYS; i++) {
    const base = WEEKDAY[new Date((CAL_EPOCH + i) * 86400000).getUTCDay()];
    for (let a = 0; a < 200; a++) {
      const g = makeLevel(base, r); if (!g) continue;
      const sig = JSON.stringify([g.lv.n, g.lv.sq, g.lv.ci, g.lv.walls, g.lv.gates]);
      if (sigs.has(sig)) continue;
      sigs.add(sig); g.lv.sol = g.gest; more.push(g.lv); SOL.calendar.push({ lv: g.lv, edges: g.edges, gest: g.gest }); break;
    }
    if (more.length !== i - daily.length + 1) throw new Error("calendar day " + i + " could not be generated");
  }
  process.stderr.write(`calendar: ${daily.length} legacy + ${more.length} new days, ${Math.round((Date.now() - t0) / 1000)}s\n`);
  return { epoch: "2026-11-01", epochDay: CAL_EPOCH, legacy: daily.length, more };
}
const calendar = buildCalendar();
// level 1 carries its solution gestures so the shell can play the ghost-hand demo
if (campaign.length && SOL.campaign[0].gest) campaign[0].demo = SOL.campaign[0].gest;

// chapter map for the shell: free players unlock each chapter by solving 2/3 of the previous
const CHAPTERS = [
  { name: "Mix", n: 50 }, { name: "Fork", n: 50 }, { name: "Pressure", n: 50 },
  { name: "Big Boards", n: 50 }, { name: "Mastery", n: 50 },
];
// side packs use their own rng stream so campaign/daily stay byte-identical per seed
const pk = genPacks(seed + 777);
SOL.packs = pk.sols;
// each mechanic pack's level 1 carries its solution as `demo` so the shell's
// ghost hand can teach the mechanic (mix is combos of already-taught ones)
pk.packs.forEach((p) => { if (p.id !== "mix" && pk.sols[p.id][0]) p.levels[0].demo = pk.sols[p.id][0].gest; });
pk.packs.forEach((p) => process.stderr.write(`pack ${p.id}: ${p.levels.length} levels\n`));

// hint data: every level carries its solution strokes as `sol` so the shell can
// reveal a ghost of one pipe (rewarded-ad hints). Skip levels that already ship the
// same strokes as `demo` (tutorial/pack level 1) — the shell falls back to `demo`.
campaign.forEach((lv, i) => { if (!lv.demo && SOL.campaign[i]) lv.sol = SOL.campaign[i].gest; });
daily.forEach((lv, i) => { if (!lv.demo && SOL.daily[i]) lv.sol = SOL.daily[i].gest; });
pk.packs.forEach((p) => p.levels.forEach((lv, k) => {
  if (lv.demo) return;
  const s = pk.sols[p.id] && pk.sols[p.id][k];
  if (s) lv.sol = s.gest;
}));

// levels are solvable by construction; end-to-end winnability is verified
// separately by replaying each through the real engine.
void countSolutions; void findOneSolution;

const payload = { version: 7, campaign, chapters: CHAPTERS, daily, calendar, packs: pk.packs };
const js = "/* GENERATED by tools/flow-app.mjs — single-emitter colour-gate puzzles. */\n" +
  "window.HUEMELD_FLOW=" + JSON.stringify(payload) + ";\n";
writeFileSync(join(__dir, "..", "flow-data.js"), js);
// sidecar for the engine-replay verifier (NOT shipped): levels + their solution edges
if (args.indexOf("--solfile") >= 0) writeFileSync(args[args.indexOf("--solfile") + 1], JSON.stringify(SOL));
process.stderr.write(`wrote ../flow-data.js  campaign=${campaign.length} daily=${daily.length} calendar=+${calendar.more.length}  ${(js.length / 1024 | 0)}KB\n`);
