#!/usr/bin/env node
/* Upload a rendered Short (DIR/short.mp4 + DIR/meta.json) to YouTube.

   Credentials come from the environment (GitHub Actions secrets), never from files:
     YT_CLIENT_ID, YT_CLIENT_SECRET   the Google Cloud OAuth client (Desktop app)
     YT_REFRESH_TOKEN                 from get-youtube-token.mjs (run once, on your computer)
   Options (flags or env):
     --privacy public|unlisted|private   (YT_PRIVACY, default public)
     --delay-hours N   (YT_DELAY_HOURS, default 0) upload as a SCHEDULED video that goes public
                       N hours later - a window to delete it in YouTube Studio if it's off.
     --dry-run         print what would be uploaded, upload nothing
   Note: until Google audits the Cloud project, YouTube keeps API uploads private
   whatever is asked (see SHORTS.md). */
import fs from "fs";
import path from "path";

const a = process.argv.slice(2), opt = {};
for (let i = 0; i < a.length; i++) { if (a[i] === "--dry-run") opt.dry = true; else if (a[i].startsWith("--")) opt[a[i].slice(2)] = a[++i]; else opt.dir = a[i]; }
const dir = path.resolve(opt.dir || "shorts-out");
const privacy = opt.privacy || process.env.YT_PRIVACY || "public";
const delayH = +(opt["delay-hours"] ?? process.env.YT_DELAY_HOURS ?? 0);
const meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8"));
const video = path.join(dir, "short.mp4");
const size = fs.statSync(video).size;

// YouTube limits: title ≤ 100 chars, no < or >; tags ≤ 500 chars in total
const clean = (s) => s.replace(/[<>]/g, "");
const title = clean(meta.title).slice(0, 100);
const tags = []; let tagLen = 0;
for (const t of meta.tags || []) { const l = t.length + (t.includes(" ") ? 2 : 0) + 1; if (tagLen + l > 480) break; tags.push(t); tagLen += l; }
const status = { privacyStatus: privacy, selfDeclaredMadeForKids: false, containsSyntheticMedia: false };
if (delayH > 0) { status.privacyStatus = "private"; status.publishAt = new Date(Date.now() + delayH * 3600e3).toISOString(); }
const body = { snippet: { title, description: clean(meta.description).slice(0, 4900), tags, categoryId: "20", defaultLanguage: "en" }, status };

function summary(md) { if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n"); }

async function token() {
  const need = ["YT_CLIENT_ID", "YT_CLIENT_SECRET", "YT_REFRESH_TOKEN"].filter((k) => !process.env[k]);
  if (need.length) throw new Error("missing secrets: " + need.join(", ") + " (see huemeld/tools/shorts/SHORTS.md)");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.YT_CLIENT_ID, client_secret: process.env.YT_CLIENT_SECRET,
      refresh_token: process.env.YT_REFRESH_TOKEN, grant_type: "refresh_token" }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`token refresh failed (${r.status}): ${j.error} ${j.error_description || ""}` +
    (j.error === "invalid_grant" ? "\n→ the refresh token expired or was revoked. If the OAuth consent screen is still in \"Testing\", tokens die after 7 days: publish it to \"In production\" and run get-youtube-token.mjs again." : ""));
  return j.access_token;
}

async function main() {
  console.log(`[upload] ${path.basename(dir)}: "${title}" · ${(size / 1e6).toFixed(1)} MB · ${status.privacyStatus}${status.publishAt ? " → public at " + status.publishAt : ""}`);
  if (opt.dry) { console.log(JSON.stringify(body, null, 2)); return; }
  const at = await token();
  // resumable upload: 1) start a session with the metadata, 2) PUT the bytes to it
  const start = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: { authorization: "Bearer " + at, "content-type": "application/json; charset=UTF-8",
      "x-upload-content-type": "video/mp4", "x-upload-content-length": "" + size },
    body: JSON.stringify(body),
  });
  if (!start.ok) throw new Error(`upload start failed (${start.status}): ${await start.text()}`);
  const loc = start.headers.get("location");
  let res, tries = 0;
  for (;;) {
    res = await fetch(loc, { method: "PUT", headers: { "content-type": "video/mp4", "content-length": "" + size }, body: fs.readFileSync(video) });
    if (res.ok || ![500, 502, 503, 504].includes(res.status) || ++tries > 3) break;
    await new Promise((r) => setTimeout(r, 4000 * tries));                 // transient: try again
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`upload failed (${res.status}): ${JSON.stringify(j)}`);
  const url = `https://youtube.com/shorts/${j.id}`;
  const st = j.status || {};
  console.log(`[upload] done: ${url} · privacy ${st.privacyStatus}${st.publishAt ? " · goes public " + st.publishAt : ""}`);
  if (privacy === "public" && st.privacyStatus === "private" && !st.publishAt)
    console.log("[upload] note: YouTube kept it private - an unaudited Cloud project can only upload private videos (SHORTS.md, step 5).");
  summary(`### ▶️ [${title}](${url})\n- privacy: **${st.privacyStatus}**${st.publishAt ? ` (scheduled public: ${st.publishAt})` : ""}\n- format: ${meta.format}, ${meta.seconds}s`);
}
main().catch((e) => { console.error("[upload] " + e.message); process.exit(1); });
