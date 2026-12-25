/**
 * Two forms: adopt or share a route (step 5), and mentor sign-up (step 6).
 * Google Apps Script, run once from script.google.com in the account that will own the forms.
 *
 * setup() creates:
 *   1. the route request form and the mentor form
 *   2. one private Sheet (personal data) with three tabs: route requests, mentors, mentor assignments
 *   3. a trigger: an email for each new response
 * The map reads the status through doGet() (Deploy > New deployment > Web app; execute as: me; access: anyone).
 * doGet() returns route codes only, never personal data, so no Sheet has to be public.
 *
 * update(): brings forms and a Sheet made by an earlier version up to date. Safe to run again.
 *
 * The route form does not ask whether the request is to adopt or to share: onRequest() writes it in the Sheet
 * (share = the route already has an approved adoption). Someone who ticks "I want to be a mentor" gets the mentor
 * questions in the same form, and is added to the mentors tab as if they had filled in the mentor form.
 *
 * This file is in a public repository: fill in the email addresses only in script.google.com, never here.
 */
// Who gets the email, separated by commas. update() remembers the addresses, so after that it can stay empty.
// Never filled in: only the account that runs the script
var EMAILS = '';

var ROUTE_FORM_TITLE = 'חוזרים לנטר: בקשה לאימוץ או לחלוקת מסלול';
var T_ADOPT = 'לאמץ מסלול';
var T_SHARE = 'לחלוק מסלול שכבר אומץ';
var COL_TYPE = 'מה הבקשה?'; // column filled in by onRequest(), not a question in the form
var Q = {
  route: 'המסלול',
  name: 'שם מלא',
  phone: 'טלפון',
  email: 'אימייל',
  exp: 'ניסיון קודם בניטור פרפרים',
  note: 'משהו שחשוב לך להוסיף?',
  mentor: 'חונכות בשטח'
};
// Google shows "next" and then a separate page with the submit button, even when there are no more questions
var MENTOR_HELP = 'לא חובה. בעמוד הבא לוחצים על "שליחה" כדי לסיים.';
var OLD_MENTOR_Q = 'ליווי של חונך'; // question in the first version of the form
var WANT = 'אשמח לחונך ביציאה הראשונה, אם יש באזור';
var BE = 'אני רוצה להיות חונך.ת';
var COL_STATUS = 'סטטוס';
var COL_TEAM = 'הערות הצוות';
var STATUSES = ['חדשה', 'אושרה', 'לא אושרה', 'הסתיימה'];
var APPROVED = 'אושרה';

// Mentor form
var M = {
  name: 'שם מלא',
  phone: 'טלפון',
  email: 'אימייל',
  town: 'יישוב',
  reason: 'מה גרם לך להצטרף כחונך.ת?'
};
var OLD_AREAS_Q = 'לאילו אזורים נוח לך להגיע?'; // removed 19 Dec 2026: the town is enough, the routes are chosen together
// What mentoring involves: shown in both forms, same text as the "?" in index.html
var MENTOR_TEXT = 'ניצור איתכם קשר ונבחר יחד מסלולים באזורים שנוח לכם לחנוך בהם. כשמישהו ירצה לנטר באחד מהם ויבקש חונך, נחבר ביניכם. את השאר תקבעו יחד: כמה יציאות, באיזו תדירות ובאיזו דרך, לפי מה שמתאים לשניכם.';
// Extra question in the route form, for those who want to be mentors (optional); "yes" opens the town question
var MORE = 'האם תרצה.י לחנוך גם במסלולים נוספים?';
var PAGE1 = 'איזה כיף, עוד כמה מילים על החונכות 🦋', PAGE2 = 'איפה נוח לך לחנוך?';
var MORE_YES = 'כן', MORE_NO = 'לא, רק במסלול הזה';
var ROUTE_FORM_TEXT = 'גרסת בדיקה\n\nממלאים כמה פרטים, ואנחנו ניצור קשר לתיאום.\n' +
  'הפרטים ישמשו את צוות התוכנית רק לתיאום הבקשה והחונכות, ולא יפורסמו.';
var MENTOR_FORM_TEXT = 'גרסת בדיקה\n\n' + MENTOR_TEXT + '\n\nהפרטים ישמשו את צוות התוכנית רק לתיאום החונכות, ולא יפורסמו.';
// Tab of sites and routes, filled in by hand (sample rows until the real ones arrive)
var PLACES_TAB = 'מסלולים ואתרים';
var P_HEAD = ['קוד', 'שם', 'פרוטוקול', 'שיטת ניטור', 'אזור', 'כמות ניטורים ב-BMS-IL', 'שנה אחרונה שנוטר',
  'תיאור קצר', 'הערות גישה', 'להציג במפה?', 'lat', 'lon', 'שם החונך (אוטומטי)', 'טלפון החונך (אוטומטי)', 'הערות הצוות'];
var P_LISTS = { 'פרוטוקול': ['עוברים ומנטרים', 'אימוץ'], 'שיטת ניטור': ['Pollard', '15 דקות'], 'להציג במפה?': ['כן', 'לא'] };
// Notes on the header cells, for whoever fills in the tab
var P_NOTES = {
  'קוד': 'קוד ייחודי, אותיות לטיניות, מספרים ומקף (למשל DEMO-4). זה הקוד שכותבים אצל החונך ושמגיע בטופס הבקשה.',
  'שם': 'מופיע בכרטיס וברשימה באתר.',
  'פרוטוקול': '"עוברים ומנטרים" מופיע במצב עוברים ומנטרים, "אימוץ" במצב מאמצים מסלול.',
  'אזור': 'מתוך גיליון "אזורים".',
  'כמות ניטורים ב-BMS-IL': 'לשימוש הצוות בלבד, לא מוצג באתר.',
  'שנה אחרונה שנוטר': 'לשימוש הצוות בלבד, לא מוצג באתר.',
  'תיאור קצר': 'מופיע בכרטיס וברשימה באתר.',
  'הערות גישה': 'אם יש: מופיע בכרטיס באתר (למשל שער נעול, שטח אש).',
  'להציג במפה?': '"לא" מסתיר מהאתר בלי למחוק. ריק נחשב "כן".',
  'lat': 'קו רוחב, למשל 32.59. במסלול: נקודת ההתחלה.',
  'lon': 'קו אורך, למשל 35.04.',
  'הערות הצוות': 'לא מוצג באתר.',
  'שם החונך (אוטומטי)': 'מתמלא לבד: חונכים שאושרו ושהקוד כתוב אצלם בגיליון "חונכים". לא לכתוב כאן. כשיש שם, באתר מופיע "אפשר לבקש חונך".'
};
// Regions tab: one region per row, in the order of the map's list; the "אזור" column chooses from it
var REGIONS_TAB = 'אזורים';
var SAMPLE_REGIONS = ['גליל וגולן', 'כרמל ועמקים', 'שרון ומרכז', 'ירושלים והרים', 'נגב וערבה'];
// Column added to the mentors tab: the codes of the routes and sites this mentor agreed to, separated by commas.
// The places tab shows the mentor's name and phone by itself; the map shows "אפשר לבקש חונך" once the mentor is approved
var MENTOR_ROUTES = 'מסלולים לחניכה (קודים)';
var SAMPLE_PLACES = [
  ['SITE-1','אתר לדוגמה 1','עוברים ומנטרים','15 דקות','גליל וגולן',45,2021,'בתה וחורש פתוח על מדרון, ליד שביל מסומן.','','כן',33.087,35.605],
  ['SITE-2','אתר לדוגמה 2','עוברים ומנטרים','15 דקות','גליל וגולן',71,2019,'בתה וחורש פתוח על מדרון, ליד שביל מסומן.','','כן',33.003,35.41],
  ['SITE-3','אתר לדוגמה 3','עוברים ומנטרים','15 דקות','גליל וגולן',32,2022,'בתה וחורש פתוח על מדרון, ליד שביל מסומן.','','כן',32.905,35.735],
  ['SITE-4','אתר לדוגמה 4','עוברים ומנטרים','15 דקות','גליל וגולן',58,2018,'בתה וחורש פתוח על מדרון, ליד שביל מסומן.','','כן',33.062,35.245],
  ['SITE-5','אתר לדוגמה 5','עוברים ומנטרים','15 דקות','גליל וגולן',20,2020,'בתה וחורש פתוח על מדרון, ליד שביל מסומן.','','כן',32.822,35.495],
  ['SITE-6','אתר לדוגמה 6','עוברים ומנטרים','15 דקות','כרמל ועמקים',61,2021,'בתה ים-תיכונית בשולי חורש אורנים.','','כן',32.735,35.045],
  ['SITE-7','אתר לדוגמה 7','עוברים ומנטרים','15 דקות','כרמל ועמקים',42,2019,'בתה ים-תיכונית בשולי חורש אורנים.','','כן',32.735,35.165],
  ['SITE-8','אתר לדוגמה 8','עוברים ומנטרים','15 דקות','כרמל ועמקים',28,2022,'בתה ים-תיכונית בשולי חורש אורנים.','','כן',32.625,35.36],
  ['SITE-9','אתר לדוגמה 9','עוברים ומנטרים','15 דקות','שרון ומרכז',50,2020,'שטח פתוח של כורכר וחול בין שדות.','','כן',32.41,34.88],
  ['SITE-10','אתר לדוגמה 10','עוברים ומנטרים','15 דקות','שרון ומרכז',36,2021,'שטח פתוח של כורכר וחול בין שדות.','','כן',32.27,34.845],
  ['SITE-11','אתר לדוגמה 11','עוברים ומנטרים','15 דקות','שרון ומרכז',67,2018,'שטח פתוח של כורכר וחול בין שדות.','','כן',31.955,34.94],
  ['SITE-12','אתר לדוגמה 12','עוברים ומנטרים','15 דקות','שרון ומרכז',18,2022,'שטח פתוח של כורכר וחול בין שדות.','','כן',32.105,34.93],
  ['SITE-13','אתר לדוגמה 13','עוברים ומנטרים','15 דקות','ירושלים והרים',75,2020,'מדרון טרסות עם בתה ובוסתנים נטושים.','','כן',31.77,35.135],
  ['SITE-14','אתר לדוגמה 14','עוברים ומנטרים','15 דקות','ירושלים והרים',31,2021,'מדרון טרסות עם בתה ובוסתנים נטושים.','','כן',31.7,34.975],
  ['SITE-15','אתר לדוגמה 15','עוברים ומנטרים','15 דקות','ירושלים והרים',47,2019,'מדרון טרסות עם בתה ובוסתנים נטושים.','','כן',31.8,35.05],
  ['SITE-16','אתר לדוגמה 16','עוברים ומנטרים','15 דקות','נגב וערבה',43,2022,'ערוץ נחל רחב עם עצי שיטה.','','כן',31.38,34.87],
  ['SITE-17','אתר לדוגמה 17','עוברים ומנטרים','15 דקות','נגב וערבה',60,2020,'ערוץ נחל רחב עם עצי שיטה.','','כן',30.87,34.79],
  ['SITE-18','אתר לדוגמה 18','עוברים ומנטרים','15 דקות','נגב וערבה',26,2021,'ערוץ נחל רחב עם עצי שיטה.','','כן',30.61,34.8],
  ['SITE-19','אתר לדוגמה 19','עוברים ומנטרים','15 דקות','נגב וערבה',22,2019,'ערוץ נחל רחב עם עצי שיטה.','','כן',31.07,34.65],
  ['SITE-20','אתר לדוגמה 20','עוברים ומנטרים','15 דקות','נגב וערבה',53,2018,'ערוץ נחל רחב עם עצי שיטה.','','כן',29.9,35.02],
  ['DEMO-1','מסלול לדוגמה 1','אימוץ','Pollard','כרמל ועמקים',90,2022,'מסלול בבתה ובחורש פתוח, רובו על שביל עפר.','','כן',32.59,35.04],
  ['DEMO-2','מסלול לדוגמה 2','אימוץ','Pollard','גליל וגולן',64,2021,'מסלול לאורך ערוץ נחל ובשולי מטעים.','','כן',33.01,35.395],
  ['DEMO-3','מסלול לדוגמה 3','אימוץ','Pollard','ירושלים והרים',83,2020,'מסלול בין טרסות ובוסתנים נטושים.','','כן',31.77,35.12],
  ['DEMO-4','מסלול לדוגמה 4','אימוץ','Pollard','גליל וגולן',111,2019,'מסלול לאורך ערוץ נחל ובשולי מטעים.','','כן',32.99,35.54],
  ['DEMO-5','מסלול לדוגמה 5','אימוץ','Pollard','גליל וגולן',76,2022,'מסלול לאורך ערוץ נחל ובשולי מטעים.','','כן',33.15,35.62],
  ['DEMO-6','מסלול לדוגמה 6','אימוץ','Pollard','גליל וגולן',45,2021,'מסלול לאורך ערוץ נחל ובשולי מטעים.','','כן',32.95,35.78],
  ['DEMO-7','מסלול לדוגמה 7','אימוץ','Pollard','כרמל ועמקים',118,2018,'מסלול בבתה ובחורש פתוח, רובו על שביל עפר.','','כן',32.7,35],
  ['DEMO-8','מסלול לדוגמה 8','אימוץ','Pollard','כרמל ועמקים',56,2020,'מסלול בבתה ובחורש פתוח, רובו על שביל עפר.','','כן',32.62,35.33],
  ['DEMO-9','מסלול לדוגמה 9','אימוץ','Pollard','שרון ומרכז',84,2021,'מסלול שטוח בין כורכר, חולות ושולי שדות.','','כן',32.33,34.87],
  ['DEMO-10','מסלול לדוגמה 10','אימוץ','Pollard','שרון ומרכז',40,2022,'מסלול שטוח בין כורכר, חולות ושולי שדות.','','כן',31.98,34.97],
  ['DEMO-11','מסלול לדוגמה 11','אימוץ','Pollard','ירושלים והרים',99,2019,'מסלול בין טרסות ובוסתנים נטושים.','','כן',31.73,35.05],
  ['DEMO-12','מסלול לדוגמה 12','אימוץ','Pollard','נגב וערבה',64,2021,'מסלול בערוץ נחל ובמדרונות סלעיים.','','כן',31.25,34.8],
  ['DEMO-13','מסלול לדוגמה 13','אימוץ','Pollard','נגב וערבה',92,2020,'מסלול בערוץ נחל ובמדרונות סלעיים.','','כן',30.62,34.82]
];

// Earlier tab for assigning mentors to routes (until version 7); update() moves its "yes" rows to MENTOR_ROUTES and hides it
var ASSIGN_TAB = 'שיוך חונכים';
var A_CODE = 'קוד מסלול', A_OK = 'אישור החונך';
var TOWN_HELP = 'כדי להציע לך מסלולים באזורך. תמיד נבקש את אישורך לפני שנשייך אליך מסלול.';
var M_STATUSES = ['חדש', 'אושר', 'לא אושר', 'לא פעיל'];

function setup() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('requests')) throw new Error('setup() already ran. To print the links again, run printLinks().');

  // 1. Form
  var form = FormApp.create(ROUTE_FORM_TITLE);
  form.setDescription(ROUTE_FORM_TEXT);
  form.setConfirmationMessage('איזה כיף שחוזרים לנטר! 🦋 ניצור איתך קשר בקרוב לתיאום.');
  form.setShowLinkToRespondAgain(false);
  // University accounts may limit the form to their own users by default
  try { form.setRequireLogin(false); } catch (e) { console.log('setRequireLogin skipped: ' + e.message); }

  var route = form.addTextItem().setTitle(Q.route).setRequired(true)
    .setHelpText('מתמלא לבד כשמגיעים מהמפה. אין צורך לשנות.');
  form.addTextItem().setTitle(Q.name).setRequired(true);
  form.addTextItem().setTitle(Q.phone).setRequired(true).setValidation(phoneRule());
  addEmailItem(form, Q.email);
  form.addCheckboxItem().setTitle(Q.exp).setHelpText('אפשר לסמן יותר מתשובה אחת').setRequired(true)
    .setChoiceValues(['יש לי ניסיון בניטור שיטתי', 'יש לי ניסיון בניטור ספורדי', 'אין לי ניסיון בניטור']);
  form.addParagraphTextItem().setTitle(Q.note);
  addMentorQuestions(form);

  // 2. Private sheet with the requests
  var ss = SpreadsheetApp.create('חוזרים לנטר: בקשות וחונכים (פרטי)');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
  var sheet = prepareTab(ss.getId(), [], 'בקשות מסלולים');
  ss = SpreadsheetApp.openById(ss.getId());
  ss.getSheets().forEach(function (s) { if (s.getSheetId() !== sheet.getSheetId()) ss.deleteSheet(s); });
  sheet.getRange(1, sheet.getLastColumn() + 1).setValue(COL_TYPE).setFontWeight('bold');

  props.setProperties({
    requests: ss.getId(), requestsTab: String(sheet.getSheetId()), form: form.getId(),
    routeUrl: form.createResponse().withItemResponse(route.createResponse('ROUTE_HERE')).toPrefilledUrl()
  });

  if (EMAILS) props.setProperty('emails', EMAILS);

  // 3. Trigger
  ScriptApp.newTrigger('onRequest').forSpreadsheet(ss).onFormSubmit().create();
  setupMentors();
  addMentorRoutes(ss);
  addPlacesTab(ss);
}

/**
 * Last question of the first page (optional): wants a mentor, or wants to be a mentor.
 * Only "wants to be a mentor" opens the next page, and only "more routes: yes" opens the page after it.
 */
function addMentorQuestions(form) {
  form.addMultipleChoiceItem().setTitle(Q.mentor).setHelpText(MENTOR_HELP);
  form.addPageBreakItem().setTitle(PAGE1);
  form.addParagraphTextItem().setTitle(M.reason);
  form.addMultipleChoiceItem().setTitle(MORE);
  form.addPageBreakItem().setTitle(PAGE2);
  form.addTextItem().setTitle(M.town).setRequired(false).setHelpText(TOWN_HELP);
  setMentorPaths(form);
}

/** Choices and page jumps of the mentor questions. */
function setMentorPaths(form) {
  var SUBMIT = FormApp.PageNavigationType.SUBMIT;
  function item(title) { return form.getItems().filter(function (it) { return it.getTitle() === title; })[0]; }
  var mentor = item(Q.mentor).asMultipleChoiceItem(), more = item(MORE).asMultipleChoiceItem();
  var page1 = item(PAGE1).asPageBreakItem(), page2 = item(PAGE2).asPageBreakItem();
  mentor.setRequired(false).setHelpText(MENTOR_HELP).setChoices([mentor.createChoice(WANT, SUBMIT), mentor.createChoice(BE, page1)]);
  page1.setHelpText(MENTOR_TEXT).setGoToPage(SUBMIT); // question skipped: submit, without the mentor pages
  more.setRequired(false);
  page2.setGoToPage(SUBMIT); // "more routes" skipped: submit, without the town page
  more.setChoices([more.createChoice(MORE_YES, page2), more.createChoice(MORE_NO, SUBMIT)]);
}

/** Brings an earlier setup up to date. Safe to run again. */
function update() {
  var props = PropertiesService.getScriptProperties();
  var ss = SpreadsheetApp.openById(props.getProperty('requests'));
  if (EMAILS) props.setProperty('emails', EMAILS);

  // Route form: the type is no longer asked, and the mentor question now leads to the mentor sign-up questions.
  // The columns of the removed questions stay in the Sheet with their old answers
  var rf = FormApp.openById(props.getProperty('form')), titles = [];
  rf.setDescription(ROUTE_FORM_TEXT);
  rf.getItems().forEach(function (it) {
    if (it.getTitle() === COL_TYPE || it.getTitle() === OLD_MENTOR_Q || it.getTitle() === OLD_AREAS_Q) rf.deleteItem(it);
    else titles.push(it.getTitle());
  });
  if (titles.indexOf(Q.mentor) < 0) addMentorQuestions(rf);
  else setMentorPaths(rf);
  rf.getItems().forEach(function (it) { if (it.getTitle() === M.town) it.asTextItem().setRequired(false); }); // optional: we talk with every mentor anyway
  var req = tabById(ss, props.getProperty('requestsTab'));
  var heads = req.getRange(1, 1, 1, req.getLastColumn()).getValues()[0];
  if (heads.indexOf(COL_TYPE) < 0) req.getRange(1, req.getLastColumn() + 1).setValue(COL_TYPE).setFontWeight('bold');
  var men = tabById(ss, props.getProperty('mentorsTab'));
  hideColumn(req, OLD_MENTOR_Q);
  hideColumn(req, OLD_AREAS_Q);
  hideColumn(men, OLD_AREAS_Q);

  // Mentors' routes are now written in the mentors tab, and the places tab shows them
  addMentorRoutes(ss);
  addPlacesTab(ss);
  var places = ss.getSheetByName(PLACES_TAB), ph = places.getRange(1, 1, 1, places.getLastColumn()).getValues()[0];
  if (ph.indexOf('מיקום') >= 0 && ph.indexOf('lat') < 0) { // version 8: one column, "lat, lon; lat, lon"
    var cl = ph.indexOf('מיקום') + 1, n = Math.max(places.getLastRow() - 1, 1);
    places.insertColumnAfter(cl);
    var ll = places.getRange(2, cl, n, 1).getValues().map(function (r) {
      var p = String(r[0]).split(';')[0].split(',');
      return p.length === 2 ? [Number(p[0]), Number(p[1])] : ['', ''];
    });
    places.getRange(1, cl, 1, 2).setValues([['lat', 'lon']]).setFontWeight('bold');
    places.getRange(2, cl, n, 2).setValues(ll);
  }
  placesExtras(ss, places);

  // Mentor form: new text, no region question
  var form = FormApp.openByUrl(men.getFormUrl());
  form.setDescription(MENTOR_FORM_TEXT);
  form.getItems().forEach(function (it) {
    if (it.getTitle() === OLD_AREAS_Q) form.deleteItem(it);
    else if (it.getTitle() === M.town) it.asTextItem().setRequired(false).setHelpText(TOWN_HELP);
  });
  [rf, form].forEach(function (f) {
    f.getItems().forEach(function (it) { if (it.getTitle() === Q.phone) it.asTextItem().setValidation(phoneRule()); });
  });

  // The separate public status Sheet is no longer needed: stop updating it and move it to the trash
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'onStatusEdit') ScriptApp.deleteTrigger(t); });
  var pub = props.getProperty('status');
  if (pub) { DriveApp.getFileById(pub).setTrashed(true); props.deleteProperty('status'); }

  // A form left over from an earlier attempt: mark it, do not delete it
  var same = DriveApp.getFilesByName(ROUTE_FORM_TITLE), marked = 0;
  while (same.hasNext()) {
    var f = same.next();
    if (f.getId() !== props.getProperty('form')) { f.setName('למחיקה - ' + ROUTE_FORM_TITLE); marked++; }
  }
  console.log('UPDATE OK. Old forms marked for deletion: ' + marked);
}

/** Column MENTOR_ROUTES in the mentors tab; moves the agreed rows of the old assignment tab into it, once. */
function addMentorRoutes(ss) {
  var men = tabById(ss, PropertiesService.getScriptProperties().getProperty('mentorsTab'));
  var heads = men.getRange(1, 1, 1, men.getLastColumn()).getValues()[0];
  if (heads.indexOf(MENTOR_ROUTES) >= 0) return;
  var c = men.getLastColumn() + 1;
  men.getRange(1, c).setValue(MENTOR_ROUTES).setFontWeight('bold')
    .setNote('קודים מגיליון "' + PLACES_TAB + '", מופרדים בפסיקים, למשל: DEMO-4, SITE-2. רק אחרי שהחונך הסכים.');
  var old = ss.getSheetByName(ASSIGN_TAB);
  if (!old) return;
  var cName = col(men, M.name) - 1, names = men.getDataRange().getValues();
  var cCode = col(old, A_CODE) - 1, cWho = col(old, 'שם החונך') - 1, cOk = col(old, A_OK) - 1;
  old.getDataRange().getValues().slice(1).forEach(function (a) {
    if (a[cOk] !== 'כן') return;
    for (var i = 1; i < names.length; i++) {
      if (String(names[i][cName]).trim() !== String(a[cWho]).trim()) continue;
      var cell = men.getRange(i + 1, c), now = String(cell.getValue());
      cell.setValue((now ? now + ', ' : '') + String(a[cCode]).trim());
      return;
    }
    console.log('Mentor not found in the mentors tab, route not moved: ' + a[cWho] + ' ' + a[cCode]);
  });
  old.hideSheet();
}

/** Tab of sites and routes, with sample rows; the two mentor columns fill themselves from the mentors tab. */
function addPlacesTab(ss) {
  if (ss.getSheetByName(PLACES_TAB)) return;
  var men = tabById(ss, PropertiesService.getScriptProperties().getProperty('mentorsTab'));
  var sheet = ss.insertSheet(PLACES_TAB, 0);
  var w = P_HEAD.length, n = SAMPLE_PLACES.length;
  sheet.getRange(1, 1, 1, w).setValues([P_HEAD]).setFontWeight('bold');
  sheet.getRange(2, 1, 1000, 1).setNumberFormat('@'); // a code such as 12-3 stays text
  sheet.getRange(2, 1, n, SAMPLE_PLACES[0].length).setValues(SAMPLE_PLACES);
  Object.keys(P_LISTS).forEach(function (h) {
    sheet.getRange(2, P_HEAD.indexOf(h) + 1, 1000, 1)
      .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(P_LISTS[h], true).build());
  });
  // One formula in the header cell fills the whole column: approved mentors whose codes include this row's code
  var tab = "'" + men.getName() + "'!", L = function (t) { return tab + letter(col(men, t)) + '2:' + letter(col(men, t)); };
  function mentorCol(head, field) {
    return '={"' + head + '"; MAP(A2:A, LAMBDA(c, IF(c="", "", IFERROR(TEXTJOIN(", ", TRUE, FILTER(' + L(field) + ', ' +
      L(COL_STATUS) + '="' + M_STATUSES[1] + '", ISNUMBER(SEARCH(","&c&",", ","&SUBSTITUTE(' + L(MENTOR_ROUTES) + ', " ", "")&",")))), ""))))}';
  }
  sheet.getRange(1, P_HEAD.indexOf('שם החונך (אוטומטי)') + 1).setFormula(mentorCol('שם החונך (אוטומטי)', M.name));
  sheet.getRange(1, P_HEAD.indexOf('טלפון החונך (אוטומטי)') + 1).setFormula(mentorCol('טלפון החונך (אוטומטי)', M.phone));
  sheet.setFrozenRows(1);
  sheet.setRightToLeft(true);
  placesExtras(ss, sheet);
}

/** Regions tab, header notes and the region drop-down of the places tab. Safe to run again. */
function placesExtras(ss, sheet) {
  var reg = ss.getSheetByName(REGIONS_TAB);
  if (!reg) {
    reg = ss.insertSheet(REGIONS_TAB, 1);
    reg.getRange(1, 1).setValue('אזור').setFontWeight('bold')
      .setNote('אזור בכל שורה, לפי הסדר שבו יופיעו באתר. אפשר להוסיף, לשנות או למחוק. מסלול שהאזור שלו לא כאן לא יופיע באתר.');
    reg.getRange(2, 1, SAMPLE_REGIONS.length, 1).setValues(SAMPLE_REGIONS.map(function (x) { return [x]; }));
    reg.setFrozenRows(1);
    reg.setRightToLeft(true);
  }
  sheet.getRange(2, col(sheet, 'אזור'), 1000, 1)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(reg.getRange('A2:A'), true).build());
  var heads = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  addCheckColumn(ss, sheet, heads);
  Object.keys(P_NOTES).forEach(function (h) { // a header cell that holds a formula may show its result instead
    var i = heads.indexOf(h);
    if (i >= 0) sheet.getRange(1, i + 1).setNote(P_NOTES[h]);
  });
}

/** Last column "מופיע באתר? (אוטומטי)": for each row, "כן", or why the site skips it (same rules as publicPlaces and the map). */
var CHECK_HEAD = 'מופיע באתר? (אוטומטי)';
function addCheckColumn(ss, sheet, heads) {
  if (heads.some(function (h) { return String(h).indexOf('מופיע באתר') >= 0; })) return;
  var L = function (h) { var c = letter(col(sheet, h)); return c + '2:' + c; };
  var reg = "'" + REGIONS_TAB + "'!A2:A";
  var f = 'IF(code="", "", IF(show="לא", "לא: מוסתר", IF(NOT(REGEXMATCH(TO_TEXT(code), "^[A-Za-z0-9_.-]{1,20}$")), "לא: קוד לא תקין", ' +
    'IF(COUNTIF(' + L('קוד') + ', code)>1, "לא: קוד כפול", IF(AND(prot<>"עוברים ומנטרים", prot<>"אימוץ"), "לא: חסר פרוטוקול", ' +
    'IF(COUNTIF(' + reg + ', reg)=0, "לא: אזור לא ברשימה", IF(OR(NOT(ISNUMBER(lat)), NOT(ISNUMBER(lon))), "לא: lat או lon חסר או לא מספר", ' +
    'IF(OR(lat<=29, lat>=34, lon<=33.5, lon>=36.5), "לא: lat או lon מחוץ לישראל (אולי הוחלפו?)", "כן"))))))))';
  var c = sheet.getLastColumn() + 1;
  sheet.getRange(1, c).setFormula('={"' + CHECK_HEAD + '"; MAP(' + [L('קוד'), L('פרוטוקול'), L('אזור'), L('להציג במפה?'), L('lat'), L('lon')].join(', ') +
    ', LAMBDA(code, prot, reg, show, lat, lon, ' + f + '))}')
    .setNote('מתמלא לבד. "כן": השורה מופיעה באתר. אחרת כתוב למה לא. לא לכתוב כאן.');
}

/** Column letter from its number (1 = A). */
function letter(n) {
  var s = '';
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s;
  return s;
}

/** Hides the column of a question that is no longer asked; its old answers stay. */
function hideColumn(sheet, title) {
  var i = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].indexOf(title);
  if (i >= 0) sheet.hideColumns(i + 1);
}

/** Read by the map: codes of adopted routes and of routes with a mentor. Nothing else leaves the Sheet. */
function doGet() {
  return ContentService.createTextOutput(JSON.stringify(routeStatus())).setMimeType(ContentService.MimeType.JSON);
}

function routeStatus() {
  var props = PropertiesService.getScriptProperties();
  var ss = SpreadsheetApp.openById(props.getProperty('requests'));
  var adopted = {}, mentors = {};
  function add(set, code) { // only a plain code: free text typed by a visitor is never made public
    code = String(code).trim();
    if (/^[\w.\-]{1,20}$/.test(code)) set[code] = true;
  }
  var sheet = tabById(ss, props.getProperty('requestsTab'));
  var cType = col(sheet, COL_TYPE) - 1, cRoute = col(sheet, Q.route) - 1, cStatus = col(sheet, COL_STATUS) - 1;
  sheet.getDataRange().getValues().slice(1).forEach(function (r) {
    var parts = String(r[cRoute]).split('|'); // "code | name", as filled in by the map
    if (r[cType] === T_ADOPT && r[cStatus] === APPROVED && parts.length === 2) add(adopted, parts[0]);
  });
  var men = tabById(ss, props.getProperty('mentorsTab'));
  var heads = men.getRange(1, 1, 1, men.getLastColumn()).getValues()[0];
  if (heads.indexOf(MENTOR_ROUTES) >= 0) { // approved mentors only
    var cMs = col(men, COL_STATUS) - 1, cMr = col(men, MENTOR_ROUTES) - 1;
    men.getDataRange().getValues().slice(1).forEach(function (r) {
      if (r[cMs] === M_STATUSES[1]) String(r[cMr]).split(',').forEach(function (c) { if (c.trim()) add(mentors, c); });
    });
  }
  return { adopted: Object.keys(adopted), mentors: Object.keys(mentors), places: publicPlaces(ss), regions: publicRegions(ss) };
}

/** Public columns of the places tab, and the regions, for the map.
 * Never the mentor's name or phone, the number of counts, or the team's notes. */
function publicPlaces(ss) {
  var sheet = ss.getSheetByName(PLACES_TAB);
  if (!sheet) return undefined; // no tab yet: the map keeps its own sample data
  var c = {};
  ['קוד', 'שם', 'פרוטוקול', 'שיטת ניטור', 'אזור', 'תיאור קצר', 'הערות גישה', 'להציג במפה?', 'lat', 'lon']
    .forEach(function (h) { c[h] = col(sheet, h) - 1; });
  var out = [];
  sheet.getDataRange().getValues().slice(1).forEach(function (r) {
    var code = String(r[c['קוד']]).trim();
    if (!/^[\w.\-]{1,20}$/.test(code) || r[c['להציג במפה?']] === 'לא' || // empty "show" counts as yes
      P_LISTS['פרוטוקול'].indexOf(String(r[c['פרוטוקול']]).trim()) < 0) return;
    function t(h, max) { return String(r[c[h]]).trim().slice(0, max || 500); }
    out.push({ code: code, name: t('שם', 120), protocol: t('פרוטוקול'), method: t('שיטת ניטור'), region: t('אזור'),
      desc: t('תיאור קצר'), access: t('הערות גישה'), lat: Number(r[c.lat]), lon: Number(r[c.lon]) });
  });
  return out;
}

/** Regions in their order, from the regions tab. */
function publicRegions(ss) {
  var reg = ss.getSheetByName(REGIONS_TAB);
  if (!reg || reg.getLastRow() < 2) return undefined;
  return reg.getRange(2, 1, reg.getLastRow() - 1, 1).getValues()
    .map(function (r) { return String(r[0]).trim().slice(0, 60); }).filter(Boolean);
}

function tabById(ss, id) {
  return ss.getSheets().filter(function (s) { return String(s.getSheetId()) === id; })[0];
}

/** Mentor form, with its own tab in the private requests Sheet. Called by setup(). */
function setupMentors() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('requests');
  if (!id) throw new Error('Run setup() first.');
  if (props.getProperty('mentorsTab')) throw new Error('The mentor form already exists. To print the links again, run printLinks().');
  var ss = SpreadsheetApp.openById(id);
  // Earlier version of setup(): the tab of the route requests was not recorded
  if (!props.getProperty('requestsTab')) props.setProperty('requestsTab', String(formTabs(ss)[0].getSheetId()));

  var form = FormApp.create('חוזרים לנטר: הצטרפות כחונכים');
  form.setDescription(MENTOR_FORM_TEXT);
  form.setConfirmationMessage('תודה! 🦋 ניצור איתך קשר בקרוב.');
  form.setShowLinkToRespondAgain(false);
  try { form.setRequireLogin(false); } catch (e) { console.log('setRequireLogin skipped: ' + e.message); }
  form.addTextItem().setTitle(M.name).setRequired(true);
  form.addTextItem().setTitle(M.phone).setRequired(true).setValidation(phoneRule());
  addEmailItem(form, M.email);
  form.addTextItem().setTitle(M.town).setRequired(false).setHelpText(TOWN_HELP);
  form.addParagraphTextItem().setTitle(M.reason);

  var known = formTabs(ss).map(function (s) { return s.getSheetId(); });
  form.setDestination(FormApp.DestinationType.SPREADSHEET, id);
  var sheet = prepareTab(id, known, 'חונכים');
  props.setProperties({ mentorsTab: String(sheet.getSheetId()), mentorUrl: form.getPublishedUrl() });
  printLinks();
}

/** Waits for the responses tab of a new form, names it and adds the two team columns. */
function prepareTab(id, known, title) {
  var sheet = null;
  for (var k = 0; k < 10 && !sheet; k++) { // the tab can take a few seconds to appear
    Utilities.sleep(1500);
    SpreadsheetApp.flush();
    sheet = formTabs(SpreadsheetApp.openById(id)).filter(function (s) { return known.indexOf(s.getSheetId()) < 0; })[0] || null;
  }
  if (!sheet) throw new Error('The responses tab was not created. Delete the new form (and, after setup, the new Sheet) and run again.');
  sheet.setName(title);
  sheet.getRange(1, sheet.getLastColumn() + 1, 1, 2).setValues([[COL_STATUS, COL_TEAM]]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  return sheet;
}

/** Phone: digits, spaces, hyphens, brackets and a plus sign, 9 to 20 characters. */
function phoneRule() {
  return FormApp.createTextValidation().setHelpText('נא לכתוב מספר טלפון מלא').requireTextMatchesPattern('^[0-9+() \\-]{9,20}$').build();
}

function addEmailItem(form, title) {
  form.addTextItem().setTitle(title).setRequired(true).setValidation(
    FormApp.createTextValidation().setHelpText('נא לכתוב כתובת אימייל תקינה').requireTextIsEmail().build());
}

/** Prints the values for the site, and the link to the requests sheet. */
function printLinks() {
  var p = PropertiesService.getScriptProperties().getProperties();
  // The first version had two links, with the type filled in; both still work (the type is ignored)
  console.log('ROUTE_FORM_URL: ' + (p.routeUrl || p.adopt));
  console.log('MENTOR_FORM_URL: ' + p.mentorUrl);
  console.log('Requests sheet (private, do not publish): ' + SpreadsheetApp.openById(p.requests).getUrl());
}

/** Tabs that receive form responses. */
function formTabs(ss) {
  return ss.getSheets().filter(function (s) { return s.getFormUrl(); });
}

/** Column number (from 1) by header text. */
function col(sheet, title) {
  var i = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].indexOf(title);
  if (i < 0) throw new Error('Column not found: ' + title);
  return i + 1;
}

/** Status "new" with a drop-down, in one row. */
function markNew(sheet, row, statuses) {
  var cell = sheet.getRange(row, col(sheet, COL_STATUS));
  cell.setValue(statuses[0]);
  try {
    cell.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(statuses, true).build());
  } catch (err) { console.log('No drop-down: ' + err.message); }
}

function codeOf(route) {
  var parts = String(route).split('|'); // "code | name", as filled in by the map
  return parts.length === 2 ? parts[0].trim() : '';
}

/** Adopt, or share if another request for the same route was already approved as an adoption. */
function requestType(sheet, row, route) {
  var code = codeOf(route);
  var cType = col(sheet, COL_TYPE) - 1, cRoute = col(sheet, Q.route) - 1, cStatus = col(sheet, COL_STATUS) - 1;
  var taken = code && sheet.getDataRange().getValues().some(function (r, i) {
    return i > 0 && i + 1 !== row && r[cType] === T_ADOPT && r[cStatus] === APPROVED && codeOf(r[cRoute]) === code;
  });
  return taken ? T_SHARE : T_ADOPT;
}

/** Adds someone from the route form to the mentors tab; if the email is already there, only adds a note. */
function addMentor(ss, val) {
  var sheet = tabById(ss, PropertiesService.getScriptProperties().getProperty('mentorsTab'));
  var note = 'הגיע.ה מטופס בקשת מסלול: ' + val(Q.route) + (val(MORE) === MORE_NO ? ' (רק במסלול הזה)' : val(MORE) ? '' : ' (לא ענה.תה אם גם במסלולים נוספים)');
  var cEmail = col(sheet, M.email), cNote = col(sheet, COL_TEAM), email = val(Q.email).toLowerCase();
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (email && String(rows[i][cEmail - 1]).trim().toLowerCase() === email) {
      sheet.getRange(i + 1, cNote).setValue((rows[i][cNote - 1] ? rows[i][cNote - 1] + '\n' : '') + note);
      return;
    }
  }
  var row = rows.length + 1;
  if (row > sheet.getMaxRows()) sheet.insertRowAfter(sheet.getMaxRows());
  sheet.getRange(row, 1).setValue(new Date());
  Object.keys(M).forEach(function (k) {
    // The apostrophe keeps the answer as text (a phone number keeps its first 0); it is not shown in the cell
    if (val(M[k])) sheet.getRange(row, col(sheet, M[k])).setValue("'" + val(M[k]));
  });
  sheet.getRange(row, cNote).setValue(note);
  markNew(sheet, row, M_STATUSES);
}

/** New response in either form: status, type of request, mentor sign-up if asked for, and an email with the details. */
function onRequest(e) {
  var props = PropertiesService.getScriptProperties();
  var sheet = e.range.getSheet(), row = e.range.getRow();
  function val(q) { return ((e.namedValues[q] || [''])[0] || '').trim(); }
  function line(q) { return q.replace(/\?$/, '') + ': ' + (val(q) || '-'); }
  var isMentorForm = String(sheet.getSheetId()) === props.getProperty('mentorsTab');
  var statuses = isMentorForm ? M_STATUSES : STATUSES, subject, lines, problems = [];
  // A problem in the Sheet (for example a renamed column) must not stop the email
  function attempt(what, f) { try { return f(); } catch (err) { problems.push(what + ': ' + err.message); } }
  attempt('סטטוס', function () { markNew(sheet, row, statuses); });

  if (isMentorForm) {
    subject = 'חונך חדש מבקש להצטרף' + (val(M.town) ? ': ' + val(M.town) : ''); // the town is optional
    lines = Object.keys(M).map(function (k) { return line(M[k]); });
  } else {
    var wantsToMentor = val(Q.mentor) === BE;
    var type = attempt('סוג הבקשה', function () {
      var t = requestType(sheet, row, val(Q.route));
      sheet.getRange(row, col(sheet, COL_TYPE)).setValue(t);
      return t;
    }) || T_ADOPT;
    subject = 'מנטר חדש מבקש להצטרף: ' + (type === T_SHARE ? 'חלוקת' : 'אימוץ') + ' מסלול, ' + val(Q.route) +
      (wantsToMentor ? ' (וגם כחונך)' : '');
    lines = ['הבקשה: ' + type].concat(Object.keys(Q).map(function (k) { return line(Q[k]); }));
    if (wantsToMentor) {
      lines = lines.concat(['', 'פרטי החונכות (נוספו גם לגיליון החונכים):', line(M.reason), line(MORE)]);
      if (val(MORE) === MORE_YES) lines = lines.concat([line(M.town)]);
      attempt('הוספה לגיליון החונכים', function () { addMentor(sheet.getParent(), val); });
    }
  }
  if (problems.length) lines = lines.concat(['', 'שים לב, משהו לא נרשם בגיליון:'], problems);
  var mail = {
    to: EMAILS || props.getProperty('emails') || Session.getEffectiveUser().getEmail(),
    subject: subject,
    body: lines.join('\n') + '\n\nלגיליון (לאישור, לשנות את הסטטוס ל"' + statuses[1] + '"):\n' +
      sheet.getParent().getUrl() + '#gid=' + sheet.getSheetId(),
    name: 'חוזרים לנטר'
  };
  if (val(M.email)) mail.replyTo = val(M.email);
  MailApp.sendEmail(mail);
}
