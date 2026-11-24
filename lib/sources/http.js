// Shared fetch helper for the forecast sources.
// MET Norway requires an identifying User-Agent; the others get the same one out of courtesy.
// A source that says it's busy (HTTP 502, 503 or 504; Open-Meteo's free API answers
// "The service is overloaded" at busy moments) gets one more try after a short pause.
// Timeouts are not retried: they've already used up the time.

const HOUR = 3600 * 1000;
const UA = "EllenialWeather/0.2 (+https://github.com/phoenixcyberpunk/ellenial-weather)";
const TIMEOUT_MS = 8000;
const RETRY_DELAY_MS = 1000;
const BUSY = new Set([502, 503, 504]);

async function once(url, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: controller.signal });
    if (!res.ok) {
      let why = "";
      try { why = (await res.json()).reason || ""; } catch (e) { /* not JSON */ }
      const err = new Error(`HTTP ${res.status}${why ? ": " + why : ""}`);
      err.status = res.status;
      throw err;
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function getJson(url, opts) {
  const o = opts || {};
  const timeoutMs = o.timeoutMs || TIMEOUT_MS;
  try {
    return await once(url, timeoutMs);
  } catch (e) {
    if (!BUSY.has(e.status)) throw e;
    await new Promise((r) => setTimeout(r, o.retryDelayMs ?? RETRY_DELAY_MS));
    return once(url, timeoutMs);
  }
}

module.exports = { HOUR, getJson };
