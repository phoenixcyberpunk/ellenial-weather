// Ellenial Weather — What usually happens. Odds from past weather, never predictions.
// Reads /api/history once (cached at the edge for weeks) and fills the second view, plus the
// "After the forecasts end" card on the Forecast view.
// Never colour alone: every number is written out; highlighted months also get bold, underlined labels.

(function () {
  "use strict";

  var tx = window.tx; // every text goes through tx(); the Swedish is in sv.js
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map(function (m) { return tx(m); });
  var MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].map(function (m) { return tx(m + "#month"); });
  var LETTER = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
  var LEAP_STARTS = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];

  var today = new Date();
  var thisMonth = today.getMonth() + 1;

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }
  function slotOf(d) { return LEAP_STARTS[d.getMonth()] + d.getDate() - 1; }
  function fmt(md) { return md ? md.day + " " + MON[md.month - 1] : null; }
  function deg(v) { return Math.round(v) + "°"; }
  function capital(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function signed(v, unit) { return (v > 0 ? "+" : v < 0 ? "−" : "±") + Math.abs(v) + unit; }
  function clearAfter(card, keep) {
    // Remove everything after the first `keep` children (the heading and its intro line).
    while (card.children.length > keep) card.removeChild(card.lastChild);
  }

  // "Measured at SMHI Göteborg A" / "From the ERA5 weather model" for each part, merged when shared.
  function sourceLine(parts, years) {
    var groups = [];
    parts.forEach(function (p) {
      if (!p.src) return;
      var name = p.src.kind === "station" ? tx("measured at {station}", { station: p.src.name }) : tx("from the ERA5 weather model");
      var g = groups.filter(function (x) { return x.name === name; })[0];
      if (g) g.what.push(p.what); else groups.push({ name: name, what: [p.what] });
    });
    var text = groups.map(function (g) {
      var w = g.what.length > 1 ? g.what.slice(0, -1).join(", ") + tx(" and ") + g.what[g.what.length - 1] : g.what[0];
      return w.charAt(0).toUpperCase() + w.slice(1) + " " + g.name;
    }).join(". ");
    return text + (years ? ", " + years + "." : ".");
  }

  // ---- Usually this week, and the normals card on the Forecast view ------------------------
  function usualDays(days, start, n) {
    var hi = 0, lo = 0, rain = 0, sun = 0, c = 0;
    for (var k = 0; k < n; k++) {
      var d = days[(start + k) % 366];
      if (!d || d[0] === null) continue;
      hi += d[0]; lo += d[1]; rain += d[2] || 0; sun += d[3] || 0; c++;
    }
    return c ? { hi: hi / c, lo: lo / c, rain: rain / c, sun: sun / c } : null;
  }

  function renderWeek(h) {
    var u = usualDays(h.days, slotOf(today) - 3 + 366, 7);
    if (!u) return;
    $("u-week-title").textContent = tx("Usually around {date}", { date: today.getDate() + " " + MON[today.getMonth()] });
    $("u-temp").textContent = deg(u.hi) + " / " + deg(u.lo);
    $("u-rain").textContent = tx("{n} of 7", { n: Math.round(u.rain * 7) });
    $("u-sun").textContent = u.sun < 1 ? tx("under 1 h") : Math.round(u.sun) + " h";
    $("u-week-note").textContent = sourceLine([
      { what: tx("temperatures"), src: h.sources.temps },
      { what: tx("rain#source"), src: h.sources.rain },
      { what: tx("sunshine"), src: h.sources.sun }
    ], h.years.from && h.years.to ? h.years.from + "–" + h.years.to : null);
  }

  function renderNormals(h) {
    // The forecasts reach about 16 days ahead; describe the week after that.
    var start = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 17);
    var end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    var u = usualDays(h.days, slotOf(start), 7);
    if (!u) return;
    var range = start.getMonth() === end.getMonth()
      ? start.getDate() + "–" + end.getDate() + " " + MON[end.getMonth()]
      : start.getDate() + " " + MON[start.getMonth()] + " – " + end.getDate() + " " + MON[end.getMonth()];
    $("normals-title").textContent = tx("Usually {dates}", { dates: range });
    $("n-temp").textContent = deg(u.hi) + " / " + deg(u.lo);
    $("n-rain").textContent = tx("{n} of 7", { n: Math.round(u.rain * 7) });
    $("n-sun").textContent = u.sun < 1 ? tx("under 1 h") : Math.round(u.sun) + " h";
    $("normals-stats").hidden = false;
  }

  // ---- Frost ----------------------------------------------------------------------------
  // A strip from July to June: months where a frost night is possible (between the early first
  // frost and the safe last frost) get a snowflake and a soft fill; the word carries it too.
  function frostStrip(f) {
    var startM = f.firstAutumn.early ? f.firstAutumn.early.month : null;
    var endM = f.lastSpring.safe ? f.lastSpring.safe.month : null;
    var order = f.startMonth === 1 ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6];
    var pos = function (m) { return order.indexOf(m); };
    var wrap = el("div", "strip");
    wrap.setAttribute("role", "img");
    var on = [];
    order.forEach(function (m) {
      var frosty = startM !== null && endM !== null && pos(m) >= pos(startM) && pos(m) <= pos(endM);
      if (frosty) on.push(MONTH[m - 1]);
      var cell = el("div", "strip-cell" + (frosty ? " frosty" : "") + (m === thisMonth ? " now" : ""));
      var mark = el("span", "strip-mark");
      if (frosty) { var flake = el("img"); flake.src = "icons/w/frost.png"; flake.alt = ""; mark.appendChild(flake); } // Ellen's frost flake
      cell.appendChild(mark);
      cell.appendChild(el("span", "strip-label", LETTER[m - 1]));
      wrap.appendChild(cell);
    });
    wrap.setAttribute("aria-label", on.length ? tx("Frost nights are possible from {from} to {to}.", { from: on[0], to: on[on.length - 1] }) : tx("No frost months."));
    return wrap;
  }

  // "winters 1991/92 to 2025/26", or "winters 1991–2026" south of the equator
  function winters(f) {
    if (f.startMonth === 1) return tx("winters {from}–{to}", { from: f.from, to: f.to });
    return tx("winters {from} to {to}", { from: f.from + "/" + String(f.from + 1).slice(2), to: (f.to - 1) + "/" + String(f.to).slice(2) });
  }

  function renderFrost(h) {
    var card = $("u-frost"), f = h.frost;
    clearAfter(card, 1);
    if (!f) { card.appendChild(el("p", "section-text muted", tx("Not enough years of data here for frost odds."))); return; }
    if (f.noFrostSeasons === f.seasons) {
      card.appendChild(el("p", "section-text", tx("No frost nights in the last {n} winters.", { n: f.seasons })));
      return;
    }
    card.appendChild(frostStrip(f));

    if (!f.firstAutumn.typical || !f.lastSpring.typical) {
      // Frost in fewer than half the winters: there's no "usual" date, only how often.
      var some = el("div", "fact");
      some.appendChild(el("p", "fact-head", tx("Frost in {n} of the last {all} winters", { n: f.seasons - f.noFrostSeasons, all: f.seasons })));
      card.appendChild(some);
      card.appendChild(el("p", "section-text", tx("About {n} frost nights a winter.", { n: f.nightsPerYear })));
      card.appendChild(el("p", "caveat", tx("Ground frost can come earlier.")));
      card.appendChild(el("p", "source-note", sourceLine([{ what: tx("nights"), src: h.sources.temps }], winters(f))));
      return;
    }
    var autumn = el("div", "fact");
    autumn.appendChild(el("p", "fact-head", tx("First frost in autumn: usually around {date}", { date: fmt(f.firstAutumn.typical) })));
    var a = [];
    if (f.firstAutumn.early) a.push(tx("by {date} in 3 of 10 years", { date: fmt(f.firstAutumn.early) }));
    a.push(f.firstAutumn.late ? tx("by {date} in 7 of 10", { date: fmt(f.firstAutumn.late) }) : tx("in fewer than 7 of 10 years at all"));
    autumn.appendChild(el("p", "fact-sub", a.join(", ") + "."));
    card.appendChild(autumn);

    var spring = el("div", "fact");
    spring.appendChild(el("p", "fact-head", tx("Last frost in spring: usually around {date}", { date: fmt(f.lastSpring.typical) })));
    card.appendChild(spring);

    card.appendChild(el("p", "section-text", f.noFrostSeasons
      ? tx("About {n} frost nights a winter; {none} of the last {all} winters had none.", { n: f.nightsPerYear, none: f.noFrostSeasons, all: f.seasons })
      : tx("About {n} frost nights a winter.", { n: f.nightsPerYear })));
    card.appendChild(el("p", "caveat", tx("Ground frost can come earlier.")));
    card.appendChild(el("p", "source-note", sourceLine([{ what: tx("nights"), src: h.sources.temps }], winters(f))));
  }

  // ---- Sunny days: a bar per month, its number written on top ---------------------------
  function renderSun(h) {
    var card = $("u-sun-card"), months = h.sun && h.sun.months;
    clearAfter(card, 1);
    if (!months || months.every(function (m) { return m.sunnyDays === null; })) return;
    var max = Math.max.apply(null, months.map(function (m) { return m.sunnyDays || 0; })) || 1;
    var chart = el("div", "bars");
    chart.setAttribute("role", "img");
    chart.setAttribute("aria-label", tx("Sunny days per month: ") + months.map(function (m) { return MONTH[m.month - 1] + " " + m.sunnyDays; }).join(", ") + ".");
    months.forEach(function (m) {
      var col = el("div", "bar-col" + (m.month === thisMonth ? " now" : ""));
      col.appendChild(el("span", "bar-value", m.sunnyDays === null ? "–" : String(m.sunnyDays)));
      var track = el("div", "bar-track");
      var bar = el("div", "bar");
      bar.style.height = Math.max(4, Math.round(((m.sunnyDays || 0) / max) * 100)) + "%";
      track.appendChild(bar);
      col.appendChild(track);
      col.appendChild(el("span", "bar-label", LETTER[m.month - 1]));
      chart.appendChild(col);
    });
    card.appendChild(chart);
    card.appendChild(el("p", "uv-legend", tx("Days with 6 h+ of sun")));
    var best = months.slice().sort(function (a, b) { return b.sunnyDays - a.sunnyDays; })[0];
    var cur = months[thisMonth - 1];
    card.appendChild(el("p", "section-text", tx(cur.sunnyDays === 1
      ? "{month} usually has {n} sunny day, about {h} h of sun a day. Sunniest: {best} ({bestN})."
      : "{month} usually has {n} sunny days, about {h} h of sun a day. Sunniest: {best} ({bestN}).",
      { month: capital(MONTH[thisMonth - 1]), n: cur.sunnyDays, h: cur.hoursPerDay, best: MONTH[best.month - 1], bestN: best.sunnyDays })));
    if (h.sources.sun.kind === "model") {
      card.appendChild(el("p", "caveat", tx("No sunshine station near here; the model reads sunnier than real.")));
    }
    card.appendChild(el("p", "source-note", sourceLine([{ what: tx("sunshine"), src: h.sources.sun }], h.sun.from + "–" + h.sun.to)));
  }

  // ---- UV: typical daily max per month ---------------------------------------------------
  function renderUv(h) {
    var card = $("u-uv"), uv = h.uv;
    clearAfter(card, 1);
    if (!uv) {
      card.appendChild(el("p", "caveat", tx("UV history couldn't be reached right now.")));
      return;
    }
    var row = el("div", "uv-row");
    row.setAttribute("role", "img");
    row.setAttribute("aria-label", tx("Typical highest UV of the day: ") + uv.months.map(function (m) { return MONTH[m.month - 1] + " " + m.typical; }).join(", ") + ".");
    uv.months.forEach(function (m) {
      var care = m.care !== undefined ? m.care : m.typical !== null && m.typical >= 3;
      var cell = el("div", "uv-cell" + (care ? " care" : "") + (m.month === thisMonth ? " now" : ""));
      cell.appendChild(el("span", "uv-value", m.typical === null ? "–" : String(m.typical)));
      cell.appendChild(el("span", "uv-label", LETTER[m.month - 1]));
      row.appendChild(cell);
    });
    card.appendChild(row);
    card.appendChild(el("p", "uv-legend", tx("Outlined: UV 3 or more on a typical day")));
    if (uv.careFrom) {
      card.appendChild(el("p", "section-text", tx("From {from} to {to}: UV 3+", { from: MONTH[uv.careFrom - 1], to: MONTH[uv.careTo - 1] })));
    } else {
      card.appendChild(el("p", "section-text", tx("Below UV 3 all year")));
    }
    var since = new Date(uv.from + "T12:00:00");
    card.appendChild(el("p", "caveat", tx("UV records since {month}", { month: MONTH[since.getMonth()] + " " + since.getFullYear() })));
  }

  // ---- How it's changing ----------------------------------------------------------------
  function renderChange(h) {
    var card = $("u-change"), c = h.changing;
    clearAfter(card, 1);
    if (!c) { card.appendChild(el("p", "section-text muted", tx("Not enough years of data here to compare yet."))); return; }
    var head = c.warmer > 0 ? tx("{n} warmer than in the 1990s, on average over the year.", { n: signed(c.warmer, "°") })
      : c.warmer < 0 ? tx("{n} colder than in the 1990s, on average.", { n: signed(c.warmer, "°") }) : tx("About the same average temperature as in the 1990s.");
    card.appendChild(el("p", "change-head", head));

    var t = el("table", "change");
    var thead = el("thead"), hr = el("tr");
    hr.appendChild(el("th", "", ""));
    hr.appendChild(el("th", "", c.then.from + "–" + String(c.then.to).slice(2)));
    hr.appendChild(el("th", "", c.now.from + "–" + String(c.now.to).slice(2)));
    hr.firstChild.setAttribute("aria-label", tx("Measure"));
    thead.appendChild(hr); t.appendChild(thead);
    var tb = el("tbody");
    function row(label, a, b, unit) {
      if (a === null || a === undefined || b === null || b === undefined) return;
      var tr = el("tr");
      var th = el("th", "", label); th.scope = "row"; tr.appendChild(th);
      tr.appendChild(el("td", "", a + unit));
      tr.appendChild(el("td", "", b + unit));
      tb.appendChild(tr);
    }
    row(tx("Average temperature"), c.then.meanTemp, c.now.meanTemp, "°");
    row(tx("Frost nights a year"), c.then.frostNights, c.now.frostNights, "");
    row(tx("Summer days (25°+) a year"), c.then.summerDays, c.now.summerDays, "");
    row(tx("Rainy days a year"), c.then.rainyDays, c.now.rainyDays, "");
    t.appendChild(tb);
    card.appendChild(t);
    if (c.firstFrostLaterDays) {
      var d = c.firstFrostLaterDays;
      card.appendChild(el("p", "section-text", tx(d > 0
        ? "The first autumn frost now comes about {n} days later than in the 1990s."
        : "The first autumn frost now comes about {n} days earlier than in the 1990s.", { n: Math.abs(d) })));
    }
    var parts = [{ what: tx("temperatures"), src: h.sources.temps }];
    if (c.then.rainyDays !== null && c.now.rainyDays !== null) parts.push({ what: tx("rain#source"), src: h.sources.rain });
    var thin = [c.then, c.now].filter(function (x) { return x.years < 10; })
      .map(function (x) { return " " + tx("{period} has {n} full years of 10 (the station has gaps).", { period: x.from + "–" + String(x.to).slice(2), n: x.years }); }).join("");
    card.appendChild(el("p", "source-note", (c.from === "station"
      ? sourceLine(parts, null)
      : tx("From the ERA5 weather model, which has no gaps or station moves over these years.")) + thin));
  }

  function render(h) {
    $("usually-loading").hidden = true;
    var parts = [renderWeek, renderNormals, renderFrost, renderSun, renderChange];
    parts.forEach(function (fn) {
      try { fn(h); } catch (e) { console.warn("usually:", fn.name, e); }
    });
  }

  function fail() {
    var msg = tx("The weather history couldn't be reached. Try again in a little while.");
    if (window.EllenialOops) window.EllenialOops($("usually-loading"), msg);
    else $("usually-loading").textContent = msg;
  }

  // History is shared per 0.1° (about 10 km), so nearby places use one cached answer.
  var loadSeq = 0;
  function load() {
    var place = window.EllenialPlace.get(), mine = ++loadSeq;
    var lat = Math.round(place.lat * 10) / 10, lon = Math.round(place.lon * 10) / 10;
    if (!retried) loadUv(lat, lon);
    fetch("/api/history?lat=" + lat + "&lon=" + lon)
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (h) { if (mine === loadSeq) render(h); })
      .catch(function () {
        if (mine !== loadSeq) return;
        // A place nobody has looked at yet can take a while the first time; try once more.
        if (!retried) { retried = true; loadingText($("usually-loading"), tx("Still going through the years…")); load(); return; }
        fail();
      });
  }
  var retried = false;

  // UV on its own: its archive can be slow for a new place, so it fills in when ready.
  var uvSeq = 0;
  function loadUv(lat, lon) {
    var mine = ++uvSeq, card = $("u-uv");
    clearAfter(card, 1);
    card.appendChild(el("p", "loading", tx("Gathering UV records…")));
    fetch("/api/uv?lat=" + lat + "&lon=" + lon)
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { if (mine === uvSeq) renderUv({ uv: d.uv }); })
      .catch(function () { if (mine === uvSeq) renderUv({ uv: null }); });
  }

  // Text in the loading box, with Ellen's sun peeking behind her cloud (put back after an error).
  function loadingText(box, text) {
    if (box.classList.contains("oops") || !box.querySelector(".load-text")) {
      box.classList.remove("oops");
      box.textContent = "";
      var art = document.createElement("span"); art.className = "load-art"; art.setAttribute("aria-hidden", "true");
      [["load-sun", "sun"], ["load-cloud", "cloudy"]].forEach(function (p) {
        var im = document.createElement("img"); im.className = p[0]; im.src = "icons/w/" + p[1] + ".png"; im.alt = "";
        art.appendChild(im);
      });
      var t = document.createElement("span"); t.className = "load-text";
      box.appendChild(art); box.appendChild(t);
    }
    box.querySelector(".load-text").textContent = text;
  }

  window.EllenialPlace.onChange(function () {
    retried = false;
    var loading = $("usually-loading");
    loadingText(loading, tx("Going through 35 years of weather…"));
    loading.hidden = false;
    ["u-frost", "u-sun-card", "u-change"].forEach(function (id) { clearAfter($(id), 1); });
    ["u-temp", "u-rain", "u-sun"].forEach(function (id) { $(id).textContent = "–"; });
    $("u-week-note").textContent = "";
    $("normals-title").textContent = tx("After the forecasts end");
    $("normals-stats").hidden = true;
    load();
  });

  load();
})();
