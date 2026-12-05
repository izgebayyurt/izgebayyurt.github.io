#!/usr/bin/env node
/* One-time: get a YouTube refresh token for the Shorts workflow. Run it on YOUR computer
   (it opens Google's sign-in in your browser), not on a server:

     YT_CLIENT_ID=... YT_CLIENT_SECRET=... node get-youtube-token.mjs

   Sign in with the Google account that owns the YouTube channel and allow "Manage your
   YouTube videos" (upload only). It prints a refresh token: paste it into the repo's
   GitHub secret YT_REFRESH_TOKEN. Don't share it or commit it. Needs Node 18+. */
import http from "http";
import crypto from "crypto";
import { exec } from "child_process";

const id = process.env.YT_CLIENT_ID, secret = process.env.YT_CLIENT_SECRET;
if (!id || !secret) { console.error("Set YT_CLIENT_ID and YT_CLIENT_SECRET first (Google Cloud → Credentials → your Desktop OAuth client)."); process.exit(1); }
const verifier = crypto.randomBytes(32).toString("base64url");
const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
const state = crypto.randomBytes(12).toString("hex");

const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://127.0.0.1");
  if (u.pathname !== "/") { res.writeHead(404); res.end(); return; }
  const redirect = `http://127.0.0.1:${srv.address().port}/`;
  if (u.searchParams.get("state") !== state || !u.searchParams.get("code")) {
    res.end("Sign-in failed or was cancelled: " + (u.searchParams.get("error") || "no code")); srv.close(); process.exit(1);
  }
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code: u.searchParams.get("code"), client_id: id, client_secret: secret,
      redirect_uri: redirect, grant_type: "authorization_code", code_verifier: verifier }),
  });
  const j = await r.json();
  if (!j.refresh_token) { res.end("No refresh token returned - see the terminal."); console.error(j); srv.close(); process.exit(1); }
  res.end("Done - you can close this tab and go back to the terminal.");
  console.log("\nYT_REFRESH_TOKEN (paste into GitHub → repo Settings → Secrets and variables → Actions):\n\n" + j.refresh_token + "\n");
  srv.close();
});
srv.listen(0, "127.0.0.1", () => {
  const redirect = `http://127.0.0.1:${srv.address().port}/`;
  const auth = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
    client_id: id, redirect_uri: redirect, response_type: "code", access_type: "offline", prompt: "consent",
    scope: "https://www.googleapis.com/auth/youtube.upload", state, code_challenge: challenge, code_challenge_method: "S256",
  });
  console.log("Opening Google sign-in. If no browser opens, visit:\n\n" + auth + "\n");
  const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? 'start ""' : "xdg-open";
  exec(`${cmd} "${auth}"`, () => {});
});
