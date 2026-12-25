// Request form (adopt or share a route), and everything the map reads from the Google Sheet:
// the sites and routes themselves, approved adoptions and routes with a mentor.
// Loaded after data.js and controls.js, before map.js.
// ROUTE_FORM_URL is printed by forms/request_form.gs (printLinks); STATUS_URL is its web app address.
// The same form serves "adopt" and "share": the script decides which, from the status of the route in the Sheet.
// While ROUTE_FORM_URL is empty, the buttons show the note "קישור יוסף בעתיד".
var ROUTE_FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSe3gGtqbtUDq-zQBeN9LYoZEZl_nBEt93_c1uDwyJi4F8I-og/viewform?usp=pp_url&entry.1296776347=ROUTE_HERE';
var STATUS_URL = 'https://script.google.com/macros/s/AKfycbyy31POGitaw3fAniu4LQ93puUV35UBznPe3coa2sVZU8wYbdmxGJBemwVUC0i9KGpv/exec'; // public columns and route codes only, no personal data

(function () {
  // Sites and routes from data.js have no code: SITE-1..., DEMO-1... (the same codes as the sample rows in the Sheet)
  function siteCode(i) { return SITES[i].code || 'SITE-' + (i + 1); }
  function codeOf(i) { return ROUTES[i].code || 'DEMO-' + (i + 1); }
  function nameOf(i) { return ROUTES[i].name || 'מסלול לדוגמה ' + (i + 1); } // as in map.js

  // The route whose card is open, by its title. Two routes with the same name: -1 (form opens without a route)
  function openRoute() {
    var title = document.querySelector('#sheet-body h2').textContent;
    var found = [];
    ROUTES.forEach(function (r, i) { if (nameOf(i) === title) found.push(i); });
    return found.length === 1 ? found[0] : -1;
  }

  // Adopt / share button: open the form in a new tab, with the route filled in
  document.addEventListener('click', function (e) {
    if (!e.target.closest('#form-btn')) return;
    if (!ROUTE_FORM_URL) { // no form: map.js shows the note, with this text
      document.getElementById('form-note').textContent = 'קישור יוסף בעתיד';
      return;
    }
    e.stopPropagation();
    var i = openRoute();
    var route = i < 0 ? '' : codeOf(i) + ' | ' + nameOf(i);
    window.open(ROUTE_FORM_URL.replace('ROUTE_HERE', encodeURIComponent(route)), '_blank', 'noopener');
  }, true);

  if (!STATUS_URL) return;

  // The Sheet's text goes into the page as HTML: escape it
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // A point inside the map's area (roughly Israel), else null
  function point(lat, lon) {
    lat = Number(lat); lon = Number(lon);
    return lat > 29 && lat < 34 && lon > 33.5 && lon < 36.5 ? [lat, lon] : null;
  }

  // Regions from the Sheet, in its order. The region's name is also its key, so REGIONS[x].name stays as in map.js
  function regions(names) {
    Object.keys(REGIONS).forEach(function (k) { delete REGIONS[k]; });
    names.forEach(function (n) {
      n = String(n).replace(/[<>"'&]/g, '').trim(); // the name is also used inside HTML attributes
      if (n) REGIONS[n] = { name: n };
    });
  }

  // Rows of the Sheet -> sites and routes; a row that cannot be drawn is skipped (and logged)
  function places(rows) {
    var sites = [], routes = [];
    rows.forEach(function (p) {
      var ll = point(p.lat, p.lon);
      p.region = String(p.region || '').replace(/[<>"'&]/g, '').trim(); // same cleaning as the region names
      if (!REGIONS[p.region] || !ll) { console.warn('Row not shown on the map (region or lat/lon):', p.code); return; }
      var o = { code: p.code, name: esc(p.name), r: p.region, desc: esc(p.desc), access: esc(p.access), method: p.method };
      if (p.protocol === 'אימוץ') { o.pts = [ll]; routes.push(o); } else { o.ll = ll; sites.push(o); }
    });
    return { sites: sites, routes: routes };
  }

  // Puts the Sheet's answer into SITES and ROUTES (same arrays, so map.js sees it).
  // Returns where each old item went, by code, so that an open card can stay open.
  function apply(st) {
    var moved = { sites: {}, routes: {} };
    if (st.places) {
      if (st.regions) regions(st.regions);
      var p = places(st.places), oldS = SITES.map(function (s, i) { return siteCode(i); }), oldR = ROUTES.map(function (r, i) { return codeOf(i); });
      SITES.length = 0; Array.prototype.push.apply(SITES, p.sites);
      ROUTES.length = 0; Array.prototype.push.apply(ROUTES, p.routes);
      oldS.forEach(function (c, i) { var k = SITES.map(function (s) { return s.code; }).indexOf(c); if (k >= 0) moved.sites[i] = k; });
      oldR.forEach(function (c, i) { var k = ROUTES.map(function (r) { return r.code; }).indexOf(c); if (k >= 0) moved.routes[i] = k; });
    }
    ROUTES.forEach(function (r, i) {
      r.adopted = st.adopted.indexOf(codeOf(i)) >= 0 || (!st.places && r.adopted);
      r.mentor = st.mentors.indexOf(codeOf(i)) >= 0 || (!st.places && r.mentor);
    });
    return moved;
  }

  // Last answer, kept in this browser, so the map opens with it instead of waiting about 4 seconds
  var KEY = 'chozrim-status-2', last = null;
  try { last = localStorage.getItem(KEY); if (last) apply(JSON.parse(last)); } catch (e) { last = null; }

  L.Map.addInitHook(function () {
    fetch(STATUS_URL, { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(function (res) { if (!res.ok) throw new Error(res.status); return res.text(); })
      .then(function (txt) {
        if (txt === last) return; // nothing new since the last visit
        var st = JSON.parse(txt), moved = apply(st);
        try { localStorage.setItem(KEY, txt); } catch (e) { /* private mode: no copy kept */ }
        // map.js redraws the map, the list and an open card
        document.dispatchEvent(new CustomEvent('places-changed', { detail: moved }));
      })
      .catch(function (err) { console.warn('Sheet not loaded:', err); });
  });
})();
