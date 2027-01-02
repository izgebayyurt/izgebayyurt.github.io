# Huemeld — iOS ship checklist

Everything you need to go from this repo to "Waiting for Review".
Work top to bottom; each step tells you exactly what to paste where.

**What's already in the repo**

| Thing | Where |
|---|---|
| Capacitor wrapper (AdMob + RevenueCat wired) | `huemeld-app/` |
| Native bridge with placeholders to fill | `huemeld-app/native.js` |
| 10 App Store screenshots, 6.5" slot (1284×2778, JPEG) | `huemeld-app/store-assets/screen-*.jpg` |
| IAP promo images (1024×1024) | `huemeld-app/store-assets/iap-*.png` |
| App icon, App Store size (1024×1024) | `huemeld-app/store-assets/appicon-1024.png` |
| Privacy policy (live once pushed) | https://izgebayyurt.github.io/huemeld/privacy.html |

---

## 1. Accounts (one-time)

- [ ] Enroll in the **Apple Developer Program** ($99/yr) at developer.apple.com with your Apple ID.
- [ ] Create a **Google AdMob** account at admob.google.com (uses your Google account; hook up payment info later — required before real payouts, not before launch).
- [ ] Create a free **RevenueCat** account at app.revenuecat.com.

## Ad scheme (current — read first)

Huemeld shows **NO forced ads.** There are no interstitials. Ads are **opt-in only**:
1. **Rewarded hint** — watch a video → reveal one ghost pipe.
2. **Rewarded keys** — a free player can watch a video for **8 keys** (`UNLOCK_BATCH` in `flow2.html`). A key opens any one locked puzzle — a pack level past the 5-level teaser, or a past day of the **daily calendar** — in any order. **Huemeld Pro** ($2.99) unlocks everything with no videos.

Consequences for store setup:
- The AdMob **Interstitial** unit is no longer used — you can skip creating it (the Rewarded unit is the only one that matters).
- **"Remove Ads" (`huemeld_no_ads`) is retired.** The app no longer sells it (there are no forced ads to remove). Existing owners are still honored (their entitlement unlocks everything). **Don't create a new `huemeld_no_ads` product** for launch — ship **Huemeld Pro only.** (Keep the old product in RevenueCat so past purchasers restore fine; just don't offer it for sale.)

## 2. AdMob (5 minutes)

- [ ] AdMob → Apps → **Add app** → iOS → "Huemeld" (say "not yet listed" — you can link the store listing after launch).
- [ ] Copy the **App ID** — looks like `ca-app-pub-1234567890123456~0987654321` (note the `~`). You'll paste it into Info.plist in step 6.
- [x] Inside the app → **Ad units → Add ad unit → Rewarded**, name it "hint-reveal". Its unit ID is already in `IOS_REWARDED_ID` (`native.js`) — it powers both the hint video and the "unlock 8 levels" video. (No Interstitial unit needed.)
- [ ] **Privacy & messaging → European regulations** (older accounts: "GDPR") → **Create message**: apps = Huemeld (iOS); languages = English + Turkish; privacy policy URL (if asked) = `https://izgebayyurt.github.io/huemeld/privacy.html`; keep the default consent options, ad partners ("Commonly used") and targeting (EEA, UK, Switzerland) → **Publish** (not just Save). The app shows this Google consent form to players there before any ad loads (`native.js` → `gatherConsent`), and Settings → **Privacy choices** reopens it. Without a published message the form can't appear and ads in Europe are limited.
  - **Skip the "IDFA explainer" message** if offered — the app already shows Apple's tracking prompt itself; the explainer would add a second screen.
  - Check it: VPN set to an EU country → delete + reinstall → play until an ad would load → Google's form appears first.
- [ ] **After the app is live: link it + app-ads.txt**, or AdMob keeps the app on "Requires review / limited" and serves (almost) no ads — players just see "No video available":
  1. AdMob → Apps → Huemeld (iOS) → **App settings → App store details → Add** → find Huemeld on the App Store → link. AdMob then reviews the app (usually a few days).
  2. `https://izgebayyurt.github.io/app-ads.txt` (repo root `app-ads.txt`) lists `google.com, pub-1320023287922220, DIRECT, f08c47fec0942fa0`. AdMob looks for it on the root of the **developer website**, which on the App Store is the **Marketing URL**:
     - App Store Connect → Huemeld → **+ (new iOS version)** → on that version's page, **Marketing URL** = `https://izgebayyurt.github.io/` (the field is only editable on a version being prepared, so set it with the next update).
     - Once that version is **live**, the App Store page shows a **"Developer Website"** link at the bottom. Then AdMob → **Apps → app-ads.txt → Check for updates** (can take ~24 h).
- [x] **Rate button: Apple ID filled in** (`IOS_APP_ID = "6790184709"` in `native.js`). Settings → **Rate Huemeld** opens the App Store write-review page.
- [ ] **Register your iPhone as a test device** (AdMob matches it by its advertising ID, IDFA, which iOS only reveals when tracking is allowed):
  1. iPhone → Settings → Privacy & Security → **Tracking** → turn on **Allow Apps to Request to Track**; in Huemeld tap **Allow** on the tracking prompt (or allow it on that Tracking screen).
  2. Read the IDFA with a free helper app, e.g. **"My Device ID by AppsFlyer"** (allow tracking in it too). It must not be all zeros.
  3. AdMob → **Settings** (gear) → **Test devices** → **Add test device**: any name, platform **iOS**, paste the IDFA, optional gesture "Shake" (opens Google's ad inspector) → Save.
  4. After a few minutes, videos on the phone carry a **"Test Ad"** label. **Only tap ads that show it** — the real unit IDs ship (`USE_TEST_ADS = false`) and tapping real ads on your own phone can get the AdMob account flagged for invalid traffic.
  - Turning tracking off for Huemeld, or resetting the advertising ID, un-registers the phone (re-add the new ID).
  - (The ID the Xcode console prints — "To get test ads on this device, set: …" — is a hashed ID for code, **not** the one the AdMob website wants.)

## 3. RevenueCat (10 minutes)

- [x] New project "Huemeld" → **Add app** → App Store → bundle ID `com.griezwahlm.huemeld`.
- [x] **public Apple API key** (`appl_…`) is already set in `RC_IOS_API_KEY` (`huemeld-app/native.js`).
- [x] Products → `huemeld_pro` (must match ASC exactly, step 5). The legacy `huemeld_no_ads` stays listed only so any past buyer restores fine.
- [x] Entitlements → **`no_ads`** grants `huemeld_no_ads`.
- [x] Entitlements → **`huemeld_pro`** grants `huemeld_pro` (and `huemeld_no_ads`).
  (These entitlement ids are what the bridge checks: `ENT_NOADS="no_ads"`, `ENT_FULL="huemeld_pro"`.)
- [ ] Paste the **App-Specific Shared Secret** from ASC into RevenueCat's App Store app settings so receipts validate (needs step 5 done first).

## 4. App Store Connect — app record

- [ ] developer.apple.com → Certificates, IDs & Profiles → **Identifiers → +** → App ID `com.griezwahlm.huemeld` (capabilities: none needed; In-App Purchase is on by default).
- [ ] appstoreconnect.apple.com → My Apps → **+ New App**:
  - Platform iOS · Name **Huemeld** · Primary language English · Bundle ID `com.griezwahlm.huemeld` · SKU `huemeld-001`.

## 5. App Store Connect — the IAP (Huemeld Pro only)

Monetization → In-App Purchases → **+** → **Non-Consumable**:

| Field | Huemeld Pro |
|---|---|
| Reference name | Huemeld Pro |
| Product ID | `huemeld_pro` |
| Price | $2.99 |
| Display name | Huemeld Pro |
| Description | All 7 packs, the 250-level Medley, every past daily and every chapter unlocked. Free hints, no videos. |

(Don't create `huemeld_no_ads` — Remove Ads is retired.)

- [ ] It needs a **review screenshot**: use `store-assets/screen-10-premium.jpg` (the Huemeld Pro card) — any real in-app image ≥640px is accepted.
- [ ] Optional but nice: upload `iap-everything-1024.png` as the **promotional image** (App Store Promotion section) so it can be featured on your product page.
- [ ] Monetization → App-Specific Shared Secret → generate → paste into RevenueCat (step 3 last box).
- [ ] The IAP must be attached to the version in step 10 ("In-App Purchases" section on the version page) the first time it ships.

## 6. Build the Xcode project

The Xcode project is **already generated and configured** in `huemeld-app/ios/`
(Info.plist has the ATT string, the real `GADApplicationIdentifier`,
`ITSAppUsesNonExemptEncryption = NO` and SKAdNetworkItems; the app icon and wordmark launch screens (light and dark) are in the asset
catalog; iPhone is locked to portrait). On your Mac:

```bash
cd huemeld-app
npm install
node sync.mjs            # builds www/ from ../huemeld with the native bridge injected
npx cap sync ios         # copies www/ into the app + runs pod install
npx cap open ios         # opens Xcode
```
(`npm run ios` does the last three in one go.)

> **Every build: re-run `node sync.mjs && npx cap sync ios`** — the game in the app is a
> *copy* of `huemeld/flow2.html` + `flow-data.js`; without a sync Xcode archives the
> old game. **After the first sync on your Mac, commit** the updated
> `package-lock.json`, `ios/App/Podfile.lock` and `android/` gradle files — the plugins
> `@capacitor/app` (pause/resume: stops the music when the app loses focus),
> `@capacitor/preferences` (save backup) and `@capacitor/haptics` were added after the
> last committed sync, so their pods only arrive with this step.

**The app is on Capacitor 8** (upgraded for Google Play's 2026 requirements). For the
first iOS build after that upgrade:
- `npm install`, then `npx cap sync ios` (this runs `pod install` and pulls AdMob 13 /
  UMP 3 / RevenueCat 5 pods). If CocoaPods complains about the lockfile, delete
  `ios/App/Podfile.lock` and run `npx cap sync ios` again.
- Minimum iOS is now **15.0** (was 13).
- iOS uses **UIScene** now: `SceneDelegate.swift` creates the window, and the App
  Tracking prompt moved there (`sceneDidBecomeActive`). Check on a fresh install that
  the tracking prompt still appears at launch.
- `Pods/`, `www/` and `ios/App/App/public/` are no longer committed — they're generated
  by sync / pod install.

In Xcode:

- [ ] Target → Signing & Capabilities → pick your team; bundle ID should read `com.griezwahlm.huemeld`.
- [ ] Same tab: **+ Capability → iCloud → check "Key-value storage"** (the entitlements file `App/App.entitlements` is already wired in — this just registers the service on your App ID). It powers the save mirror: delete + reinstall restores progress from iCloud.
- [x] `ios/App/App/Info.plist`: `GADApplicationIdentifier` is set to your real AdMob **App ID** (`…1320023287922220~7150083467`). `USE_TEST_ADS = false`, so every build requests **real** ads — test on a device registered in AdMob → Test devices (step 2).
- [ ] Target → General → **Build** number: bump it (1 → 2 → …) for every upload; ASC rejects a repeated build number. Bump **Version** (1.0 → 1.0.1) for each new App Store release.
- [ ] Same file: SKAdNetworkItems currently has Google's own entry (`cstr6suwn9.skadnetwork`) — paste the rest of [Google's current list](https://developers.google.com/admob/ios/quick-start#update_your_infoplist) (~50 entries) for better ad attribution. Optional but recommended.

Notes:
- The ATT prompt fires **at launch** from `AppDelegate.applicationDidBecomeActive` (iOS only shows it while the app is active). `native.js` re-checks before the first rewarded video as a backstop. In the EEA/UK the Google consent form (step 2) shows first. Nothing else to wire.
- If iOS 18+ Xcode warns about a missing `PrivacyInfo.xcprivacy`, the AdMob & RevenueCat pods ship their own; the app itself only uses localStorage (User Defaults-equivalent, exempt reason `CA92.1`) — add the manifest only if App Store Connect flags it at upload.

## 7. TestFlight pass (sandbox everything)

- [ ] Product → Archive → Distribute → App Store Connect → upload.
- [ ] ASC → TestFlight → add yourself as internal tester, install via TestFlight app.
- [ ] Verify, in order:
  - [ ] Game boots, plays, dark theme, no service-worker weirdness (the wrapper strips it).
  - [ ] Fresh install → the **ATT prompt** shows at launch. Solve levels → **no interstitial ever appears** (there are none).
  - [ ] **Consent**: with a VPN set to an EU country (or a sandbox Apple ID in the EU), a fresh install shows Google's consent form before the first ad; Settings → **Privacy choices** reopens it. Outside Europe that button says choices aren't needed.
  - [ ] Tap **Hint** (💡, in the action bar) → a **rewarded test video** plays and the game music pauses under it; finish it → a dotted ghost pipe appears and the music comes back. Close it early → no hint. Airplane mode → "No video available right now". Tapping Hint again reveals the next pipe. (Pro players get hints free, no video.)
  - [ ] **Music & focus**: pull down Control Center / Notification Center, open the app switcher, or go home → the music stops; come back → it fades back in. The Music volume slider changes the level.
  - [ ] **Haptics**: a light tick as you draw across cells, a firmer thump when two colors mix, a success buzz on win. (Wired via `@capacitor/haptics`; `npm install` + `npx cap sync ios` pulls the pod.)
  - [ ] **Color discovery**: the FIRST time you ever mix each secondary/brown, the color names itself with a pop ("Purple!" / "Mor!") and a bright chime. Only once per color (persisted).
  - [ ] Settings shows **★ Huemeld Pro · $2.99** (the store's localized price), **Restore Purchases** and **Privacy choices** (no "Remove Ads" — it's retired; all hidden on web, bridge-gated).
  - [ ] Past the 5-level teaser in a pack (or on a past day in **Daily Calendar**), tapping a locked puzzle → **"Watch for 8 keys"** (rewarded test video) → that puzzle opens and 7 keys are left; the next locked puzzle you tap opens for a key straight away. **Huemeld Pro** unlocks everything with no video.
  - [ ] Sandbox-buy Huemeld Pro (ASC → Users & Access → Sandbox Testers for a test Apple ID) → all packs, Medley, every past daily and locked chapters open instantly; the menu's **Go Pro** button disappears.
  - [ ] **Review prompt** (`@capacitor-community/in-app-review`, Apple's own rating sheet): it asks once total solves reach 15 (then 60, 150, every 200 more), ~2.5 s after a level is solved **without a hint**, at most once per 60 days and never within a minute of a video. Apple decides whether the sheet really shows: it **always** shows in a debug build run from Xcode, **never** in TestFlight, and at most 3 times a year in the store build. Quick check from Xcode: Safari → Develop → the app → console `localStorage.setItem("hm_flow2_solves","14")`, reload, solve a level without a hint → the sheet appears over the solved board.
  - [ ] Settings → **Rate Huemeld** (once `IOS_APP_ID` is set) → the App Store opens on Huemeld's "Write a Review" page.
  - [ ] Delete app, reinstall → progress is back (iCloud), but Pro is **not** (purchases don't ride along in the iCloud save) → Settings → **Restore Purchases** → "Purchases restored!" and Pro comes back.
  - [ ] Fresh install → **Play** opens the **practice boards** (draw, cover, mix, fix, both together), then level 1. Close the app halfway → they come back next time. **Skip** goes straight to the level. None of them counts as a solved level.
  - [ ] Level 11 (gates), level 51 (two lines from one circle), and the first level of each pack open with their own practice board once; the pack's page has "How … works" to replay it.
  - [ ] Drag from a circle that already has its line → the line is redrawn; **Undo** brings the old one back. Same after **Reset**.
  - [ ] Play a few levels, background the app (saves push to iCloud), delete it, reinstall from TestFlight → progress is back after first launch (same iCloud account).
  - [ ] Same, on a second device that has never had the app → progress shows up within a minute or two, and the first device still has all of it.
  - [ ] New look: the app icon isn't cut off, the launch screen shows the Huemeld wordmark (light and dark phone), and the clock and battery stay readable in both themes (Settings → **Dark theme**). A new install starts light; an update keeps the theme it had.
  - [ ] Free player: Hint → **Watch video** → **Not now** before it starts → no video plays, and the card closes.
- [x] Release flags are already set: `USE_TEST_ADS = false` in `native.js`, `UNLOCK_ALL = false` in `huemeld/flow2.html`. The TestFlight build **is** the build you submit (just keep testing on a registered test device).

## 8. Store listing (paste-ready)

**Name** (30 max): `Huemeld`
**Subtitle** (30 max): `Color mixing pipe puzzles` (the search words: color, mixing, pipe, puzzles)

**Promotional text** (170 max, editable without review):
> Huemeld is a color-mixing, grid filling puzzle: light up each square with the right colored line! Meld the colors together at the right time to cover the entire grid!

**Description** (the same text goes on Google Play as the full description):

```
Draw pipes of light. Where they meet, colors mix.

Huemeld is a relaxing color mixing pipe puzzle: every board has glowing circles and empty squares that need exactly the right color. Red and yellow mix into orange. Blue and yellow make green. All three primaries? That's brown — if you can route them together.

Fill the whole board. Leave nothing dark.

EASY TO LEARN
• Draw a line from each glowing circle
• Lines that meet in a junction mix into a new color
• Light every square and cover the board to win
• Double tap a line to backtrack it, or a circle to erase the whole line

HARD TO PUT DOWN
• 250 free levels across five chapters
• A new daily puzzle every day — keep your streak alive
• Undo, unlimited retries, no timers, no move limits
• Stuck? Reveal a pipe for a hint whenever you need one
• Color-blind labels, volume slider, light & dark themes

SEVEN PUZZLE PACKS (350 more levels)
• Brown — chain all three primaries into deep blends
• Arrows — ride them straight through, the way they point
• Ice — frozen tiles keep your line running straight
• Portals — pink spirals teleport your flow across the board
• Overpass — cross two lines over each other
• Prisms — feed a secondary in, two primaries burst out
• Numbers — counter tiles demand exactly N cells of their color

…and the MEDLEY: 250 levels that stack mechanics together — portals with brown chains, prisms over bridges, and worse.

FAIR PRICING
The 250-level campaign and the daily puzzle are free — no forced ads, ever. Watch a short video only if you want to: for a hint, or for keys that open pack levels and past daily puzzles. One purchase, Huemeld Pro, unlocks everything — every pack, the Medley, every daily puzzle since launch, instant chapter unlocks and free hints. No subscriptions, no energy, no coins.

Every one of the 850 levels is verified solvable. Usually in more ways than one — but never as many as you'd hope.

Music by lloom, from Uppbeat.
```

**Attribution (required by the Uppbeat free licence — keep this visible):** the
credit is shown in-app under **Settings**. Full credits (3 looping tracks by lloom):
- `Music from #Uppbeat: https://uppbeat.io/t/lloom/vashon — License code: KYJAA1R4DOJI4ZUD`
- `Music from #Uppbeat: https://uppbeat.io/t/lloom/childhood-afternoons — License code: MFOIFJIBG4G6UGID`
- `Music from #Uppbeat: https://uppbeat.io/t/lloom/simple-mornings — License code: N3EC9GR0Q6R6GGHG`

**Keywords** (100 max, no spaces after commas):
`colour,flow,connect,logic,zen,brain,relax,line,paint,blend,think,draw,dots,daily,offline,hue,meld`
(97 characters. No word from the name or subtitle: Apple already counts those.)

**Category**: Primary **Games › Puzzle**, secondary **Games › Board** (or Entertainment).
**Age rating** questionnaire: everything "No" → **4+**. (Set "Unrestricted Web Access: No".)
**Copyright**: `© 2026 Izge Bayyurt`
**Support URL**: `https://izgebayyurt.github.io/huemeld/support`
**Marketing URL**: `https://izgebayyurt.github.io/` (the site root; `/huemeld/` is the old game) — **required for AdMob**: it becomes the "Developer Website" where AdMob looks for `app-ads.txt` (at the domain root, `https://izgebayyurt.github.io/app-ads.txt`).
**Privacy Policy URL**: `https://izgebayyurt.github.io/huemeld/privacy.html`

**Screenshots** — upload from `store-assets/` in this order (**1284×2778**, the 6.5"/6.7" size ASC accepts; other accepted sizes for that slot are 1242×2688, and the landscape variants; Apple auto-scales for smaller iPhones; JPEG because ASC rejects PNGs with an alpha channel; up to 10 allowed):
1. `screen-01-hero.jpg` — Mix colors and drag the lines to their matching star!
2. `screen-02-levels.jpg` — 250+ levels with different board sizes
3. `screen-03-packs.jpg` — Try custom packs with 8+ unique mechanics: bridges, portals, prisms and more!
4. `screen-04-portals.jpg` — Warp through portals
5. `screen-05-bridges.jpg` — Cross over bridges
6. `screen-06-prisms.jpg` — Split mixed colors with prisms
7. `screen-07-numbers.jpg` — Crack the number clues
8. `screen-08-daily.jpg` — A new puzzle every day!
9. `screen-10-premium.jpg` — No ads. Every pack. One purchase. (the $2.99 Huemeld Pro value screen — regenerated from the current upsell)

All of these, the iPad and Android sets, the Play banner, the app icon and the launch screens are drawn by one script from the live game: `node huemeld/tools/brand.mjs store` (or `icons`, `splash`). Run it again after any change to the look.

**Don't upload `screen-09-noads.jpg`** — it sells "Remove Ads", which the app no longer offers (App Review rejects screenshots of features/purchases that aren't in the app, guideline 2.3).

## 9. App Privacy questionnaire (ASC → App Privacy)

Because AdMob serves ads (and may use the IDFA when the user allows tracking):

- [ ] "Do you collect data?" → **Yes**.
- [ ] **Identifiers → Device ID**: used for **Third-Party Advertising**; **linked to identity: No**; **used for tracking: Yes**.
- [ ] **Usage Data → Advertising Data** (ad interactions): Third-Party Advertising; not linked; tracking: Yes.
- [ ] **Diagnostics → Crash/Performance**: only if you later add a crash SDK — currently **not collected**.
- [ ] Purchases (RevenueCat receipts) count as **Purchase History**: App Functionality; **not linked** (anonymous ID); tracking: No.
- [ ] Everything else: not collected.

(If you'd rather answer "tracking: No", you must serve only non-personalized ads and skip ATT — the current build asks, so answer Yes.)
- [ ] Game progress is backed up to the player's own **iCloud** (key-value storage) — that's Apple's storage, not collected by you, so it doesn't need declaring.

## 10. Submit

- [ ] Version page → attach the release build from step 7's second upload.
- [ ] Attach the Huemeld Pro IAP to the version.
- [ ] **App Review notes**, paste:
  > Free puzzle game with one in-app purchase (Huemeld Pro). No forced ads — ads are opt-in only: an optional "watch a video" to reveal a hint, or to earn keys that unlock pack levels and past daily puzzles. The App Tracking Transparency prompt appears at launch. Purchase & restore: Settings (gear icon) → "Huemeld Pro" / "Restore Purchases". No account or login required.
- [ ] Release option: "Automatically release after approval" (or manual if you want to coordinate).
- [ ] Submit for review. First reviews typically take 1–3 days.

## Common rejection traps (already handled, don't undo them)

- **Restore button missing** → present in Settings (Apple requires it for non-consumables).
- **Privacy policy URL dead** → push this branch so `privacy.html` is live *before* submitting.
- **ATT prompt wording** → the Info.plist string explains benefit + reassurance; don't shorten it to "for ads".
- **Test ads in production** → `USE_TEST_ADS = false` already; you test via an AdMob test device instead.
- **Selling something the app doesn't have** → don't upload `screen-09-noads.jpg`; the description no longer mentions Remove Ads.
- **IAP not attached to version** → step 10.
- **Placeholder metadata** — double-check you replaced every `XXXX` in `native.js` and Info.plist.

## Android

The Android project already exists (`huemeld-app/android/`, targets API 35) and `native.js` already switches IDs by platform. See **PLAYSTORE.md** — you still need to paste three Android values (AdMob App ID, rewarded unit ID, RevenueCat `goog_` key). Until then Android builds run with ads and purchases switched off.
