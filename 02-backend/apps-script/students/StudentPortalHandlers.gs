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
}

if (typeof registerOperation === 'function') {
  registerStudentPortalOperations({ registerOperation: registerOperation });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { registerStudentPortalOperations: registerStudentPortalOperations };
}
