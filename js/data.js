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

// Sample-only helper: a zigzag walk of n sections from a start point.
// Real routes list their points one by one, in walking order, as in the first three routes below.
function walk(lat, lon, n, dLat, dLon) {
  var pts = [[lat, lon]];
  for (var k = 1; k <= n; k++) {
    pts.push([+(lat + k * dLat).toFixed(4), +(lon + k * dLon + (k % 2 ? 0.0008 : 0)).toFixed(4)]);
  }
  return pts;
}

// Routes to adopt: region, years of data, last year monitored (not shown on the card),
// short description (optional), mentor can be requested on this route, points in walking order
// (point 1 = start; each pair of consecutive points = one section).
// Optional `name`: display name (from Israel); without it the card shows "מסלול לדוגמה" and a number.
// `adopted: true`: route shown in grey with "מסלול אומץ"; its card offers to share it or pick another route
// (from step 5 this status will come from the shared sheet of adoption requests).
var ROUTES = [
  { r: 'carmel', mentor: true, years: 10, last: 2022, desc: R_CARMEL, pts: [
    [32.5900, 35.0400], [32.5918, 35.0423], [32.5941, 35.0431], [32.5958, 35.0455],
    [32.5979, 35.0462], [32.5992, 35.0488], [32.6011, 35.0497] ] },
  { r: 'galil', mentor: false, years: 7, last: 2021, desc: R_GALIL, adopted: true, pts: [
    [33.0100, 35.3950], [33.0115, 35.3972], [33.0133, 35.3981], [33.0150, 35.4004],
    [33.0164, 35.4020], [33.0181, 35.4029] ] },
  { r: 'jerusalem', mentor: true, years: 9, last: 2020, desc: R_JERUSALEM, pts: [
    [31.7700, 35.1200], [31.7712, 35.1224], [31.7728, 35.1236], [31.7741, 35.1260],
    [31.7757, 35.1271], [31.7769, 35.1293], [31.7783, 35.1302] ] },
  { r: 'galil', mentor: false, years: 12, last: 2019, desc: R_GALIL, pts: walk(32.9900, 35.5400, 6, 0.0016, 0.0014) },
  { r: 'galil', mentor: true, years: 8, last: 2022, desc: R_GALIL, pts: walk(33.1500, 35.6200, 5, 0.0018, -0.0010) },
  { r: 'galil', mentor: false, years: 5, last: 2021, desc: R_GALIL, adopted: true, pts: walk(32.9500, 35.7800, 7, -0.0015, 0.0012) },
  { r: 'carmel', mentor: false, years: 13, last: 2018, desc: R_CARMEL, pts: walk(32.7000, 35.0000, 6, -0.0014, 0.0016) },
  { r: 'carmel', mentor: true, years: 6, last: 2020, desc: R_CARMEL, pts: walk(32.6200, 35.3300, 5, 0.0016, 0.0016) },
  { r: 'sharon', mentor: true, years: 9, last: 2021, desc: R_SHARON, pts: walk(32.3300, 34.8700, 8, 0.0017, 0.0006) },
  { r: 'sharon', mentor: false, years: 4, last: 2022, desc: R_SHARON, pts: walk(31.9800, 34.9700, 5, -0.0012, 0.0017) },
  { r: 'jerusalem', mentor: false, years: 11, last: 2019, desc: R_JERUSALEM, adopted: true, pts: walk(31.7300, 35.0500, 6, 0.0013, 0.0015) },
  { r: 'negev', mentor: false, years: 7, last: 2021, desc: R_NEGEV, pts: walk(31.2500, 34.8000, 6, 0.0015, -0.0013) },
  { r: 'negev', mentor: true, years: 10, last: 2020, desc: R_NEGEV, pts: walk(30.6200, 34.8200, 7, -0.0016, 0.0012) }
];

// Link to the existing 15-minute count app
var COUNT_APP_URL = 'https://www.gluecad-bio.com/parparcount/parparcount.html';
