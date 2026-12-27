/**
 * LibraryHandlers: Registers read-only Library Master spreadsheet operations.
 * Always resolves the library workbook via LibrarySpreadsheetProvider, never ctx.spreadsheet.
 */

var _libSvc = typeof LibrarySvc_get === 'function'
  ? {
      get: LibrarySvc_get,
      list: LibrarySvc_list,
      search: LibrarySvc_search
    }
  : (typeof require !== 'undefined' ? (function() {
      var s = require('./LibraryService.gs');
      return {
        get: s.LibrarySvc_get,
        list: s.LibrarySvc_list,
        search: s.LibrarySvc_search
      };
    })() : null);

function registerLibraryOperations(router) {
  var reg = router && router.registerOperation
    ? router.registerOperation
    : (typeof registerOperation === 'function' ? registerOperation : null);
  if (!reg) return;

  reg('library.get', function() {
    var fn = typeof LibrarySvc_get === 'function' ? LibrarySvc_get : (_libSvc && _libSvc.get);
    return fn();
  });

  reg('library.list', function(ctx) {
    var fn = typeof LibrarySvc_list === 'function' ? LibrarySvc_list : (_libSvc && _libSvc.list);
    return fn(ctx && ctx.payload);
  });

  reg('library.search', function(ctx) {
    var fn = typeof LibrarySvc_search === 'function' ? LibrarySvc_search : (_libSvc && _libSvc.search);
    return fn(ctx && ctx.payload);
  });
}

if (typeof registerOperation === 'function') {
  registerLibraryOperations({ registerOperation: registerOperation });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { registerLibraryOperations: registerLibraryOperations };
}
