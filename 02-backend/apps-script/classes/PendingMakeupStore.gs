/**
 * PendingMakeupStore: Persists pending (unplaced) yearly make-ups in Script Properties.
 * A pending make-up is NOT a ClassSessions row; it waits until the owner schedules a class
 * manually, at which point the oldest pending make-up for that student is cleared.
 */

var PENDING_MAKEUPS_PROP_KEY = 'pending_makeups_v1';

function _getPendingMakeupProps() {
  if (typeof PropertiesService !== 'undefined' && PropertiesService && typeof PropertiesService.getScriptProperties === 'function') {
    try {
      var sp = PropertiesService.getScriptProperties();
      if (sp && typeof sp.getProperty === 'function' && typeof sp.setProperty === 'function') {
        return sp;
      }
    } catch (e) {}
  }
  if (typeof globalThis !== 'undefined') {
    if (!globalThis.__pendingMakeupsFallbackStore) {
      globalThis.__pendingMakeupsFallbackStore = {
        _d: {},
        getProperty: function(k) { return Object.prototype.hasOwnProperty.call(this._d, k) ? this._d[k] : null; },
        setProperty: function(k, v) { this._d[k] = String(v); },
        deleteProperty: function(k) { delete this._d[k]; }
      };
    }
    return globalThis.__pendingMakeupsFallbackStore;
  }
  return null;
}

function PendingMakeups_getAllMap() {
  var props = _getPendingMakeupProps();
  if (!props) return {};
  try {
    var raw = props.getProperty(PENDING_MAKEUPS_PROP_KEY);
    if (!raw) return {};
    var parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  } catch (e) {
    return {};
  }
}

function PendingMakeups_saveMap(map) {
  var props = _getPendingMakeupProps();
  if (!props) return false;
  var clean = {};
  var src = map || {};
  for (var sid in src) {
    if (!Object.prototype.hasOwnProperty.call(src, sid)) continue;
    var list = Array.isArray(src[sid]) ? src[sid] : [];
    if (list.length > 0) clean[sid] = list;
  }
  try {
    if (Object.keys(clean).length === 0 && typeof props.deleteProperty === 'function') {
      props.deleteProperty(PENDING_MAKEUPS_PROP_KEY);
    } else {
      props.setProperty(PENDING_MAKEUPS_PROP_KEY, JSON.stringify(clean));
    }
    return true;
  } catch (e) {
    return false;
  }
}

function PendingMakeups_getByStudent(studentId) {
  var sid = studentId ? String(studentId).trim() : '';
  if (!sid) return [];
  var map = PendingMakeups_getAllMap();
  return Array.isArray(map[sid]) ? map[sid].slice() : [];
}

function PendingMakeups_getCount(studentId) {
  return PendingMakeups_getByStudent(studentId).length;
}

function PendingMakeups_getCountsMap() {
  var map = PendingMakeups_getAllMap();
  var counts = {};
  for (var sid in map) {
    if (!Object.prototype.hasOwnProperty.call(map, sid)) continue;
    if (Array.isArray(map[sid]) && map[sid].length > 0) {
      counts[sid] = map[sid].length;
    }
  }
  return counts;
}

function PendingMakeups_add(studentId, entry) {
  var sid = studentId ? String(studentId).trim() : '';
  if (!sid) return { added: false, count: 0, entry: null };
  var map = PendingMakeups_getAllMap();
  var list = Array.isArray(map[sid]) ? map[sid].slice() : [];
  var srcId = entry && entry.source_session_id ? String(entry.source_session_id).trim() : '';
  if (srcId) {
    for (var i = 0; i < list.length; i++) {
      if (list[i] && String(list[i].source_session_id || '').trim() === srcId) {
        return { added: false, duplicate: true, count: list.length, entry: list[i] };
      }
    }
  }
  var record = {
    id: (entry && entry.id) ? String(entry.id) : ('pm_' + sid + '_' + new Date().getTime() + '_' + list.length),
    source_session_id: srcId,
    package_id: (entry && entry.package_id) ? String(entry.package_id).trim() : '',
    created_at: (entry && entry.created_at) ? String(entry.created_at) : new Date().toISOString(),
    reason: (entry && entry.reason) ? String(entry.reason) : 'No free own-slot day before package end date'
  };
  list.push(record);
  map[sid] = list;
  PendingMakeups_saveMap(map);
  return { added: true, count: list.length, entry: record };
}

function PendingMakeups_consumeOldest(studentId) {
  var sid = studentId ? String(studentId).trim() : '';
  if (!sid) return null;
  var map = PendingMakeups_getAllMap();
  var list = Array.isArray(map[sid]) ? map[sid].slice() : [];
  if (list.length === 0) return null;
  var oldest = list.shift();
  map[sid] = list;
  PendingMakeups_saveMap(map);
  return { consumed: oldest, remainingCount: list.length };
}

function PendingMakeups_clearForTesting() {
  if (typeof globalThis !== 'undefined') {
    delete globalThis.__pendingMakeupsFallbackStore;
  }
  var props = _getPendingMakeupProps();
  if (props && typeof props.deleteProperty === 'function') {
    try { props.deleteProperty(PENDING_MAKEUPS_PROP_KEY); } catch (e) {}
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    PENDING_MAKEUPS_PROP_KEY: PENDING_MAKEUPS_PROP_KEY,
    PendingMakeups_getAllMap: PendingMakeups_getAllMap,
    PendingMakeups_saveMap: PendingMakeups_saveMap,
    PendingMakeups_getByStudent: PendingMakeups_getByStudent,
    PendingMakeups_getCount: PendingMakeups_getCount,
    PendingMakeups_getCountsMap: PendingMakeups_getCountsMap,
    PendingMakeups_add: PendingMakeups_add,
    PendingMakeups_consumeOldest: PendingMakeups_consumeOldest,
    PendingMakeups_clearForTesting: PendingMakeups_clearForTesting
  };
}
