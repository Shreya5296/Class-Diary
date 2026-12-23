/**
 * IcsDateUtils: Date, timezone (Asia/Kolkata), and RFC 5545 duration helpers.
 * UTC (Z) stays UTC; any other TZID or floating time is treated as Asia/Kolkata.
 */

var _icsDateConst = typeof EXT_CALENDAR_TIMEZONE !== 'undefined'
  ? { TZ: EXT_CALENDAR_TIMEZONE }
  : { TZ: require('./ExternalCalendarConstants.gs').EXT_CALENDAR_TIMEZONE };

var ICS_IST_OFFSET_MS = 330 * 60 * 1000;

function _icsPad2(n) {
  return n < 10 ? '0' + n : String(n);
}

function formatIcsIstParts(dateObj) {
  if (typeof Utilities !== 'undefined' && typeof Utilities.formatDate === 'function') {
    return {
      dateKey: Utilities.formatDate(dateObj, _icsDateConst.TZ, 'yyyy-MM-dd'),
      timeHHmm: Utilities.formatDate(dateObj, _icsDateConst.TZ, 'HH:mm')
    };
  }
  var shifted = new Date(dateObj.getTime() + ICS_IST_OFFSET_MS);
  return {
    dateKey: shifted.getUTCFullYear() + '-' + _icsPad2(shifted.getUTCMonth() + 1) + '-' + _icsPad2(shifted.getUTCDate()),
    timeHHmm: _icsPad2(shifted.getUTCHours()) + ':' + _icsPad2(shifted.getUTCMinutes())
  };
}

function parseIcsDateProp(paramsStr, valueStr) {
  var params = String(paramsStr || '').toUpperCase();
  var val = String(valueStr || '').trim();
  if (/VALUE=DATE\b/.test(params) && !/VALUE=DATE-TIME\b/.test(params)) {
    var dm = /^(\d{4})(\d{2})(\d{2})$/.exec(val);
    if (!dm) return null;
    var dy = parseInt(dm[1], 10), dmo = parseInt(dm[2], 10), dd = parseInt(dm[3], 10);
    if (dmo < 1 || dmo > 12 || dd < 1 || dd > 31) return null;
    var dUtc = new Date(Date.UTC(dy, dmo - 1, dd, 0, 0, 0) - ICS_IST_OFFSET_MS);
    return { allDay: true, dateKey: dm[1] + '-' + dm[2] + '-' + dm[3], dateObj: dUtc };
  }
  var tm = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i.exec(val);
  if (!tm) return null;
  var y = parseInt(tm[1], 10), mo = parseInt(tm[2], 10), d = parseInt(tm[3], 10);
  var hh = parseInt(tm[4], 10), mm = parseInt(tm[5], 10), ss = tm[6] ? parseInt(tm[6], 10) : 0;
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || hh > 23 || mm > 59 || ss > 59) return null;
  var isUtc = Boolean(tm[7]);
  var ms = isUtc
    ? Date.UTC(y, mo - 1, d, hh, mm, ss)
    : Date.UTC(y, mo - 1, d, hh, mm, ss) - ICS_IST_OFFSET_MS;
  return { allDay: false, dateObj: new Date(ms) };
}

function parseIcsDurationMinutes(rawDur) {
  var m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(String(rawDur || '').trim());
  if (!m || m[1] === '-') return null;
  var mins = (parseInt(m[2] || '0', 10) * 7 * 1440)
    + (parseInt(m[3] || '0', 10) * 1440)
    + (parseInt(m[4] || '0', 10) * 60)
    + parseInt(m[5] || '0', 10)
    + Math.round(parseInt(m[6] || '0', 10) / 60);
  return mins > 0 ? mins : null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    formatIcsIstParts: formatIcsIstParts,
    parseIcsDateProp: parseIcsDateProp,
    parseIcsDurationMinutes: parseIcsDurationMinutes
  };
}
