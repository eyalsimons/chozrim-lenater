// Map side buttons (both modes) and rotation. Loaded after leaflet-rotate and before map.js.
L.Map.mergeOptions({ rotate: true, touchRotate: true, rotateControl: { closeOnZeroBearing: false, visualizePitch: false } });

L.Map.addInitHook(function () {
  var map = this, box = map.getContainer();

  // Rotation only: the plugin can also tilt the map, which we do not use
  var setBoth = map._setPitchAndBearing;
  map._setPitchAndBearing = function (pitch, bearing) { return setBoth.call(map, 0, bearing); };

  // Compass: click = north up; drag sideways, two fingers or right-button drag = rotate
  var compass = box.querySelector('.leaflet-control-rotate-toggle');
  compass.title = 'לחיצה: הצפון למעלה. גרירה לצדדים: סיבוב המפה';
  compass.setAttribute('aria-label', 'החזרת הצפון למעלה');
  var arrow = compass.firstChild.style; // north half red instead of black
  arrow.backgroundImage = arrow.backgroundImage.replace('%23333', '%23D32F2F');
  // Plugin fix: otherwise the first click after a right-button drag is ignored
  compass.addEventListener('pointerdown', function () { map.shiftKeyRotate._moved = false; });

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
      map.setBearing(0);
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
    '.far .start:not(.done){display:none}';
  document.head.appendChild(css);
  function far() { box.classList.toggle('far', map.getZoom() < 14); }
  map.on('zoomend viewreset', far);
  map.whenReady(far);
});
