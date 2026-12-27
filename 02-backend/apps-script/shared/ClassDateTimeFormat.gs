/**
 * ClassDateTimeFormat: Normalization and sheet display formatting
 * for ClassSessions schedule_date (DD/MM/YYYY) and schedule_time (h:mm AM/PM).
 */

function _pad2(n) {
  return n < 10 ? '0' + n : String(n);
}

function _formatIstPart(d, gasFmt, sliceStart, sliceEnd, pattern) {
  if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
    var out = Utilities.formatDate(d, 'Asia/Kolkata', gasFmt);
    if (pattern.test(out)) return out;
  }
  return new Date(d.getTime() + 5.5 * 3600000).toISOString().slice(sliceStart, sliceEnd);
}

function normalizeDate(val) {
  if (val === null || val === undefined || val === '') return '';
  if (val instanceof Date || Object.prototype.toString.call(val) === '[object Date]') {
    if (isNaN(val.getTime())) return '';
    if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
      var uDate = Utilities.formatDate(val, 'Asia/Kolkata', 'yyyy-MM-dd');
      if (/^\d{4}-\d{2}-\d{2}$/.test(uDate)) return uDate;
    }
    return val.getFullYear() + '-' + _pad2(val.getMonth() + 1) + '-' + _pad2(val.getDate());
  }
  var s = String(val).trim().replace(/^'+/, '');
  if (!s) return '';
  var isoExact = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (isoExact) return s;
  var isoTs = /^(\d{4})-(\d{2})-(\d{2})T/.exec(s);
  if (isoTs) {
    if (/(Z|[+-]\d{2}:?\d{2})$/.test(s)) {
      var parsed = new Date(s);
      return !isNaN(parsed.getTime()) ? _formatIstPart(parsed, 'yyyy-MM-dd', 0, 10, /^\d{4}-\d{2}-\d{2}$/) : '';
    }
    return isoTs[1] + '-' + isoTs[2] + '-' + isoTs[3];
  }
  var dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (dmy) {
    var d2 = +dmy[1], m2 = +dmy[2], y2 = +dmy[3];
    return (m2 >= 1 && m2 <= 12 && d2 >= 1) ? (y2 + '-' + _pad2(m2) + '-' + _pad2(d2)) : '';
  }
  return '';
}

function normalizeTime(val) {
  if (val === null || val === undefined || val === '') return '';
  if (val instanceof Date || Object.prototype.toString.call(val) === '[object Date]') {
    return isNaN(val.getTime()) ? '' : (_pad2(val.getHours()) + ':' + _pad2(val.getMinutes()));
  }
  var s = String(val).trim().replace(/^'+/, '');
  if (!s) return '';
  if (/^1899-\d{2}-\d{2}T/.test(s)) {
    var d1899 = new Date(s);
    if (!isNaN(d1899.getTime())) return _pad2(d1899.getHours()) + ':' + _pad2(d1899.getMinutes());
  }
  if (s.indexOf('T') !== -1) {
    var tm = /T(\d{2}):(\d{2})/.exec(s);
    return (tm && +tm[1] <= 23 && +tm[2] <= 59) ? (tm[1] + ':' + tm[2]) : '';
  }
  var m = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i.exec(s);
  if (!m) return '';
  var h = parseInt(m[1], 10), min = parseInt(m[2], 10), mer = m[3] ? m[3].toUpperCase() : '';
  if (min < 0 || min > 59) return '';
  if (mer) {
    if (h < 1 || h > 12) return '';
    if (mer === 'PM' && h < 12) h += 12;
    else if (mer === 'AM' && h === 12) h = 0;
  } else if (h < 0 || h > 23) {
    return '';
  }
  return _pad2(h) + ':' + _pad2(min);
}

function formatDateForSheet(val) {
  var iso = normalizeDate(val);
  if (!iso) return '';
  var p = iso.split('-');
  return p[2] + '/' + p[1] + '/' + p[0];
}

function formatTimeForSheet(val) {
  var t24 = normalizeTime(val);
  if (!t24) return '';
  var p = t24.split(':');
  var h = parseInt(p[0], 10);
  var ampm = h >= 12 ? 'PM' : 'AM';
  var h12 = h % 12 || 12;
  return h12 + ':' + p[1] + ' ' + ampm;
}

function formatClassSessionRowForSheet(headerMap, rowValues) {
  if (!headerMap || !rowValues) return rowValues;
  var cols = [['schedule_date', formatDateForSheet], ['class_date', formatDateForSheet], ['schedule_time', formatTimeForSheet], ['start_time', formatTimeForSheet]];
  for (var i = 0; i < cols.length; i++) {
    var name = cols[i][0];
    if (headerMap.hasOwnProperty(name)) {
      var idx = headerMap[name];
      if (idx >= 0 && idx < rowValues.length && rowValues[idx] !== '' && rowValues[idx] !== null && rowValues[idx] !== undefined) {
        var formatted = cols[i][1](rowValues[idx]);
        if (formatted) rowValues[idx] = formatted;
      }
    }
  }
  return rowValues;
}

function todayIstIso(refMs) {
  var d = (typeof refMs === 'number' && !isNaN(refMs)) ? new Date(refMs) : new Date();
  return _formatIstPart(d, 'yyyy-MM-dd', 0, 10, /^\d{4}-\d{2}-\d{2}$/);
}

function formatIstIsoTimestamp(ms) {
  var n = Number(ms);
  if (isNaN(n)) return '';
  return _formatIstPart(new Date(n), "yyyy-MM-dd'T'HH:mm:ss", 0, 19, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/) + '+05:30';
}

function formatIstTimeHm(ms) {
  var n = Number(ms);
  if (isNaN(n)) return '';
  return _formatIstPart(new Date(n), 'HH:mm', 11, 16, /^\d{2}:\d{2}$/);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    normalizeDate: normalizeDate,
    normalizeTime: normalizeTime,
    formatDateForSheet: formatDateForSheet,
    formatTimeForSheet: formatTimeForSheet,
    formatClassSessionRowForSheet: formatClassSessionRowForSheet,
    todayIstIso: todayIstIso,
    formatIstIsoTimestamp: formatIstIsoTimestamp,
    formatIstTimeHm: formatIstTimeHm
  };
}
