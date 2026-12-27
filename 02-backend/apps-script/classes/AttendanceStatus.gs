/**
 * AttendanceStatus: Single source of truth for the two-state class attendance model.
 * Canonical stored values:
 *   attendance_status: 'Attended' | 'Not Attended' | 'NOT_MARKED'
 *   session_status:    'SCHEDULED' | 'COMPLETED'
 * Legacy sheet values are mapped on read without mutating stored rows.
 */

var ATTENDANCE_ATTENDED = 'Attended';
var ATTENDANCE_NOT_ATTENDED = 'Not Attended';
var ATTENDANCE_NOT_MARKED = 'NOT_MARKED';
var SESSION_SCHEDULED = 'SCHEDULED';
var SESSION_COMPLETED = 'COMPLETED';

function _asToken(raw) {
  if (raw === undefined || raw === null) return '';
  return String(raw).trim().toUpperCase().replace(/[-\s]+/g, '_');
}

function _isLegacyNotAttendedToken(tok) {
  if (!tok) return false;
  if (tok === 'NOT_ATTENDED' || tok === 'ABSENT' || tok === 'NO_SHOW' || tok === 'MISSED' || tok === 'EXCUSED' || tok === 'RESCHEDULED') {
    return true;
  }
  return tok.indexOf('ABSENT_') === 0 || tok.indexOf('CANCEL') === 0 || tok.indexOf('RESCHED') === 0;
}

function attendanceNormalize(raw) {
  var tok = _asToken(raw);
  if (!tok || tok === 'NOT_MARKED') return ATTENDANCE_NOT_MARKED;
  if (tok === 'ATTENDED' || tok === 'PRESENT') return ATTENDANCE_ATTENDED;
  if (_isLegacyNotAttendedToken(tok)) return ATTENDANCE_NOT_ATTENDED;
  return ATTENDANCE_NOT_MARKED;
}

function sessionStatusNormalize(raw) {
  var tok = _asToken(raw);
  if (tok === 'COMPLETED' || tok === 'ATTENDED' || _isLegacyNotAttendedToken(tok)) {
    return SESSION_COMPLETED;
  }
  return SESSION_SCHEDULED;
}

function attendanceIsAttended(attendanceStatus, sessionStatus) {
  var a = attendanceNormalize(attendanceStatus);
  if (a === ATTENDANCE_ATTENDED) return true;
  if (a === ATTENDANCE_NOT_ATTENDED) return false;
  var s = _asToken(sessionStatus);
  return s === 'COMPLETED' || s === 'ATTENDED';
}

function attendanceIsNotAttended(attendanceStatus, sessionStatus) {
  var a = attendanceNormalize(attendanceStatus);
  if (a === ATTENDANCE_NOT_ATTENDED) return true;
  if (a === ATTENDANCE_ATTENDED) return false;
  var s = _asToken(sessionStatus);
  return _isLegacyNotAttendedToken(s);
}

function attendanceIsUnmarked(attendanceStatus, sessionStatus) {
  return !attendanceIsAttended(attendanceStatus, sessionStatus) && !attendanceIsNotAttended(attendanceStatus, sessionStatus);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ATTENDANCE_ATTENDED: ATTENDANCE_ATTENDED,
    ATTENDANCE_NOT_ATTENDED: ATTENDANCE_NOT_ATTENDED,
    ATTENDANCE_NOT_MARKED: ATTENDANCE_NOT_MARKED,
    SESSION_SCHEDULED: SESSION_SCHEDULED,
    SESSION_COMPLETED: SESSION_COMPLETED,
    attendanceNormalize: attendanceNormalize,
    sessionStatusNormalize: sessionStatusNormalize,
    attendanceIsAttended: attendanceIsAttended,
    attendanceIsNotAttended: attendanceIsNotAttended,
    attendanceIsUnmarked: attendanceIsUnmarked
  };
}
