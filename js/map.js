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
  var view = 'map';        // 'map' or 'list' (phones); wide screens always show both
  var listRegion = 'all';  // region filter in the list
  var me = null;           // visitor's position for "קרוב אליי": used in the browser only, never sent or stored
  var nearOn = false;
  var listNote = '';
  var sel = null;          // selected site or route: highlighted on the map and in the list
  var wideMq = window.matchMedia('(min-width: 1000px) and (min-height: 500px)');
  function isSplit() { return wideMq.matches; } // wide screens: list beside the map
  // From 760 px the card is a box on the right (css/style.css), not a sheet along the bottom
  function sideCard() { return window.innerWidth >= 760 ? 400 : 0; }

  var ICON_LIST = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>';
  var ICON_MAP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/></svg>';
  var ICON_LOC = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';

  function siteName(i) { return SITES[i].name || 'אתר לדוגמה ' + (i + 1); }
  function routeName(i) { return ROUTES[i].name || 'מסלול לדוגמה ' + (i + 1); }

  function accessTxt(o) { return o.access ? '<p class="desc"><b>הערות גישה:</b> ' + o.access + '</p>' : ''; }

  // Items of the current mode: pass-by sites or routes to adopt
  function arr() { return mode === 'pass' ? SITES : ROUTES; }
  function nameOf(i) { return mode === 'pass' ? siteName(i) : routeName(i); }
  function llOf(i) { return mode === 'pass' ? SITES[i].ll : ROUTES[i].pts[0]; } // a route counts from its start
  function showItem(i) { if (mode === 'pass') showSite(i); else showRoute(i); }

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

  // "הצגה במפה" button, only on a card opened from the list on a phone
  function onMapBtn() {
    return view === 'list' && !isSplit()
      ? '<button type="button" class="onmap" id="onmap">' + ICON_MAP + 'הצגה במפה</button>' : '';
  }

  // After a card is filled: wire "הצגה במפה", mark the selection on the map and in the list, open the card
  function afterCard(i) {
    var b = document.getElementById('onmap');
    if (b) b.onclick = function () { showOnMap(i); };
    sel = i;
    render();
    if (isSplit()) {
      renderList();
      var row = listEl.querySelector('.row[data-i="' + i + '"]');
      if (row) row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    open();
    // Phones: a place tapped on the map must not stay hidden behind its card
    if (view === 'map' && !isSplit() && map.getZoom() > BUBBLE_MAX_ZOOM) {
      var side = sideCard(), size = map.getSize();
      var top = side ? size.y : size.y - sheet.offsetHeight - 12;
      var pts = mode === 'pass' ? [SITES[i].ll] : ROUTES[i].pts;
      if (pts.some(function (q) { var c = map.latLngToContainerPoint(q); return c.y > top || (side && c.x > size.x - side); })) flyToItem(i);
    }
  }

  // Pass-by site card: name, region, optional description, invitation (the years of data are not shown for sites)
  function showSite(i) {
    var s = SITES[i];
    body.innerHTML =
      '<h2>' + siteName(i) + '</h2>' +
      '<div class="meta-row"><p class="meta">' + REGIONS[s.r].name + '</p>' + onMapBtn() + '</div>' +
      (s.desc ? '<p class="desc">' + s.desc + '</p>' : '') + accessTxt(s) +
      '<p class="imp">האתר הזה נוטר בעבר. מה קורה בו היום? כל ספירה עוזרת לנו לגלות.</p>' +
      '<p class="lbl">ניווט לאתר</p>' + navLinks(s.ll) +
      '<a class="btn pri" target="_blank" rel="noopener" href="' + COUNT_APP_URL + '">כשמגיעים: פתיחת טופס הספירה</a>';
    sheet.classList.remove('adopted');
    afterCard(i);
  }

  // Adopt route card. Open route: tags, name, region, description, years with an invitation, sections and
  // length, navigation to the start, adopt button. Adopted route (grey card): share it (with a small info
  // button that explains sharing), or pick another route.
  function showRoute(i) {
    var r = ROUTES[i];
    var km = routeLength(r.pts) / 1000;
    // Sections and length only for a route drawn as a line (the Sheet gives the start point only, for now)
    var tiles = r.pts.length < 2 ? '' : '<div class="stats">' +
      '<div><b>' + (r.pts.length - 1) + '</b><span>קטעים</span></div>' +
      '<div><b>' + km.toFixed(1) + ' ק״מ</b><span>אורך</span></div>' +
      '</div>';
    var note = '<p class="note" id="form-note" hidden>קישור יוסף בעתיד</p>';
    var html =
      '<div class="tags"><span class="tag">' + (r.method === '15 דקות' ? 'ספירת 15 דקות' : 'מסלול Pollard') + '</span>' +
      (r.adopted ? '<span class="tag done">✓ מסלול אומץ</span>'
        : (r.mentor ? '<span class="tag m">אפשר לבקש חונך במסלול זה</span>' : '')) + '</div>' +
      '<h2>' + routeName(i) + '</h2>' +
      '<div class="meta-row"><p class="meta">' + REGIONS[r.r].name + '</p>' + onMapBtn() + '</div>' +
      (r.desc ? '<p class="desc">' + r.desc + '</p>' : '') + accessTxt(r);
    if (r.adopted) {
      html +=
        '<p class="imp">המסלול כבר אומץ להמשך הניטור. אפשר להצטרף ולחלוק אותו, או לבחור מסלול אחר.</p>' +
        tiles +
        '<div class="share">' +
          '<button type="button" class="btn pri" id="form-btn">אני רוצה לחלוק את המסלול</button>' +
          '<button type="button" class="info-btn" id="info-btn" aria-label="מה זה לחלוק מסלול?" aria-expanded="false" aria-controls="share-info">i</button>' +
        '</div>' +
        '<div class="info-pop" id="share-info" hidden><b>מה זה לחלוק מסלול? 🦋</b>' +
          'מצטרפים למי שכבר אימץ את המסלול ומתחלקים בספירות לאורך העונה. אנחנו נתאם ביניכם. ' +
          'יותר עיניים על המסלול, פחות שבועות שמתפספסים, ומישהו לשמוח איתו על כל פרפר.</div>' +
        note +
        '<button type="button" class="btn wide" id="other-btn">לבחור מסלול אחר</button>';
    } else {
      html +=
        '<p class="imp">עונה אחת שלך מחדשת את הרצף.</p>' +
        tiles +
        '<p class="lbl">ניווט לנקודת ההתחלה</p>' + navLinks(r.pts[0]) +
        '<button type="button" class="btn pri" id="form-btn">אני רוצה לאמץ את המסלול</button>' + note;
    }
    body.innerHTML = html;
    sheet.classList.toggle('adopted', !!r.adopted);
    // js/requests.js opens the form; this note shows only when there is no form link
    document.getElementById('form-btn').onclick = function () {
      document.getElementById('form-note').hidden = false;
    };
    if (r.adopted) {
      document.getElementById('other-btn').onclick = function () { otherRoute(r.r); };
      var ib = document.getElementById('info-btn');
      ib.onclick = function () {
        var pop = document.getElementById('share-info');
        pop.hidden = !pop.hidden;
        ib.setAttribute('aria-expanded', !pop.hidden);
      };
    }
    afterCard(i);
  }

  // "לבחור מסלול אחר": close the card, go back to the map and show the routes of the same region
  function otherRoute(key) {
    if (view === 'list' && !isSplit()) setView('map'); else close();
    focusRegion(key);
  }

  // Fly to a site or route, keeping it clear of the card (at the bottom on phones, at the side on wide screens)
  function flyToItem(i) {
    var target, z;
    var side = sideCard();
    var covered = sheet.hidden || side ? 0 : sheet.offsetHeight; // phones: height hidden behind the open card
    if (mode === 'pass') { target = SITES[i].ll; z = Math.max(13, map.getZoom()); }
    else {
      var b = L.latLngBounds(ROUTES[i].pts);
      target = b.getCenter();
      z = Math.min(16, map.getBoundsZoom(b, false, L.point(120 + side, covered + 60)));
    }
    var off = [side / 2, covered / 2];
    var p = map.project(target, z).add(off);
    map.flyTo(map.unproject(p, z), z, { duration: 0.8 });
  }

  // From the list: switch to the map, fly to the item (kept above the card) and reopen its card
  function showOnMap(i) {
    setView('map');
    showItem(i); // first, so that the height of the card is known
    flyToItem(i);
  }

  // The floating map/list button hides while a card is open
  function open() { sheet.hidden = false; viewBtn.hidden = true; }
  function close() {
    sheet.hidden = true;
    viewBtn.hidden = isSplit();
    if (sel !== null) { sel = null; render(); if (isSplit()) renderList(); }
  }
  document.getElementById('close').onclick = close;

  // ---- List view (sites in pass-by mode, routes in adopt mode) ----
  function distKm(a, b) {
    var toR = Math.PI / 180, dLa = (b[0] - a[0]) * toR, dLo = (b[1] - a[1]) * toR;
    var h = Math.sin(dLa / 2) * Math.sin(dLa / 2) +
      Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 2 * 6371 * Math.asin(Math.sqrt(h)); // straight-line distance
  }
  function fmtKm(km) { return (km < 10 ? km.toFixed(1) : Math.round(km)) + ' ק״מ'; }

  function rowHtml(i, km) {
    var o = arr()[i];
    var badge = mode !== 'adopt' ? ''
      : o.adopted ? '<span class="y done">✓ מסלול אומץ</span>'
      : o.mentor ? '<span class="y m">אפשר לבקש חונך</span>' : '';
    return '<button type="button" class="row' + (i === sel ? ' sel' : '') + (o.adopted ? ' adopted' : '') + '" data-i="' + i + '"><span class="t"><b>' + nameOf(i) + '</b>' +
      (km != null ? '<span class="r">' + REGIONS[o.r].name + '</span>' : '') +
      (o.desc ? '<span class="d">' + o.desc + '</span>' : '') +
      '' + badge + '</span>' +
      (km != null ? '<span class="km">' + fmtKm(km) + '</span>' : '') +
      '<span class="chev" aria-hidden="true">‹</span></button>';
  }

  function renderList() {
    var a = arr();
    var idx = a.map(function (o, i) { return i; })
      .filter(function (i) { return listRegion === 'all' || a[i].r === listRegion; });
    var html = '<div class="list-top"><span class="list-count">' + idx.length + (mode === 'pass' ? ' אתרים' : ' מסלולים') + '</span>' +
      '<button type="button" class="near" id="near" aria-pressed="' + nearOn + '">' + ICON_LOC + 'קרוב אליי</button></div>' +
      '<div class="chips" role="group" aria-label="סינון לפי אזור">' +
      '<button type="button" class="chip" data-r="all" aria-pressed="' + (listRegion === 'all') + '">הכל</button>' +
      // Only regions that have sites (or routes) in this mode: a new, still empty region in the Sheet gets no chip
      Object.keys(REGIONS).filter(function (k) { return a.some(function (o) { return o.r === k; }); }).map(function (k) {
        return '<button type="button" class="chip" data-r="' + k + '" aria-pressed="' + (listRegion === k) + '">' + REGIONS[k].name + '</button>';
      }).join('') + '</div>' +
      (listNote ? '<p class="list-note">' + listNote + '</p>' : '');
    if (nearOn && me) {
      // Nearest first (a route by its start point), region shown on each row
      idx.map(function (i) { return { i: i, km: distKm(me, llOf(i)) }; })
        .sort(function (x, y) { return x.km - y.km; })
        .forEach(function (o) { html += rowHtml(o.i, o.km); });
    } else {
      // Grouped by region (headers only when all regions are shown)
      Object.keys(REGIONS).forEach(function (k) {
        var inReg = idx.filter(function (i) { return a[i].r === k; });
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
    if (t.classList.contains('row')) { if (isSplit()) flyToItem(+t.dataset.i); showItem(+t.dataset.i); }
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

  // Phones: map or list (floating button). Wide screens: list beside the map.
  function applyLayout() {
    var split = isSplit();
    document.body.classList.toggle('split', split);
    var showList = split || view === 'list';
    listEl.hidden = !showList;
    listEl.setAttribute('aria-label', mode === 'pass' ? 'רשימת אתרי ניטור' : 'רשימת מסלולים לאימוץ');
    if (showList) renderList();
    viewBtn.hidden = split || !sheet.hidden;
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

  // Routes: orange when open for adoption, grey when already adopted; the selected route is thicker
  function drawRoutes() {
    ROUTES.forEach(function (r, i) {
      var on = i === sel;
      var col = r.adopted ? '#9AA49D' : (on ? '#9A4313' : '#C2561A');
      var click = function () { showRoute(i); };
      L.polyline(r.pts, { color: '#fff', weight: on ? 13 : 10, opacity: 1 }).addTo(overlay).on('click', click);
      L.polyline(r.pts, { color: col, weight: on ? 8 : 5, opacity: 1 }).addTo(overlay).on('click', click);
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
    sel = null;
    listRegion = 'all';
    document.getElementById('m-pass').setAttribute('aria-pressed', m === 'pass');
    document.getElementById('m-adopt').setAttribute('aria-pressed', m === 'adopt');
    if (location.hash !== '#' + m) history.replaceState(null, '', '#' + m);
    close();
    applyLayout();
    listEl.scrollTop = 0;
    render();
  }

  document.getElementById('m-pass').onclick = function () { setMode('pass'); };
  document.getElementById('m-adopt').onclick = function () { setMode('adopt'); };
  map.on('zoomend', render);
  // New answer from the Sheet (js/requests.js): sites, routes and their status. Redraw without moving the list;
  // an open card stays open if its site or route is still there (it may have a new place in the list)
  document.addEventListener('places-changed', function (e) {
    var y = listEl.scrollTop;
    if (sel !== null) {
      var k = e.detail[mode === 'pass' ? 'sites' : 'routes'][sel];
      if (k == null) close(); else { sel = k; showItem(sel); }
    }
    render();
    if (!listEl.hidden) { renderList(); listEl.scrollTop = y; }
  });
  setView('map');
  setMode(mode);
})();
