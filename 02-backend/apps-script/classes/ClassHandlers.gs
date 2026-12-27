/**
 * ClassHandlers: Adapts API requests to ClassService calls and registers operations.
 */

var _clsSvcH = typeof Classes_schedule === 'function' ? {
  Classes_schedule: Classes_schedule,
  Classes_batchSchedule: Classes_batchSchedule,
  Classes_generateForPackage: Classes_generateForPackage,
  Classes_complete: Classes_complete,
  Classes_cancel: Classes_cancel,
  Classes_restoreCredit: Classes_restoreCredit,
  Classes_update: Classes_update,
  Classes_batchUpdate: Classes_batchUpdate,
  Classes_deleteSession: Classes_deleteSession,
  Classes_deleteUntouched: Classes_deleteUntouched,
  Classes_markPastAttended: Classes_markPastAttended,
  Classes_markAttendedBatch: Classes_markAttendedBatch
} : (typeof require !== 'undefined' ? require('./ClassService.gs') : null);
var _clsRepoH = typeof Classes_repoUpdate === 'function' ? { Classes_getAll: Classes_getAll, Classes_update: Classes_repoUpdate } : (typeof Classes_getAll === 'function' ? { Classes_getAll: Classes_getAll, Classes_update: Classes_update } : (typeof require !== 'undefined' ? require('./ClassRepository.gs') : null));
var _attH = typeof attendanceIsUnmarked === 'function'
  ? { attendanceIsUnmarked: attendanceIsUnmarked }
  : (typeof require !== 'undefined' ? require('./AttendanceStatus.gs') : null);

function registerClassOperations(router) {
  var reg = router && router.registerOperation ? router.registerOperation : (typeof registerOperation === 'function' ? registerOperation : null);
  if (!reg) return;

  reg('classes.list', function(ctx) {
    var studentId = ctx.payload && (ctx.payload.studentId || ctx.payload.student_id);
    var scope = ctx.payload && ctx.payload.scope;
    var all = _clsRepoH.Classes_getAll(ctx.spreadsheet);
    var nowMs = Date.now();

    var filtered = all.filter(function(c) {
      if (studentId && c.student_id !== studentId) return false;
      if (scope === 'upcoming' || scope === 'past') {
        var rawStart = c.scheduled_start || (c.schedule_date + 'T' + (c.schedule_time || '00:00') + ':00+05:30');
        var startMs = new Date(rawStart).getTime();
        var isUnmarked = _attH.attendanceIsUnmarked(c.attendance_status, c.session_status || c.status);
        if (isNaN(startMs)) return false;
        var isUpcoming = startMs >= nowMs && isUnmarked;
        if (scope === 'upcoming' && !isUpcoming) return false;
        if (scope === 'past' && isUpcoming) return false;
      }
      return true;
    }).map(function(c) {
      var copy = Object.assign({}, c);
      copy.session_id = c.session_id || (c.student_id + '__' + c.schedule_date + '__' + c.schedule_time);
      copy.topic = (c.student_name || 'Class') + ' - Session';
      copy.class_title = copy.topic;
      copy.start_time = c.schedule_time || c.start_time;
      copy.status = c.session_status || 'SCHEDULED';
      copy.duration_minutes = Number(c.duration_minutes) || 60;
      copy.session_notes = c.session_notes || '';
      var isDed = (c.deduct_class === true || c.deduct_class === 'true' || c.deduct_class === 'TRUE');
      copy.deduct_class = isDed;
      var sUp = String(copy.status).toUpperCase();
      if (isDed) {
        copy.class_credit_effect = 'CONSUME';
      } else if (c.class_credit_effect === 'CREDIT_BACK') {
        copy.class_credit_effect = 'CREDIT_BACK';
      } else if (sUp === 'SCHEDULED' || sUp === '' || sUp === 'NOT_MARKED') {
        copy.class_credit_effect = c.class_credit_effect || 'PENDING';
      } else {
        copy.class_credit_effect = c.class_credit_effect || 'NO_CONSUME';
      }
      return copy;
    });

    return { success: true, data: filtered };
  });

  var scheduleHandler = function(ctx) {
    return _clsSvcH.Classes_schedule(ctx.spreadsheet, ctx.payload, {
      actorId: ctx.actorId, email: ctx.verifiedEmail, requestId: ctx.requestId
    });
  };
  reg('classes.create', scheduleHandler);
  reg('classes.schedule', scheduleHandler);

  reg('classes.batchSchedule', function(ctx) {
    var p = ctx.payload || ctx.data || {};
    return _clsSvcH.Classes_batchSchedule(ctx.spreadsheet, p, {
      actorId: ctx.actorId, email: ctx.verifiedEmail, requestId: ctx.requestId
    });
  });

  reg('classes.generateForPackage', function(ctx) {
    var p = ctx.payload || ctx.data || {};
    var res = _clsSvcH.Classes_generateForPackage(ctx.spreadsheet, p, {
      actorId: ctx.actorId, email: ctx.verifiedEmail, requestId: ctx.requestId
    });
    if (!res || !res.success) return res;
    var genHandlerOut = {
      success: true,
      data: res
    };
    if (res.warning) {
      genHandlerOut.warning = res.warning;
    }
    return genHandlerOut;
  });

  var completeHandler = function(ctx) {
    var p = ctx.payload || ctx.data || {};
    var actor = { actorId: ctx.actorId, email: ctx.verifiedEmail, requestId: ctx.requestId };
    if (!p.materialize) {
      return _clsSvcH.Classes_complete(ctx.spreadsheet, p, actor);
    }
    var firstRes = _clsSvcH.Classes_complete(ctx.spreadsheet, p, actor);
    if (!firstRes || firstRes.code !== 'RECORD_NOT_FOUND') {
      return firstRes;
    }
    var schedRes = _clsSvcH.Classes_schedule(ctx.spreadsheet, p, actor);
    if (!schedRes || !schedRes.success) {
      return schedRes;
    }
    var created = schedRes.data || {};
    var newSid = created.session_id || created.class_session_id;
    var nextPayload = Object.assign({}, p, {
      session_id: newSid,
      class_session_id: newSid,
      materialize: false
    });
    return _clsSvcH.Classes_complete(ctx.spreadsheet, nextPayload, actor);
  };
  reg('classes.complete', completeHandler);
  reg('classes.recordAttendance', completeHandler);

  reg('classes.cancel', function(ctx) {
    return _clsSvcH.Classes_cancel(ctx.spreadsheet, ctx.payload, {
      actorId: ctx.actorId, email: ctx.verifiedEmail, requestId: ctx.requestId
    });
  });

  reg('classes.restoreCredit', function(ctx) {
    return _clsSvcH.Classes_restoreCredit(ctx.spreadsheet, ctx.payload, {
      actorId: ctx.actorId, email: ctx.verifiedEmail, requestId: ctx.requestId
    });
  });

  reg('classes.deleteSession', function(ctx) {
    var p = ctx.payload || ctx.data || {};
    return _clsSvcH.Classes_deleteSession(ctx.spreadsheet, p, {
      actorId: ctx.actorId, email: ctx.verifiedEmail, requestId: ctx.requestId
    });
  });

  reg('classes.deleteUntouched', function(ctx) {
    var p = ctx.payload || ctx.data || {};
    return _clsSvcH.Classes_deleteUntouched(ctx.spreadsheet, p, {
      actorId: ctx.actorId, email: ctx.verifiedEmail, requestId: ctx.requestId
    });
  });

  reg('classes.markPastAttended', function(ctx) {
    var p = ctx.payload || ctx.data || {};
    return _clsSvcH.Classes_markPastAttended(ctx.spreadsheet, p, {
      actorId: ctx.actorId, email: ctx.verifiedEmail, requestId: ctx.requestId
    });
  });

  reg('classes.markAttendedBatch', function(ctx) {
    var p = ctx.payload || ctx.data || {};
    return _clsSvcH.Classes_markAttendedBatch(ctx.spreadsheet, p, {
      actorId: ctx.actorId, email: ctx.verifiedEmail, requestId: ctx.requestId
    });
  });

  reg('classes.update', function(ctx) {
    var p = ctx.payload || ctx.data || {};
    var id = p.class_session_id || p.session_id || p._rowIndex || p.rowIndex;
    if (!id) return { success: false, code: 'VALIDATION_ERROR', message: 'Class session ID or row index is required' };
    return _clsSvcH.Classes_update(ctx.spreadsheet, p, {
      actorId: ctx.actorId, email: ctx.verifiedEmail, requestId: ctx.requestId
    });
  });

  reg('classes.batchUpdate', function(ctx) {
    var p = ctx.payload || ctx.data || {};
    var items = p.updates || p.sessions || [];
    if (!Array.isArray(items) || items.length === 0) {
      return { success: false, code: 'VALIDATION_ERROR', message: 'No updates provided' };
    }
    return _clsSvcH.Classes_batchUpdate(ctx.spreadsheet, p, {
      actorId: ctx.actorId, email: ctx.verifiedEmail, requestId: ctx.requestId
    });
  });
}

if (typeof registerOperation === 'function') {
  registerClassOperations({ registerOperation: registerOperation });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { registerClassOperations: registerClassOperations };
}
