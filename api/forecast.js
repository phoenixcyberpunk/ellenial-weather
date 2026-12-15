// GET /api/forecast?lat=57.71&lon=11.97
// Fetches every source at once and combines them per hour and per day.
// A source that fails just drops out. Cached at Vercel's edge for 30 minutes,
// so most visitors never reach the sources at all.

const smhi = require("../lib/sources/smhi");
const met = require("../lib/sources/met");
const openMeteo = require("../lib/sources/openmeteo");
const smhiObserved = require("../lib/sources/smhiObs");
const { combine } = require("../lib/combine");
const { buildDays, localClock } = require("../lib/days");
const { runsOwnModel } = require("../lib/domains");

const { canonical, answered } = require("../lib/coords");

const HOUR = 3600 * 1000;
const GOTHENBURG = { lat: 57.7, lon: 12 };
const FALLBACK_TZ = "Europe/Stockholm";

const reason = (r) => String((r.reason && r.reason.message) || r.reason);

// The page needs hour-level detail only for today and the next two days.
function hoursForPage(hours, tz, now) {
  const clock = localClock(tz);
  const today = clock(now).date;
  const end = now + 48 * HOUR;
  return hours
    .filter((h) => h.t <= end && (h.t >= now - HOUR || clock(h.t).date === today))
    .map(({ tempBySource, ...rest }) => rest);
}

// Highest UV per day from Open-Meteo, on today and the days ahead only: the station doesn't
// measure UV, so a past day would otherwise mix a model value into measured numbers.
function withUv(days, uv) {
  return days.map((d) => (d.past || d.empty ? { ...d, uv: null } : { ...d, uv: uv && uv[d.date] !== undefined ? uv[d.date] : null }));
}

module.exports = async (req, res) => {
  const started = Date.now();
  // Only rounded (0.1°) addresses reach the sources; see lib/coords.js.
  const c = canonical(req, GOTHENBURG);
  if (answered(res, c)) return;
  const { lat, lon } = c;

  const [smhiRes, metRes, omRes, obsRes] = await Promise.allSettled([
    smhi(lat, lon), met(lat, lon), openMeteo(lat, lon), smhiObserved(lat, lon)
  ]);

  const sources = [];
  const status = [];
  const note = (id, name, r) => status.push({ id, name, ok: r.status === "fulfilled", error: r.status === "rejected" ? reason(r) : undefined });

  // SMHI, MET Norway and DMI only count where they run their own model; elsewhere they're ECMWF again.
  const copiesEcmwf = (id) => !runsOwnModel(id, lat, lon);
  const COPY = "built on ECMWF here, so counted once as ECMWF";
  if (copiesEcmwf("smhi")) status.push({ id: "smhi", name: "SMHI", ok: false, error: COPY });
  else {
    note("smhi", "SMHI", smhiRes);
    if (smhiRes.status === "fulfilled") sources.push(smhiRes.value);
  }
  if (copiesEcmwf("met")) status.push({ id: "met", name: "MET Norway", ok: false, error: COPY });
  else {
    note("met", "MET Norway", metRes);
    if (metRes.status === "fulfilled") sources.push(metRes.value);
  }
  let timezone = null;
  if (omRes.status === "fulfilled") {
    timezone = omRes.value.timezone;
    for (const m of omRes.value.models) {
      if (copiesEcmwf(m.id)) { status.push({ id: m.id, name: m.name, ok: false, error: COPY }); continue; }
      const ok = m.hours.length > 0;
      status.push({ id: m.id, name: m.name, ok, error: ok ? undefined : "no data" });
      if (ok) sources.push(m);
    }
  } else {
    for (const [id, name] of [["ecmwf", "ECMWF"], ["icon", "DWD ICON"], ["dmi", "DMI"], ["gfs", "NOAA GFS"]]) {
      status.push({ id, name, ok: false, error: reason(omRes) });
    }
  }

  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (!sources.length) {
    res.statusCode = 502;
    res.setHeader("Cache-Control", "no-store");
    return res.end(JSON.stringify({ error: "No forecasts could be reached", sources: status }));
  }

  // One line per forecast that dropped out, so a thin answer shows up in Vercel's logs. No place is logged.
  const dropped = status.filter((s) => !s.ok && s.error !== COPY);
  for (const s of dropped) console.warn(`[source] ${s.id} dropped: ${s.error}`);

  const tz = timezone || FALLBACK_TZ;
  const now = Date.now();
  const hours = combine(sources, lat, lon);
  const obsValue = obsRes.status === "fulfilled" ? obsRes.value : null;
  const observed = obsValue && obsValue.hours ? obsValue : null;
  const observedSlow = !!(obsValue && obsValue.timedOut) || obsRes.status === "rejected";

  const body = {
    place: { lat, lon, timezone: tz },
    generatedAt: new Date(now).toISOString(),
    sources: status,
    observedAt: observed ? observed.station : null,
    observedSlow,
    observedError: obsRes.status === "rejected" ? reason(obsRes) : undefined,
    hours: hoursForPage(hours, tz, now),
    days: withUv(buildDays(hours, observed, tz, now), omRes.status === "fulfilled" ? omRes.value.uv : null),
    tookMs: Date.now() - started // how long the sources took, for keeping an eye on speed
  };

  // A missing forecast or missing station data shouldn't stick around for half an hour: try again sooner.
  res.setHeader("Cache-Control", observedSlow || dropped.length
    ? "public, s-maxage=300, stale-while-revalidate=600"
    : "public, s-maxage=1800, stale-while-revalidate=3600");
  res.end(JSON.stringify(body));
};
