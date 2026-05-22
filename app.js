/* ============================================================
   FREE NYC SUMMER 2026 — CALENDAR APP
   ============================================================ */

(function () {
  "use strict";

  /* ---------- Category config ---------- */
  var CATS = {
    theater:  { label: "Theater",       emoji: "🎭", color: "var(--c-theater)"  },
    concert:  { label: "Concerts",      emoji: "🎵", color: "var(--c-concert)"  },
    dance:    { label: "Dance & Social",emoji: "💃", color: "var(--c-dance)"    },
    movies:   { label: "Outdoor Movies",emoji: "🎬", color: "var(--c-movies)"   },
    worldcup: { label: "World Cup",     emoji: "⚽", color: "var(--c-worldcup)" },
    fitness:  { label: "Fitness",       emoji: "🧘", color: "var(--c-fitness)"  },
    outdoors: { label: "Outdoors",      emoji: "🚣", color: "var(--c-outdoors)" },
    festival: { label: "Festivals",     emoji: "🎉", color: "var(--c-festival)" }
  };
  var CAT_ORDER = ["theater","concert","dance","movies","worldcup","fitness","outdoors","festival"];

  var WEEKDAYS_SHORT = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  var WEEKDAYS_LONG  = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  var MONTHS = ["January","February","March","April","May","June","July",
                "August","September","October","November","December"];

  /* Months available in the view: May–September 2026 */
  var VIEW_MONTHS = [
    { y: 2026, m: 4 },  // May
    { y: 2026, m: 5 },  // June
    { y: 2026, m: 6 },  // July
    { y: 2026, m: 7 },  // August
    { y: 2026, m: 8 }   // September
  ];
  var TODAY_ISO = "2026-05-22";

  /* ---------- State ---------- */
  var monthIndex = 0;                 // index into VIEW_MONTHS
  var activeCats = {};                // {} = all
  var view = "calendar";              // "calendar" | "list"
  var showStarredOnly = false;        // "My Stars" filter on/off
  var starred = loadStarred();        // { eventId: true }, saved in the browser

  /* ---------- Starred events (saved in this browser) ---------- */
  function loadStarred() {
    try {
      var raw = window.localStorage.getItem("nycSummerStarred");
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }
  function saveStarred() {
    try {
      window.localStorage.setItem("nycSummerStarred", JSON.stringify(starred));
    } catch (e) { /* storage unavailable — stars just won't persist */ }
  }
  /* Stars are saved per occurrence (eventId@date), so starring one
     date of a recurring event does not star all of them. Events with
     no date (the "Runs all summer" cards) are starred by plain id. */
  function occKey(id, iso) { return iso ? id + "@" + iso : id; }
  function isStarred(id, iso) { return !!starred[occKey(id, iso)]; }
  function starCount() { return Object.keys(starred).length; }
  function toggleStar(id, iso) {
    var k = occKey(id, iso);
    if (starred[k]) delete starred[k];
    else starred[k] = true;
    saveStarred();
  }
  function afterStarChange() { renderAll(); }

  /* ---------- Date helpers ---------- */
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function toISO(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseISO(s) {
    var p = s.split("-");
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }
  function fmtLong(d) {
    return WEEKDAYS_LONG[d.getDay()] + ", " + MONTHS[d.getMonth()] + " " + d.getDate();
  }
  function fmtMed(d) {
    return WEEKDAYS_SHORT[d.getDay()] + ", " + MONTHS[d.getMonth()].slice(0, 3) + " " + d.getDate();
  }
  function fmtShort(iso) {
    var d = parseISO(iso);
    return MONTHS[d.getMonth()].slice(0, 3) + " " + d.getDate();
  }

  /* ---------- Build occurrences ---------- */
  /* occMap: { "2026-06-09": [eventId, ...] }
     eventDates: { eventId: ["2026-..", ...] sorted } */
  var occMap = {};
  var eventDates = {};
  var eventById = {};

  function addOcc(iso, id) {
    if (!occMap[iso]) occMap[iso] = [];
    if (occMap[iso].indexOf(id) === -1) occMap[iso].push(id);
    if (!eventDates[id]) eventDates[id] = [];
    if (eventDates[id].indexOf(iso) === -1) eventDates[id].push(iso);
  }

  function buildOccurrences() {
    EVENTS.forEach(function (ev) {
      eventById[ev.id] = ev;

      if (ev.dates) {
        ev.dates.forEach(function (iso) { addOcc(iso, ev.id); });
      }
      if (ev.recurring) {
        ev.recurring.forEach(function (rule) {
          var cur = parseISO(rule.from);
          var end = parseISO(rule.to);
          var exclude = rule.exclude || [];
          while (cur <= end) {
            var iso = toISO(cur);
            if (rule.days.indexOf(cur.getDay()) !== -1 && exclude.indexOf(iso) === -1) {
              addOcc(iso, ev.id);
            }
            cur.setDate(cur.getDate() + 1);
          }
        });
      }
    });
    Object.keys(eventDates).forEach(function (id) { eventDates[id].sort(); });
  }

  /* ---------- Filtering ---------- */
  function isCatActive(cat) {
    return Object.keys(activeCats).length === 0 || activeCats[cat];
  }
  function visibleEventsOn(iso) {
    if (iso < TODAY_ISO) return [];          // hide events already in the past
    var ids = occMap[iso] || [];
    return ids
      .map(function (id) { return eventById[id]; })
      .filter(function (ev) { return isCatActive(ev.cat); })
      .filter(function (ev) { return !showStarredOnly || isStarred(ev.id, iso); })
      .sort(function (a, b) {
        if (!!b.highlight - !!a.highlight) return !!b.highlight - !!a.highlight;
        return CAT_ORDER.indexOf(a.cat) - CAT_ORDER.indexOf(b.cat);
      });
  }

  /* ---------- Render: filter chips ---------- */
  function renderFilters() {
    var row = document.getElementById("filter-row");
    row.innerHTML = "";

    var all = document.createElement("button");
    all.className = "chip chip-all" + (Object.keys(activeCats).length === 0 ? " is-active" : "");
    all.type = "button";
    all.textContent = "All plans";
    all.addEventListener("click", function () {
      activeCats = {};
      renderAll();
    });
    row.appendChild(all);

    CAT_ORDER.forEach(function (cat) {
      var c = CATS[cat];
      var chip = document.createElement("button");
      chip.className = "chip" + (activeCats[cat] ? " is-active" : "");
      chip.type = "button";
      chip.style.setProperty("--chip-color", c.color);
      chip.innerHTML = '<span class="dot"></span>' + c.emoji + " " + c.label;
      chip.addEventListener("click", function () {
        if (activeCats[cat]) delete activeCats[cat];
        else activeCats[cat] = true;
        renderAll();
      });
      row.appendChild(chip);
    });
  }

  /* ---------- Render: calendar ---------- */
  function renderWeekdays() {
    var row = document.getElementById("weekday-row");
    row.innerHTML = "";
    WEEKDAYS_SHORT.forEach(function (w) {
      var el = document.createElement("div");
      el.className = "weekday";
      el.textContent = w;
      row.appendChild(el);
    });
  }

  function renderCalendar() {
    var grid = document.getElementById("calendar-grid");
    grid.innerHTML = "";
    var mv = VIEW_MONTHS[monthIndex];
    var first = new Date(mv.y, mv.m, 1);
    var daysInMonth = new Date(mv.y, mv.m + 1, 0).getDate();
    var lead = first.getDay();

    for (var i = 0; i < lead; i++) {
      var blank = document.createElement("div");
      blank.className = "day-cell is-empty";
      grid.appendChild(blank);
    }

    for (var d = 1; d <= daysInMonth; d++) {
      var date = new Date(mv.y, mv.m, d);
      var iso = toISO(date);
      var isPast = iso < TODAY_ISO;
      var cell = document.createElement("div");
      cell.className = "day-cell";
      if (iso === TODAY_ISO) cell.className += " is-today";
      if (isPast) cell.className += " is-past";
      if (!isPast) cell.title = "Click for all events on this day";

      var num = document.createElement("div");
      num.className = "day-num";
      num.textContent = d;
      cell.appendChild(num);

      var evs = visibleEventsOn(iso);
      if (evs.length === 0) cell.className += " has-none";

      var shown = evs.slice(0, 3);
      shown.forEach(function (ev) {
        cell.appendChild(makeEvtButton(ev, iso));
      });
      if (evs.length > 3) {
        var more = document.createElement("button");
        more.className = "more-link";
        more.type = "button";
        more.textContent = "+" + (evs.length - 3) + " more";
        cell.appendChild(more);
      }

      // Clicking a current/upcoming cell opens that day's popup.
      if (!isPast) {
        (function (isoCap) {
          cell.addEventListener("click", function () { openDayModal(isoCap); });
        })(iso);
      }

      grid.appendChild(cell);
    }

    var total = lead + daysInMonth;
    var trail = (7 - (total % 7)) % 7;
    for (var t = 0; t < trail; t++) {
      var tb = document.createElement("div");
      tb.className = "day-cell is-empty";
      grid.appendChild(tb);
    }
  }

  function makeEvtButton(ev, iso) {
    var btn = document.createElement("button");
    var on = isStarred(ev.id, iso);
    btn.className = "evt" + (ev.highlight ? " is-highlight" : "") +
      (on ? " is-starred" : "");
    btn.type = "button";
    btn.style.setProperty("--evt-color", CATS[ev.cat].color);
    var t = ev.time ? '<span class="evt-time">' + shortTime(ev.time) + " · </span>" : "";
    var star = on ? '<span class="evt-star">★</span>' : "";
    btn.innerHTML = star + t + escapeHtml(ev.title);
    btn.title = ev.title;
    btn.addEventListener("click", function (e) {
      e.stopPropagation();           // don't also trigger the day popup
      openEventModal(ev.id, iso, false);
    });
    return btn;
  }

  function shortTime(t) {
    // grab a leading time like "7:00 PM" if present
    var m = t.match(/\d{1,2}(:\d{2})?\s?(AM|PM)/i);
    return m ? m[0] : t;
  }

  /* ---------- Render: list view ---------- */
  function renderList() {
    var wrap = document.getElementById("list-view");
    wrap.innerHTML = "";
    var mv = VIEW_MONTHS[monthIndex];
    var daysInMonth = new Date(mv.y, mv.m + 1, 0).getDate();
    var any = false;

    for (var d = 1; d <= daysInMonth; d++) {
      var iso = toISO(new Date(mv.y, mv.m, d));
      var evs = visibleEventsOn(iso);
      if (evs.length === 0) continue;
      any = true;
      var date = parseISO(iso);

      var head = document.createElement("div");
      head.className = "list-day-head";
      head.innerHTML = MONTHS[date.getMonth()] + " " + date.getDate() +
        ' <span class="dow">· ' + WEEKDAYS_LONG[date.getDay()] + "</span>";
      wrap.appendChild(head);

      evs.forEach(function (ev) {
        wrap.appendChild(makeListItem(ev, iso, false));
      });
    }
    if (!any) {
      var note = document.createElement("p");
      note.className = "empty-note";
      note.textContent = showStarredOnly
        ? "No starred events in " + MONTHS[mv.m] + ". Open an event and tap ☆ to add it to My Stars."
        : "No upcoming events match this filter in " + MONTHS[mv.m] + ". Try another month or category.";
      wrap.appendChild(note);
    }
  }

  function makeListItem(ev, iso, fromDay) {
    var c = CATS[ev.cat];
    var on = isStarred(ev.id, iso);
    var row = document.createElement("div");
    row.className = "list-item";
    row.setAttribute("role", "button");
    row.tabIndex = 0;
    row.style.setProperty("--evt-color", c.color);
    row.innerHTML =
      '<span class="li-emoji">' + c.emoji + "</span>" +
      '<span class="li-main">' +
        '<span class="li-cat">' + c.label + "</span>" +
        '<span class="li-title">' + escapeHtml(ev.title) +
          (ev.highlight ? " ⭐" : "") + "</span>" +
        '<span class="li-meta">' +
          (ev.time ? "🕒 " + escapeHtml(ev.time) + " · " : "") +
          "📍 " + escapeHtml(ev.venue) + ", " + escapeHtml(ev.borough) +
        "</span>" +
      "</span>" +
      '<button class="li-star' + (on ? " is-on" : "") + '" type="button" ' +
        'aria-label="Star this event" aria-pressed="' + (on ? "true" : "false") +
        '">' + (on ? "★" : "☆") + "</button>";

    row.addEventListener("click", function () { openEventModal(ev.id, iso, fromDay); });
    row.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openEventModal(ev.id, iso, fromDay);
      }
    });
    var starBtn = row.querySelector(".li-star");
    starBtn.addEventListener("click", function (e) {
      e.stopPropagation();           // don't open the event modal
      toggleStar(ev.id, iso);
      var nowOn = isStarred(ev.id, iso);
      starBtn.classList.toggle("is-on", nowOn);
      starBtn.textContent = nowOn ? "★" : "☆";
      starBtn.setAttribute("aria-pressed", nowOn ? "true" : "false");
      afterStarChange();
    });
    return row;
  }

  /* ---------- Render: ongoing ---------- */
  function renderOngoing() {
    var grid = document.getElementById("ongoing-grid");
    grid.innerHTML = "";
    EVENTS.filter(function (ev) {
      return ev.ongoing && isCatActive(ev.cat) &&
        (!showStarredOnly || isStarred(ev.id));
    }).forEach(function (ev) {
      var c = CATS[ev.cat];
      var card = document.createElement("button");
      card.className = "ongoing-card" + (isStarred(ev.id) ? " is-starred" : "");
      card.type = "button";
      card.style.setProperty("--evt-color", c.color);
      var when = ev.span
        ? fmtShort(ev.span.from) + " – " + fmtShort(ev.span.to)
        : (ev.time || "All summer");
      card.innerHTML =
        '<div class="oc-emoji">' + c.emoji +
          (isStarred(ev.id) ? ' <span class="oc-star">★</span>' : "") + "</div>" +
        '<div class="oc-title">' + escapeHtml(ev.title) + "</div>" +
        '<div class="oc-when">' + escapeHtml(when) + " · " + escapeHtml(ev.borough) + "</div>";
      card.addEventListener("click", function () { openEventModal(ev.id); });
      grid.appendChild(card);
    });
  }

  /* ---------- Schedule text for the modal ---------- */
  function scheduleText(ev) {
    var parts = [];
    if (ev.span) {
      parts.push("Runs " + fmtShort(ev.span.from) + " – " + fmtShort(ev.span.to) + ", 2026");
    }
    if (ev.recurring) {
      ev.recurring.forEach(function (rule) {
        var dayNames = rule.days.slice().sort().map(function (n) {
          return WEEKDAYS_LONG[n] + "s";
        }).join(" & ");
        parts.push(dayNames + ", " + fmtShort(rule.from) + " – " + fmtShort(rule.to));
      });
    }
    if (ev.dates && !ev.span && !ev.recurring) {
      if (ev.dates.length === 1) {
        parts.push(fmtLong(parseISO(ev.dates[0])));
      } else {
        parts.push(ev.dates.length + " dates — see below");
      }
    } else if (ev.dates && (ev.span || ev.recurring)) {
      parts.push("Plus " + ev.dates.length + " added date" + (ev.dates.length > 1 ? "s" : ""));
    }
    return parts.join(" · ");
  }

  function allDatesList(ev) {
    var ds = (eventDates[ev.id] || []).slice().sort();
    if (ds.length === 0) return "";
    if (ds.length === 1) return ""; // already shown
    if (ds.length <= 14) {
      return ds.map(fmtShort).join("  ·  ");
    }
    return ds.length + " dates, " + fmtShort(ds[0]) + " through " + fmtShort(ds[ds.length - 1]);
  }

  /* ---------- Modal ---------- */
  var overlay = document.getElementById("modal-overlay");
  var modalBody = document.getElementById("modal-body");

  function starLabel(id, occIso) {
    var on = isStarred(id, occIso);
    if (occIso) {
      var when = fmtMed(parseISO(occIso));
      return on ? "★ Starred for " + when + " — tap to remove"
                : "☆ Star this date — " + when;
    }
    return on ? "★ Starred — tap to remove" : "☆ Add to My Stars";
  }

  function openEventModal(id, occIso, fromDay) {
    var ev = eventById[id];
    if (!ev) return;
    var c = CATS[ev.cat];
    var mapsUrl = "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(ev.address);

    var html =
      '<div class="modal-hero" style="--evt-color:' + c.color + '">' +
        '<div class="mh-emoji">' + c.emoji + "</div>" +
        '<div class="mh-cat">' + c.label +
          (ev.highlight ? " · ⭐ Highlight" : "") + "</div>" +
        "<h3>" + escapeHtml(ev.title) + "</h3>" +
        (ev.unconfirmed
          ? '<span class="modal-tentative">⚠ 2026 date to confirm</span>' : "") +
      "</div>" +
      '<div class="modal-body-inner">' +
        (fromDay && occIso
          ? '<button class="back-link" id="modal-back" type="button">‹ Back to ' +
            escapeHtml(fmtMed(parseISO(occIso))) + "</button>"
          : "") +
        '<button class="star-btn' + (isStarred(id, occIso) ? " is-on" : "") +
          '" id="modal-star" type="button">' + starLabel(id, occIso) +
        "</button>" +
        '<p class="modal-desc">' + escapeHtml(ev.desc) + "</p>" +
        '<div class="modal-meta">' +
          metaRow("📅", "When", scheduleText(ev)) +
          (ev.time ? metaRow("🕒", "Time", ev.time) : "") +
          metaRow("📍", "Where", ev.venue + " — " + ev.neighborhood + ", " + ev.borough) +
          metaRow("💵", "Cost", ev.cost || "Free") +
        "</div>" +
        '<div class="info-block ib-tickets">' +
          '<div class="ib-label">🎟 How to get in</div>' +
          escapeHtml(ev.tickets) +
        "</div>" +
        (ev.ticketsOpen
          ? '<div class="info-block ib-open">' +
              '<div class="ib-label">⏰ When tickets / registration open</div>' +
              escapeHtml(ev.ticketsOpen) +
            "</div>"
          : "") +
        (allDatesList(ev)
          ? '<div class="modal-dates"><strong>All dates:</strong> ' +
            escapeHtml(allDatesList(ev)) + "</div>"
          : "") +
        '<div class="modal-actions">' +
          '<a class="btn btn-map" href="' + mapsUrl + '" target="_blank" rel="noopener">📍 Open in Google Maps</a>' +
          '<a class="btn btn-source" href="' + escapeAttr(ev.url) + '" target="_blank" rel="noopener">↗ Official info</a>' +
        "</div>" +
      "</div>";

    modalBody.innerHTML = html;
    if (fromDay && occIso) {
      var back = document.getElementById("modal-back");
      if (back) back.addEventListener("click", function () { openDayModal(occIso); });
    }
    var mStar = document.getElementById("modal-star");
    mStar.addEventListener("click", function () {
      toggleStar(id, occIso);
      mStar.classList.toggle("is-on", isStarred(id, occIso));
      mStar.textContent = starLabel(id, occIso);
      afterStarChange();
    });
    showModal();
  }

  function openDayModal(iso) {
    var date = parseISO(iso);
    var evs = visibleEventsOn(iso);
    var html =
      '<div class="modal-hero" style="--evt-color:var(--accent)">' +
        '<div class="mh-emoji">📅</div>' +
        '<div class="mh-cat">' + evs.length + " free plan" + (evs.length !== 1 ? "s" : "") + "</div>" +
        "<h3>" + fmtLong(date) + "</h3>" +
      "</div>" +
      '<div class="modal-body-inner" id="day-modal-list"></div>';
    modalBody.innerHTML = html;
    var list = document.getElementById("day-modal-list");
    if (evs.length === 0) {
      list.innerHTML = '<p class="empty-note">No scheduled free events on this day' +
        (Object.keys(activeCats).length ? " for this filter" : "") +
        '. Many things — Governors Island, free pools, kayaking — run all summer; ' +
        'see the "Runs all summer" section below.</p>';
    } else {
      evs.forEach(function (ev) {
        list.appendChild(makeListItem(ev, iso, true));
      });
    }
    showModal();
  }

  function metaRow(icon, label, value) {
    return '<div class="meta-row">' +
      '<span class="mr-icon">' + icon + "</span>" +
      "<span><span class=\"mr-label\">" + label + "</span>" +
      '<span class="mr-value">' + escapeHtml(value) + "</span></span></div>";
  }

  function showModal() {
    overlay.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    modalBody.parentElement.scrollTop = 0;
  }
  function closeModal() {
    overlay.classList.add("hidden");
    document.body.style.overflow = "";
  }

  /* ---------- Helpers ---------- */
  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function escapeAttr(s) { return escapeHtml(s); }

  /* ---------- Month nav ---------- */
  function renderMonthLabel() {
    var mv = VIEW_MONTHS[monthIndex];
    document.getElementById("month-label").textContent = MONTHS[mv.m] + " " + mv.y;
    document.getElementById("prev-month").disabled = monthIndex === 0;
    document.getElementById("next-month").disabled = monthIndex === VIEW_MONTHS.length - 1;
  }

  /* ---------- Stats ---------- */
  function renderStats() {
    document.getElementById("stat-events").textContent = EVENTS.length;
    document.getElementById("stat-dates").textContent = Object.keys(occMap).length;
  }

  /* ---------- My Stars toggle + banner ---------- */
  function updateStarsToggle() {
    var n = starCount();
    var btn = document.getElementById("stars-toggle");
    btn.textContent = (showStarredOnly ? "★" : "☆") + " My Stars" + (n ? " (" + n + ")" : "");
    btn.classList.toggle("is-active", showStarredOnly);

    var banner = document.getElementById("stars-banner");
    if (showStarredOnly) {
      banner.classList.remove("hidden");
      banner.textContent = n
        ? "★ Showing your " + n + " starred event" + (n > 1 ? "s" : "") +
          " — tap “My Stars” again to see everything."
        : "You haven't starred anything yet. Open any event and tap ☆ to build your own calendar.";
    } else {
      banner.classList.add("hidden");
    }
  }

  /* ---------- Master render ---------- */
  function renderAll() {
    renderFilters();
    renderMonthLabel();
    updateStarsToggle();
    if (view === "calendar") {
      document.getElementById("calendar-view").classList.remove("hidden");
      document.getElementById("weekday-row").classList.remove("hidden");
      document.getElementById("list-view").classList.add("hidden");
      renderCalendar();
    } else {
      document.getElementById("calendar-view").classList.add("hidden");
      document.getElementById("list-view").classList.remove("hidden");
      renderList();
    }
    renderOngoing();
  }

  /* ---------- Wire up ---------- */
  function init() {
    buildOccurrences();
    renderStats();
    renderWeekdays();

    document.getElementById("prev-month").addEventListener("click", function () {
      if (monthIndex > 0) { monthIndex--; renderAll(); }
    });
    document.getElementById("next-month").addEventListener("click", function () {
      if (monthIndex < VIEW_MONTHS.length - 1) { monthIndex++; renderAll(); }
    });

    document.getElementById("view-calendar").addEventListener("click", function () {
      view = "calendar";
      this.classList.add("is-active");
      document.getElementById("view-list").classList.remove("is-active");
      renderAll();
    });
    document.getElementById("view-list").addEventListener("click", function () {
      view = "list";
      this.classList.add("is-active");
      document.getElementById("view-calendar").classList.remove("is-active");
      renderAll();
    });

    document.getElementById("stars-toggle").addEventListener("click", function () {
      showStarredOnly = !showStarredOnly;
      renderAll();
    });

    document.getElementById("modal-close").addEventListener("click", closeModal);
    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) closeModal();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeModal();
    });

    renderAll();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
