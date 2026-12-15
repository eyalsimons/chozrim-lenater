// Request form (adopt or share a route) and the "adopted" status from the public status sheet.
// Loaded after data.js and controls.js, before map.js.
// The three values below are printed by forms/request_form.gs (function setup).
// While they are empty: the buttons show the note in map.js, and the status comes from data.js only.
var ADOPT_FORM_URL = '';
var SHARE_FORM_URL = '';
var STATUS_SHEET_ID = ''; // public sheet: route code and status only, no personal data

(function () {
  // Real routes have a `code` (from Israel); sample routes get DEMO-1, DEMO-2...
  function codeOf(i) { return ROUTES[i].code || 'DEMO-' + (i + 1); }
  function nameOf(i) { return ROUTES[i].name || 'מסלול לדוגמה ' + (i + 1); } // as in map.js

  // The route whose card is open, by its title. Two routes with the same name: -1 (form opens without a route)
  function openRoute() {
    var title = document.querySelector('#sheet-body h2').textContent;
    var found = [];
    ROUTES.forEach(function (r, i) { if (nameOf(i) === title) found.push(i); });
    return found.length === 1 ? found[0] : -1;
  }

  // Adopt / share button: open the form in a new tab, with the request type and the route filled in
  document.addEventListener('click', function (e) {
    if (!e.target.closest('#form-btn')) return;
    var share = document.getElementById('sheet').classList.contains('adopted');
    var url = share ? SHARE_FORM_URL : ADOPT_FORM_URL;
    if (!url) { // no form yet: map.js shows the note, with this text
      document.getElementById('form-note').textContent = 'קישור יוסף בעתיד';
      return;
    }
    e.stopPropagation();
    var i = openRoute();
    var route = i < 0 ? '' : codeOf(i) + ' | ' + nameOf(i);
    window.open(url.replace('ROUTE_HERE', encodeURIComponent(route)), '_blank', 'noopener');
  }, true);

  // Approved adoptions: mark the routes, then redraw the map and the list.
  // If the sheet cannot be read, the map simply keeps the status in data.js.
  if (!STATUS_SHEET_ID) return;
  L.Map.addInitHook(function () {
    var map = this;
    fetch('https://docs.google.com/spreadsheets/d/' + STATUS_SHEET_ID + '/gviz/tq?tqx=out:csv&headers=1',
      { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(function (res) { if (!res.ok) throw new Error(res.status); return res.text(); })
      .then(function (csv) {
        var adopted = {};
        csv.split(/\r?\n/).forEach(function (line) {
          var c = line.replace(/"/g, '').split(',');
          if (c[1] && c[1].trim() === 'adopted') adopted[c[0].trim()] = true;
        });
        ROUTES.forEach(function (r, i) { if (adopted[codeOf(i)]) r.adopted = true; });
        map.fire('zoomend'); // map.js redraws the routes on zoomend
        var chip = document.querySelector('#list .chip[aria-pressed="true"]');
        if (chip) chip.click(); // re-renders the list with the same filter
      })
      .catch(function (err) { console.warn('Adoption status not loaded:', err); });
  });
})();
