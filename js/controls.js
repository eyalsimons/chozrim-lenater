// Map side buttons (both modes) and rotation. Loaded after leaflet-rotate and before map.js.
L.Map.mergeOptions({ rotate: true, touchRotate: false, rotateControl: { closeOnZeroBearing: false, visualizePitch: false } });

L.Map.addInitHook(function () {
  var map = this, box = map.getContainer();

  // Rotation only: the plugin can also tilt the map, which we do not use. While locked, north always stays up
  var locked = true, setBoth = map._setPitchAndBearing;
  map._setPitchAndBearing = function (pitch, bearing) { return setBoth.call(map, 0, locked ? 0 : bearing); };

  // Plugin fix: panes added later (the border veil in map.js) must also turn with the map
  var addPane = map.createPane;
  map.createPane = function (name, container) { return addPane.call(map, name, container || map._rotatePane); };

  // Compass: locked to north at first. Click = unlock (then two fingers, dragging the compass or a right-button
  // drag rotate the map); another click = north up and locked again
  var compass = box.querySelector('.leaflet-control-rotate-toggle');
  var arrow = compass.firstChild.style; // north half red instead of black
  arrow.backgroundImage = arrow.backgroundImage.replace('%23333', '%23D32F2F');
  compass.insertAdjacentHTML('beforeend', '<svg class="lock" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#17251C" stroke-width="3"/><rect x="4" y="11" width="16" height="11" rx="2" fill="#17251C"/></svg>');
  function setLock(on) {
    if (on) map.setBearing(0);
    locked = on;
    map.touchRotate[on ? 'disable' : 'enable']();
    compass.classList.toggle('free', !on);
    compass.title = on ? 'המפה נעולה לצפון. לחיצה משחררת את הסיבוב' : 'לחיצה מיישרת את המפה לצפון ונועלת';
    compass.setAttribute('aria-label', compass.title);
  }
  setLock(true);
  // Runs before the plugin's own click handler, and replaces it
  compass.parentNode.addEventListener('click', function (e) {
    var dragged = map.rotateControl._moved;
    map.rotateControl._moved = false;
    e.preventDefault();
    e.stopPropagation();
    if (dragged && !locked) return; // the end of a drag on the compass
    setLock(!locked);
    say(locked ? 'המפה נעולה לצפון.' : 'אפשר לסובב את המפה: בשתי אצבעות או בגרירת המצפן. לחיצה נוספת על המצפן מיישרת ונועלת.');
  }, true);
  // Plugin fix: otherwise the first click after a right-button drag is ignored
  compass.addEventListener('pointerdown', function () { map.shiftKeyRotate._moved = false; });

  // "My location": a blue dot and zoom to it. The position stays in the browser and is never sent or stored
  var here = L.layerGroup().addTo(map), msg = null;
  function say(text) {
    if (msg) msg.remove();
    msg = L.DomUtil.create('div', 'loc-msg', box);
    msg.dir = 'rtl';
    msg.setAttribute('role', 'status');
    msg.textContent = text;
    var m = msg;
    setTimeout(function () { m.remove(); }, 5000);
  }
  // Zoom at which the nearest site (or route start) is still on the screen, between 9 and 13
  function nearZoom(ll) {
    var items = location.hash === '#adopt' ? ROUTES.map(function (r) { return r.pts[0]; }) : SITES.map(function (s) { return s.ll; });
    var d = Math.min.apply(null, items.map(function (q) { return ll.distanceTo(q); }));
    return Math.max(9, Math.min(13, map.getBoundsZoom(ll.toBounds(d * 2.4))));
  }
  function locate() {
    if (!navigator.geolocation) { say('הדפדפן לא תומך באיתור מיקום.'); return; }
    navigator.geolocation.getCurrentPosition(function (p) {
      var ll = L.latLng(p.coords.latitude, p.coords.longitude);
      if (!L.latLngBounds(BOUNDARY).contains(ll)) { say('המיקום שלך מחוץ לאזור המפה.'); return; }
      document.getElementById('close').click();
      here.clearLayers();
      L.circle(ll, { radius: p.coords.accuracy, stroke: false, fillColor: '#1A73E8', fillOpacity: 0.15, interactive: false }).addTo(here);
      L.circleMarker(ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#1A73E8', fillOpacity: 1, interactive: false }).addTo(here);
      map.stop();
      map.flyTo(ll, nearZoom(ll), { duration: 0.8 });
    }, function (err) {
      say(err.code === 1 ? 'כדי להציג את המיקום צריך לאשר גישה למיקום בדפדפן.' : 'לא הצלחנו לאתר את המיקום. אפשר לנסות שוב.');
    }, { timeout: 10000, maximumAge: 60000 });
  }
  map.addControl(new (L.Control.extend({ options: { position: 'topleft' }, onAdd: function () {
    var div = L.DomUtil.create('div', 'leaflet-bar loc-ctl');
    div.innerHTML = '<a href="#" role="button" title="המיקום שלי" aria-label="המיקום שלי"><span></span></a>';
    L.DomEvent.disableClickPropagation(div);
    L.DomEvent.on(div.firstChild, 'click', function (e) { L.DomEvent.preventDefault(e); locate(); });
    return div;
  } }))());

  // "All of Israel": close the card, north up, zoom out to the whole area
  var home = new (L.Control.extend({ options: { position: 'topleft' }, onAdd: function () {
    var div = L.DomUtil.create('div', 'leaflet-bar');
    div.innerHTML = '<a href="#" class="home-btn" role="button" title="הצגת כל הארץ" aria-label="הצגת כל הארץ" style="display:flex;align-items:center;justify-content:center">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#333" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></a>';
    L.DomEvent.disableClickPropagation(div);
    L.DomEvent.on(div.firstChild, 'click', function (e) {
      L.DomEvent.preventDefault(e);
      document.getElementById('close').click();
      map.stop();
      setLock(true);
      map.flyToBounds(L.latLngBounds(BOUNDARY), { duration: 0.8 });
    });
    return div;
  } }))();
  map.addControl(home);

  // Choosing from the list: north up, so the place is not hidden behind the card
  document.addEventListener('click', function (e) {
    if (e.target.closest('.row')) map.setBearing(0);
  }, true);

  // Round compass. "התחלה" appears only together with the section numbers (zoom 14 and closer); "אומץ" always
  var css = document.createElement('style');
  css.textContent = '.leaflet-control-rotate,.leaflet-control-rotate a{border-radius:50%!important}' +
    '.leaflet-control-rotate a{position:relative}.leaflet-control-rotate a.free{box-shadow:0 0 0 3px #1A73E8}' +
    '.leaflet-control-rotate .lock{position:absolute;right:-5px;bottom:-5px;width:13px;height:13px;padding:2px;box-sizing:content-box;border-radius:50%;background:#fff;box-shadow:0 0 2px rgba(0,0,0,.5);pointer-events:none}.leaflet-control-rotate .free .lock{display:none}' +
    '.loc-ctl,.loc-ctl a{border-radius:50%!important}.loc-ctl a{display:flex!important;align-items:center;justify-content:center}' +
    '.loc-ctl span{width:12px;height:12px;border-radius:50%;background:#1A73E8;box-shadow:0 0 0 2px #fff,0 0 0 4px #1A73E8}' +
    '.loc-msg{position:absolute;z-index:1000;top:12px;left:60px;right:60px;margin:0 auto;max-width:300px;padding:10px 14px;border-radius:12px;background:#17251C;color:#fff;font:500 15px/1.4 Rubik,Arial,sans-serif;text-align:center}' +
    '.far .start:not(.done){display:none}';
  document.head.appendChild(css);
  function far() { box.classList.toggle('far', map.getZoom() < 14); }
  map.on('zoomend viewreset', far);
  map.whenReady(far);
});
