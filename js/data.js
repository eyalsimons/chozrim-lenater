// Sample data only. Not real BMS-IL sites or routes.
// Real data will replace this file (no personal data ever goes here: the repository is public).
var REGIONS = {
  galil:     { name: 'גליל וגולן' },
  carmel:    { name: 'כרמל ועמקים' },
  sharon:    { name: 'שרון ומרכז' },
  jerusalem: { name: 'ירושלים והרים' },
  negev:     { name: 'נגב וערבה' }
};

// Sample site descriptions (real ones will be written by Eyal or Guy)
var D_GALIL = 'בתה וחורש פתוח על מדרון, ליד שביל מסומן.';
var D_CARMEL = 'בתה ים-תיכונית בשולי חורש אורנים.';
var D_SHARON = 'שטח פתוח של כורכר וחול בין שדות.';
var D_JERUSALEM = 'מדרון טרסות עם בתה ובוסתנים נטושים.';
var D_NEGEV = 'ערוץ נחל רחב עם עצי שיטה.';

// Pass-by sites: [lat, lon], region, years of data, last year monitored (not shown on the card),
// short description (optional). Optional `name`: the site's display name (from Israel);
// without it the card shows "אתר לדוגמה" and a number.
var SITES = [
  { ll: [33.087, 35.605], r: 'galil', years: 9,  last: 2021, desc: D_GALIL },
  { ll: [33.003, 35.410], r: 'galil', years: 14, last: 2019, desc: D_GALIL },
  { ll: [32.905, 35.735], r: 'galil', years: 6,  last: 2022, desc: D_GALIL },
  { ll: [33.062, 35.245], r: 'galil', years: 11, last: 2018, desc: D_GALIL },
  { ll: [32.822, 35.495], r: 'galil', years: 4,  last: 2020, desc: D_GALIL },
  { ll: [32.735, 35.045], r: 'carmel', years: 12, last: 2021, desc: D_CARMEL },
  { ll: [32.735, 35.165], r: 'carmel', years: 8,  last: 2019, desc: D_CARMEL },
  { ll: [32.625, 35.360], r: 'carmel', years: 5,  last: 2022, desc: D_CARMEL },
  { ll: [32.410, 34.880], r: 'sharon', years: 10, last: 2020, desc: D_SHARON },
  { ll: [32.270, 34.845], r: 'sharon', years: 7,  last: 2021, desc: D_SHARON },
  { ll: [31.955, 34.940], r: 'sharon', years: 13, last: 2018, desc: D_SHARON },
  { ll: [32.105, 34.930], r: 'sharon', years: 3,  last: 2022, desc: D_SHARON },
  { ll: [31.770, 35.135], r: 'jerusalem', years: 15, last: 2020, desc: D_JERUSALEM },
  { ll: [31.700, 34.975], r: 'jerusalem', years: 6,  last: 2021, desc: D_JERUSALEM },
  { ll: [31.800, 35.050], r: 'jerusalem', years: 9,  last: 2019, desc: D_JERUSALEM },
  { ll: [31.380, 34.870], r: 'negev', years: 8,  last: 2022, desc: D_NEGEV },
  { ll: [30.870, 34.790], r: 'negev', years: 12, last: 2020, desc: D_NEGEV },
  { ll: [30.610, 34.800], r: 'negev', years: 5,  last: 2021, desc: D_NEGEV },
  { ll: [31.070, 34.650], r: 'negev', years: 4,  last: 2019, desc: D_NEGEV },
  { ll: [29.900, 35.020], r: 'negev', years: 10, last: 2018, desc: D_NEGEV }
];

// Sample route descriptions (real ones will be written by Eyal or Guy)
var R_GALIL = 'מסלול לאורך ערוץ נחל ובשולי מטעים.';
var R_CARMEL = 'מסלול בבתה ובחורש פתוח, רובו על שביל עפר.';
var R_SHARON = 'מסלול שטוח בין כורכר, חולות ושולי שדות.';
var R_JERUSALEM = 'מסלול בין טרסות ובוסתנים נטושים.';
var R_NEGEV = 'מסלול בערוץ נחל ובמדרונות סלעיים.';

// Routes to adopt: region, years of data (not shown), last year monitored (not shown), short description,
// points (for now only the start point; a route with more points is drawn as a line with numbered sections).
// These samples are shown only until the first answer of the Google Sheet arrives: the site reads its sites,
// routes and regions from the Sheet (tabs "מסלולים ואתרים" and "אזורים"). Same codes as the Sheet's sample rows.
var ROUTES = [
  { r: 'carmel', years: 10, last: 2022, desc: R_CARMEL, pts: [[32.59, 35.04]] },
  { r: 'galil', years: 7, last: 2021, desc: R_GALIL, pts: [[33.01, 35.395]] },
  { r: 'jerusalem', years: 9, last: 2020, desc: R_JERUSALEM, pts: [[31.77, 35.12]] },
  { r: 'galil', years: 12, last: 2019, desc: R_GALIL, pts: [[32.99, 35.54]] },
  { r: 'galil', years: 8, last: 2022, desc: R_GALIL, pts: [[33.15, 35.62]] },
  { r: 'galil', years: 5, last: 2021, desc: R_GALIL, pts: [[32.95, 35.78]] },
  { r: 'carmel', years: 13, last: 2018, desc: R_CARMEL, pts: [[32.7, 35.0]] },
  { r: 'carmel', years: 6, last: 2020, desc: R_CARMEL, pts: [[32.62, 35.33]] },
  { r: 'sharon', years: 9, last: 2021, desc: R_SHARON, pts: [[32.33, 34.87]] },
  { r: 'sharon', years: 4, last: 2022, desc: R_SHARON, pts: [[31.98, 34.97]] },
  { r: 'jerusalem', years: 11, last: 2019, desc: R_JERUSALEM, pts: [[31.73, 35.05]] },
  { r: 'negev', years: 7, last: 2021, desc: R_NEGEV, pts: [[31.25, 34.8]] },
  { r: 'negev', years: 10, last: 2020, desc: R_NEGEV, pts: [[30.62, 34.82]] }
];

// Link to the existing 15-minute count app
var COUNT_APP_URL = 'https://www.gluecad-bio.com/parparcount/parparcount.html';
