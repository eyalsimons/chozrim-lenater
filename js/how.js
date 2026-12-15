// "?" explanations of "pass by" and "adopt a route": on the cards of the landing page and under the header
// of the map page. The texts are written here once, for both pages.
(function () {
  var HOW = {
    pass: '<b>עוברים ומנטרים 🦋</b>נוסעים לטייל? מציצים במפה, בוחרים אתר שנמצא בדרך ועוצרים ל-15 דקות של התרעננות וספירת פרפרים. ' +
      'אין צורך להירשם או להתחייב: אפשר להגיע לכל אתר, מתי שרוצים.',
    adopt: '<b>מאמצים מסלול 🦋</b>בוחרים מסלול שנוטר בעבר והניטור בו הופסק, וממשיכים לנטר אותו בשיטת Pollard. ' +
      'אחרי שליחת הבקשה ניצור איתכם קשר לתיאום. אפשר לבקש חונך ליציאה הראשונה, אם יש באזור, או לחלוק מסלול עם מי שכבר אימץ אותו.'
  };
  var NAMES = { pass: 'עוברים ומנטרים', adopt: 'מאמצים מסלול' };

  function make(tag, cls, html) {
    var el = document.createElement(tag);
    el.className = cls;
    el.innerHTML = html;
    return el;
  }
  // Connects a button to the explanation it opens and closes; returns a function that closes it
  function connect(btn, pop, id) {
    btn.type = 'button';
    pop.id = id;
    pop.hidden = true;
    btn.setAttribute('aria-controls', id);
    function set(open) { pop.hidden = !open; btn.setAttribute('aria-expanded', open); }
    set(false);
    btn.onclick = function () { set(pop.hidden); };
    return function () { set(false); };
  }
  var MARK = '<span class="how-q" aria-hidden="true">?</span>';

  // Landing page: a "?" at the end of each of the two cards
  Object.keys(HOW).forEach(function (k) {
    var card = document.querySelector('.card[href="map.html#' + k + '"]');
    if (!card) return;
    var wrap = make('div', 'card-wrap', '');
    var btn = make('button', 'how-btn', MARK);
    var pop = make('div', 'how-pop', HOW[k]);
    btn.setAttribute('aria-label', 'איך זה עובד: ' + NAMES[k]);
    card.parentNode.insertBefore(wrap, card);
    wrap.appendChild(card);
    wrap.appendChild(btn);
    wrap.parentNode.insertBefore(pop, wrap.nextSibling);
    connect(btn, pop, 'how-' + k);
  });

  // Map page: one bar under the header; the text follows the chosen pathway
  var adopt = document.getElementById('m-adopt');
  if (!adopt) return;
  var bar = make('div', 'how-bar', '');
  var open = make('button', 'how-open', MARK + 'איך זה עובד?');
  var text = make('div', 'how-pop', '');
  bar.appendChild(open);
  bar.appendChild(text);
  document.querySelector('header.top').insertAdjacentElement('afterend', bar);
  var close = connect(open, text, 'how-map');
  function update() { text.innerHTML = HOW[adopt.getAttribute('aria-pressed') === 'true' ? 'adopt' : 'pass']; }
  update();
  new MutationObserver(function () { update(); close(); }).observe(adopt, { attributes: true, attributeFilter: ['aria-pressed'] });
  document.addEventListener('click', function (e) { if (!bar.contains(e.target)) close(); }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
})();
