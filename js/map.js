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
      '<h2>' + (s.name || 'אתר לדוגמה ' + (i + 1)) + '</h2>' +
      '<p class="meta">' + REGIONS[s.r].name + '</p>' +
      (s.desc ? '<p class="desc">' + s.desc + '</p>' : '') +
      '<p class="imp"><b>' + s.years + ' שנות נתונים</b> מחכות להמשך: ספירה אחת שלך מחדשת את הרצף.</p>' +
      '<p class="lbl">ניווט לאתר</p>' + navLinks(s.ll) +
      '<a class="btn pri" target="_blank" rel="noopener" href="' + COUNT_APP_URL + '">כשמגיעים: פתיחת טופס הספירה</a>';
    open();
  }

  function showRoute(i) {
    var r = ROUTES[i];
    var km = routeLength(r.pts) / 1000;
    var minutes = Math.round(km * 35 / 5) * 5;
    body.innerHTML =
      '<div class="tags"><span class="tag">מסלול Pollard</span>' +
      (r.mentor ? '<span class="tag m">יש חונך זמין באזור</span>' : '') + '</div>' +
      '<h2>מסלול לדוגמה ' + (i + 1) + '</h2>' +
      '<p class="meta">' + REGIONS[r.r].name + ' · נוטר בשנים ' + r.years + '</p>' +
      '<div class="stats">' +
        '<div><b>' + (r.pts.length - 1) + '</b><span>קטעים</span></div>' +
        '<div><b>' + km.toFixed(1) + ' ק״מ</b><span>אורך</span></div>' +
        '<div><b>' + minutes + ' דק׳</b><span>הליכה</span></div>' +
      '</div>' +
      '<p class="lbl">ניווט לנקודת ההתחלה</p>' + navLinks(r.pts[0]) +
      '<button type="button" class="btn pri" id="adopt-btn">אני רוצה לאמץ את המסלול</button>' +
      '<p class="note" id="adopt-note" hidden>כאן ייפתח טופס הבקשה (Google Form).</p>';
    document.getElementById('adopt-btn').onclick = function () {
      document.getElementById('adopt-note').hidden = false;
    };
    open();
  }

  function open() { sheet.hidden = false; }
  function close() { sheet.hidden = true; }
  document.getElementById('close').onclick = close;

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
      L.circleMarker(s.ll, { radius: 9, color: '#fff', weight: 3, fillColor: '#1F7A55', fillOpacity: 1 })
        .on('click', function () { showSite(i); })
        .addTo(overlay);
    });
  }

  function drawRoutes() {
    ROUTES.forEach(function (r, i) {
      var click = function () { showRoute(i); };
      L.polyline(r.pts, { color: '#fff', weight: 10, opacity: 1 }).addTo(overlay).on('click', click);
      L.polyline(r.pts, { color: '#C2561A', weight: 5, opacity: 1 }).addTo(overlay).on('click', click);
      if (map.getZoom() >= 14) {
        for (var k = 1; k < r.pts.length; k++) {
          var mid = [(r.pts[k - 1][0] + r.pts[k][0]) / 2, (r.pts[k - 1][1] + r.pts[k][1]) / 2];
          L.marker(mid, { icon: L.divIcon({ className: '', iconSize: [24, 24], iconAnchor: [12, 12],
            html: '<div class="sec">' + k + '</div>' }) }).on('click', click).addTo(overlay);
        }
      }
      L.circleMarker(r.pts[0], { radius: 8, color: '#fff', weight: 3, fillColor: '#C2561A', fillOpacity: 1 })
        .on('click', click).addTo(overlay);
      L.marker(r.pts[0], { icon: L.divIcon({ className: '', iconSize: null, iconAnchor: [-14, 11],
        html: '<span class="start">התחלה</span>' }) }).on('click', click).addTo(overlay);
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
    close();
    render();
  }

  document.getElementById('m-pass').onclick = function () { setMode('pass'); };
  document.getElementById('m-adopt').onclick = function () { setMode('adopt'); };
  map.on('zoomend', render);
  setMode(mode);
})();
