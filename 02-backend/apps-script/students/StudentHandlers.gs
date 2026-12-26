/**
 * StudentHandlers: Adapts API requests to StudentService calls and registers operations.
 */

var _stuSvc = typeof Students_create === 'function' ? { Students_create: Students_create, Students_register: typeof Students_register === 'function' ? Students_register : null, Students_update: Students_update, Students_archive: Students_archive, Students_list: Students_list, Students_delete: Students_delete } : (typeof require !== 'undefined' ? require('./StudentService.gs') : null);

function registerStudentOperations(router) {
  var reg = router && router.registerOperation ? router.registerOperation : (typeof registerOperation === 'function' ? registerOperation : null);
  if (!reg) return;

  reg('students.list', function(ctx) {
    var fn = typeof Students_list === 'function' ? Students_list : (_stuSvc && _stuSvc.Students_list);
    return fn(ctx.spreadsheet, ctx.payload);
  });

  reg('students.create', function(ctx) {
    var fn = typeof Students_create === 'function' ? Students_create : (_stuSvc && _stuSvc.Students_create);
    return fn(ctx.spreadsheet, ctx.payload, {
      actorId: ctx.actorId,
      email: ctx.verifiedEmail,
      requestId: ctx.requestId
    });
  });

  reg('students.register', function(ctx) {
    var fn = typeof Students_register === 'function' ? Students_register : (_stuSvc && _stuSvc.Students_register);
    return fn(ctx.spreadsheet, ctx.payload, {
      actorId: ctx.actorId,
      email: ctx.verifiedEmail,
      requestId: ctx.requestId
    });
  });

  reg('students.update', function(ctx) {
    var sid = ctx.payload && (ctx.payload.studentId || ctx.payload.student_id);
    if (!sid) {
      return { success: false, code: 'VALIDATION_ERROR', message: 'Missing studentId in payload' };
    }
    var fn = typeof Students_update === 'function' ? Students_update : (_stuSvc && _stuSvc.Students_update);
    return fn(ctx.spreadsheet, sid, ctx.payload, {
      actorId: ctx.actorId,
      email: ctx.verifiedEmail,
      requestId: ctx.requestId
    });
  });

  reg('students.archive', function(ctx) {
    var sid = ctx.payload && (ctx.payload.studentId || ctx.payload.student_id);
    if (!sid) {
      return { success: false, code: 'VALIDATION_ERROR', message: 'Missing studentId in payload' };
    }
    return _stuSvc.Students_archive(ctx.spreadsheet, sid, {
      actorId: ctx.actorId,
      email: ctx.verifiedEmail,
      requestId: ctx.requestId
    });
  });

  reg('students.delete', function(ctx) {
    var sid = ctx.payload && (ctx.payload.studentId || ctx.payload.student_id);
    if (!sid) {
      return { success: false, code: 'VALIDATION_ERROR', message: 'Missing studentId in payload' };
    }
    var fn = typeof Students_delete === 'function' ? Students_delete : (_stuSvc && _stuSvc.Students_delete);
    return fn(ctx.spreadsheet, sid, {
      actorId: ctx.actorId,
      email: ctx.verifiedEmail,
      requestId: ctx.requestId
    });
  });
}

// Auto-register in global environment
if (typeof registerOperation === 'function') {
  registerStudentOperations({ registerOperation: registerOperation });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { registerStudentOperations: registerStudentOperations };
}
