// Request form (adopt or share a route), and the status of the routes (adopted, has a mentor).
// Loaded after data.js and controls.js, before map.js.
// ROUTE_FORM_URL is printed by forms/request_form.gs (printLinks); STATUS_URL is its web app address.
// The same form serves "adopt" and "share": the script decides which, from the status of the route in the Sheet.
// While ROUTE_FORM_URL is empty, the buttons show the note "קישור יוסף בעתיד".
var ROUTE_FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSe3gGtqbtUDq-zQBeN9LYoZEZl_nBEt93_c1uDwyJi4F8I-og/viewform?usp=pp_url&entry.1296776347=ROUTE_HERE';
var STATUS_URL = 'https://script.google.com/macros/s/AKfycbyy31POGitaw3fAniu4LQ93puUV35UBznPe3coa2sVZU8wYbdmxGJBemwVUC0i9KGpv/exec'; // returns route codes only, no personal data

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

  // Approved adoptions and assigned mentors: mark the routes (the answer takes a few seconds).
  // `adopted` and `mentor` in data.js still count (sample data). If the status cannot be read, only they are used.
  if (!STATUS_URL) return;
  L.Map.addInitHook(function () {
    fetch(STATUS_URL, { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(function (res) { if (!res.ok) throw new Error(res.status); return res.json(); })
      .then(function (st) {
        var changed = [];
        ROUTES.forEach(function (r, i) {
          var a = st.adopted.indexOf(codeOf(i)) >= 0, m = st.mentors.indexOf(codeOf(i)) >= 0;
          if ((a && !r.adopted) || (m && !r.mentor)) changed.push(i);
          if (a) r.adopted = true;
          if (m) r.mentor = true;
        });
        // map.js redraws the map, the list and an open card
        if (changed.length) document.dispatchEvent(new CustomEvent('routes-changed', { detail: changed }));
      })
      .catch(function (err) { console.warn('Route status not loaded:', err); });
  });
})();
