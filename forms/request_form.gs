/**
 * Request form: adopt or share a route (step 5).
 * Google Apps Script, run once from script.google.com in the account that will own the form.
 *
 * setup() creates:
 *   1. the Google Form
 *   2. a private Sheet with the requests (personal data), with a status column
 *   3. a separate public Sheet with route code and status only, read by the map
 *   4. two triggers: an email for each new request, and an update of the public sheet when a status changes
 *
 * This file is in a public repository: fill in the email addresses only in script.google.com, never here.
 */
var EMAILS = ''; // who gets the email, separated by commas; empty = only the account that runs the script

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

function setup() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('requests')) throw new Error('setup() already ran. To print the links again, run printLinks().');

  // 1. Form
  var form = FormApp.create('חוזרים לנטר: בקשה לאימוץ או לחלוקת מסלול');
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
  form.addTextItem().setTitle(Q.email).setRequired(true).setValidation(
    FormApp.createTextValidation().setHelpText('נא לכתוב כתובת אימייל תקינה').requireTextIsEmail().build());
  form.addCheckboxItem().setTitle(Q.exp).setHelpText('אפשר לסמן יותר מתשובה אחת').setRequired(true)
    .setChoiceValues(['יש לי ניסיון בניטור שיטתי', 'יש לי ניסיון בניטור ספורדי', 'אין לי ניסיון בניטור']);
  form.addCheckboxItem().setTitle(Q.mentor).setChoiceValues(['אשמח לחונך ביציאה הראשונה, אם יש באזור']);
  form.addParagraphTextItem().setTitle(Q.note);

  // 2. Private sheet with the requests
  var ss = SpreadsheetApp.create('חוזרים לנטר: בקשות אימוץ וחלוקה (פרטי)');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
  var sheet = null;
  for (var k = 0; k < 10 && !sheet; k++) { // the responses tab can take a few seconds to appear
    Utilities.sleep(1500);
    SpreadsheetApp.flush();
    ss = SpreadsheetApp.openById(ss.getId());
    sheet = responsesSheet(ss);
  }
  if (!sheet) throw new Error('The responses tab was not created. Delete the new files and run setup() again.');
  var last = sheet.getLastColumn();
  sheet.getRange(1, last + 1, 1, 2).setValues([[COL_STATUS, COL_TEAM]]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  ss.getSheets().forEach(function (s) { if (s.getSheetId() !== sheet.getSheetId()) ss.deleteSheet(s); });

  // 3. Public status sheet
  var pub = SpreadsheetApp.create('חוזרים לנטר: סטטוס מסלולים (ציבורי, בלי פרטים אישיים)');
  pub.getSheets()[0].getRange('A1:B1').setValues([['code', 'status']]);

  props.setProperties({
    requests: ss.getId(), status: pub.getId(), form: form.getId(),
    adopt: prefilled(form, type, route, T_ADOPT), share: prefilled(form, type, route, T_SHARE)
  });

  // 4. Triggers
  ScriptApp.newTrigger('onRequest').forSpreadsheet(ss).onFormSubmit().create();
  ScriptApp.newTrigger('onStatusEdit').forSpreadsheet(ss).onEdit().create();

  try {
    DriveApp.getFileById(pub.getId()).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    console.log('PROBLEM: this account does not allow public sharing, so the map cannot read the status: ' + e.message);
  }
  printLinks();
}

/** Prints the three values for js/requests.js, and the link to the requests sheet. */
function printLinks() {
  var p = PropertiesService.getScriptProperties().getProperties();
  console.log('ADOPT_FORM_URL: ' + p.adopt);
  console.log('SHARE_FORM_URL: ' + p.share);
  console.log('STATUS_SHEET_ID: ' + p.status);
  console.log('Requests sheet (private, do not publish): ' + SpreadsheetApp.openById(p.requests).getUrl());
}

/** Form link with the type filled in, and ROUTE_HERE where the map puts the route. */
function prefilled(form, type, route, value) {
  return form.createResponse()
    .withItemResponse(type.createResponse(value))
    .withItemResponse(route.createResponse('ROUTE_HERE'))
    .toPrefilledUrl();
}

function responsesSheet(ss) {
  return ss.getSheets().filter(function (s) { return s.getFormUrl(); })[0] || null;
}

/** Column number (from 1) by header text. */
function col(sheet, title) {
  var i = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].indexOf(title);
  if (i < 0) throw new Error('Column not found: ' + title);
  return i + 1;
}

/** New request: status "new" with a drop-down, and an email with all the details. */
function onRequest(e) {
  var sheet = e.range.getSheet();
  var cell = sheet.getRange(e.range.getRow(), col(sheet, COL_STATUS));
  cell.setValue(STATUSES[0]);
  try {
    cell.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).build());
  } catch (err) { console.log('No drop-down: ' + err.message); }

  function val(q) { return ((e.namedValues[q] || [''])[0] || '').trim(); }
  var share = val(Q.type) === T_SHARE;
  var lines = Object.keys(Q).map(function (k) { return Q[k].replace(/\?$/, '') + ': ' + (val(Q[k]) || '-'); });
  var mail = {
    to: EMAILS || Session.getEffectiveUser().getEmail(),
    subject: 'מנטר חדש מבקש להצטרף: ' + (share ? 'חלוקת' : 'אימוץ') + ' מסלול, ' + val(Q.route),
    body: lines.join('\n') + '\n\nלגיליון הבקשות (לאישור, לשנות את הסטטוס ל"' + APPROVED + '"):\n' + sheet.getParent().getUrl(),
    name: 'חוזרים לנטר'
  };
  if (val(Q.email)) mail.replyTo = val(Q.email);
  MailApp.sendEmail(mail);
}

/** Any edit in the requests sheet: rewrite the public status sheet (approved adoptions only). */
function onStatusEdit() {
  var p = PropertiesService.getScriptProperties();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = responsesSheet(SpreadsheetApp.openById(p.getProperty('requests')));
    var cType = col(sheet, Q.type) - 1, cRoute = col(sheet, Q.route) - 1, cStatus = col(sheet, COL_STATUS) - 1;
    var seen = {};
    sheet.getDataRange().getValues().slice(1).forEach(function (r) {
      var parts = String(r[cRoute]).split('|');
      // Only "code | name" as filled by the map: free text typed by a visitor is never made public
      if (r[cType] === T_ADOPT && r[cStatus] === APPROVED && parts.length === 2 && /^[\w.\-]{1,20}$/.test(parts[0].trim())) {
        seen[parts[0].trim()] = true;
      }
    });
    var rows = Object.keys(seen).map(function (c) { return [c, 'adopted']; });
    var out = SpreadsheetApp.openById(p.getProperty('status')).getSheets()[0];
    if (out.getLastRow() > 1) out.getRange(2, 1, out.getLastRow() - 1, 2).clearContent();
    // Text format, so that a code such as 12-3 does not become a date
    if (rows.length) out.getRange(2, 1, rows.length, 2).setNumberFormat('@').setValues(rows);
  } finally {
    lock.releaseLock();
  }
}
