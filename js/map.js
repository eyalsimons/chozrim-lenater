(function () {
  // Base layers (display options)
  var osmAttr = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  var baseLayers = {
    'רחובות': L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: osmAttr }),
    'סימון שבילים': L.tileLayer('https://israelhiking.osm.org.il/Hebrew/Tiles/{z}/{x}/{y}.png', {
      minZoom: 7, maxNativeZoom: 16, maxZoom: 18,
      attribution: '<a href="https://israelhiking.osm.org.il/">Israel Hiking Map</a> (CC BY-NC-SA 3.0), ' + osmAttr }),
    'טופוגרפית': L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
      subdomains: 'abc', maxNativeZoom: 17, maxZoom: 18,
      attribution: osmAttr + ', SRTM | <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)' })
  };

  var map = L.map('map', { minZoom: 6, maxZoom: 18, zoomControl: true, maxBoundsViscosity: 1.0 });
  baseLayers['רחובות'].addTo(map);
  L.control.layers(baseLayers, null, { position: 'topright', collapsed: window.innerWidth < 600 }).addTo(map);

  // Fade everything outside the area shown (outline in js/boundary.js): a light, semi-transparent veil
  map.createPane('mask');
  map.getPane('mask').style.zIndex = 350;
  map.getPane('mask').style.pointerEvents = 'none';
  var world = [[-85, -180], [-85, 180], [85, 180], [85, -180]];
  L.polygon([world, BOUNDARY], { pane: 'mask', stroke: false, fillColor: '#F2F4EE', fillOpacity: 0.62, interactive: false }).addTo(map);
  L.polygon(BOUNDARY, { pane: 'mask', fill: false, color: '#55615A', weight: 1.5, interactive: false }).addTo(map);
  var area = L.latLngBounds(BOUNDARY);
  map.fitBounds(area);
  map.setMinZoom(map.getZoom());
  map.setMaxBounds(area.pad(0.1));

  var overlay = L.layerGroup().addTo(map);
  var mode = location.hash === '#adopt' ? 'adopt' : 'pass';
  var BUBBLE_MAX_ZOOM = 8; // at this zoom and below: one bubble per region

  var sheet = document.getElementById('sheet');
  var body = document.getElementById('sheet-body');
  var listEl = document.getElementById('list');
  var viewBtn = document.getElementById('view-btn');
  var view = 'map';        // 'map' or 'list' (the list exists for pass-by sites only, for now)
  var listRegion = 'all';  // region filter in the list
  var me = null;           // visitor's position for "קרוב אליי": used in the browser only, never sent or stored
  var nearOn = false;
  var listNote = '';
  var sel = null;          // selected site: highlighted on the map and in the list
  var wideMq = window.matchMedia('(min-width: 900px)');
  function isSplit() { return mode === 'pass' && wideMq.matches; } // wide screens: list beside the map

  var ICON_LIST = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>';
  var ICON_MAP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/></svg>';
  var ICON_LOC = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';

  function siteName(i) { return SITES[i].name || 'אתר לדוגמה ' + (i + 1); }
  function routeName(i) { return ROUTES[i].name || 'מסלול לדוגמה ' + (i + 1); }

  function navLinks(ll) {
    var q = ll[0] + ',' + ll[1];
    return '<div class="nav">' +
      '<a class="btn" target="_blank" rel="noopener" href="https://waze.com/ul?ll=' + q + '&navigate=yes">Waze</a>' +
      '<a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + q + '">Google Maps</a>' +
      '</div>';
  }

  function routeLength(pts) {
    var m = 0;
    for (var i = 1; i < pts.length; i++) m += L.latLng(pts[i - 1]).distanceTo(pts[i]);
    return m;
  }

  // Pass-by site card: name, region, optional description, years of data with an invitation
  function showSite(i) {
    var s = SITES[i];
    body.innerHTML =
      '<h2>' + siteName(i) + '</h2>' +
      '<div class="meta-row"><p class="meta">' + REGIONS[s.r].name + '</p>' +
      (view === 'list' && !isSplit() ? '<button type="button" class="onmap" id="onmap">' + ICON_MAP + 'הצגה במפה</button>' : '') + '</div>' +
      (s.desc ? '<p class="desc">' + s.desc + '</p>' : '') +
      '<p class="imp"><b>' + s.years + ' שנות נתונים</b> מחכות להמשך: ספירה אחת שלך מחדשת את הרצף.</p>' +
      '<p class="lbl">ניווט לאתר</p>' + navLinks(s.ll) +
      '<a class="btn pri" target="_blank" rel="noopener" href="' + COUNT_APP_URL + '">כשמגיעים: פתיחת טופס הספירה</a>';
    if (view === 'list' && !isSplit()) document.getElementById('onmap').onclick = function () { showOnMap(i); };
    sel = i;
    render();
    if (isSplit()) {
      renderList();
      var row = listEl.querySelector('.row[data-i="' + i + '"]');
      if (row) row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    open();
  }

  // Fly to a site, keeping it clear of the card (card is at the bottom on phones, at the side in split view)
  function flyToSite(i) {
    var z = Math.max(13, map.getZoom());
    var size = map.getSize();
    var off = isSplit() ? [size.x * 0.15, 0] : [0, size.y * 0.2];
    var p = map.project(SITES[i].ll, z).add(off);
    map.flyTo(map.unproject(p, z), z, { duration: 0.8 });
  }

  // From the list: switch to the map, fly to the site (kept above the card) and reopen its card
  function showOnMap(i) {
    setView('map');
    flyToSite(i);
    showSite(i);
  }

  // Adopt route card: tags, name, region, optional description, years of data with an invitation,
  // sections and length, navigation to the start, adopt button. Adopted routes: label and a short line only.
  function showRoute(i) {
    var r = ROUTES[i];
    var km = routeLength(r.pts) / 1000;
    var html =
      '<div class="tags"><span class="tag">מסלול Pollard</span>' +
      (r.adopted ? '<span class="tag done">מסלול אומץ</span>'
        : (r.mentor ? '<span class="tag m">אפשר לבקש חונך באתר זה</span>' : '')) + '</div>' +
      '<h2>' + routeName(i) + '</h2>' +
      '<p class="meta">' + REGIONS[r.r].name + '</p>' +
      (r.desc ? '<p class="desc">' + r.desc + '</p>' : '');
    if (r.adopted) {
      html += '<p class="imp"><b>' + r.years + ' שנות נתונים</b>, והמסלול כבר אומץ להמשך הניטור. אפשר לבחור מסלול אחר במפה.</p>';
      body.innerHTML = html;
      open();
      return;
    }
    html +=
      '<p class="imp"><b>' + r.years + ' שנות נתונים</b> מחכות להמשך: עונה אחת שלך מחדשת את הרצף.</p>' +
      '<div class="stats">' +
        '<div><b>' + (r.pts.length - 1) + '</b><span>קטעים</span></div>' +
        '<div><b>' + km.toFixed(1) + ' ק״מ</b><span>אורך</span></div>' +
      '</div>' +
      '<p class="lbl">ניווט לנקודת ההתחלה</p>' + navLinks(r.pts[0]) +
      '<button type="button" class="btn pri" id="adopt-btn">אני רוצה לאמץ את המסלול</button>' +
      '<p class="note" id="adopt-note" hidden>כאן ייפתח טופס הבקשה (Google Form).</p>';
    body.innerHTML = html;
    document.getElementById('adopt-btn').onclick = function () {
      document.getElementById('adopt-note').hidden = false;
    };
    open();
  }

  // The floating map/list button hides while a card is open
  function open() { sheet.hidden = false; viewBtn.hidden = true; }
  function close() {
    sheet.hidden = true;
    viewBtn.hidden = mode !== 'pass' || isSplit();
    if (sel !== null) { sel = null; render(); if (isSplit()) renderList(); }
  }
  document.getElementById('close').onclick = close;

  // ---- List view (pass-by sites) ----
  function distKm(a, b) {
    var toR = Math.PI / 180, dLa = (b[0] - a[0]) * toR, dLo = (b[1] - a[1]) * toR;
    var h = Math.sin(dLa / 2) * Math.sin(dLa / 2) +
      Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 2 * 6371 * Math.asin(Math.sqrt(h)); // straight-line distance
  }
  function fmtKm(km) { return (km < 10 ? km.toFixed(1) : Math.round(km)) + ' ק״מ'; }

  function rowHtml(i, km) {
    var s = SITES[i];
    return '<button type="button" class="row' + (i === sel ? ' sel' : '') + '" data-i="' + i + '"><span class="t"><b>' + siteName(i) + '</b>' +
      (km != null ? '<span class="r">' + REGIONS[s.r].name + '</span>' : '') +
      (s.desc ? '<span class="d">' + s.desc + '</span>' : '') +
      '<span class="y">' + s.years + ' שנות נתונים</span></span>' +
      (km != null ? '<span class="km">' + fmtKm(km) + '</span>' : '') +
      '<span class="chev" aria-hidden="true">‹</span></button>';
  }

  function renderList() {
    var idx = SITES.map(function (s, i) { return i; })
      .filter(function (i) { return listRegion === 'all' || SITES[i].r === listRegion; });
    var html = '<div class="list-top"><span class="list-count">' + idx.length + ' אתרים</span>' +
      '<button type="button" class="near" id="near" aria-pressed="' + nearOn + '">' + ICON_LOC + 'קרוב אליי</button></div>' +
      '<div class="chips" role="group" aria-label="סינון לפי אזור">' +
      '<button type="button" class="chip" data-r="all" aria-pressed="' + (listRegion === 'all') + '">הכל</button>' +
      Object.keys(REGIONS).map(function (k) {
        return '<button type="button" class="chip" data-r="' + k + '" aria-pressed="' + (listRegion === k) + '">' + REGIONS[k].name + '</button>';
      }).join('') + '</div>' +
      (listNote ? '<p class="list-note">' + listNote + '</p>' : '');
    if (nearOn && me) {
      // Nearest first, region shown on each row
      idx.map(function (i) { return { i: i, km: distKm(me, SITES[i].ll) }; })
        .sort(function (a, b) { return a.km - b.km; })
        .forEach(function (o) { html += rowHtml(o.i, o.km); });
    } else {
      // Grouped by region (headers only when all regions are shown)
      Object.keys(REGIONS).forEach(function (k) {
        var inReg = idx.filter(function (i) { return SITES[i].r === k; });
        if (!inReg.length) return;
        if (listRegion === 'all') html += '<h3 class="reg-h">' + REGIONS[k].name + ' <span>· ' + inReg.length + '</span></h3>';
        inReg.forEach(function (i) { html += rowHtml(i, null); });
      });
    }
    listEl.innerHTML = html;
  }

  function toggleNear() {
    if (nearOn) { nearOn = false; listNote = ''; renderList(); return; }
    if (!navigator.geolocation) { listNote = 'הדפדפן לא מאפשר לקבל מיקום. אפשר לבחור אזור.'; renderList(); return; }
    listNote = 'מאתרים את המיקום שלך…'; renderList();
    navigator.geolocation.getCurrentPosition(function (pos) {
      me = [pos.coords.latitude, pos.coords.longitude];
      nearOn = true; listNote = ''; renderList();
    }, function () {
      listNote = 'לא הצלחנו לקבל את המיקום. אפשר לבחור אזור.'; renderList();
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  }

  // One click handler for rows, region chips and "קרוב אליי"
  listEl.addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (!t) return;
    if (t.classList.contains('row')) { if (isSplit()) flyToSite(+t.dataset.i); showSite(+t.dataset.i); }
    else if (t.classList.contains('chip')) { listRegion = t.dataset.r; renderList(); listEl.scrollTop = 0; }
    else if (t.id === 'near') toggleNear();
  });

  function setView(v) {
    view = v;
    close();
    applyLayout();
    if (v === 'list') listEl.scrollTop = 0;
    viewBtn.innerHTML = v === 'list' ? ICON_MAP + 'מפה' : ICON_LIST + 'רשימה';
  }

  // Phones: map or list (floating button). Wide screens in pass-by mode: list beside the map.
  function applyLayout() {
    var split = isSplit();
    document.body.classList.toggle('split', split);
    var showList = split || (mode === 'pass' && view === 'list');
    listEl.hidden = !showList;
    if (showList) renderList();
    viewBtn.hidden = mode !== 'pass' || split || !sheet.hidden;
    document.getElementById('map').setAttribute('aria-hidden', showList && !split);
    map.invalidateSize();
  }
  wideMq.addEventListener('change', applyLayout);
  viewBtn.onclick = function () { setView(view === 'list' ? 'map' : 'list'); };

  // Items of the current mode, grouped by region
  function items() {
    return mode === 'pass'
      ? SITES.map(function (s, i) { return { r: s.r, pts: [s.ll], i: i }; })
      : ROUTES.map(function (r, i) { return { r: r.r, pts: r.pts, i: i }; });
  }

  function regionBounds(key) {
    var b = L.latLngBounds([]);
    items().forEach(function (it) { if (it.r === key) it.pts.forEach(function (p) { b.extend(p); }); });
    return b;
  }

  function focusRegion(key) {
    var b = regionBounds(key);
    var maxZ = mode === 'adopt' ? 15 : 13;
    var z = Math.min(maxZ, Math.max(BUBBLE_MAX_ZOOM + 1, map.getBoundsZoom(b.pad(0.3))));
    map.flyTo(b.getCenter(), z, { duration: 0.8 });
  }

  function drawBubbles() {
    var counts = {};
    items().forEach(function (it) { counts[it.r] = (counts[it.r] || 0) + 1; });
    Object.keys(counts).forEach(function (key) {
      var icon = L.divIcon({
        className: '', iconSize: null, iconAnchor: [20, 20],
        html: '<div class="bub"><span class="n">' + counts[key] + '</span><span class="l">' + REGIONS[key].name + '</span></div>'
      });
      L.marker(regionBounds(key).getCenter(), { icon: icon, keyboard: true, title: REGIONS[key].name })
        .on('click', function () { focusRegion(key); })
        .addTo(overlay);
    });
  }

  function drawSites() {
    SITES.forEach(function (s, i) {
      var on = i === sel; // selected site: larger and orange
      L.circleMarker(s.ll, { radius: on ? 12 : 9, color: '#fff', weight: 3, fillColor: on ? '#C2561A' : '#1F7A55', fillOpacity: 1 })
        .on('click', function () { showSite(i); })
        .addTo(overlay);
    });
  }

  // Routes: orange when open for adoption, grey when already adopted
  function drawRoutes() {
    ROUTES.forEach(function (r, i) {
      var col = r.adopted ? '#9AA49D' : '#C2561A';
      var click = function () { showRoute(i); };
      L.polyline(r.pts, { color: '#fff', weight: 10, opacity: 1 }).addTo(overlay).on('click', click);
      L.polyline(r.pts, { color: col, weight: 5, opacity: 1 }).addTo(overlay).on('click', click);
      if (map.getZoom() >= 14) {
        for (var k = 1; k < r.pts.length; k++) {
          var mid = [(r.pts[k - 1][0] + r.pts[k][0]) / 2, (r.pts[k - 1][1] + r.pts[k][1]) / 2];
          L.marker(mid, { icon: L.divIcon({ className: '', iconSize: [24, 24], iconAnchor: [12, 12],
            html: '<div class="sec' + (r.adopted ? ' done' : '') + '">' + k + '</div>' }) }).on('click', click).addTo(overlay);
        }
      }
      L.circleMarker(r.pts[0], { radius: 8, color: '#fff', weight: 3, fillColor: col, fillOpacity: 1 })
        .on('click', click).addTo(overlay);
      L.marker(r.pts[0], { icon: L.divIcon({ className: '', iconSize: null, iconAnchor: [-14, 11],
        html: '<span class="start' + (r.adopted ? ' done' : '') + '">' + (r.adopted ? 'אומץ' : 'התחלה') + '</span>' }) }).on('click', click).addTo(overlay);
    });
  }

  function render() {
    overlay.clearLayers();
    if (map.getZoom() <= BUBBLE_MAX_ZOOM) drawBubbles();
    else if (mode === 'pass') drawSites();
    else drawRoutes();
  }

  function setMode(m) {
    mode = m;
    document.getElementById('m-pass').setAttribute('aria-pressed', m === 'pass');
    document.getElementById('m-adopt').setAttribute('aria-pressed', m === 'adopt');
    if (location.hash !== '#' + m) history.replaceState(null, '', '#' + m);
    if (m !== 'pass' && view === 'list') setView('map');
    close();
    applyLayout();
    render();
  }

  document.getElementById('m-pass').onclick = function () { setMode('pass'); };
  document.getElementById('m-adopt').onclick = function () { setMode('adopt'); };
  map.on('zoomend', render);
  setView('map');
  setMode(mode);
})();
