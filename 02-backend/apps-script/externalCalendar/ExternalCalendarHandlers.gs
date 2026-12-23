/**
 * ExternalCalendarHandlers: Registers read-only external .ics calendar operations.
 */

var _ecSvc = typeof ExtCalSvc_list === 'function'
  ? {
      list: ExtCalSvc_list,
      add: ExtCalSvc_add,
      update: ExtCalSvc_update,
      remove: ExtCalSvc_remove,
      listEvents: ExtCalSvc_listEvents,
      sync: ExtCalSvc_sync
    }
  : (typeof require !== 'undefined' ? (function() {
      var s = require('./ExternalCalendarService.gs');
      return {
        list: s.ExtCalSvc_list,
        add: s.ExtCalSvc_add,
        update: s.ExtCalSvc_update,
        remove: s.ExtCalSvc_remove,
        listEvents: s.ExtCalSvc_listEvents,
        sync: s.ExtCalSvc_sync
      };
    })() : null);

function registerExternalCalendarOperations(router) {
  var reg = router && router.registerOperation
    ? router.registerOperation
    : (typeof registerOperation === 'function' ? registerOperation : null);
  if (!reg) return;

  reg('externalCalendar.list', function(ctx) {
    var fn = typeof ExtCalSvc_list === 'function' ? ExtCalSvc_list : (_ecSvc && _ecSvc.list);
    return fn(ctx.spreadsheet);
  });

  reg('externalCalendar.add', function(ctx) {
    var fn = typeof ExtCalSvc_add === 'function' ? ExtCalSvc_add : (_ecSvc && _ecSvc.add);
    var key = ctx.idempotencyKey || (ctx.payload && ctx.payload.idempotency_key) || null;
    return fn(ctx.spreadsheet, ctx.payload, key);
  });

  reg('externalCalendar.update', function(ctx) {
    var fn = typeof ExtCalSvc_update === 'function' ? ExtCalSvc_update : (_ecSvc && _ecSvc.update);
    return fn(ctx.spreadsheet, ctx.payload);
  });

  reg('externalCalendar.remove', function(ctx) {
    var fn = typeof ExtCalSvc_remove === 'function' ? ExtCalSvc_remove : (_ecSvc && _ecSvc.remove);
    return fn(ctx.spreadsheet, ctx.payload);
  });

  reg('externalCalendar.events.list', function(ctx) {
    var fn = typeof ExtCalSvc_listEvents === 'function' ? ExtCalSvc_listEvents : (_ecSvc && _ecSvc.listEvents);
    return fn(ctx.spreadsheet, ctx.payload);
  });

  reg('externalCalendar.sync', function(ctx) {
    var fn = typeof ExtCalSvc_sync === 'function' ? ExtCalSvc_sync : (_ecSvc && _ecSvc.sync);
    var force = Boolean(ctx.payload && ctx.payload.force);
    return fn(ctx.spreadsheet, force);
  });
}

if (typeof registerOperation === 'function') {
  registerExternalCalendarOperations({ registerOperation: registerOperation });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { registerExternalCalendarOperations: registerExternalCalendarOperations };
}
