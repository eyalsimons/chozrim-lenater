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
  addAssignTab(ss);
  setupMentors();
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
  form.addTextItem().setTitle(M.town).setRequired(true).setHelpText(TOWN_HELP);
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

/** Brings an earlier setup up to date. Safe to run again. */
function update() {
  var props = PropertiesService.getScriptProperties();
  var ss = SpreadsheetApp.openById(props.getProperty('requests'));
  addAssignTab(ss);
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
  var req = tabById(ss, props.getProperty('requestsTab'));
  var heads = req.getRange(1, 1, 1, req.getLastColumn()).getValues()[0];
  if (heads.indexOf(COL_TYPE) < 0) req.getRange(1, req.getLastColumn() + 1).setValue(COL_TYPE).setFontWeight('bold');
  var men = tabById(ss, props.getProperty('mentorsTab'));
  hideColumn(req, OLD_MENTOR_Q);
  hideColumn(req, OLD_AREAS_Q);
  hideColumn(men, OLD_AREAS_Q);

  // Mentor form: new text, no region question
  var form = FormApp.openByUrl(men.getFormUrl());
  form.setDescription(MENTOR_FORM_TEXT);
  form.getItems().forEach(function (it) {
    if (it.getTitle() === OLD_AREAS_Q) form.deleteItem(it);
    else if (it.getTitle() === M.town) it.setHelpText(TOWN_HELP);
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
  form.setDescription(MENTOR_FORM_TEXT);
  form.setConfirmationMessage('תודה! 🦋 ניצור איתך קשר בקרוב.');
  form.setShowLinkToRespondAgain(false);
  try { form.setRequireLogin(false); } catch (e) { console.log('setRequireLogin skipped: ' + e.message); }
  form.addTextItem().setTitle(M.name).setRequired(true);
  form.addTextItem().setTitle(M.phone).setRequired(true).setValidation(phoneRule());
  addEmailItem(form, M.email);
  form.addTextItem().setTitle(M.town).setRequired(true).setHelpText(TOWN_HELP);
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
    subject = 'חונך חדש מבקש להצטרף: ' + val(M.town);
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
