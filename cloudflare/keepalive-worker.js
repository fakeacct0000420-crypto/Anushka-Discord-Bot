/**
 * Cloudflare Worker: Render 24/7 Keep-Alive Cron
 * Pings the Render bot health endpoint every 10 minutes so the free tier
 * never spins down due to inactivity.
 *
 * Deploy: npx wrangler deploy -c cloudflare/wrangler.toml
 */
export default {
  async scheduled(event, env, ctx) {
    const target = env.RENDER_HEALTH_URL;
    if (!target) {
      console.error("RENDER_HEALTH_URL is not configured.");
      return;
    }
    const res = await fetch(target, { method: "GET" });
    console.log(`[Keep-Alive] Pinged ${target} -> ${res.status}`);
  },

  async fetch(request, env, ctx) {
    const target = env.RENDER_HEALTH_URL;
    if (!target) {
      return new Response("RENDER_HEALTH_URL is not configured.", { status: 500 });
    }
    const res = await fetch(target, { method: "GET" });
    const body = await res.text();
    return new Response(body, {
      status: res.status,
      headers: { "content-type": "application/json" },
    });
  },
};
