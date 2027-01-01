/**
 * LibraryHandlers: Registers read-only Library Master spreadsheet operations.
 * Always resolves the library workbook via LibrarySpreadsheetProvider, never ctx.spreadsheet.
 */

var _libSvc = typeof LibrarySvc_get === 'function'
  ? {
      get: LibrarySvc_get,
      list: LibrarySvc_list,
      count: LibrarySvc_count,
      search: LibrarySvc_search,
      addRow: LibrarySvc_addRow,
      updateRow: LibrarySvc_updateRow,
      addTab: LibrarySvc_addTab
    }
  : (typeof require !== 'undefined' ? (function() {
      var s = require('./LibraryService.gs');
      return {
        get: s.LibrarySvc_get,
        list: s.LibrarySvc_list,
        count: s.LibrarySvc_count,
        search: s.LibrarySvc_search,
        addRow: s.LibrarySvc_addRow,
        updateRow: s.LibrarySvc_updateRow,
        addTab: s.LibrarySvc_addTab
      };
    })() : null);

function registerLibraryOperations(router) {
  var reg = router && router.registerOperation
    ? router.registerOperation
    : (typeof registerOperation === 'function' ? registerOperation : null);
  if (!reg) return;

  reg('library.get', function(ctx) {
    var fn = typeof LibrarySvc_get === 'function' ? LibrarySvc_get : (_libSvc && _libSvc.get);
    return fn(ctx && ctx.payload);
  });

  reg('library.list', function(ctx) {
    var fn = typeof LibrarySvc_list === 'function' ? LibrarySvc_list : (_libSvc && _libSvc.list);
    return fn(ctx && ctx.payload);
  });

  reg('library.count', function(ctx) {
    var fn = typeof LibrarySvc_count === 'function' ? LibrarySvc_count : (_libSvc && _libSvc.count);
    return fn(ctx && ctx.payload);
  });

  reg('library.search', function(ctx) {
    var fn = typeof LibrarySvc_search === 'function' ? LibrarySvc_search : (_libSvc && _libSvc.search);
    return fn(ctx && ctx.payload);
  });

  reg('library.addRow', function(ctx) {
    var fn = typeof LibrarySvc_addRow === 'function' ? LibrarySvc_addRow : (_libSvc && _libSvc.addRow);
    return fn(ctx && ctx.payload);
  });

  reg('library.updateRow', function(ctx) {
    var fn = typeof LibrarySvc_updateRow === 'function' ? LibrarySvc_updateRow : (_libSvc && _libSvc.updateRow);
    return fn(ctx && ctx.payload);
  });

  reg('library.addTab', function(ctx) {
    var fn = typeof LibrarySvc_addTab === 'function' ? LibrarySvc_addTab : (_libSvc && _libSvc.addTab);
    return fn(ctx && ctx.payload);
  });
}

if (typeof registerOperation === 'function') {
  registerLibraryOperations({ registerOperation: registerOperation });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { registerLibraryOperations: registerLibraryOperations };
}
