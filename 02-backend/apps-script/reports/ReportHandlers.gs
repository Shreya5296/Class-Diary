/**
 * ReportHandlers: Adapts API requests to ReportService calls and registers operations.
 */

var _repSvcH = typeof Reports_getDashboardOverview === 'function' ? {
  Reports_getDashboardOverview: Reports_getDashboardOverview,
  Reports_getFinancialSummary: Reports_getFinancialSummary,
  Reports_getDashboardCombined: Reports_getDashboardCombined,
  Reports_getAppCombined: Reports_getAppCombined,
  Reports_getFinancesCombined: Reports_getFinancesCombined,
  Reports_getStudentProfileCombined: Reports_getStudentProfileCombined,
  Reports_getPageDashboard: typeof Reports_getPageDashboard === 'function' ? Reports_getPageDashboard : null,
  Reports_getPageStudents: typeof Reports_getPageStudents === 'function' ? Reports_getPageStudents : null,
  Reports_getPageFinances: typeof Reports_getPageFinances === 'function' ? Reports_getPageFinances : null,
  Reports_getPageCalendar: typeof Reports_getPageCalendar === 'function' ? Reports_getPageCalendar : null,
  Reports_getPageClasses: typeof Reports_getPageClasses === 'function' ? Reports_getPageClasses : null
} : (typeof require !== 'undefined' ? require('./ReportService.gs') : null);

function registerReportOperations(router) {
  var reg = router && router.registerOperation ? router.registerOperation : (typeof registerOperation === 'function' ? registerOperation : null);
  if (!reg) return;

  reg('dashboard.overview', function(ctx) {
    return _repSvcH.Reports_getDashboardOverview(ctx.spreadsheet);
  });

  reg('dashboard.combined', function(ctx) {
    return _repSvcH.Reports_getDashboardCombined(ctx.spreadsheet, ctx.payload);
  });

  reg('app.combined', function(ctx) {
    return _repSvcH.Reports_getAppCombined(ctx.spreadsheet, ctx.payload);
  });

  reg('reports.financialSummary', function(ctx) {
    return _repSvcH.Reports_getFinancialSummary(ctx.spreadsheet, ctx.payload);
  });

  reg('finances.combined', function(ctx) {
    return _repSvcH.Reports_getFinancesCombined(ctx.spreadsheet, ctx.payload);
  });

  reg('studentProfile.combined', function(ctx) {
    return _repSvcH.Reports_getStudentProfileCombined(ctx.spreadsheet, ctx.payload);
  });

  reg('page.dashboard', function(ctx) {
    return _repSvcH.Reports_getPageDashboard(ctx.spreadsheet, ctx.payload);
  });

  reg('page.students', function(ctx) {
    return _repSvcH.Reports_getPageStudents(ctx.spreadsheet, ctx.payload);
  });

  reg('page.finances', function(ctx) {
    return _repSvcH.Reports_getPageFinances(ctx.spreadsheet, ctx.payload);
  });

  reg('page.calendar', function(ctx) {
    return _repSvcH.Reports_getPageCalendar(ctx.spreadsheet, ctx.payload);
  });

  reg('page.classes', function(ctx) {
    return _repSvcH.Reports_getPageClasses(ctx.spreadsheet, ctx.payload);
  });
}

if (typeof registerOperation === 'function') {
  registerReportOperations({ registerOperation: registerOperation });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { registerReportOperations: registerReportOperations };
}
