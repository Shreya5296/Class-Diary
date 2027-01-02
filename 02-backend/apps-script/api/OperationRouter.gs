/**
 * OperationRouter: Routes verified, authorized API operations to their handlers.
 */

var _operationRegistry = {};
var _bootstrapped = false;
var _bootstrapErrors = [];

function registerOperation(name, handlerFn) {
  _operationRegistry[name] = handlerFn;
}

function getRegisteredOperations() {
  return Object.keys(_operationRegistry);
}

function _registerBuiltins() {
  registerOperation('system.health', function(context) {
    return {
      success: true,
      data: { status: 'ok', apiVersion: '1', schemaVersion: '1.0.0', checkedAt: new Date().toISOString() }
    };
  });
}

var _HANDLER_MODULES = [
  ['registerPackageOperations', '../packages/PackageHandlers.gs', function() { return typeof registerPackageOperations === 'function' ? registerPackageOperations : null; }],
  ['registerStudentOperations', '../students/StudentHandlers.gs', function() { return typeof registerStudentOperations === 'function' ? registerStudentOperations : null; }],
  ['registerStudentPortalOperations', '../students/StudentPortalHandlers.gs', function() { return typeof registerStudentPortalOperations === 'function' ? registerStudentPortalOperations : null; }],
  ['registerPaymentOperations', '../payments/PaymentHandlers.gs', function() { return typeof registerPaymentOperations === 'function' ? registerPaymentOperations : null; }],
  ['registerClassOperations', '../classes/ClassHandlers.gs', function() { return typeof registerClassOperations === 'function' ? registerClassOperations : null; }],
  ['registerReportOperations', '../reports/ReportHandlers.gs', function() { return typeof registerReportOperations === 'function' ? registerReportOperations : null; }],
  ['registerClassScheduleOperations', '../classes/ClassScheduleHandlers.gs', function() { return typeof registerClassScheduleOperations === 'function' ? registerClassScheduleOperations : null; }],
  ['registerExternalCalendarOperations', '../externalCalendar/ExternalCalendarHandlers.gs', function() { return typeof registerExternalCalendarOperations === 'function' ? registerExternalCalendarOperations : null; }],
  ['registerLibraryOperations', '../library/LibraryHandlers.gs', function() { return typeof registerLibraryOperations === 'function' ? registerLibraryOperations : null; }],
  ['registerSystemOperations', '../setup/SystemHandlers.gs', function() { return typeof registerSystemOperations === 'function' ? registerSystemOperations : null; }]
];

function _bootstrapHandlers(regObj, errors) {
  var isNode = typeof require !== 'undefined';
  for (var i = 0; i < _HANDLER_MODULES.length; i++) {
    var entry = _HANDLER_MODULES[i];
    if (!isNode) {
      var fn = entry[2]();
      if (typeof fn === 'function') {
        try {
          fn(regObj);
        } catch (err) {
          var m = 'Failed ' + entry[0] + ': ' + (err.message || String(err));
          if (typeof console !== 'undefined' && console.error) console.error(m);
          errors.push(m);
        }
      }
    } else {
      try {
        var mod = require(entry[1]);
        if (mod && typeof mod[entry[0]] === 'function') mod[entry[0]](regObj);
        else errors.push('Missing export ' + entry[0] + ' in ' + entry[1]);
      } catch (e) {
        errors.push('Failed loading ' + entry[1] + ': ' + (e.message || String(e)));
      }
    }
  }
}

function bootstrapOperations(forceRefresh) {
  if (_bootstrapped && !forceRefresh && _bootstrapErrors.length === 0) {
    return { success: true, count: Object.keys(_operationRegistry).length };
  }
  _bootstrapErrors = [];
  var regObj = { registerOperation: registerOperation };
  _registerBuiltins();
  _bootstrapHandlers(regObj, _bootstrapErrors);
  _bootstrapped = true;
  return { success: _bootstrapErrors.length === 0, errors: _bootstrapErrors, count: Object.keys(_operationRegistry).length };
}

function routeOperation(context) {
  if (!_bootstrapped || _bootstrapErrors.length > 0) bootstrapOperations();
  if (_bootstrapErrors.length > 0) {
    return { success: false, code: 'BOOTSTRAP_FAILED', message: 'Operation router bootstrap failed: ' + _bootstrapErrors.join('; '), retryable: false };
  }
  var op = context.operation;
  if (!_operationRegistry.hasOwnProperty(op)) {
    return { success: false, code: 'UNKNOWN_OPERATION', message: 'Unknown operation: ' + op, retryable: false };
  }
  var handler = _operationRegistry[op];
  try {
    return handler(context);
  } catch (err) {
    return { success: false, code: 'INTERNAL_ERROR', message: err.message || 'Operation handler encountered an error', retryable: true };
  }
}

bootstrapOperations();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    registerOperation: registerOperation,
    routeOperation: routeOperation,
    getRegisteredOperations: getRegisteredOperations,
    bootstrapOperations: bootstrapOperations
  };
}