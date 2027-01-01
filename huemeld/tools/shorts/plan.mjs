/* What to post on a given day: the format, the level(s), the on-screen text, and the
   YouTube title / description / hashtags. Everything is derived from the date, so a
   re-run of the same day makes the same video, and there's no state to keep.

   Formats rotate day by day (variety keeps the channel from looking mass-produced). All
   of them play SLOWLY on easy-to-medium boards, with captions that explain each move
   (a viewer who has never seen the game should get it):
     howto     "How to play": an easy 5×5 board, every rule explained as it happens
     mechanic  an early pack level that shows off one twist (ice, portals, prisms...)
     solve     "Can you solve this?" - a medium campaign level, a 3-2-1 pause, then the solve
     daily     today's Daily Puzzle, started but NOT finished: "finish it in the app"
   Levels walk through their pool with a stride, so repeats are rare. */

export const SITE = "https://izgebayyurt.github.io/huemeld/flow2.html";   // the new game (huemeld/ itself is the old one)
// what the end card and description say about where to get the game
export const CTA = process.env.SHORTS_CTA || "Free on the App Store";

const EPOCH = Date.UTC(2026, 11, 1);           // day 0 of the rotation
export const FORMATS = ["howto", "mechanic", "solve", "daily"];

// [pack index in HUEMELD_FLOW.packs, id, on-screen hook, sub-line] - pack order: brown arrows ice portals bridges prisms tally mix
const MECHS = [
  [0, "brown", "Mix all three colors to make brown", "Primary + secondary = brown"],
  [1, "arrows", "Arrows only go one way", "Ride them straight, the way they point"],
  [2, "ice", "Lines can't turn on ice", "Frozen cells: straight through only"],
  [3, "portals", "Portals teleport your line", "In one spiral, out of its twin"],
  [4, "bridges", "Lines can cross on a bridge", "One goes over, the other under"],
  [5, "prisms", "Prisms split colors apart", "Feed it a blend, get two primaries"],
  [6, "tally", "Every number must be exact", "Count its color in the 3×3 around it"],
];

// on-screen text: US spelling, no emoji (the game's own ✦ is fine)
const HOOKS = {
  howto: ["How to play Huemeld", "Learn it in 20 seconds", "Colors mix when lines meet", "A calm little color puzzle"],
  solve: ["Can you solve this?", "Try it before the answer", "Looks easy... is it?",
          "Only puzzle brains get this", "Rate this puzzle from 1 to 10", "Pause and try it first"],
};
const RULES = "Mix colors · light every ✦ square · fill the board";

const TITLES = {
  howto: ["How to play this color puzzle", "Red + Blue = ? A color-mixing puzzle", "Learn this puzzle in 20 seconds",
          "Mix colors to solve it", "A relaxing color-mixing puzzle"],
  solve: ["Can you solve this color puzzle?", "This puzzle looks easy...", "A satisfying color-mixing solve",
          "Level {lv}: can you beat it?", "Mix the colors, fill the board", "Pause and try this one first",
          "Would you get this one?"],
  mechanic: ["This puzzle has a twist: {mech}", "A color puzzle with {mech}", "Can you solve it with {mech}?",
             "{mech}: a new rule for a color puzzle"],
  daily: ["Today's daily puzzle: can you finish it?", "Daily puzzle for {date}: your turn", "Finish today's puzzle"],
};
const ALWAYS_TAGS = ["#shorts", "#puzzle", "#Huemeld"];
const TAG_POOL = ["#puzzlegame", "#brainteaser", "#logicpuzzle", "#satisfying", "#colormixing", "#mobilegame",
                  "#indiegame", "#iphonegames", "#braingames", "#puzzles", "#oddlysatisfying", "#gaming"];
const KEYWORDS = ["Huemeld", "puzzle game", "color puzzle", "color mixing", "logic puzzle", "brain teaser",
                  "satisfying", "mobile game", "indie game", "pipe puzzle", "iPhone game", "daily puzzle"];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pick = (arr, k) => arr[((k % arr.length) + arr.length) % arr.length];

export function dayIndex(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 864e5);
}

/* data = window.HUEMELD_FLOW (campaign, packs...). Returns the plan for one video. */
export function planFor(dateStr, data, force = {}) {
  const day = dayIndex(dateStr);
  const format = force.format || pick(FORMATS, day);
  const round = Math.floor(day / FORMATS.length);          // how many times this format has come up
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = `${MONTHS[m - 1]} ${d}`;
  const plan = { date: dateStr, day, format, theme: round % 3 === 2 ? "light" : "dark", levels: [] };
  let mech = null, lv = null;

  if (format === "howto") {
    // the first chapter: 4×4 and 5×5, two lines that mix (levels 11+ add a gate, which gets explained too)
    const i = force.level != null ? force.level : 3 + ((round * 7) % 17);
    plan.levels = [{ kind: "campaign", i }];
    plan.hook = pick(HOOKS.howto, round);
    plan.sub = "Huemeld · a color-mixing puzzle";
    plan.teach = true;
  } else if (format === "solve") {
    // campaign levels 20-99: still approachable, a bit more to chew on (stride 33 is coprime with 80)
    let i = force.level != null ? force.level : 20 + ((round * 33) % 80);
    if (force.level == null && i >= 50 && i <= 52) i += 3;   // levels 51-53 are tiny teaching boards
    plan.levels = [{ kind: "campaign", i }];
    lv = i + 1;
    plan.hook = pick(HOOKS.solve, round);
    plan.sub = RULES;
    plan.countdown = true;
  } else if (format === "mechanic") {
    const M = MECHS[round % MECHS.length];
    const k = (Math.floor(round / MECHS.length) * 3) % 10;          // the pack's gentle openers
    plan.levels = [{ kind: "pack", p: M[0], k }];
    mech = data.packs[M[0]].name;
    plan.mech = M[1];
    plan.hook = M[2]; plan.sub = M[3];
    plan.teach = true;
  } else {
    plan.levels = [{ kind: "daily" }];
    plan.hook = `Today's daily puzzle · ${date}`;
    plan.sub = "Can you finish it?";
    plan.teaser = true;                                   // never spoil the answer: stop part-way
  }

  const fill = (s) => s.replace("{lv}", lv).replace("{mech}", mech).replace("{date}", date);
  plan.title = fill(pick(TITLES[format], round)) + " #shorts";
  // 3 fixed + 4 rotating hashtags (YouTube shows the first three above the title)
  const extra = [0, 1, 2, 3].map((j) => pick(TAG_POOL, day * 5 + j * 3));
  const tags = [...ALWAYS_TAGS, ...new Set(extra)];
  const lines = {
    howto: "How to play Huemeld: drag a line out of a circle. Lines mix where they meet (red + blue = purple). Light every ✦ square with its color and fill the board.",
    solve: "Drag lines out of the circles, mix colors to light every ✦ square, and fill the board.",
    mechanic: `A color-mixing puzzle with a twist: ${mech}.`,
    daily: `The Huemeld daily puzzle for ${date}. A new one every day. Can you finish it?`,
  };
  plan.description = [
    lines[format],
    "",
    `Huemeld is a color-mixing pipe puzzle. ${CTA}: search "Huemeld".`,
    SITE,
    "",
    tags.join(" "),
  ].join("\n");
  plan.tags = KEYWORDS;
  return plan;
}
