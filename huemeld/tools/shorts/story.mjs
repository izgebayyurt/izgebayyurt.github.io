/* Storyboard helpers: turn a level's stored solution into something a viewer can follow.
   Pure functions on the level data (no browser), so they're easy to test.

   A solution is a list of strokes; each stroke is the cells a finger drags through,
   starting on an emitter circle. A stroke that runs THROUGH the end cell of another
   stroke mixes with it there (e.g. a yellow line through the end of a blue one turns
   green from that cell on). */

const key = (c) => c[0] + "," + c[1];

/* Order the strokes so every mix is finished before the next one starts: a line, then
   the line that mixes into it, then the next pair. (Stored solutions may draw both
   forks of a circle first, which reads as "two blues in a row".) Returns indices. */
export function orderStrokes(sol) {
  const ends = sol.map((s) => key(s[s.length - 1]));
  const passes = sol.map((s) => new Set(s.slice(1).map(key)));
  const done = new Set(), out = [];
  const place = (j) => {
    if (done.has(j)) return;
    done.add(j);
    sol.forEach((_, k) => { if (k !== j && passes[j].has(ends[k])) place(k); });   // lines this one runs into go first
    out.push(j);
    sol.forEach((_, p) => { if (!done.has(p) && passes[p].has(ends[j])) place(p); }); // then whatever mixes into this one
  };
  sol.forEach((_, i) => place(i));
  return out;
}

/* What each stroke (in drawing order) does: its circle's color, whether it mixes into an
   earlier line (and which), whether it's a second line from the same circle (a fork). */
export function describe(L, sol, order) {
  const emit = {}; (L.sq || []).forEach(([col, r, c]) => (emit[r + "," + c] = col));
  const seen = [], out = [];
  for (const i of order) {
    const s = sol[i], passes = new Set(s.slice(1).map(key));
    const into = seen.find((j) => passes.has(key(sol[j][sol[j].length - 1])));
    out.push({ i, cells: s, color: emit[key(s[0])] || null, into: into == null ? null : into,
      intoColor: into == null ? null : emit[key(sol[into][0])] || null,
      fork: seen.some((j) => key(sol[j][0]) === key(s[0])) });
    seen.push(i);
  }
  return out;
}

/* Cells a line must cross STRAIGHT: arrow tiles (gates with a direction) and ice. */
function straightCells(L) {
  const m = new Map();
  (L.gates || []).forEach((g) => { if (g[3]) m.set(g[1] + "," + g[2], "arrow"); });
  (L.ice || []).forEach(([r, c]) => m.set(r + "," + c, "ice"));
  return m;
}
function occupied(L) {
  const o = new Set();
  (L.walls || []).forEach((w) => o.add(key(w)));
  (L.sq || []).forEach(([, r, c]) => o.add(r + "," + c));
  (L.ci || []).forEach(([, r, c]) => o.add(r + "," + c));
  (L.gates || []).forEach((g) => o.add(g[1] + "," + g[2]));
  (L.ice || []).forEach((c) => o.add(key(c)));
  (L.bridges || []).forEach((c) => o.add(key(c)));
  (L.portals || []).forEach((p) => { o.add(p[0] + "," + p[1]); o.add(p[2] + "," + p[3]); });
  (L.prisms || []).forEach(([, r, c]) => o.add(r + "," + c));
  (L.counts || []).forEach((t) => o.add(t[2] + "," + t[3]));
  return o;
}

/* A teaching mistake for the arrow / ice packs, played on the empty board before the
   solve: a line reaches one of those tiles and turns sideways ON it (the wrong move),
   then backs up. Returns { pos (index in drawing order), m (cell index of the tile),
   wrong: [r,c], kind } or null. */
export function findMistake(L, sol, order) {
  const straight = straightCells(L), occ = occupied(L);
  for (let pos = 0; pos < order.length; pos++) {
    const s = sol[order[pos]];
    for (let m = 1; m < s.length - 1; m++) {
      const kind = straight.get(key(s[m]));
      if (!kind) continue;
      const dr = s[m][0] - s[m - 1][0], dc = s[m][1] - s[m - 1][1];
      if (Math.abs(dr) + Math.abs(dc) !== 1) continue;                 // came in by a portal hop: skip
      const before = new Set(s.slice(0, m).map(key));
      for (const [pr, pc] of [[dc, dr], [-dc, -dr]]) {                  // the two sideways neighbours
        const w = [s[m][0] + pr, s[m][1] + pc], k = key(w);
        if (w[0] < 0 || w[1] < 0 || w[0] >= L.n || w[1] >= L.n) continue;
        if (occ.has(k) || before.has(k)) continue;
        return { pos, m, wrong: w, kind };
      }
    }
  }
  return null;
}

/* The daily teaser: show a real mix (through a gate if possible) without solving the
   puzzle. Returns { count: strokes to draw in drawing order, cutLast: drop the final
   cell of the last one (so its square stays dark) }. */
export function teaserCut(L, sol, order) {
  const d = describe(L, sol, order);
  const gates = new Set((L.gates || []).map((g) => g[1] + "," + g[2]));
  let best = null;
  for (let n = 1; n <= d.length; n++) {
    if (d[n - 1].into == null) continue;                                  // a prefix that ends on a mix
    const viaGate = d.slice(0, n).some((x) => x.cells.some((c) => gates.has(key(c))));
    if (!best || (viaGate && !best.viaGate)) best = { n, viaGate };
    if (viaGate) break;
  }
  if (!best) return { count: Math.max(1, Math.min(d.length - 1, Math.round(d.length * 0.4))), cutLast: false };
  return { count: best.n, cutLast: best.n === d.length };               // whole solution? leave one square dark
}

/* the cell that best shows a pack's twist (its icon in the hook) */
export function twistCell(L, mech) {
  if (mech === "arrows") { const g = (L.gates || []).find((g) => g[3]); return g && [g[1], g[2]]; }
  if (mech === "ice") return (L.ice || [])[0];
  if (mech === "portals") { const p = (L.portals || [])[0]; return p && [p[0], p[1]]; }
  if (mech === "bridges") return (L.bridges || [])[0];
  if (mech === "prisms") { const p = (L.prisms || [])[0]; return p && [p[1], p[2]]; }
  if (mech === "tally") { const t = (L.counts || [])[0]; return t && [t[2], t[3]]; }
  if (mech === "brown") { const t = (L.ci || []).find((c) => c[0] === "N"); return t && [t[1], t[2]]; }
  return null;
}
