/**
 * api/google-auth.js
 * Google OAuth 2.0 authentication for Anushka users & owner.
 *
 * GET  /api/google-auth              -> Redirects to Google OAuth consent screen
 * GET  /api/google-auth?code=...     -> Exchanges code, verifies email, issues JWT
 * POST /api/google-auth              -> Checks Google OAuth readiness
 */

const { sign } = require("../lib/jwt");
const { logEvent, recordLogin, setSecurityHeaders } = require("../lib/events");

module.exports = async function handler(req, res) {
  setSecurityHeaders(res);

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const host = req.headers.host || "anushka-discord-bot-web.onrender.com";
  const proto = host.includes("localhost") ? "http" : "https";
  const redirectUri = `${proto}://${host}/api/google-auth`;

  if (req.method === "POST") {
    return res.status(200).json({
      configured: Boolean(clientId && clientSecret),
      redirectUri,
      message: clientId
        ? "Google OAuth 2.0 ready."
        : "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Render env vars to enable live Google Sign-In.",
    });
  }

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed." });
  }

  const { code, error: oauthErr } = req.query || {};

  if (oauthErr) {
    await logEvent("security_attack", "warn", `Google OAuth denied: ${oauthErr}`);
    return res.redirect(`/?google_auth=error&reason=${encodeURIComponent(String(oauthErr))}`);
  }

  if (!clientId || !clientSecret) {
    return res.redirect("/?google_auth=not_configured");
  }

  if (!code) {
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", "openid email profile");
    authUrl.searchParams.set("prompt", "select_account");
    return res.redirect(authUrl.toString());
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: String(code),
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || "Token exchange failed");
    }

    const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = await userRes.json();

    const ownerEmail = (process.env.OWNER_GOOGLE_EMAIL || "").toLowerCase();
    const email = (profile.email || "").toLowerCase();
    const isOwner = ownerEmail ? email === ownerEmail : false;
    const role = isOwner ? "developer" : "user";

    const totalLogins = recordLogin();
    const jwtToken = sign({
      sub: profile.id || email,
      email,
      name: profile.name || email,
      role,
      provider: "google",
      ownerOnly: isOwner,
    });

    await logEvent(
      "google_auth_success",
      "info",
      `Google sign-in: ${email} (role: ${role}, total logins: ${totalLogins})`,
      { email, role }
    );

    return res.redirect(
      `/?google_token=${encodeURIComponent(jwtToken)}&google_email=${encodeURIComponent(email)}&role=${role}`
    );
  } catch (err) {
    await logEvent("security_attack", "error", `Google OAuth error: ${err.message}`);
    return res.redirect(`/?google_auth=error&reason=${encodeURIComponent(err.message)}`);
  }
};
