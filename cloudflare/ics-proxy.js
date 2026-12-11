// Tempo ICS proxy — a small Cloudflare Worker.
//
// Why it exists: Google Calendar's ".ics" feed sends no CORS header, so a
// browser cannot read it. This Worker fetches the feed server-side and returns
// it with the header the browser needs. Read-only; it never writes to a
// calendar and stores nothing.
//
// Deploy (see cloudflare/README.md):
//   npx wrangler deploy --config cloudflare/wrangler.toml
//   npx wrangler secret put ICS_URL --config cloudflare/wrangler.toml
//
// Then paste into Tempo → Calendars → Add feed:
//   https://<worker-name>.<subdomain>.workers.dev/calendar.ics
// or, to keep the secret link out of the URL:
//   https://<worker-name>.<subdomain>.workers.dev/calendar.ics?url=<encoded link>

const ALLOWED_HOSTS = new Set([
  "calendar.google.com",
  "outlook.office365.com",
  "outlook.live.com",
  "ical.instructure.com",
]);

// Public iCloud calendar links look like p123-caldav.icloud.com.
const ALLOWED_HOST_PATTERNS = [
  /^p\d+-caldav\.icloud\.com$/,
  // Canvas feeds: <school>.instructure.com/feeds/calendars/user_*.ics
  /^[a-z0-9-]+\.instructure\.com$/,
];

function allowedHost(hostname) {
  return ALLOWED_HOSTS.has(hostname) || ALLOWED_HOST_PATTERNS.some((pattern) => pattern.test(hostname));
}

const CACHE_SECONDS = 300;
const MAX_BYTES = 8 * 1024 * 1024;

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function fail(message, status, origin) {
  return new Response(message, {
    status,
    headers: {
      ...cors(origin),
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function calendarResponse(body, origin) {
  return new Response(body, {
    headers: {
      ...cors(origin),
      "Content-Type": "text/calendar; charset=utf-8",
      "Cache-Control": `public, max-age=${CACHE_SECONDS}`,
      "X-Tempo-Proxy": "1",
    },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "*";
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors(origin) });
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return fail("Only GET is allowed.", 405, origin);
    }
    if (url.pathname !== "/calendar.ics" && url.pathname !== "/") {
      return fail("Use /calendar.ics", 404, origin);
    }

    const raw = (url.searchParams.get("url") || env.ICS_URL || "").trim();
    let target;
    try {
      target = new URL(raw);
    } catch {
      return fail(
        "Add a feed with ?url=<your .ics link>, or set the ICS_URL secret.",
        400,
        origin,
      );
    }

    if (target.protocol !== "https:" || !allowedHost(target.hostname)) {
      return fail("Only https links from Google, Outlook, Canvas, or iCloud are allowed.", 400, origin);
    }

    // The cache key keeps the secret link out of shared caches.
    const cache = caches.default;
    const cacheKey = new Request(url.toString(), { method: "GET" });
    const hit = await cache.match(cacheKey);
    if (hit) return new Response(hit.body, { status: 200, headers: { ...Object.fromEntries(hit.headers), ...cors(origin) } });

    let upstream;
    try {
      upstream = await fetch(target.toString(), {
        headers: {
          Accept: "text/calendar, text/plain;q=0.9, */*;q=0.8",
          // Canvas rejects a request without a browser user agent.
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
        },
        redirect: "follow",
        cf: { cacheTtl: CACHE_SECONDS, cacheEverything: true },
      });
    } catch {
      return fail("The calendar server did not answer. Try again later.", 502, origin);
    }

    if (!upstream.ok) {
      return fail(`The calendar server answered ${upstream.status}. Check the feed link.`, 502, origin);
    }

    const body = await upstream.text();
    if (!body.includes("BEGIN:VCALENDAR")) {
      return fail("That link did not return a calendar file. Use the secret .ics address.", 502, origin);
    }
    if (body.length > MAX_BYTES) {
      return fail("That calendar file is too large.", 413, origin);
    }

    const response = calendarResponse(body, origin);
    const toCache = new Response(body, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Cache-Control": `public, max-age=${CACHE_SECONDS}`,
      },
    });
    await cache.put(cacheKey, toCache);
    return response;
  },
};
