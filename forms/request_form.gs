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
 * update(): run once where an earlier version of setup() already ran (15 Dec 2026).
 *
 * This file is in a public repository: fill in the email addresses only in script.google.com, never here.
 */
var EMAILS = ''; // who gets the email, separated by commas; empty = only the account that runs the script

var ROUTE_FORM_TITLE = 'חוזרים לנטר: בקשה לאימוץ או לחלוקת מסלול';
var T_ADOPT = 'לאמץ מסלול';
var T_SHARE = 'לחלוק מסלול שכבר אומץ';
var Q = {
  type: 'מה הבקשה?',
  route: 'המסלול',
  name: 'שם מלא',
  phone: 'טלפון',
  email: 'אימייל',
  exp: 'ניסיון קודם בניטור פרפרים',
  mentor: 'ליווי של חונך',
  note: 'משהו שחשוב לך להוסיף?'
};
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
  areas: 'לאילו אזורים נוח לך להגיע?',
  reason: 'מה גרם לך להצטרף כחונך.ת?'
};
var AREAS = ['גליל וגולן', 'כרמל ועמקים', 'שרון ומרכז', 'ירושלים והרים', 'נגב וערבה']; // same names as REGIONS in js/data.js
// Tab for assigning mentors to routes, filled in by hand
var ASSIGN_TAB = 'שיוך חונכים';
var A_CODE = 'קוד מסלול', A_OK = 'אישור החונך';
var A_HEAD = [A_CODE, 'שם המסלול', 'שם החונך', A_OK, 'הערות'];
var A_OPTIONS = ['ממתין', 'כן', 'לא'];
var TOWN_HELP = 'כדי להציע לך מסלולים באזורך. תמיד נבקש את אישורך לפני שנשייך אליך מסלול.';
var M_STATUSES = ['חדש', 'אושר', 'לא אושר', 'לא פעיל'];

function setup() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('requests')) throw new Error('setup() already ran. To print the links again, run printLinks().');

  // 1. Form
  var form = FormApp.create(ROUTE_FORM_TITLE);
  form.setDescription('גרסת בדיקה\n\nממלאים כמה פרטים, ואנחנו ניצור קשר לתיאום.\n' +
    'הפרטים ישמשו את צוות התוכנית רק לתיאום הבקשה, ולא יפורסמו.');
  form.setConfirmationMessage('איזה כיף שחוזרים לנטר! 🦋 ניצור איתך קשר בקרוב לתיאום.');
  form.setShowLinkToRespondAgain(false);
  // University accounts may limit the form to their own users by default
  try { form.setRequireLogin(false); } catch (e) { console.log('setRequireLogin skipped: ' + e.message); }

  var type = form.addMultipleChoiceItem().setTitle(Q.type).setChoiceValues([T_ADOPT, T_SHARE]).setRequired(true);
  var route = form.addTextItem().setTitle(Q.route).setRequired(true)
    .setHelpText('מתמלא לבד כשמגיעים מהמפה. אין צורך לשנות.');
  form.addTextItem().setTitle(Q.name).setRequired(true);
  form.addTextItem().setTitle(Q.phone).setRequired(true);
  addEmailItem(form, Q.email);
  form.addCheckboxItem().setTitle(Q.exp).setHelpText('אפשר לסמן יותר מתשובה אחת').setRequired(true)
    .setChoiceValues(['יש לי ניסיון בניטור שיטתי', 'יש לי ניסיון בניטור ספורדי', 'אין לי ניסיון בניטור']);
  form.addCheckboxItem().setTitle(Q.mentor).setChoiceValues(['אשמח לחונך ביציאה הראשונה, אם יש באזור']);
  form.addParagraphTextItem().setTitle(Q.note);

  // 2. Private sheet with the requests
  var ss = SpreadsheetApp.create('חוזרים לנטר: בקשות וחונכים (פרטי)');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
  var sheet = prepareTab(ss.getId(), [], 'בקשות מסלולים');
  ss = SpreadsheetApp.openById(ss.getId());
  ss.getSheets().forEach(function (s) { if (s.getSheetId() !== sheet.getSheetId()) ss.deleteSheet(s); });

  props.setProperties({
    requests: ss.getId(), requestsTab: String(sheet.getSheetId()), form: form.getId(),
    adopt: prefilled(form, type, route, T_ADOPT), share: prefilled(form, type, route, T_SHARE)
  });

  // 3. Trigger
  ScriptApp.newTrigger('onRequest').forSpreadsheet(ss).onFormSubmit().create();
  addAssignTab(ss);
  setupMentors();
}

/** Tab "mentor assignments": one row per route; the sample routes are filled in for testing. */
function addAssignTab(ss) {
  if (ss.getSheetByName(ASSIGN_TAB)) return;
  var sheet = ss.insertSheet(ASSIGN_TAB, ss.getSheets().length);
  var rows = [];
  for (var i = 1; i <= 13; i++) rows.push(['DEMO-' + i, 'מסלול לדוגמה ' + i, '', '', '']);
  sheet.getRange(1, 1, 1, A_HEAD.length).setValues([A_HEAD]).setFontWeight('bold');
  sheet.getRange(2, 1, 500, 1).setNumberFormat('@'); // text, so that a code such as 12-3 does not become a date
  sheet.getRange(2, 1, rows.length, A_HEAD.length).setValues(rows);
  sheet.getRange(2, A_HEAD.indexOf(A_OK) + 1, 500, 1)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(A_OPTIONS, true).build());
  sheet.setFrozenRows(1);
  sheet.setRightToLeft(true);
}

/** Moves an earlier setup to one Sheet. Safe to run again. */
function update() {
  var props = PropertiesService.getScriptProperties();
  var ss = SpreadsheetApp.openById(props.getProperty('requests'));
  addAssignTab(ss);

  // New help text under "town" in the mentor form
  var form = FormApp.openByUrl(tabById(ss, props.getProperty('mentorsTab')).getFormUrl());
  form.getItems().forEach(function (it) { if (it.getTitle() === M.town) it.setHelpText(TOWN_HELP); });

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
  var cType = col(sheet, Q.type) - 1, cRoute = col(sheet, Q.route) - 1, cStatus = col(sheet, COL_STATUS) - 1;
  sheet.getDataRange().getValues().slice(1).forEach(function (r) {
    var parts = String(r[cRoute]).split('|'); // "code | name", as filled in by the map
    if (r[cType] === T_ADOPT && r[cStatus] === APPROVED && parts.length === 2) add(adopted, parts[0]);
  });
  var assign = ss.getSheetByName(ASSIGN_TAB);
  if (assign) {
    var cCode = col(assign, A_CODE) - 1, cOk = col(assign, A_OK) - 1;
    assign.getDataRange().getValues().slice(1).forEach(function (r) { if (r[cOk] === 'כן') add(mentors, r[cCode]); });
  }
  return { adopted: Object.keys(adopted), mentors: Object.keys(mentors) };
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
  form.setDescription('גרסת בדיקה\n\nמלווים מנטר שחוזר לשטח: ביציאה הראשונה, ובהמשך לפי הצורך.\n' +
    'הפרטים ישמשו את צוות התוכנית רק לתיאום החונכות, ולא יפורסמו.');
  form.setConfirmationMessage('תודה! 🦋 ניצור איתך קשר בקרוב.');
  form.setShowLinkToRespondAgain(false);
  try { form.setRequireLogin(false); } catch (e) { console.log('setRequireLogin skipped: ' + e.message); }
  form.addTextItem().setTitle(M.name).setRequired(true);
  form.addTextItem().setTitle(M.phone).setRequired(true);
  addEmailItem(form, M.email);
  form.addTextItem().setTitle(M.town).setRequired(true).setHelpText(TOWN_HELP);
  form.addCheckboxItem().setTitle(M.areas).setHelpText('אפשר לסמן יותר מתשובה אחת').setRequired(true).setChoiceValues(AREAS);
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

function addEmailItem(form, title) {
  form.addTextItem().setTitle(title).setRequired(true).setValidation(
    FormApp.createTextValidation().setHelpText('נא לכתוב כתובת אימייל תקינה').requireTextIsEmail().build());
}

/** Prints the values for the site, and the link to the requests sheet. */
function printLinks() {
  var p = PropertiesService.getScriptProperties().getProperties();
  console.log('ADOPT_FORM_URL: ' + p.adopt);
  console.log('SHARE_FORM_URL: ' + p.share);
  console.log('MENTOR_FORM_URL: ' + p.mentorUrl);
  console.log('Requests sheet (private, do not publish): ' + SpreadsheetApp.openById(p.requests).getUrl());
}

/** Form link with the type filled in, and ROUTE_HERE where the map puts the route. */
function prefilled(form, type, route, value) {
  return form.createResponse()
    .withItemResponse(type.createResponse(value))
    .withItemResponse(route.createResponse('ROUTE_HERE'))
    .toPrefilledUrl();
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

/** New response in either form: status "new" with a drop-down, and an email with all the details. */
function onRequest(e) {
  var sheet = e.range.getSheet();
  var mentor = String(sheet.getSheetId()) === PropertiesService.getScriptProperties().getProperty('mentorsTab');
  var fields = mentor ? M : Q, statuses = mentor ? M_STATUSES : STATUSES;
  var cell = sheet.getRange(e.range.getRow(), col(sheet, COL_STATUS));
  cell.setValue(statuses[0]);
  try {
    cell.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(statuses, true).build());
  } catch (err) { console.log('No drop-down: ' + err.message); }

  function val(q) { return ((e.namedValues[q] || [''])[0] || '').trim(); }
  var lines = Object.keys(fields).map(function (k) { return fields[k].replace(/\?$/, '') + ': ' + (val(fields[k]) || '-'); });
  var mail = {
    to: EMAILS || Session.getEffectiveUser().getEmail(),
    subject: mentor ? 'חונך חדש מבקש להצטרף: ' + val(M.town)
      : 'מנטר חדש מבקש להצטרף: ' + (val(Q.type) === T_SHARE ? 'חלוקת' : 'אימוץ') + ' מסלול, ' + val(Q.route),
    body: lines.join('\n') + '\n\nלגיליון (לאישור, לשנות את הסטטוס ל"' + statuses[1] + '"):\n' +
      sheet.getParent().getUrl() + '#gid=' + sheet.getSheetId(),
    name: 'חוזרים לנטר'
  };
  if (val(fields.email)) mail.replyTo = val(fields.email);
  MailApp.sendEmail(mail);
}
