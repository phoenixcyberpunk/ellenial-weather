// Ellenial Weather — page behaviour.
// Skeleton: tabs, today's date, empty week tables. Forecast data comes in build step 2.

(function () {
  "use strict";

  window.EllenialLang.page(); // the words in index.html, in the chosen language
  var tx = window.tx;         // every text goes through tx(); the Swedish is in sv.js

  var DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(function (d) { return tx(d); });
  var FULL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(function (d) { return tx(d); });
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map(function (m) { return tx(m); });
  
  // ---- Tabs -------------------------------------------------------------
  var tabs = {
    forecast: { tab: document.getElementById("tab-forecast"), view: document.getElementById("view-forecast") },
    usually: { tab: document.getElementById("tab-usually"), view: document.getElementById("view-usually") }
  };

  function show(name, focus) {
    Object.keys(tabs).forEach(function (key) {
      var on = key === name;
      tabs[key].tab.setAttribute("aria-selected", on ? "true" : "false");
      tabs[key].tab.tabIndex = on ? 0 : -1;
      tabs[key].view.hidden = !on;
    });
    if (focus) tabs[name].tab.focus();
    var hash = name === "usually" ? "#usually" : "";
    if (location.hash !== hash) history.replaceState(null, "", location.pathname + hash);
  }

  tabs.forecast.tab.addEventListener("click", function () { show("forecast"); });
  tabs.usually.tab.addEventListener("click", function () { show("usually"); });

  // Arrow keys move between the two tabs.
  document.querySelector(".tabs").addEventListener("keydown", function (e) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    show(tabs.forecast.tab.getAttribute("aria-selected") === "true" ? "usually" : "forecast", true);
  });

  document.querySelectorAll("[data-go]").forEach(function (el) {
    el.addEventListener("click", function () {
      show(el.getAttribute("data-go"), true);
      window.scrollTo(0, 0);
    });
  });

  // The shared Ellenial ☰ (ellenial-settings.js, 8–15 Dec 2026): Settings with the
  // language (ellenial-lang.js) and the theme.
  var menuSlot = document.getElementById("menu-slot");
  if (menuSlot && window.EllenialSettings) {
    menuSlot.replaceWith(window.EllenialSettings.button({ label: tx("Settings"), onclick: function () {
      window.EllenialSettings.open({
        title: tx("Settings"), done: tx("Done"), close: tx("Close"), saved: tx("Saved on this phone only."),
        lang: { label: tx("Language"), hint: tx("Auto follows your phone."), get: window.EllenialLang.get, set: window.EllenialLang.set },
        theme: { label: tx("Theme"), hint: tx("Auto follows your phone."), labels: { auto: tx("Auto"), light: tx("Light"), dark: tx("Dark") } }
      });
    } }));
  }

  // The page always opens on today's forecast unless the link says otherwise.
  show(location.hash === "#usually" ? "usually" : "forecast");

  // ---- Today ------------------------------------------------------------
  var today = new Date();
  today.setHours(0, 0, 0, 0);
  var dowIndex = (today.getDay() + 6) % 7; // Monday = 0


  var hoursEl = document.getElementById("today-hours");

  // ---- Week tables (this week, next week, the week after) ----------------
  // Mon–Sun across the top, one row per measure. Past days show what was measured
  // (greyed), today is highlighted, days beyond the forecasts show a dash.
  // Tapping a day shows it hour by hour under that week.
  function isoWeek(d) {
    var t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    var day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    var yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - yearStart) / 86400000 + 1) / 7);
  }
  function parseDate(s) { var p = s.split("-"); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }

  // Placeholder days from the visitor's own clock, until the forecast arrives.
  function placeholderDays() {
    var mon = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() - dowIndex));
    var todayIso = today.getFullYear() + "-" + pad(today.getMonth() + 1) + "-" + pad(today.getDate());
    var out = [];
    for (var i = 0; i < 21; i++) {
      var d = new Date(mon); d.setUTCDate(mon.getUTCDate() + i);
      var iso = d.toISOString().slice(0, 10);
      out.push({ date: iso, past: iso < todayIso, today: iso === todayIso, empty: true });
    }
    return out;
  }

  var weeksEl = document.getElementById("weeks");
  var selected = {}; // open day per week (0, 1, 2): its date string
  var observedSlow = false;

  function cell(content, cls) {
    var td = document.createElement("td");
    if (cls) td.className = cls;
    if (typeof content === "string") td.textContent = content;
    else if (content) td.appendChild(content);
    return td;
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // Weather icons, hand-drawn by Ellen in Procreate (art/weather-icons). The icon is decoration:
  // the words around it (aria-labels, the "Sunny and mild" line) always say the same thing.
  // Partly cloudy and clear show the moon after dark. On breezy hours that aren't already
  // "windy", a little wind spiral sits in the corner of the sun or cloud, so they're never hidden.
  var BREEZE = 6; // m/s; WIND (the big swoops) starts at 10, set in lib/combine.js
  var SPOKEN = { THUNDER: "thunder", DRIZZLE: "drizzle", SLEET: "sleet", SUN: "sunny", CLEAR: "clear", MIX: "partly cloudy", CLOUDY: "grey", RAIN: "rain", SNOW: "snow", WIND: "windy" };
  function iconName(word, day) {
    if (word === "SUN") return "sun";
    if (word === "CLEAR") return "clear";
    if (word === "MIX") return day === false ? "mix-night" : "mix-day";
    if (word === "CLOUDY") return "cloudy";
    if (word === "RAIN") return "rain";
    if (word === "DRIZZLE") return "drizzle";
    if (word === "SNOW") return "snow";
    if (word === "SLEET") return "sleet";
    if (word === "WIND") return "wind";
    if (word === "THUNDER") return "thunder";
    return null;
  }
  var CALM = { SUN: 1, CLEAR: 1, MIX: 1, CLOUDY: 1 }; // the badge sits on the sun or cloud only, never on rain, snow or thunder
  function isBreezy(word, wind) { return CALM[word] === 1 && wind !== null && wind !== undefined && wind >= BREEZE; }
  function spokenWeather(word, wind, fog) {
    if (isFoggy(word, fog)) return tx("foggy, {weather} above", { weather: tx(SPOKEN[word] || "changeable") });
    return tx(SPOKEN[word] || "changeable") + (isBreezy(word, wind) ? tx(", breezy") : "");
  }
  function isFoggy(word, fog) { return fog === true && CALM[word] === 1; } // rain, snow and thunder win over fog
  function weatherIcon(word, day, wind, cls, fog) {
    var box = el("span", "w-icon" + (cls ? " " + cls : ""));
    box.setAttribute("aria-hidden", "true");
    var name = iconName(word, day);
    if (!name) { box.textContent = "–"; return box; }
    var img = el("img", "w-main"); img.src = "icons/w/" + name + ".png"; img.alt = ""; img.decoding = "async";
    box.appendChild(img);
    if (isFoggy(word, fog)) {
      var f = el("img", "w-fog"); f.src = "icons/w/fog.png"; f.alt = ""; f.decoding = "async";
      box.appendChild(f);
    } else if (isBreezy(word, wind)) {
      var b = el("img", "w-breeze"); b.src = "icons/w/breeze.png"; b.alt = ""; b.decoding = "async";
      box.appendChild(b);
    }
    return box;
  }

  // Hours as a chart you scroll sideways, used by the Today card and by a tapped day. Temperature
  // is a line with its value written above each point; rain is a bar with the mm written under it
  // (never colour alone). items: { time, now, temp, mm, wind, word }.
  var COL = 52, LINE_H = 56;
  var placeHour = function () { return new Date().getHours(); }; // replaced by the place's own clock once data arrives
  function hourChart(items, label, startIdx) {
    var hours = items.filter(function (h) { return h.temp !== null && h.temp !== undefined; });
    var scroller = el("div", "hour-scroll");
    scroller.setAttribute("role", "region");
    scroller.setAttribute("aria-label", tx("{day}, every hour. Scroll sideways.", { day: label }));
    scroller.tabIndex = 0;
    if (!hours.length) return scroller;
    var track = el("div", "hour-track");
    track.style.width = hours.length * COL + "px";

    var times = el("div", "hour-cols hour-times");
    hours.forEach(function (h) {
      var t = el("span", "hour-time" + (h.now ? " now" : ""), h.now ? tx("Now") : h.time);
      t.setAttribute("aria-hidden", "true");
      times.appendChild(t);
    });
    track.appendChild(times);

    var temps = hours.map(function (h) { return h.temp; });
    var hi = Math.max.apply(null, temps), lo = Math.min.apply(null, temps), span = Math.max(hi - lo, 4);
    var mid = (hi + lo) / 2;
    function y(t) { return Math.round(LINE_H / 2 - ((t - mid) / span) * (LINE_H - 30)) + 8; }
    var NS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "hour-line");
    svg.setAttribute("width", hours.length * COL);
    svg.setAttribute("height", LINE_H + 8);
    svg.setAttribute("aria-hidden", "true");
    var poly = document.createElementNS(NS, "polyline");
    poly.setAttribute("points", hours.map(function (h, i) { return (i * COL + COL / 2) + "," + y(h.temp); }).join(" "));
    svg.appendChild(poly);
    hours.forEach(function (h, i) {
      var cx = i * COL + COL / 2, cy = y(h.temp);
      var dot = document.createElementNS(NS, "circle");
      dot.setAttribute("cx", cx); dot.setAttribute("cy", cy); dot.setAttribute("r", 3.5);
      svg.appendChild(dot);
      var txt = document.createElementNS(NS, "text");
      txt.setAttribute("x", cx); txt.setAttribute("y", cy - 8);
      txt.textContent = Math.round(h.temp) + "°";
      svg.appendChild(txt);
    });
    track.appendChild(svg);

    var cols = el("div", "hour-cols");
    var maxMm = Math.max(2, Math.max.apply(null, hours.map(function (h) { return h.mm || 0; })));
    hours.forEach(function (h) {
      var mm = h.mm >= 0.1 ? Math.round(h.mm * 10) / 10 : 0;
      var col = el("div", "hour-col" + (h.now ? " now" : ""));
      col.setAttribute("role", "group");
      col.setAttribute("aria-label", (h.now ? tx("Now") : h.time) + ": " + spokenWeather(h.word, h.wind, h.fog) + ", " +
        tx("{n} degrees", { n: Math.round(h.temp) }) + ", " + tx("{n} millimetres", { n: mm }) + ", " + tx("wind") + " " +
        (h.wind === null || h.wind === undefined ? tx("unknown") : tx("{n} metres per second", { n: h.wind })));
      col.appendChild(weatherIcon(h.word, h.isDay, h.wind, "hour-icon", h.fog));
      var barBox = el("div", "rain-bar-box"); barBox.setAttribute("aria-hidden", "true");
      if (mm > 0) {
        var bar = el("div", "rain-bar");
        bar.style.height = Math.max(3, Math.round((mm / maxMm) * 100)) + "%";
        barBox.appendChild(bar);
      }
      col.appendChild(barBox);
      var r = el("span", "hour-small hour-rain" + (mm >= 1 ? " wet" : ""), mm + " mm"); r.setAttribute("aria-hidden", "true");
      col.appendChild(r);
      var wd = el("span", "hour-small", h.wind === null || h.wind === undefined ? "– m/s" : h.wind + " m/s"); wd.setAttribute("aria-hidden", "true");
      col.appendChild(wd);
      cols.appendChild(col);
    });
    track.appendChild(cols);
    scroller.appendChild(track);
    // Jump straight to the start column, never smooth-scrolled (iPhone taps).
    var idx = Math.min(startIdx || 0, hours.length - 1);
    requestAnimationFrame(function () { scroller.scrollLeft = idx * COL; });

    // A chart that runs past midnight gets a day label above it that follows the scroll,
    // so it always names the day you're looking at ("Thu 5 Nov" → "Fri 6 Nov").
    var days = hours.map(function (h) { return h.day; });
    var multiDay = days[0] && days.some(function (d) { return d !== days[0]; });
    var wrap = el("div", "hour-chart");
    var top = el("div", "hour-top" + (multiDay ? "" : " only-nav"));
    var dayEl = el("p", "hour-day", multiDay ? days[idx] : "");
    if (multiDay) dayEl.setAttribute("aria-live", "polite");
    function follow() {
      if (!multiDay) return;
      // The day of the column in the middle of what's showing.
      var mid = Math.floor((scroller.scrollLeft + scroller.clientWidth / 2) / COL);
      var d = days[Math.max(0, Math.min(days.length - 1, mid))];
      if (dayEl.textContent !== d) dayEl.textContent = d;
    }
    scroller.addEventListener("scroll", follow, { passive: true });
    requestAnimationFrame(follow);
    top.appendChild(dayEl);

    // Earlier / later buttons for a mouse, which can't swipe sideways. Shown only where the
    // pointer is a mouse or trackpad (CSS), so phones keep the plain swipe.
    var nav = el("div", "hour-nav");
    [["‹", tx("Earlier hours"), -1], ["›", tx("Later hours"), 1]].forEach(function (b) {
      var btn = el("button", "hour-nav-btn", b[0]);
      btn.type = "button";
      btn.setAttribute("aria-label", b[1]);
      btn.addEventListener("click", function () {
        var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        scroller.scrollBy({ left: b[2] * Math.max(COL, Math.floor(scroller.clientWidth / COL) - 1) * COL, behavior: still ? "auto" : "smooth" });
      });
      nav.appendChild(btn);
    });
    function edges() {
      nav.children[0].disabled = scroller.scrollLeft <= 2;
      nav.children[1].disabled = scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 2;
    }
    scroller.addEventListener("scroll", edges, { passive: true });
    requestAnimationFrame(edges);
    top.appendChild(nav);

    wrap.appendChild(top);
    wrap.appendChild(scroller);
    return wrap;
  }

  // A tapped day: starts at now (today) or 06 (other days).
  function hourPanel(day) {
    var panel = el("div", "day-hours");
    var d = parseDate(day.date);
    var name = FULL[(d.getUTCDay() + 6) % 7] + " " + d.getUTCDate();
    panel.appendChild(el("p", "day-hours-title", tx("{day}, hour by hour", { day: name })));
    var nowHour = day.today ? placeHour() : -1;
    var items = day.hours.filter(function (h) { return h.temp !== null; }).map(function (h) {
      return { time: pad(h.hour), now: h.hour === nowHour, temp: h.temp, mm: h.mm, wind: h.wind, word: h.word, isDay: h.day, fog: h.fog, hour: h.hour };
    });
    var startHour = nowHour >= 0 ? Math.max(0, nowHour - 1) : 6, idx = 0;
    items.forEach(function (h, i) { if (h.hour <= startHour) idx = i; });
    panel.appendChild(hourChart(items, name, idx));
    return panel;
  }

  var SURE = ["", tx("less sure"), tx("fairly sure"), tx("sure")];

  function renderWeeks(days, observedAt) {
    weeksEl.textContent = "";
    [tx("This week"), tx("Next week"), tx("In two weeks")].forEach(function (title, w) {
      var week = days.slice(w * 7, w * 7 + 7);
      var open = selected[w] || null;
      var start = parseDate(week[0].date), end = parseDate(week[6].date);

      var card = el("article", "card tight week-card");
      var head = el("div", "week-head");
      head.appendChild(el("h2", "title", title));
      head.appendChild(el("span", "week-dates", "v" + isoWeek(start) + " · " + start.getUTCDate() + " " + MONTHS[start.getUTCMonth()] +
        "–" + end.getUTCDate() + " " + MONTHS[end.getUTCMonth()]));
      card.appendChild(head);

      var table = el("table", "week");
      var cap = el("caption", "sr-only", title);
      table.appendChild(cap);
      var thead = el("thead"), hr = el("tr");
      var classes = week.map(function (d) { return d.today ? "today-col" : d.past ? "past" : d.empty ? "beyond" : ""; });

      var ths = [], btns = [], cols = week.map(function () { return []; });
      var slot = el("div", "day-hours-slot"); // where the open day's hours go

      // Open or close a day in place: nothing is rebuilt, so the tapped button stays put.
      function setOpen(date, how) {
        open = date;
        selected[w] = date;
        week.forEach(function (d, i) {
          var on = open === d.date;
          btns[i].setAttribute("aria-pressed", on ? "true" : "false");
          ths[i].classList.toggle("picked", on);
          cols[i].forEach(function (td) { td.classList.toggle("picked", on); });
        });
        slot.textContent = "";
        var pickNow = week.filter(function (d) { return d.date === open && !d.empty; })[0];
        if (pickNow && pickNow.hours) {
          slot.appendChild(hourPanel(pickNow));
          if (how) showWhole(slot);
        }
      }

      // Top-left corner above the row icons: empty and see-through, so the header band starts at Monday.
      var corner = el("th", "row-icon"); corner.setAttribute("aria-hidden", "true");
      hr.appendChild(corner);
      week.forEach(function (d, i) {
        var th = el("th"); th.scope = "col";
        var dd = parseDate(d.date);
        var btn = el("button", "day-btn");
        btn.type = "button";
        btn.disabled = !!d.empty;
        btn.setAttribute("aria-pressed", open === d.date ? "true" : "false");
        btn.setAttribute("aria-label", FULL[i] + " " + dd.getUTCDate() + (d.empty ? "" : tx(", show hours")));
        // Today says so in words, not only with the indigo fill (never colour alone).
        btn.appendChild(el("span", "dow", d.today ? tx("Today") : DOW[i]));
        if (d.today) th.setAttribute("aria-current", "date");
        btn.appendChild(el("span", "date", String(dd.getUTCDate())));
        btn.addEventListener("click", function () {
          setOpen(open === d.date ? null : d.date, "tap");
        });
        th.className = (d.today ? "today" : d.past ? "past" : "") + (open === d.date ? " picked" : "");
        th.appendChild(btn);
        hr.appendChild(th);
        ths.push(th); btns.push(btn);
      });
      thead.appendChild(hr);
      table.appendChild(thead);

      var tbody = el("tbody");
      // No visible row labels (the legend under the table explains them);
      // each cell tells screen readers what it holds instead.
      // Each row starts with one of Ellen's drawings (or a word); tapping it shows the row's name.
      // Screen readers already get the name from every cell, so the icon is hidden from them.
      function row(label, fn, spoken, icon, name) {
        var tr = el("tr");
        var lab = el("th", "row-icon");
        lab.setAttribute("aria-hidden", "true");
        if (icon) {
          var b = el("button", "row-name"); b.type = "button"; b.tabIndex = -1; b.title = name;
          var im = el("img"); im.src = "icons/w/" + icon + ".png"; im.alt = ""; im.decoding = "async";
          b.appendChild(im);
          var tip = el("span", "row-tip", name); tip.hidden = true;
          b.addEventListener("click", function (e) {
            e.stopPropagation();
            var show = tip.hidden;
            document.querySelectorAll(".row-tip").forEach(function (t) { t.hidden = true; });
            tip.hidden = !show;
          });
          lab.appendChild(b); lab.appendChild(tip);
        } else if (name) {
          lab.appendChild(el("span", "row-word", name));
        }
        tr.appendChild(lab);
        week.forEach(function (d, i) {
          var cls = classes[i] + (open === d.date ? " picked" : "");
          var td = d.empty ? cell("–", cls) : cell(fn(d), cls);
          td.setAttribute("aria-label", d.empty ? label + ": " + tx("no forecast yet") : label + ": " + spoken(d));
          // Tapping anywhere in a day's column opens it too, not just its date (Ellen's phone test:
          // her taps landed on the numbers). The date button stays the keyboard/screen-reader control.
          if (!d.empty) {
            td.classList.add("tappable");
            td.addEventListener("click", function () { setOpen(open === d.date ? null : d.date, "tap"); });
          }
          tr.appendChild(td);
          cols[i].push(td);
        });
        tbody.appendChild(tr);
      }
      row(tx("Weather"), function (d) { return weatherIcon(d.word, true, d.wind, "week-icon", d.fog); },
        function (d) { return spokenWeather(d.word, d.wind, d.fog); }, null, null);
      row(tx("Temperature"), function (d) {
        var f = document.createDocumentFragment();
        f.appendChild(el("span", "week-hi", Math.round(d.hi) + "°"));
        f.appendChild(el("span", "week-lo", Math.round(d.lo) + "°"));
        return f;
      }, function (d) { return tx("high {hi}, low {lo} degrees", { hi: Math.round(d.hi), lo: Math.round(d.lo) }); },
        "change", tx("Warmest (top) and coldest (bottom), °C"));
      row(tx("Rain"), function (d) {
        if (d.mm === null || d.mm === undefined) return "–";
        var s = el("span", d.mm >= 1 ? "wet" : "", String(d.mm >= 0.1 ? (d.mm >= 10 ? Math.round(d.mm) : d.mm) : 0));
        return s;
      }, function (d) { return d.mm === null || d.mm === undefined ? tx("unknown") : tx("{n} millimetres", { n: d.mm >= 0.1 ? d.mm : 0 }); },
        "rain", tx("Rain, mm (bold from 1 mm)"));
      row(tx("Wind"), function (d) { return d.wind === null ? "–" : String(d.wind); },
        function (d) { return d.wind === null ? tx("unknown") : tx("{n} metres per second", { n: d.wind }); }, "wind", tx("Wind, m/s"));
      // Highest UV of the day. Ringed from 3, the level where sun care starts (same as the UV card on
      // "What usually happens"). Past days have none: the station doesn't measure UV.
      row("UV", function (d) {
        if (d.uv === null || d.uv === undefined) return "–";
        return el("span", "uvn" + (d.uv >= 3 ? " uv-hi" : ""), String(Math.round(d.uv)));
      }, function (d) {
        return d.uv === null || d.uv === undefined ? tx("unknown") : Math.round(d.uv) + (d.uv >= 3 ? tx(", time for sun care") : "");
      }, "uv", tx("Highest UV (ringed from 3)"));
      row(tx("How sure"), function (d) {
        // Past days get a ✓ (measured), so "past" never rests on the grey alone; the note names the station.
        // A day that's over has nothing to be unsure about: "–", and the note under the card says it was measured.
        if (d.sure === null || d.sure === undefined) return d.past ? "–" : "";
        var s = el("span", "sure");
        s.setAttribute("aria-label", SURE[d.sure]);
        s.appendChild(el("span", "sure-on", "●".repeat(d.sure)));
        s.appendChild(el("span", "sure-off", "○".repeat(3 - d.sure))); // hollow, not just paler
        return s;
      }, function (d) { return d.sure ? SURE[d.sure] : tx("measured"); }, null, tx("how sure"));
      table.appendChild(tbody);
      card.appendChild(table);


      card.appendChild(slot);
      setOpen(open, null); // restore an open day after new data arrives, without scrolling

      weeksEl.appendChild(card);
    });
  }

  // Jump only as far as needed to show a just-opened day's hours in full. An instant jump
  // on purpose: on iPhone, a smooth programmatic scroll can leave taps landing in the wrong
  // place until you scroll by hand.
  function showWhole(node) {
    var r = node.getBoundingClientRect();
    var below = r.bottom - (window.innerHeight - 12);
    if (below > 0) window.scrollBy(0, Math.min(below, Math.max(0, r.top - 12)));
  }

  renderWeeks(placeholderDays(), null);

  // ---- Forecast: right now, today hour by hour, the rain line -----------
  var HOUR = 3600 * 1000;

  var nowCard = {
    temp: document.querySelector(".now-temp"),
    chip: document.querySelector(".now-text .chip"),
    line: document.querySelector(".now-line"),
    sub: document.querySelector(".now-sub")
  };
  var rainToggle = document.querySelector(".rain-toggle");
  var rainPanel = document.getElementById("rain-detail");
  var rainLabel = rainToggle.querySelector("span");
  var rainChevron = rainToggle.querySelector("[aria-hidden]");

  rainToggle.addEventListener("click", function () {
    var open = rainToggle.getAttribute("aria-expanded") !== "true";
    rainToggle.setAttribute("aria-expanded", open ? "true" : "false");
    rainPanel.hidden = !open;
    rainChevron.textContent = open ? "▲" : "▼";
  });

  // Local clock and calendar day at the place, whatever the visitor's own time zone is.
  function placeClock(tz) {
    var fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23"
    });
    return function (t) {
      var p = {};
      fmt.formatToParts(new Date(t)).forEach(function (x) { p[x.type] = x.value; });
      return { day: p.year + "-" + p.month + "-" + p.day, hour: Number(p.hour), hh: p.hour };
    };
  }

  // Visit counter for Ellen's project board: one count per browser per day, nothing else.
  // The date is remembered in this browser only; the server just adds 1 to today's number.
  (function countVisit() {
    try {
      var day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(new Date());
      if (localStorage.getItem("ellenial-weather-counted") === day) return;
      localStorage.setItem("ellenial-weather-counted", day);
      if (navigator.sendBeacon) navigator.sendBeacon("/api/visit");
      else fetch("/api/visit", { method: "POST", keepalive: true }).catch(function () {});
    } catch (e) { /* private mode or storage off: skip counting rather than count every load */ }
  })();

  var WORDS = { THUNDER: "Thundery", DRIZZLE: "Drizzly", SLEET: "Sleety", SUN: "Sunny", CLEAR: "Clear", MIX: "Partly cloudy", CLOUDY: "Grey", RAIN: "Wet", SNOW: "Snowy", WIND: "Windy" };

  function feel(temp) {
    if (temp <= 0) return tx("frosty");
    if (temp <= 5) return tx("cold");
    if (temp <= 12) return tx("mild");
    if (temp <= 20) return tx("pleasant");
    return tx("warm");
  }

  function deg(x) { return Math.round(x) + "°"; }
  function mmText(x) { return x === null || x === undefined ? "– mm" : (x >= 0.1 ? x : 0) + " mm"; }
  function isRainy(h) { return h.mm !== null && h.rainShare !== null && h.rainShare >= 0.5 && h.mm >= 0.1; }

  function rainSummary(windowHours, clock, tonight) {
    var rainy = windowHours.filter(isRainy);
    if (!rainy.length) {
      var maybe = windowHours.some(function (h) { return h.rainShare !== null && h.rainShare >= 0.3; });
      return maybe ? tx("probably dry, a small chance of a shower") : tx("dry");
    }
    var most = Math.max.apply(null, rainy.map(function (h) { return h.mm; }));
    var strength = most < 1 ? tx("light") : most < 4 ? tx("moderate") : tx("heavy");
    var first = rainy[0];
    if (first.t === windowHours[0].t) {
      // Raining now: say until when the first wet spell lasts.
      var end = first.t;
      for (var i = 0; i < windowHours.length && isRainy(windowHours[i]); i++) end = windowHours[i].t + HOUR;
      return i >= windowHours.length ? (tonight ? tx("{strength}, on and off all night", { strength: strength }) : tx("{strength}, on and off all day", { strength: strength }))
        : tx("{strength} now, until about {time}", { strength: strength, time: clock(end).hh + ":00" });
    }
    return tx("{strength}, likely from {time}", { strength: strength, time: clock(first.t).hh + ":00" });
  }

  function render(data) {
    var clock = placeClock(data.place.timezone);
    var nowT = Date.now();
    var hours = data.hours;
    var byT = {};
    hours.forEach(function (h) { byT[h.t] = h; });

    var slot = Math.floor(nowT / HOUR) * HOUR;
    var now = byT[slot] || hours.filter(function (h) { return h.t <= nowT; }).pop() || hours[0];
    var local = clock(nowT);

    // Right now
    nowCard.temp.textContent = deg(now.temp);
    nowCard.chip.textContent = "";
    nowCard.chip.appendChild(weatherIcon(now.word, now.day, now.wind, "now-icon", now.fog));
    nowCard.line.textContent = (isFoggy(now.word, now.fog) ? tx("Foggy") : tx(WORDS[now.word] || "Changeable") + (isBreezy(now.word, now.wind) ? tx(", breezy") : "")) + tx(" and ") + feel(now.temp) +
      (now.wind !== null ? " · " + now.wind + "\u00a0m/s" : "");

    var todayHours = hours.filter(function (h) { return clock(h.t).day === local.day; });
    var todayDay = (data.days || []).filter(function (d) { return d.today && !d.empty; })[0];
    var temps = todayDay ? [todayDay.hi, todayDay.lo] : todayHours.map(function (h) { return h.temp; });
    var ahead = todayHours.filter(function (h) { return h.t >= slot; });
    var sure = ahead.length ? ahead.reduce(function (a, h) { return a + h.sure; }, 0) / ahead.length : now.sure;
    var agree = sure >= 2.5 ? tx("forecasts agree") : sure >= 1.5 ? tx("forecasts mostly agree") : tx("forecasts differ");
    nowCard.sub.textContent = temps.length
      ? tx("High {hi} · low {lo}", { hi: deg(Math.max.apply(null, temps)), lo: deg(Math.min.apply(null, temps)) }) + " · " + agree
      : agree;

    // Today hour by hour: every hour of today and on through the next 24, opening at now.
    var until = slot + 24 * HOUR, nowIdx = 0;
    var items = hours.filter(function (h) { return h.t <= until && h.temp !== null && h.temp !== undefined; }).map(function (h, i) {
      var c = clock(h.t);
      if (h.t === slot) nowIdx = i;
      var nextDay = c.day !== local.day && c.hour === 0;
      var cd = parseDate(c.day);
      return { time: nextDay ? DOW[(cd.getUTCDay() + 6) % 7] : c.hh, now: h.t === slot, temp: h.temp, mm: h.mm, wind: h.wind, word: h.word, isDay: h.day, fog: h.fog,
        day: DOW[(cd.getUTCDay() + 6) % 7] + " " + cd.getUTCDate() + " " + MONTHS[cd.getUTCMonth()] };
    });
    hoursEl.textContent = "";
    hoursEl.appendChild(hourChart(items, tx("Today"), Math.max(0, nowIdx - 1)));

    // Rain line: rest of today, or tonight once it's evening.
    var evening = local.hour >= 18;
    var windowHours = hours.filter(function (h) {
      if (h.t < slot) return false;
      return evening ? h.t < slot + 12 * HOUR : clock(h.t).day === local.day;
    });
    var when = evening ? "tonight" : "today"; // stays English here: it picks the right line in sv.js
    rainLabel.innerHTML = "<b></b> ";
    rainLabel.querySelector("b").textContent = tx("Rain " + when + ":");
    rainLabel.appendChild(document.createTextNode(" " + rainSummary(windowHours, clock, evening)));
    rainToggle.disabled = false;

    // One dot per forecast: filled when that forecast sees rain in the window.
    var dotsEl = document.getElementById("rain-dots");
    dotsEl.textContent = "";
    var seeing = 0, counted = 0;
    data.sources.filter(function (s) { return s.ok; }).forEach(function (s) {
      var has = false, total = 0;
      windowHours.forEach(function (h) {
        var v = h.mmBySource && h.mmBySource[s.id];
        if (v !== undefined) { has = true; total += v; }
      });
      if (!has) return;
      counted++;
      var wet = total >= 0.2;
      if (wet) seeing++;
      var dot = document.createElement("span");
      dot.className = "rain-dot" + (wet ? " on" : "");
      dot.title = s.name + (wet ? tx(": rain, about {mm} mm", { mm: Math.round(total * 10) / 10 }) : tx(": dry"));
      dotsEl.appendChild(dot);
    });
    var totalMm = windowHours.reduce(function (a, h) { return a + (h.mm || 0); }, 0);
    document.getElementById("rain-text").textContent = seeing
      ? tx("{n} of {all} forecasts see rain " + when + ", about {mm} mm in total.", { n: seeing, all: counted, mm: Math.round(totalMm * 2) / 2 || 0.5 })
      : tx("None of the {all} forecasts see rain " + when + ".", { all: counted });

    document.getElementById("loading").hidden = true;
    observedSlow = !!data.observedSlow;
    placeHour = function () { return clock(Date.now()).hour; };
    if (data.days && data.days.length === 21) renderWeeks(data.days, data.observedAt);
  }

  // When something can't be reached: Ellen's puzzled cloud instead of a bare line of text.
  function oops(target, text) {
    target.textContent = "";
    target.classList.add("oops");
    var img = el("img", "oops-cloud"); img.src = "icons/w/oops.png"; img.alt = "";
    target.appendChild(img);
    target.appendChild(el("span", "", text));
  }
  window.EllenialOops = oops; // usually.js uses the same

  function fail() {
    nowCard.temp.textContent = ""; // "–°" next to the cloud only looked broken
    nowCard.line.textContent = tx("The forecasts couldn't be reached");
    nowCard.sub.textContent = tx("Try again in a little while.");
    nowCard.chip.textContent = "";
    var sad = el("img", "now-icon"); sad.src = "icons/w/oops.png"; sad.alt = "";
    nowCard.chip.appendChild(sad);
    document.getElementById("loading").hidden = true; // Right now already says it, with the cloud
  }

  // Load the forecast for the chosen place; a newer load wins if the place changes mid-way.
  var loadSeq = 0;
  function load() {
    var place = window.EllenialPlace.get(), mine = ++loadSeq;
    // Forecasts are shared per 0.1° (about 11 km); the server only answers rounded addresses.
    var lat = Math.round(place.lat * 10) / 10 || 0, lon = Math.round(place.lon * 10) / 10 || 0;
    fetch("/api/forecast?lat=" + lat + "&lon=" + lon)
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (data) { if (mine === loadSeq) render(data); })
      .catch(function () { if (mine === loadSeq) fail(); });
  }

  window.EllenialPlace.onChange(function () {
    var loading = document.getElementById("loading");
    if (loading.classList.contains("oops") || !loading.querySelector(".load-text")) {
      // After an error the box holds the puzzled cloud; put the sun and cloud back.
      loading.classList.remove("oops");
      loading.textContent = "";
      var art = el("span", "load-art"); art.setAttribute("aria-hidden", "true");
      var sun = el("img", "load-sun"); sun.src = "icons/w/sun.png"; sun.alt = "";
      var cloud = el("img", "load-cloud"); cloud.src = "icons/w/cloudy.png"; cloud.alt = "";
      art.appendChild(sun); art.appendChild(cloud);
      loading.appendChild(art); loading.appendChild(el("span", "load-text"));
    }
    loading.querySelector(".load-text").textContent = tx("Fetching six forecasts…");
    loading.hidden = false;
    nowCard.temp.textContent = "–°";
    nowCard.line.textContent = tx("Fetching the forecasts…");
    nowCard.sub.textContent = tx("High {hi} · low {lo}", { hi: "–", lo: "–" });
    hoursEl.textContent = "";
    rainToggle.disabled = true;
    renderWeeks(placeholderDays(), null);
    load();
  });

  // Close an open row name when tapping anywhere else.
  document.addEventListener("click", function () {
    document.querySelectorAll(".row-tip").forEach(function (t) { t.hidden = true; });
  });

  load();
})();
