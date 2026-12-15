// Open-Meteo forecast API, several independent models in one request. Data CC BY 4.0.
// The free API is for non-commercial use (under ~10,000 calls a day): confirm before public launch.
// Hourly up to 16 days. Rain at time T is the amount over the hour ENDING at T.
// Left out on purpose: metno_seamless (same model as MET Norway) and ecmwf_ifs025 (same as ecmwf_ifs).

const { HOUR, getJson } = require("./http");

const MODELS = [
  { model: "ecmwf_ifs", id: "ecmwf", name: "ECMWF" },
  { model: "icon_seamless", id: "icon", name: "DWD ICON" },
  { model: "dmi_seamless", id: "dmi", name: "DMI" },
  { model: "gfs_seamless", id: "gfs", name: "NOAA GFS" }
];

async function openMeteo(lat, lon) {
  const url = "https://api.open-meteo.com/v1/forecast" +
    `?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    "&hourly=temperature_2m,precipitation,wind_speed_10m,wind_gusts_10m,cloud_cover,weather_code" +
    `&models=${MODELS.map((m) => m.model).join(",")}` +
    "&wind_speed_unit=ms&timeformat=unixtime&timezone=auto&past_days=7&forecast_days=16";
  // UV is its own small request, so a problem with it can never take the forecasts down with it.
  const uvUrl = "https://api.open-meteo.com/v1/forecast" +
    `?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&daily=uv_index_max&timezone=auto&forecast_days=16`;
  const [json, uvJson] = await Promise.all([getJson(url), getJson(uvUrl).catch(() => null)]);
  const h = json.hourly || {};
  const times = (h.time || []).map((s) => s * 1000);

  const results = MODELS.map(({ model, id, name }) => {
    const col = (k) => h[`${k}_${model}`] || [];
    const temp = col("temperature_2m"), mm = col("precipitation"), wind = col("wind_speed_10m"),
      gust = col("wind_gusts_10m"), cloud = col("cloud_cover"), code = col("weather_code");
    const hours = [];
    times.forEach((t, i) => {
      if (temp[i] === null || temp[i] === undefined) return;
      hours.push({ t, temp: temp[i], wind: wind[i] ?? null, gust: gust[i] ?? null, cloud: cloud[i] ?? null });
      if (mm[i] !== null && mm[i] !== undefined) hours.push({ t: t - HOUR, mm: mm[i] });
      // WMO weather codes 95, 96 and 99 are thunderstorms; like rain, the code describes the hour ending at T.
      // 45 and 48 are fog (48: depositing rime fog).
      if (code[i] !== null && code[i] !== undefined) hours.push({ t: t - HOUR, thunder: code[i] >= 95, fog: code[i] === 45 || code[i] === 48 });
    });
    return { id, name, hours };
  });

  return { timezone: json.timezone || null, models: results, uv: uvByDate(uvJson && uvJson.daily) };
}

// Highest UV of each local day. Reads plain uv_index_max, or uv_index_max_<model> columns
// (then the middle value of the models that give one).
function uvByDate(daily) {
  const out = {};
  if (!daily || !Array.isArray(daily.time)) return out;
  const cols = Object.keys(daily).filter((k) => k.startsWith("uv_index_max")).map((k) => daily[k]);
  daily.time.forEach((date, i) => {
    const vals = cols.map((c) => (Array.isArray(c) ? c[i] : null))
      .filter((v) => typeof v === "number" && isFinite(v) && v >= 0).sort((a, b) => a - b);
    if (!vals.length) return;
    const m = vals.length % 2 ? vals[(vals.length - 1) / 2] : (vals[vals.length / 2 - 1] + vals[vals.length / 2]) / 2;
    out[date] = Math.round(m * 10) / 10;
  });
  return out;
}

module.exports = openMeteo;
module.exports.uvByDate = uvByDate;
