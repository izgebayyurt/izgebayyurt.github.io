/* Huemeld native bootstrap — injected before the game script by sync.mjs.
   Provides window.HuemeldNative = { rewarded, buyFull, restore, privacyChoices, haptic }
   (rewarded videos are the only ad format; interstitials were retired)
   (+ the retired interstitial / buyRemoveAds, kept so old call sites stay harmless)
   on top of @capacitor-community/admob and @revenuecat/purchases-capacitor.

   ┌─────────────────────────────────────────────────────────────────────┐
   │ FILL THESE IN before shipping (see ../APPSTORE.md, steps 2–4):      │
   └─────────────────────────────────────────────────────────────────────┘ */
// ---- iOS ----
var RC_IOS_API_KEY = "appl_EORtDZXyCAbQuULpxKCowUMwcGG";       // RevenueCat public Apple API key (production)
var IOS_INTERSTITIAL_ID = "ca-app-pub-1320023287922220/7689139513"; // AdMob → iOS interstitial ad unit
var IOS_REWARDED_ID = "ca-app-pub-1320023287922220/1175702057";    // AdMob → iOS rewarded ad unit (hint videos)
// ---- Android ----
var RC_ANDROID_API_KEY = "goog_iohbHMsmLaFPZBAWgdDmJDbkOxe";      // RevenueCat public Google API key (production)
var ANDROID_INTERSTITIAL_ID = "ca-app-pub-1320023287922220/1217272840"; // AdMob → Android interstitial unit (UNUSED: interstitials retired)
var ANDROID_REWARDED_ID = "ca-app-pub-1320023287922220/5775464952";     // AdMob → Android rewarded ad unit (hints + pack unlocks)
// ---- Google's official test ad units (per platform) ----
var IOS_TEST_INTERSTITIAL = "ca-app-pub-3940256099942544/4411468910",  IOS_TEST_REWARDED = "ca-app-pub-3940256099942544/1712485313";
var AND_TEST_INTERSTITIAL = "ca-app-pub-3940256099942544/1033173712",  AND_TEST_REWARDED = "ca-app-pub-3940256099942544/5224354917";
var USE_TEST_ADS = false;                                       // RELEASE: real ad units
// products + entitlements are shared across stores (name the Google Play products the
// same as the App Store ones and attach both to these RevenueCat entitlements)
var PRODUCT_NOADS = "huemeld_no_ads";                          // non-consumable / one-time product ID
var PRODUCT_FULL = "huemeld_pro";                              // non-consumable / one-time product ID
var ENT_NOADS = "no_ads", ENT_FULL = "huemeld_pro";            // RevenueCat entitlement ids
// ---- store review page (Settings → "Rate Huemeld") ----
// iOS: the app's numeric Apple ID — App Store Connect → your app → App Information → Apple ID.
// Until it's filled in, the Rate button stays hidden on iOS (the automatic review sheet still works).
var IOS_APP_ID = "6790184709";
var ANDROID_PACKAGE = "com.griezwahlm.huemeld";

(function () {
  var cap = window.Capacitor;
  if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;   // web build: no bridge
  var isAndroid = cap.getPlatform && cap.getPlatform() === "android";
  var RC_API_KEY = isAndroid ? RC_ANDROID_API_KEY : RC_IOS_API_KEY;
  var P = cap.Plugins || {};
  var AdMob = P.AdMob, Purchases = P.Purchases, Haptics = P.Haptics, InAppReview = P.InAppReview;
  var lastAdEnd = 0;   // when the last rewarded video closed (no review sheet right after an ad)
  var rewardUnit = USE_TEST_ADS ? (isAndroid ? AND_TEST_REWARDED : IOS_TEST_REWARDED) : (isAndroid ? ANDROID_REWARDED_ID : IOS_REWARDED_ID);
  // Android IDs still placeholders? Then keep ads + purchases OFF on that platform
  // (fail cleanly as "unavailable") instead of firing broken requests at AdMob/RevenueCat.
  var PLACEHOLDER = /X{6}|N{6}/;
  if (PLACEHOLDER.test(rewardUnit)) AdMob = null;   // no ads at all until the rewarded unit is real
  if (PLACEHOLDER.test(RC_API_KEY)) Purchases = null;
  // No interstitials anywhere: Huemeld only shows rewarded videos the player chooses to watch.
  var attAsked = false, attInFlight = false;
  var rewardReady = false, rewardGot = false, rewardCb = null, rewardWired = false;
  var rewardLoading = null, rewardShowing = false;
  var rewardAsk = null;   // the request whose video is still loading: {cb, still}
  // hold the game's audio while a full-screen ad plays (focus/pageshow can't restart it)
  function audioOff() { if (window.__audioHold) window.__audioHold("ad", true); else if (window.__suspendAudio) window.__suspendAudio(); }
  function audioOn() { lastAdEnd = Date.now(); if (window.__audioHold) window.__audioHold("ad", false); else if (window.__resumeAudio) window.__resumeAudio(); }

  /* ---- rewarded video: the player watches one to reveal a hint pipe ----
     Reward is confirmed by the onRewardedVideoAdReward event (fired only if the
     video played to the end); onRewardedVideoAdDismissed then reports the result
     back — got=true only when the reward actually fired, so closing early = no hint. */
  // one load at a time; resolves true once a video is ready, false if the load failed
  function prepareReward() {
    if (!AdMob) return Promise.resolve(false);
    if (rewardReady) return Promise.resolve(true);
    if (rewardLoading) return rewardLoading;
    rewardLoading = AdMob.prepareRewardVideoAd({ adId: rewardUnit })
      .then(function () { rewardReady = true; return true; })
      .catch(function () { rewardReady = false; return false; })
      .then(function (ok) { rewardLoading = null; return ok; });
    return rewardLoading;
  }
  // the ad is over (finished, closed early, or failed): report + reload the next one
  function rewardDone(got) {
    var cb = rewardCb; rewardCb = null; rewardReady = false; rewardShowing = false;
    audioOn(); prepareReward();
    if (cb) cb(got, got ? undefined : "closed");
  }
  function wireReward() {
    if (rewardWired || !AdMob) return;
    rewardWired = true;
    AdMob.addListener("onRewardedVideoAdReward", function () { rewardGot = true; });
    AdMob.addListener("onRewardedVideoAdDismissed", function () { rewardDone(rewardGot); });
    AdMob.addListener("onRewardedVideoAdFailedToShow", function () {
      var cb = rewardCb; rewardCb = null; rewardReady = false; rewardShowing = false;
      audioOn(); prepareReward();
      if (cb) cb(false, "unavailable");
    });
  }

  /* ATT is presented natively at launch, from AppDelegate.applicationDidBecomeActive
     (iOS only shows the dialog while the app is active, which the webview can't
     guarantee at page-load). This is only a BACKSTOP: if the status is somehow still
     undetermined by the time the first interstitial is due, ask then. Harmless if the
     native prompt already ran — requestTrackingAuthorization no-ops once decided. */
  function ensureATT() {
    if (attAsked || attInFlight || !AdMob) return Promise.resolve();
    attInFlight = true;
    return AdMob.trackingAuthorizationStatus().then(function (res) {
      if (res && res.status && res.status !== "notDetermined") { attAsked = true; return; } // already decided
      return AdMob.requestTrackingAuthorization();
    }).catch(function () {}).then(function () { attInFlight = false; });
  }

  /* GDPR (EEA/UK/CH): Google's UMP consent form, shown before ads initialise when the
     region requires it. Needs a published GDPR message in AdMob → Privacy & messaging;
     elsewhere the status is NOT_REQUIRED and this is a quick no-op. Any error falls
     through, so ads still start. */
  function gatherConsent() {
    if (!AdMob || !AdMob.requestConsentInfo) return Promise.resolve();
    return AdMob.requestConsentInfo().then(function (info) {
      if (info && info.status === "REQUIRED" && info.isConsentFormAvailable) return AdMob.showConsentForm();
    }).catch(function () {});
  }

  function entsOf(info) {
    var act = info && info.customerInfo && info.customerInfo.entitlements && info.customerInfo.entitlements.active || {};
    return { noads: !!act[ENT_NOADS] || !!act[ENT_FULL], full: !!act[ENT_FULL] };
  }
  // e comes from RevenueCat's CustomerInfo (the source of truth): the game sets AND clears
  // its flags from it, so refunds revoke. Only ever called with a successful read.
  function pushEnts(e) { if (window.__applyEnt) window.__applyEnt(e, true); }

  function buy(productId, entKey, cb) {
    if (!Purchases) { cb(false); return; }
    // Always report the TRUE entitlement state read back from RevenueCat after the
    // attempt — the source of truth. This handles every case correctly:
    //   • fresh purchase      -> entitlement now active  -> unlock
    //   • already-owned IAP   -> StoreKit completes without a new transaction, or
    //                            purchaseStoreProduct rejects "already purchased";
    //                            getCustomerInfo still shows it owned -> unlock
    //   • user cancelled      -> no entitlement -> false
    // It also pushes entitlements so the UI updates even if the callback is missed.
    function reconcile() {
      Purchases.getCustomerInfo()
        .then(function (res) { var e = entsOf(res); pushEnts(e); cb(entKey === "full" ? e.full : e.noads); })
        .catch(function () { cb(false); });
    }
    // purchaseStoreProduct needs a REAL StoreProduct from the store (a synthesized
    // {identifier} is rejected). Fetch it first, then purchase that object.
    Purchases.getProducts({ productIdentifiers: [productId], type: "NON_SUBSCRIPTION" })   // Android defaults to subs
      .then(function (res) {
        var product = res && res.products && res.products[0];
        if (!product) { reconcile(); return; }               // fetch odd? still check existing entitlements
        return Purchases.purchaseStoreProduct({ product: product }).then(reconcile, reconcile);
      })
      .catch(reconcile);
  }

  window.HuemeldNative = {
    interstitial: function (cb) { if (cb) cb(); },   // retired: no interstitials (kept as a no-op)
    /* cb(got, reason): got=true only when the video played to the end.
       reason: "unavailable" (no video could load in time / failed to show),
               "closed" (closed early), "busy" (one is already playing or on its way),
               "cancelled" (the player changed their mind while it was loading).
       still() is asked right before the video starts: false = not wanted any more. */
    rewarded: function (cb, still) {
      if (!AdMob) { cb(false, "unavailable"); return; }
      if (rewardShowing) { cb(false, "busy"); return; }
      if (rewardAsk) {
        if (!rewardAsk.still || rewardAsk.still()) { cb(false, "busy"); return; }
        var old = rewardAsk; rewardAsk = null; old.cb(false, "cancelled");   // declined earlier: this one takes its place
      }
      var ask = rewardAsk = { cb: cb, still: still };
      function gone() {   // replaced, or declined while loading? (the loaded video waits for the next request)
        if (rewardAsk !== ask) return true;
        if (!still || still()) return false;
        rewardAsk = null; cb(false, "cancelled"); return true;
      }
      // not loaded yet (first tap after launch, slow network)? wait up to 8 s for it
      var timeout = new Promise(function (res) { setTimeout(function () { res(false); }, 8000); });
      Promise.race([prepareReward(), timeout]).then(function (ok) {
        if (gone()) return;
        if (!ok || !rewardReady) { rewardAsk = null; cb(false, "unavailable"); return; }
        ensureATT().then(function () {
          if (gone()) return;
          rewardAsk = null; rewardShowing = true;
          rewardGot = false; rewardCb = cb; rewardReady = false;
          audioOff();   // a full-screen ad doesn't hide the webview: silence the game music
          AdMob.showRewardVideoAd().catch(function () {
            var c = rewardCb; rewardCb = null; rewardShowing = false; audioOn(); prepareReward();
            if (c) c(false, "unavailable");
          });
        });
      });
    },
    // Settings → "Privacy choices": let EEA/UK players change their consent (Google requires it)
    privacyChoices: function (cb) {
      cb = cb || function () {};
      if (!AdMob || !AdMob.requestConsentInfo) { cb(false); return; }
      var reset = AdMob.resetConsentInfo ? AdMob.resetConsentInfo() : Promise.resolve();
      reset.then(function () { return AdMob.requestConsentInfo(); })
        .then(function (info) {
          if (info && info.isConsentFormAvailable) return AdMob.showConsentForm().then(function () { cb(true); });
          cb(false);
        })
        .catch(function () { cb(false); });
    },
    /* the clock, battery and navigation icons follow the GAME's theme, not the phone's
       (SystemBars ships inside Capacitor 8; "DARK" = light icons for a dark screen) */
    theme: function (t) {
      var bars = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.SystemBars;
      try { if (bars && bars.setStyle) Promise.resolve(bars.setStyle({ style: t === "dark" ? "DARK" : "LIGHT" })).catch(function () {}); } catch (e) {}
    },
    haptic: function (kind) {
      if (!Haptics) return;
      try {
        if (kind === "success") Haptics.notification({ type: "SUCCESS" });
        else if (kind === "error") Haptics.notification({ type: "ERROR" });
        else if (kind === "medium") Haptics.impact({ style: "MEDIUM" });
        else Haptics.impact({ style: "LIGHT" });
      } catch (e) {}
    },
    /* the store's own review sheet (StoreKit / Play In-App Review). The stores decide
       whether it really shows (Apple: at most 3 times a year) and never say, so this
       only ever asks. Skipped within a minute of a video. true = asked. */
    review: function () {
      if (!InAppReview || !InAppReview.requestReview) return false;
      if (Date.now() - lastAdEnd < 60000) return false;
      try { InAppReview.requestReview().catch(function () {}); } catch (e) { return false; }
      return true;
    },
    // the store page to write a review on (Settings → "Rate Huemeld"); null = not set up yet
    rateUrl: function () {
      if (isAndroid) return "https://play.google.com/store/apps/details?id=" + ANDROID_PACKAGE;
      if (PLACEHOLDER.test(IOS_APP_ID)) return null;
      return "https://apps.apple.com/app/id" + IOS_APP_ID + "?action=write-review";
    },
    buyRemoveAds: function (cb) { buy(PRODUCT_NOADS, "noads", cb); },
    buyFull: function (cb) { buy(PRODUCT_FULL, "full", cb); },
    restore: function (cb) {
      if (!Purchases) { cb(null); return; }
      Purchases.restorePurchases().then(function (res) { var e = entsOf(res); pushEnts(e); cb(e); })
        .catch(function () { cb(null); });
    },
  };

  /* ---- save mirror: localStorage -> durable native storage, restored on a fresh
     install (deleting/reinstalling wipes the webview's localStorage). Two durable
     stores are written, best-effort:
       • CloudKV  (iCloud NSUbiquitousKeyValueStore, iOS) - cross-device + reinstall
       • Preferences (@capacitor/preferences: UserDefaults / SharedPreferences) -
         survives app UPDATES on both platforms, and Android reinstall via Auto Backup
     EVERY hm_flow2_* key is captured (dynamic), so settings, language and the
     rewarded-unlock progress (hm_flow2_adunlock_*) all come back too. ---- */
  var CloudKV = P.CloudKV, Prefs = P.Preferences;
  var SAVE_PREFIX = "hm_flow2_", SAVE_KEY = "hmsave";
  // purchase flags are NOT mirrored: iCloud is per Apple ID, purchases are per store account,
  // and RevenueCat re-reports the real entitlements on every launch anyway
  var ENT_PREFIX = "hm_flow2_ent_";
  function saveable(k) { return k && k.indexOf(SAVE_PREFIX) === 0 && k.indexOf(ENT_PREFIX) !== 0 && k !== "hm_flow2_noads"; }
  var lastPushed = "";
  // snapshot NOW: native.js runs before the game script, which writes
  // hm_flow2_seen at boot and would otherwise mask a fresh install
  var freshInstall = !(localStorage.getItem("hm_flow2_done") || localStorage.getItem("hm_flow2_solves") || localStorage.getItem("hm_flow2_seen"));
  function collectSave() {
    var o = {};
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (saveable(k)) o[k] = localStorage.getItem(k); }
    return JSON.stringify(o);
  }
  function durableSet(value) {   // write to every available durable store
    if (CloudKV) CloudKV.set({ key: SAVE_KEY, value: value }).catch(function () {});
    if (Prefs) Prefs.set({ key: SAVE_KEY, value: value }).catch(function () {});
  }
  function durableGet() {        // read the freshest available (iCloud preferred), Promise<string|null>
    return new Promise(function (resolve) {
      function fromPrefs(seed) {
        if (!Prefs) { resolve(seed); return; }
        Prefs.get({ key: SAVE_KEY }).then(function (r) { resolve(seed || (r && r.value) || null); }).catch(function () { resolve(seed); });
      }
      if (CloudKV) CloudKV.get({ key: SAVE_KEY }).then(function (r) { fromPrefs((r && r.value) || null); }).catch(function () { fromPrefs(null); });
      else fromPrefs(null);
    });
  }
  /* A NEW PHONE: iCloud can take a while to hand over the old save, so the first read may
     find nothing. Until it turns up (or a week after the install) keep looking - a few times
     after each launch and before every write - and never write over a save that holds more
     progress than this phone has. */
  var WAIT_KEY = "hm_cloudwait", WAIT_MS = 7 * 864e5;
  if (freshInstall && CloudKV && !localStorage.getItem(WAIT_KEY)) localStorage.setItem(WAIT_KEY, "" + Date.now());
  function waitingForCloud() {
    var t = +(localStorage.getItem(WAIT_KEY) || 0);
    if (!CloudKV || !t) return false;
    if (Date.now() - t < WAIT_MS) return true;
    localStorage.removeItem(WAIT_KEY); return false;
  }
  function parsed(v) { try { var o = JSON.parse(v); return o && typeof o === "object" ? o : null; } catch (e) { return null; } }
  function progress(o) {   // puzzles solved in a save
    var n = Object.keys(parsed(o.hm_flow2_done) || {}).length + Object.keys(parsed(o.hm_flow2_daily) || {}).length;
    var pd = parsed(o.hm_flow2_packdone) || {};
    Object.keys(pd).forEach(function (k) { n += Object.keys(pd[k] || {}).length; });
    return n;
  }
  function addMissing(a, b) {   // what only b has goes into a
    Object.keys(b).forEach(function (k) {
      if (a[k] == null) a[k] = b[k];
      else if (typeof a[k] === "object" && typeof b[k] === "object") addMissing(a[k], b[k]);
    });
    return a;
  }
  /* put a save on this phone (levels solved here in the meantime are kept) and reload once.
     false = it isn't further along than this phone, so nothing changed */
  function applySave(v) {
    var o = parsed(v); if (!o || sessionStorage.getItem("hm_restored")) return false;
    var here = progress(parsed(collectSave())), n = 0;
    if (!(progress(o) > here || (freshInstall && !here))) return false;
    Object.keys(o).forEach(function (k) {
      if (!saveable(k) || o[k] == null) return;
      var a = parsed(o[k]), b = a && parsed(localStorage.getItem(k));
      localStorage.setItem(k, b ? JSON.stringify(addMissing(a, b)) : o[k]); n++;
    });
    if (!n) return false;
    if (o.hm_flow2_theme == null) localStorage.removeItem("hm_flow2_theme");     // a save from before the light default: the game keeps an old player's dark look
    if (o.hm_flow2_streak == null) localStorage.removeItem("hm_flow2_streak");   // a save from before streaks: the game rebuilds it from the days solved
    localStorage.removeItem(WAIT_KEY);
    sessionStorage.setItem("hm_restored", "1"); location.reload();
    return true;
  }
  function pushSave() {
    if (!CloudKV && !Prefs) return;
    var save = collectSave();
    if (save === lastPushed || save === "{}") return;   // nothing new / nothing at all
    if (!waitingForCloud()) { lastPushed = save; durableSet(save); return; }
    if (rewardShowing || !progress(parsed(save))) return;
    durableGet().then(function (v) { if (v && applySave(v)) return; lastPushed = save; durableSet(save); });
  }
  function restoreSave() {
    if (!CloudKV && !Prefs) return;
    // a FRESH install restores (no progress before this page loaded), and so does one still waiting for iCloud
    if (!(freshInstall || waitingForCloud()) || sessionStorage.getItem("hm_restored")) return;
    var gaps = [1500, 2500, 4000, 7000, 15000, 30000, 60000];
    (function look(i) {
      var again = function () { if (i < gaps.length && waitingForCloud()) setTimeout(function () { look(i + 1); }, gaps[i]); };
      if (rewardShowing) { again(); return; }   // never reload under a video
      durableGet().then(function (v) { if (!(v && applySave(v))) again(); });
    })(0);
  }
  // push whenever the app backgrounds, plus a slow heartbeat while playing
  document.addEventListener("visibilitychange", function () { if (document.hidden) pushSave(); });
  window.addEventListener("pagehide", pushSave);
  setInterval(pushSave, 45000);
  restoreSave();   // fire immediately — the sooner the reload, the less flash

  // app foreground/background: resume music on return, and PAUSE it on leaving so it
  // doesn't keep playing in the background (visibilitychange can be flaky in a webview).
  if (P.App && P.App.addListener) {
    try {
      // appStateChange fires on ANY loss of focus (app switcher, Control Center, calls),
      // not just full backgrounding: hold the audio until the app is active again
      function setInactive(on) {
        if (window.__audioHold) window.__audioHold("inactive", on);
        else if (on) { if (window.__suspendAudio) window.__suspendAudio(); }
        else if (window.__resumeAudio) window.__resumeAudio();
      }
      P.App.addListener("appStateChange", function (s) { if (s) setInactive(!s.isActive); });
      P.App.addListener("pause", function () { setInactive(true); });
      P.App.addListener("resume", function () { setInactive(false); });
    } catch (e) {}
  }

  // boot: ads engine + purchases SDK + entitlement sync (covers reinstalls)
  document.addEventListener("DOMContentLoaded", function () {
    // ATT is requested natively at launch (AppDelegate). Here we just spin up the
    // ads engine + rewarded video; by the time the first ad is due (post-honeymoon)
    // the tracking decision has long since resolved.
    if (AdMob) gatherConsent().then(function () { return AdMob.initialize({}); }).then(function () {
      wireReward(); prepareReward();
    }).catch(function () {});
    if (Purchases) {
      // any entitlement change (purchase, restore, renewal, cross-device sync) pushes
      // to the game immediately — so the UI unlocks even if a buy() callback is missed.
      try {
        Purchases.addCustomerInfoUpdateListener(function (info) {
          pushEnts(entsOf({ customerInfo: info && info.customerInfo ? info.customerInfo : info }));
        });
      } catch (e) {}
      Purchases.configure({ apiKey: RC_API_KEY })
        .then(function () { return Purchases.getCustomerInfo(); })
        .then(function (res) { pushEnts(entsOf(res)); })
        .then(pushSave)
        .then(function () {   // show the store's LOCALIZED price on the buy buttons (e.g. "₺49,99")
          return Purchases.getProducts({ productIdentifiers: [PRODUCT_FULL], type: "NON_SUBSCRIPTION" }).then(function (res) {
            var pr = res && res.products && res.products[0];
            if (pr && pr.priceString && window.__applyPrices) window.__applyPrices({ full: pr.priceString });
          });
        })
        .catch(function () {});
    }
  });
})();
