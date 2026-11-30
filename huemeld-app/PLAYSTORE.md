# Huemeld — Google Play ship checklist

The same Capacitor wrapper that ships to the App Store runs on Android. The web
game, ads (AdMob), purchases (RevenueCat), haptics and music are all shared —
you only add **Google-side accounts + a few Android-specific IDs**. Work top to
bottom.

**Android ads differ from iOS.** Besides the opt-in rewarded videos (hint / **8 keys**,
each opening one locked pack level or past daily), free Android players get an occasional **between-levels interstitial**.
iOS has none. The rules (in `flow2.html` → `interstitialDue()`):
- only when tapping **Next** on the win card — never mid-puzzle, never in a tutorial;
- none until **10 solves** in total;
- from the **2nd solve of each app session** on, at most one per gap that follows the
  player's pace: **3 min** for fast solvers (median ≤ 30 s), up to **5 min** for slow
  ones (median ≥ 120 s) — slow players are never rushed;
- any ad, rewarded videos included, restarts the clock; Pro / old Remove-Ads owners never see them;
- when one is due (and loaded), the win card also offers **"Watch a video instead"**: a
  rewarded video in place of that interstitial, then **30 min with no interstitials**.
  It's only ever offered instead of an ad, never on top of one; closing the video early
  just skips that interstitial;
- if no ad is loaded the game just continues.

**The app runs on Capacitor 8** (Android: compileSdk/targetSdk **36**, minSdk **24**,
AGP 8.13, Gradle 8.14, Java 21; Play Billing 9 via RevenueCat 14). Android 16 draws
edge-to-edge; Capacitor passes the system-bar sizes to the page as `--safe-area-inset-*`
and `flow2.html` pads with them.

**What's already in the repo**

| Thing | Where |
|---|---|
| Android project (generated, AdMob + RevenueCat + Haptics wired) | `huemeld-app/android/` |
| Platform-aware native bridge (picks iOS vs Android keys/IDs) | `huemeld-app/native.js` |
| Portrait lock, AD_ID permission, AdMob app-id meta-data | `android/app/src/main/AndroidManifest.xml` |
| Package name `com.griezwahlm.huemeld`, app name "Huemeld" | `android/app/build.gradle`, `res/values/strings.xml` |

---

## 1. Accounts (one-time)
- [ ] **Google Play Console** developer account — one-time **$25** at play.google.com/console.
- [ ] Reuse your existing **AdMob** and **RevenueCat** accounts.

## 2. AdMob — Android app + units
- [ ] AdMob → Apps → **Add app → Android** → "Huemeld".
- [ ] Copy the **App ID** (`ca-app-pub-…~…`, with the `~`) → paste into `android/app/src/main/AndroidManifest.xml` (the `com.google.android.gms.ads.APPLICATION_ID` meta-data; currently Google's sample id).
- [ ] Add a **Rewarded** ad unit, name it "hint-reveal". Copy its unit ID (`ca-app-pub-…/…`) → `ANDROID_REWARDED_ID` in `native.js`.
- [x] **Interstitial** unit "between-levels" `…/1217272840` → `ANDROID_INTERSTITIAL_ID` in `native.js`.
- [ ] **Privacy & messaging → GDPR**: add the Android app to the same GDPR message as iOS and publish (the consent form is already wired in `native.js`).

## 3. RevenueCat — Google Play app
- [ ] RevenueCat → your Huemeld project → **Add app → Google Play** → package `com.griezwahlm.huemeld`.
- [ ] Copy the **public Google API key** (`goog_…`) → paste into `RC_ANDROID_API_KEY` in `native.js`.
- [ ] Google Play service credentials (so RC can validate purchases): Play Console → **Setup → API access** → create/link a **service account**, grant it **Financial data / Manage orders** and **View app info**, then upload its JSON key in RevenueCat's Google Play app settings. (RevenueCat's "Google Play" setup guide walks through it.)
- [ ] **Products are shared across stores** — the same RevenueCat entitlements (`no_ads`, `huemeld_pro`) power both. After you create the Play products (step 5), **attach them to those same entitlements** (exactly like you did for the App Store products — this is what makes the app unlock).

## 4. Play Console — create the app
- [ ] Play Console → **Create app** → name **Huemeld**, Game, Free, package `com.griezwahlm.huemeld`.

## 5. Play Console — the in-app product
Monetize → **In-app products** → create **one** one-time (managed) product with the ID matching iOS + RevenueCat exactly:

| Product ID | Name | Price |
|---|---|---|
| `huemeld_pro` | Huemeld Pro | **$2.99** |

- [ ] Activate it. Then attach it to the RevenueCat `huemeld_pro` entitlement (step 3).
- [ ] **Do NOT create `huemeld_no_ads`.** It's retired — Pro is the one purchase, and it removes the Android interstitials too. Ship Pro only. (iOS keeps the old product live only so past buyers can restore.)
- [ ] Set the **Turkey** price sensibly — the auto price from $2.99 USD may be high for local purchasing power; lower it if so.

## 6. Build the app bundle (Android Studio)
On a machine with **Android Studio + JDK 17**:

```bash
cd huemeld-app
npm install
npm run android          # sync-www + cap sync android + open Android Studio
```

In Android Studio:
- [ ] Let Gradle sync (Settings → Build Tools → Gradle → Gradle JDK: **jbr-21 / Embedded JDK**; Java 25 is too new). **Bump `versionCode`** in `android/app/build.gradle` for EVERY upload (Play rejects a reused one — it's **3** now) and `versionName` for each public release.
- [x] `minSdkVersion` is **24** (Android 7.0): Play's automatic protection needs 24+; it drops well under 1% of devices.
- [ ] **Build → Generate Signed Bundle / APK → Android App Bundle (.aab)**. Create an upload keystore (keep it safe) and enroll in **Play App Signing**.
- [x] SDK: `compileSdk`/`targetSdk` are **36** (Play's requirement for new uploads), via Capacitor 8 (AGP 8.13 / Gradle 8.14 / Java 21). Edge-to-edge is handled by Capacitor's safe-area CSS variables.

## 7. Internal testing pass
- [ ] Play Console → **Testing → Internal testing** → upload the `.aab`, add your email as a tester, install via the opt-in link.
- [ ] License testers (for IAP sandbox): Play Console → **Setup → License testing** → add your Google account. Purchases then run in test mode (no real charge).
- [ ] Verify, in order:
  - [ ] Game boots, plays, dark theme, music + haptics work.
  - [ ] Add your phone under AdMob → Settings → **Test devices** first (platform Android, its **advertising ID** from phone Settings → Google → Ads / Privacy → Ads), so the real ad units serve test ads to you — look for the "Test Ad" label before tapping. (The ID Logcat prints is a hashed one for code, not for the website.)
  - [ ] **Interstitials** (free player, not Pro): the first 10 solves are ad-free; after that, on the **2nd solve of a session**, tapping **Next** shows a full-screen ad, the music pauses under it, and the next level opens when you close it. Then no ad again for ~3–5 min (depending on how fast you solve), and never mid-puzzle. Buy Pro → they stop.
  - [ ] **Hint** → rewarded test video → ghost pipe (and no interstitial for the next few minutes).
  - [ ] Android 15/16 device or emulator: the top bar and bottom buttons sit clear of the status bar and gesture bar (edge-to-edge).
  - [ ] Settings shows **Huemeld Pro** (localized price), **Restore Purchases** and **Privacy choices**; buy Pro (license tester) → everything unlocks; after a reinstall, **Restore** brings it back.
  - [ ] Past the 5-level teaser in a pack, or a past day in **Daily Calendar** → **Watch for 8 keys** → that puzzle opens, 7 keys left; the next locked one opens for a key.
  - [ ] When an interstitial is due, the win card shows **Watch a video instead** → after the video, no interstitials for 30 min.

## 8. Store listing
- [ ] **Title**: `Huemeld` · **Short description** (80): `Mix colors, fill the board.`
- [ ] **Full description**: reuse the App Store copy in `APPSTORE.md` §8 (Google allows ~4000 chars), but replace its FAIR PRICING paragraph — Android has occasional ads between levels:
  ```
  FAIR PRICING
  The 250-level campaign and the daily puzzle are free. You'll see a short
  ad between levels now and then - never in the middle of a puzzle, and less
  often the more time you take. Watch a video if you want a hint or more pack
  levels or past daily puzzles. One purchase, Huemeld Pro, removes the ads and
  unlocks everything - every pack, the Medley, every daily since launch, instant
  chapter unlocks and free hints. No subscriptions, no energy, no coins.
  ```
- [ ] **Contains ads**: Play Console → App content → **Ads** → "Yes, my app contains ads" (required; shows the "Contains ads" label).
- [ ] **App icon**: 512×512 PNG. **Feature graphic**: 1024×500 PNG (required).
- [ ] **Phone screenshots**: 2–8, **1080×1920** (or any 9:16). ⚠️ The iOS shots (1284×2778) are **too tall** for Play (Play caps the long:short ratio at 2:1) — regenerate at 1080×1920. Ask and I'll produce them.
- [ ] **Category**: Games › Puzzle. **Content rating**: fill the questionnaire → Everyone. **Privacy Policy**: `https://izgebayyurt.github.io/huemeld/privacy.html`.

## 9. Data safety (Google's App-Privacy equivalent)
Because AdMob uses the advertising ID:
- [ ] "Does your app collect or share user data?" → **Yes**.
- [ ] **Device or other IDs** — collected, shared with third parties, purpose **Advertising or marketing**; used for tracking.
- [ ] **App activity → App interactions / Advertising data** — Advertising; not linked to identity.
- [ ] **Purchase history** (RevenueCat) — App functionality; not linked.
- [ ] Everything else: not collected.

## 10. Release
- [x] Release flags already set: `USE_TEST_ADS = false`, `UNLOCK_ALL = false`.
- [x] **The four Android values are in** (AdMob app `…~2967844921`, rewarded `…/5775464952`, interstitial `…/1217272840`, RevenueCat `goog_…`) — `native.js` + `AndroidManifest.xml`. (If one is ever reset to a placeholder, `native.js` switches that piece off instead of sending broken requests.)
- [ ] **After the Play listing is live:** AdMob → Apps → Huemeld (Android) → **App settings → App store details → Add** → link the Play listing, so AdMob reviews it (until then ads are limited). Set the Play listing's **Website** to `https://izgebayyurt.github.io/huemeld/` — the same `app-ads.txt` at the site root covers Android too.
- [ ] RevenueCat shows **"package name not found"** until the first `.aab` is uploaded to a Play track — upload to Internal testing, then **retry validation**. New service accounts can take up to 36 h to be recognised.
- [ ] Optional: **Real-time developer notifications** (RevenueCat → Google Play app). Enable the **Cloud Pub/Sub API** in the Google Cloud project, let RevenueCat create the topic, paste it in Play Console → Monetize → Monetization setup. Not required for a one-time purchase — refunds are just picked up a little later without it.
- [ ] Re-run `npm run android`, rebuild the `.aab`, bump versionCode.
- [ ] Upload to the **Production** track, roll out. First reviews are usually hours–days.

## Notes / known gaps
- **Cross-reinstall save**: the save mirror now writes to **@capacitor/preferences** (native SharedPreferences) on Android, in addition to iCloud on iOS. Every `hm_flow2_*` key except the purchase flags is captured (progress, settings, language, rewarded-unlocks) — purchases come back via **Restore Purchases**. Because `allowBackup="true"` and Preferences use SharedPreferences, **Android Auto Backup includes them**, so a delete+reinstall restores — *provided the device has Google backup on* (Settings → Google → Backup) and a backup has run. It also survives app updates. (Play Games Saved Games is a heavier alternative if you ever want cloud saves that don't depend on Auto Backup.)
- **ATT** is iOS-only; on Android there's no tracking prompt. The Google **UMP consent form** (GDPR, EEA/UK/CH) is wired for both platforms — it just needs the published AdMob GDPR message.
- **Icons/splash**: the launcher mipmaps already carry the Huemeld icon; double-check the adaptive icon on a device.
