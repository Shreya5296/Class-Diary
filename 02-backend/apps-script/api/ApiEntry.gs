/**
 * ApiEntry: Web App entry points for Google Apps Script.
 * Dispatches doPost and doGet to authentication, authorization, and routing.
 * Zero GCP dependency: Uses server-side HMAC-SHA256 authentication.
 */

var _parseReq = typeof parseApiRequest === 'function' ? parseApiRequest : (typeof require !== 'undefined' ? require('./RequestParser.gs').parseApiRequest : null);
var _verifyToken = typeof verifyIdentityToken === 'function' ? verifyIdentityToken : (typeof require !== 'undefined' ? require('../auth/IdentityVerifier.gs').verifyIdentityToken : null);
var _isAdmin = typeof isAuthorizedAdmin === 'function' ? isAuthorizedAdmin : (typeof require !== 'undefined' ? require('../auth/AdminAuthorization.gs').isAuthorizedAdmin : null);
var _getSpreadsheet = typeof getSpreadsheet === 'function' ? getSpreadsheet : (typeof require !== 'undefined' ? require('../sheets/SpreadsheetProvider.gs').getSpreadsheet : null);
var _routeOp = typeof routeOperation === 'function' ? routeOperation : (typeof require !== 'undefined' ? require('./OperationRouter.gs').routeOperation : null);
var _errRes = typeof createErrorResponse === 'function' ? createErrorResponse : (typeof require !== 'undefined' ? require('./ResponseFactory.gs').createErrorResponse : null);
var _succRes = typeof createSuccessResponse === 'function' ? createSuccessResponse : (typeof require !== 'undefined' ? require('./ResponseFactory.gs').createSuccessResponse : null);
var _jsonRes = typeof createJsonResponse === 'function' ? createJsonResponse : (typeof require !== 'undefined' ? require('./ResponseFactory.gs').createJsonResponse : null);
var _handleLogin = typeof handleAuthLogin === 'function' ? handleAuthLogin : (typeof require !== 'undefined' ? require('../auth/AuthService.gs').handleAuthLogin : null);
var _handleStudentLogin = typeof handleStudentAuthLogin === 'function' ? handleStudentAuthLogin : (typeof require !== 'undefined' ? require('../auth/AuthService.gs').handleStudentAuthLogin : null);
var _STUDENT_ALLOWED_OPS = { 'student.portal.get': true, 'student.portal.changePassword': true };
var _getDashCombined = typeof Reports_getDashboardCombined === 'function' ? Reports_getDashboardCombined : (typeof require !== 'undefined' ? (function() { try { return require('../reports/ReportService.gs').Reports_getDashboardCombined; } catch (e) { return null; } })() : null);
var _getAppCombined = typeof Reports_getAppCombined === 'function' ? Reports_getAppCombined : (typeof require !== 'undefined' ? (function() { try { return require('../reports/ReportService.gs').Reports_getAppCombined; } catch (e) { return null; } })() : null);
var _timingsReset = typeof ServerTimings_reset === 'function' ? ServerTimings_reset : (typeof require !== 'undefined' ? (function() { try { return require('../shared/ServerTimings.gs').ServerTimings_reset; } catch (e) { return null; } })() : null);
var _timingsFinalize = typeof ServerTimings_finalize === 'function' ? ServerTimings_finalize : (typeof require !== 'undefined' ? (function() { try { return require('../shared/ServerTimings.gs').ServerTimings_finalize; } catch (e) { return null; } })() : null);

function _finishTimings(opName, opStartMs) {
  var fin = _timingsFinalize ? _timingsFinalize(new Date().getTime()) : { totalMs: new Date().getTime() - opStartMs };
  if (typeof Logger !== 'undefined' && Logger.log) {
    Logger.log('[Apps Script Timing] ' + opName + ' ' + JSON.stringify(fin));
  }
  return fin;
}

function doPost(e) {
  var opStartMs = new Date().getTime();
  if (_timingsReset) _timingsReset(opStartMs);
  var scReset = typeof SheetCache_resetScope === 'function' ? SheetCache_resetScope : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_resetScope : null);
  if (scReset) scReset();
  var requestId = 'req_init';
  var opName = 'unknown';
  try {
    // 1. Parse request envelope
    var req = _parseReq(e);
    if (!req.valid) {
      return _errRes(req.requestId, req.code, req.message, null, false);
    }
    requestId = req.requestId;
    opName = req.operation;

    // 2. Unauthenticated auth endpoint: Administrator login & Bootstrap
    if (req.operation === 'auth.login' || req.operation === 'auth.loginWithDashboard') {
      var loginRes = _handleLogin ? _handleLogin(req.payload) : { success: false, code: 'UNAVAILABLE', message: 'Auth service unavailable' };
      if (!loginRes.success) {
        return _errRes(requestId, loginRes.code, loginRes.message, null, false);
      }
      if (req.operation === 'auth.loginWithDashboard') {
        var dashData = null;
        var appData = null;
        try {
          var ss = _getSpreadsheet ? _getSpreadsheet() : null;
          if (_getAppCombined && ss) {
            var appRes = _getAppCombined(ss, req.payload);
            appData = (appRes && appRes.data) ? appRes.data : appRes;
            if (appData) {
              var todayIstFn = typeof todayIstIso === 'function' ? todayIstIso : (typeof require !== 'undefined' ? require('../shared/ClassDateTimeFormat.gs').todayIstIso : null);
              var todayIst = todayIstFn ? todayIstFn() : new Date().toISOString().slice(0, 10);
              var extAll = appData.externalCalendar || { events: [], stale: false, last_synced_at: null, sync_error: null };
              dashData = {
                overview: appData.overview,
                classes: appData.classes,
                schedules: appData.schedules,
                students: appData.students,
                packages: appData.packages,
                payments: appData.payments,
                fees: appData.fees,
                lastAttendedNotes: appData.lastAttendedNotes,
                externalCalendar: {
                  events: (extAll.events || []).filter(function(ev) { return String(ev.date_key || '').slice(0, 10) === todayIst; }),
                  stale: Boolean(extAll.stale),
                  last_synced_at: extAll.last_synced_at || null,
                  sync_error: extAll.sync_error || null
                }
              };
            }
          } else {
            var dashRes = _getDashCombined ? _getDashCombined(ss, req.payload) : null;
            dashData = (dashRes && dashRes.data) ? dashRes.data : dashRes;
          }
        } catch (dashErr) {
          dashData = null;
          appData = null;
        }
        var combinedPayload = {
          token: loginRes.data.token,
          sessionToken: loginRes.data.token,
          user: loginRes.data.user,
          dashboard: dashData,
          app: appData
        };
        return _succRes(requestId, combinedPayload, null);
      }
      return _succRes(requestId, loginRes.data, null);
    }

    // 2b. Unauthenticated auth endpoint: Student login
    if (req.operation === 'auth.studentLogin') {
      var stuSs = null;
      try { if (_getSpreadsheet) stuSs = _getSpreadsheet(); } catch (e) {}
      var stuLoginRes = _handleStudentLogin ? _handleStudentLogin(req.payload, stuSs) : { success: false, code: 'UNAVAILABLE', message: 'Student auth service unavailable' };
      if (!stuLoginRes.success) {
        return _errRes(requestId, stuLoginRes.code, stuLoginRes.message, null, false);
      }
      return _succRes(requestId, stuLoginRes.data, null);
    }

    // 3. Authenticate caller (validates HMAC-SHA256 session token)
    var auth = _verifyToken(req.identityToken);
    if (!auth.valid) {
      return _errRes(requestId, auth.code || 'UNAUTHORIZED', auth.message, null, true);
    }

    // 4. Separate student session vs administrator session
    if (auth.role === 'student') {
      if (!_STUDENT_ALLOWED_OPS[opName]) {
        return _errRes(requestId, 'FORBIDDEN', 'Student session is not authorized for this operation', null, false);
      }
      var reqSid = req.payload && (req.payload.studentId || req.payload.student_id);
      if (reqSid && String(reqSid).trim().toUpperCase() !== auth.studentId) {
        return _errRes(requestId, 'FORBIDDEN', 'Access denied: cannot request data for another student', null, false);
      }
      var stuSpreadsheet = null;
      try { if (_getSpreadsheet) stuSpreadsheet = _getSpreadsheet(); } catch (e) {}
      var getPwVersionFn = typeof StudentCredentials_getPasswordVersion === 'function'
        ? StudentCredentials_getPasswordVersion
        : (typeof require !== 'undefined' ? require('../auth/StudentCredentialsStore.gs').StudentCredentials_getPasswordVersion : null);
      var currentPwVersion = (getPwVersionFn && stuSpreadsheet) ? getPwVersionFn(stuSpreadsheet, auth.studentId) : '';
      if (!currentPwVersion || !auth.passwordVersion || auth.passwordVersion !== currentPwVersion) {
        return _errRes(requestId, 'UNAUTHORIZED', 'Session expired. Please sign in again.', null, false);
      }
      var stuContext = {
        operation: req.operation,
        payload: req.payload,
        data: req.payload,
        requestId: requestId,
        idempotencyKey: req.idempotencyKey,
        actorId: auth.actorId || ('stu_' + auth.studentId),
        authenticatedStudentId: auth.studentId,
        studentAuthorized: true,
        adminAuthorized: false,
        spreadsheet: stuSpreadsheet
      };
      var stuResult = _routeOp(stuContext);
      var stuTimings = _finishTimings(opName, opStartMs);
      var stuDurMs = stuTimings ? stuTimings.totalMs : (new Date().getTime() - opStartMs);
      if (!stuResult.success) {
        return _errRes(requestId, stuResult.code, stuResult.message, stuResult.details, stuResult.retryable, { serverMs: stuDurMs, timings: stuTimings });
      }
      return _succRes(requestId, stuResult.data, Object.assign({}, stuResult.meta || {}, { serverMs: stuDurMs, timings: stuTimings }));
    }

    // 4b. Authorize caller against administrator allowlist
    if (!_isAdmin(auth.email)) {
      return _errRes(requestId, 'FORBIDDEN', 'Identity is not authorized to access this dashboard', null, false);
    }

    // 5. Resolve canonical spreadsheet (skip for library.* which uses LibrarySpreadsheetProvider)
    var spreadsheet = null;
    if (opName.indexOf('library.') !== 0) {
      try {
        if (_getSpreadsheet) spreadsheet = _getSpreadsheet();
      } catch (sheetErr) {
        // Non-persistence operations can proceed without spreadsheet
      }
    }

    // 6. Build context and route operation
    var context = {
      operation: req.operation,
      payload: req.payload,
      data: req.payload,
      requestId: requestId,
      idempotencyKey: req.idempotencyKey,
      verifiedEmail: auth.email,
      actorId: auth.actorId || ('usr_' + auth.email),
      adminAuthorized: true,
      spreadsheet: spreadsheet
    };

    var result = _routeOp(context);
    var timings = _finishTimings(opName, opStartMs);
    var durationMs = timings ? timings.totalMs : (new Date().getTime() - opStartMs);
    if (!result.success) {
      return _errRes(requestId, result.code, result.message, result.details, result.retryable, { serverMs: durationMs, timings: timings });
    }

    var resMeta = Object.assign({}, result.meta || {}, { serverMs: durationMs, timings: timings });
    if (result.warning) {
      resMeta.warning = result.warning;
    }
    return _succRes(requestId, result.data, resMeta);
  } catch (err) {
    var errTimings = _finishTimings(opName, opStartMs);
    if (typeof Logger !== 'undefined' && Logger.log) {
      Logger.log('[Apps Script Timing Error] ' + opName + ' ' + err);
    }
    return _errRes(requestId, 'INTERNAL_ERROR', 'An unhandled server exception occurred', null, true, { serverMs: errTimings ? errTimings.totalMs : 0, timings: errTimings });
  }
}

function doGet(e) {
  return _jsonRes({
    apiVersion: '1',
    status: 'ok',
    service: 'Student Management Dashboard API'
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    doPost: doPost,
    doGet: doGet
  };
}
