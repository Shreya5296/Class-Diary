/**
 * StudentPortalHandlers: Registers student-scoped read-only portal operations.
 */

var _spPortalSvc = typeof StudentPortal_getOwnData === 'function'
  ? { StudentPortal_getOwnData: StudentPortal_getOwnData }
  : (typeof require !== 'undefined' ? require('./StudentPortalService.gs') : null);

function registerStudentPortalOperations(router) {
  var reg = router && router.registerOperation ? router.registerOperation : (typeof registerOperation === 'function' ? registerOperation : null);
  if (!reg) return;

  reg('student.portal.get', function(ctx) {
    if (!ctx || !ctx.studentAuthorized || !ctx.authenticatedStudentId) {
      return { success: false, code: 'FORBIDDEN', message: 'Student session required' };
    }
    var requestedId = ctx.payload && (ctx.payload.studentId || ctx.payload.student_id);
    if (requestedId && String(requestedId).trim().toUpperCase() !== ctx.authenticatedStudentId) {
      return { success: false, code: 'FORBIDDEN', message: 'Access denied: cannot request data for another student' };
    }
    var fn = typeof StudentPortal_getOwnData === 'function'
      ? StudentPortal_getOwnData
      : (_spPortalSvc && _spPortalSvc.StudentPortal_getOwnData);
    return fn(ctx.spreadsheet, ctx.authenticatedStudentId);
  });

  reg('student.portal.changePassword', function(ctx) {
    if (!ctx || !ctx.studentAuthorized || !ctx.authenticatedStudentId) {
      return { success: false, code: 'FORBIDDEN', message: 'Student session required' };
    }
    var requestedId = ctx.payload && (ctx.payload.studentId || ctx.payload.student_id);
    if (requestedId && String(requestedId).trim().toUpperCase() !== ctx.authenticatedStudentId) {
      return { success: false, code: 'FORBIDDEN', message: 'Access denied: cannot change password for another student' };
    }
    var credsMod = typeof StudentCredentials_changePassword === 'function'
      ? {
          changePassword: StudentCredentials_changePassword,
          getVersion: StudentCredentials_getPasswordVersion
        }
      : (typeof require !== 'undefined' ? (function() {
          var m = require('../auth/StudentCredentialsStore.gs');
          return { changePassword: m.StudentCredentials_changePassword, getVersion: m.StudentCredentials_getPasswordVersion };
        })() : null);
    if (!credsMod || !credsMod.changePassword) {
      return { success: false, code: 'UNAVAILABLE', message: 'Password service unavailable' };
    }
    var currentPw = ctx.payload && ctx.payload.currentPassword;
    var newPw = ctx.payload && ctx.payload.newPassword;
    var res = credsMod.changePassword(ctx.spreadsheet, ctx.authenticatedStudentId, currentPw, newPw);
    if (!res || !res.success) return res;

    var newVer = (res._password_version !== undefined && res._password_version !== null)
      ? String(res._password_version)
      : (credsMod.getVersion ? credsMod.getVersion(ctx.spreadsheet, ctx.authenticatedStudentId) : '');
    var issueFn = typeof issueStudentSessionToken === 'function'
      ? issueStudentSessionToken
      : (typeof require !== 'undefined' ? require('../auth/AuthService.gs').issueStudentSessionToken : null);
    var newToken = issueFn ? issueFn(ctx.authenticatedStudentId, newVer) : '';
    return {
      success: true,
      data: {
        student_id: ctx.authenticatedStudentId,
        token: newToken,
        updated_at: res.data && res.data.updated_at ? res.data.updated_at : new Date().toISOString()
      }
    };
  });
}

if (typeof registerOperation === 'function') {
  registerStudentPortalOperations({ registerOperation: registerOperation });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { registerStudentPortalOperations: registerStudentPortalOperations };
}
