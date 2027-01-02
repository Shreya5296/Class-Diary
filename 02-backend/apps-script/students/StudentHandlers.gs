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

  reg('students.setPassword', function(ctx) {
    if (!ctx || !ctx.adminAuthorized) {
      return { success: false, code: 'FORBIDDEN', message: 'Administrator authorization required' };
    }
    var sid = ctx.payload && (ctx.payload.studentId || ctx.payload.student_id);
    var pw = ctx.payload && ctx.payload.password;
    if (!sid) {
      return { success: false, code: 'VALIDATION_ERROR', message: 'Missing studentId in payload' };
    }
    var getByIdFn = typeof Students_getById === 'function'
      ? Students_getById
      : (typeof require !== 'undefined' ? require('./StudentRepository.gs').Students_getById : null);
    var existing = (getByIdFn && ctx.spreadsheet) ? getByIdFn(ctx.spreadsheet, String(sid).trim().toUpperCase()) : null;
    if (!existing) {
      return { success: false, code: 'NOT_FOUND', message: 'Student not found: ' + sid };
    }
    var setPwFn = typeof StudentCredentials_setPassword === 'function'
      ? StudentCredentials_setPassword
      : (typeof require !== 'undefined' ? require('../auth/StudentCredentialsStore.gs').StudentCredentials_setPassword : null);
    return setPwFn(ctx.spreadsheet, sid, pw);
  });

  reg('students.generatePassword', function(ctx) {
    if (!ctx || !ctx.adminAuthorized) {
      return { success: false, code: 'FORBIDDEN', message: 'Administrator authorization required' };
    }
    var sid = ctx.payload && (ctx.payload.studentId || ctx.payload.student_id);
    if (!sid) {
      return { success: false, code: 'VALIDATION_ERROR', message: 'Missing studentId in payload' };
    }
    var getByIdFn = typeof Students_getById === 'function'
      ? Students_getById
      : (typeof require !== 'undefined' ? require('./StudentRepository.gs').Students_getById : null);
    var existing = (getByIdFn && ctx.spreadsheet) ? getByIdFn(ctx.spreadsheet, String(sid).trim().toUpperCase()) : null;
    if (!existing) {
      return { success: false, code: 'NOT_FOUND', message: 'Student not found: ' + sid };
    }
    var credsMod = typeof StudentCredentials_generatePassword === 'function'
      ? { generatePassword: StudentCredentials_generatePassword, setPassword: StudentCredentials_setPassword }
      : (typeof require !== 'undefined' ? (function() {
          var m = require('../auth/StudentCredentialsStore.gs');
          return { generatePassword: m.StudentCredentials_generatePassword, setPassword: m.StudentCredentials_setPassword };
        })() : null);
    var pw = credsMod.generatePassword(6);
    var res = credsMod.setPassword(ctx.spreadsheet, sid, pw);
    if (!res || !res.success) return res;
    return {
      success: true,
      data: {
        student_id: res.data.student_id,
        password: pw,
        updated_at: res.data.updated_at
      }
    };
  });

  reg('students.generateMissingPasswords', function(ctx) {
    if (!ctx || !ctx.adminAuthorized) {
      return { success: false, code: 'FORBIDDEN', message: 'Administrator authorization required' };
    }
    var genMissingFn = typeof StudentCredentials_generateMissingPasswords === 'function'
      ? StudentCredentials_generateMissingPasswords
      : (typeof require !== 'undefined' ? require('../auth/StudentCredentialsStore.gs').StudentCredentials_generateMissingPasswords : null);
    return genMissingFn(ctx.spreadsheet);
  });

  reg('students.updatePackageDates', function(ctx) {
    if (!ctx || !ctx.adminAuthorized) {
      return { success: false, code: 'FORBIDDEN', message: 'Administrator authorization required' };
    }
    var fn = typeof Packages_updateDates === 'function'
      ? Packages_updateDates
      : (typeof require !== 'undefined' ? require('../packages/PackageService.gs').Packages_updateDates : null);
    if (!fn) {
      return { success: false, code: 'UNAVAILABLE', message: 'Packages_updateDates function unavailable' };
    }
    return fn(ctx.spreadsheet, ctx.payload || {}, {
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
