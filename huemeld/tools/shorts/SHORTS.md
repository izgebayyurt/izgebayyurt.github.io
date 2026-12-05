# Huemeld YouTube Shorts: hands-free

Once a day a GitHub Action (`.github/workflows/huemeld-shorts.yml`) records a Short from the
real game and uploads it to YouTube with a title, description and hashtags. Nothing runs
on your computer, and nothing needs Claude once it's set up.

**What it posts.** The format rotates daily, so the channel doesn't look mass-produced.
Every format plays **slowly** on easy-to-medium boards, with captions that explain each move
as it happens, so someone who has never seen the game can follow along:
- **Captions** are read from the game's live state, for example "Drag a line out of a circle",
  "Bring Yellow into the Blue line", "Yellow + Blue = Green" and "Green square lit".
  Color names are written in their own color.
- **On-screen text** uses US spelling and no emoji.
- **Line order:** each mix is finished before the next line starts (a line, then the line that mixes
  into it). A circle that forks is called out.

| Format | What happens |
|---|---|
| **howto** | "How to play": an easy 5×5 board, every rule explained (gates too, when the board has one). |
| **mechanic** | One pack twist (ice, portals, prisms, bridges, arrows, numbers, brown) on an early pack level, with the game's own tile as the hook's icon. **Arrows and ice** first show the wrong move: the line turns on the tile, "No, that doesn't work: Yellow must exit the way the arrow points", it backs up, then the right solve. |
| **solve** | "Can you solve this?" A medium campaign level, a 3-2-1 pause to try it, then the narrated solve. |
| **daily** | Today's Daily Puzzle: shows a real mix (through a gate when there is one), then stops before the end, either part-way or with one square left dark ("Almost..."). It always ends on "finish it in the app". |

- Every video is 1080×1920, 30 fps, about 15–35 s long.
- It has the game's own sound effects and no music, so there are no copyright claims.
- It ends on a "Huemeld · Free on the App Store" card.
- Titles, hooks and hashtags come from rotating lists in `plan.mjs`, and levels don't repeat for months.
- The same date always makes the same video.

**Safety net.** Each upload goes in as a *scheduled* video that turns public **3 hours later**.
You get a YouTube notification. If a video looks off, delete it in YouTube Studio → Content
before it goes live. Change the delay with the `YT_DELAY_HOURS` repo variable (`0` = post at once).

## One-time setup (about 20 minutes)

### 1. Google Cloud project
1. Go to <https://console.cloud.google.com/> → **New project** (e.g. "Huemeld Shorts").
2. **APIs & Services → Library** → enable **YouTube Data API v3**.

### 2. OAuth consent screen
1. **APIs & Services → OAuth consent screen** (also called "Google Auth Platform").
2. User type **External**, app name "Huemeld Shorts", and your email as the support and contact email.
3. **Data access / Scopes** → add `.../auth/youtube.upload`.
4. **Audience** → add your own Google account as a test user, then press **Publish app** to set it to
   **In production**.
   - ⚠️ Don't skip this. In "Testing", Google kills the token after **7 days** and the uploads stop.
   - You don't need Google's verification for a single-user app. You'll just see an "unverified app"
     warning when you sign in, in the next step.

### 3. OAuth client
**APIs & Services → Credentials → Create credentials → OAuth client ID**:
- Application type **Desktop app**.
- Copy the **Client ID** and **Client secret**.

### 4. Get the refresh token (on your computer, once)
1. Save `huemeld/tools/shorts/get-youtube-token.mjs` from this repo. You need Node 18 or newer.
2. Run:
   ```sh
   YT_CLIENT_ID="…" YT_CLIENT_SECRET="…" node get-youtube-token.mjs
   ```
3. The browser opens. Sign in with the Google account that **owns the YouTube channel**.
   - On the "Google hasn't verified this app" screen: **Advanced → Go to Huemeld Shorts**. It's your own app.
   - Allow "Manage your YouTube videos".
4. The terminal prints a refresh token. Treat it like a password: don't paste it in chats and don't commit it.

### 5. GitHub secrets
In GitHub: this repo → **Settings → Secrets and variables → Actions**.

**New repository secret** for each of these:

| Secret | Value |
|---|---|
| `YT_CLIENT_ID` | the Client ID from step 3 |
| `YT_CLIENT_SECRET` | the Client secret from step 3 |
| `YT_REFRESH_TOKEN` | the token from step 4 |

Then, on the **Variables** tab of the same page:

| Variable | Default | What it does |
|---|---|---|
| `SHORTS_ENABLED` | *(unset)* | **Set it to `true` to switch the daily schedule on.** Until then only manual runs happen. |
| `YT_DELAY_HOURS` | `3` | The review window before a video goes public (`0` = post at once). |
| `YT_PRIVACY` | `public` | Set `unlisted` or `private` for a trial period. |
| `SHORTS_CTA` | `Free on the App Store` | The end-card and description line. Change it to e.g. "Free on iPhone & Android" once Play is live. |

### 6. YouTube's audit: needed for public uploads
YouTube keeps every API upload **private** until the Cloud project passes a free compliance audit.

- **Apply** with the "YouTube API Services – Audit and Quota Extension" form:
  <https://support.google.com/youtube/contact/yt_api_form>.
  - Describe it as: *"Internal tool that uploads my own game's gameplay Shorts to my own channel, once a day."*
- **Until it's approved**, the daily uploads land as private videos. Flip the good ones to public in
  YouTube Studio by hand (one click each).
- **Quota:** one upload a day is well inside the default API quota.

### 7. Try it
1. Go to **Actions → Huemeld Shorts → Run workflow**. Leave "Upload" **off** and pick a format, or leave it blank.
2. When it finishes, open the run → **Artifacts** → download `short-N` and watch `short.mp4`. `meta.json` holds its
   title, description and tags.
3. Run it again with **Upload on**, and check YouTube Studio.

After that, set `SHORTS_ENABLED` to `true` (step 5) and the daily schedule (13:41 UTC) takes over. To change the time, edit the `cron` line in the workflow file.

## Day to day
- **Pause it:** set the `SHORTS_ENABLED` variable to `false`, or Actions → Huemeld Shorts → ⋯ → **Disable workflow**.
- **A run failed:** GitHub emails you, and the run log says why.
  - `invalid_grant` means the refresh token died (consent screen still in Testing, or access was revoked).
    Redo step 4 and update the secret.
- **60-day rule:** GitHub pauses scheduled workflows in a public repo after 60 days with no commits.
  It emails you first; one click re-enables it.
- **Render locally:** you need `ffmpeg` and `npm i playwright && npx playwright install chromium`. Then:
  ```sh
  node huemeld/tools/shorts/render-short.mjs --format solve --date 2026-12-24 --out /tmp/short
  ```
  Add `--level N` to pick a campaign level for the howto or solve format.

## How it works (for future changes)
- **`plan.mjs`**: the date picks the format, the level(s) and the text; edit the lists here to change titles and hashtags.
- **`story.mjs`**: turns a stored solution into a watchable story:
  - `orderStrokes`: mix-by-mix order.
  - `describe`: which line mixes into which, and forks.
  - `findMistake`: the arrow/ice wrong turn.
  - `teaserCut`: where the daily teaser stops.
  - `twistCell`: the tile used as the mechanic's icon.
- **`render-short.mjs`**: plays the real game (`huemeld/flow2.html`) in headless Chromium on a paused fake clock.
  - **Pace:** set by the per-format `speed` (cells per second) and the caption hold times in `playNarrated`.
  - **Video:** each frame steps the clock 1/30 s, pins CSS animations to it and takes a screenshot, then ffmpeg encodes H.264.
  - **Sound:** the game's synth notes are logged through `__flow.sound.tap` and replayed offline through the same
    synth (`__flow.sound.voiceInto`). The audio is loudness-normalised to −16 LUFS.
- **`upload-youtube.mjs`**: refreshes the access token and does a resumable upload, scheduled `YT_DELAY_HOURS` ahead.
  `--dry-run` prints the metadata without uploading.
- **`get-youtube-token.mjs`**: the one-time sign-in (loopback + PKCE), which prints the refresh token.
