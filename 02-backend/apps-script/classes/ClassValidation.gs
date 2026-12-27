/**
 * ClassValidation: Validates schedule times, statuses, and credit effects for 8-column schema.
 */

var ALLOWED_CLASS_DURATIONS = [30, 40, 60];

function isValidClassDurationMinutes(raw) {
  var n = Number(raw);
  return n === 30 || n === 40 || n === 60;
}

function normalizeClassDurationMinutes(raw, fallback) {
  var n = Number(raw);
  if (n === 30 || n === 40 || n === 60) return n;
  var fb = Number(fallback);
  if (fb === 30 || fb === 40 || fb === 60) return fb;
  return 60;
}

function validateClassScheduleInput(data) {
  var errors = {};

  if (!data || !data.student_id || !String(data.student_id).trim()) {
    errors.student_id = 'Student ID is required';
  }

  if (data && data.duration_minutes !== undefined && data.duration_minutes !== null && data.duration_minutes !== '') {
    if (!isValidClassDurationMinutes(data.duration_minutes)) {
      errors.duration_minutes = 'Class duration must be 30, 40, or 60 minutes';
    }
  }

  var start = data ? (data.scheduled_start || data.start_time) : null;
  var end = data ? data.scheduled_end : null;
  var hasScheduleTime = Boolean(data && data.schedule_time && String(data.schedule_time).trim());
  var hasTimedStart = Boolean(start && /\d{1,2}:\d{2}/.test(String(start)));
  if (!hasScheduleTime && !hasTimedStart) {
    errors.schedule_time = 'Class time is required';
  }
  if (!end && start && data.duration_minutes) {
    try {
      end = new Date(new Date(start).getTime() + (Number(data.duration_minutes) || 60) * 60000).toISOString();
    } catch (e) {}
  }

  if (!start || !end) {
    errors.schedule = 'Scheduled start and end timestamps are required';
  } else {
    var startMs = new Date(start).getTime();
    var endMs = new Date(end).getTime();
    if (!isNaN(startMs) && !isNaN(endMs) && endMs <= startMs) {
      errors.scheduled_end = 'Scheduled end time must be later than start time';
    } else if (isNaN(startMs) || isNaN(endMs)) {
      errors.schedule = 'Scheduled start and end timestamps are required';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors: errors
  };
}

function validateClassCompleteInput(data) {
  var errors = {};
  var sid = data ? (data.class_session_id || data.session_id) : null;
  if (!sid) errors.class_session_id = 'Class session ID is required';

  var att = data ? (data.attendance_status || data.outcome) : null;
  var attNorm = att ? String(att).trim().toUpperCase().replace(/[-\s]+/g, '_') : '';
  var validAttendance = [
    'ATTENDED', 'NOT_ATTENDED', 'NOT_MARKED',
    // Legacy accepted on the way in:
    'PRESENT', 'ABSENT', 'ABSENT_UNEXCUSED', 'ABSENT_EXCUSED', 'NO_SHOW', 'MISSED', 'EXCUSED', 'RESCHEDULED', 'CANCELLED', 'CANCELLED_LATE'
  ];
  if (att && validAttendance.indexOf(attNorm) === -1) {
    errors.attendance_status = 'Invalid attendance status: ' + att;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors: errors
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ALLOWED_CLASS_DURATIONS: ALLOWED_CLASS_DURATIONS,
    isValidClassDurationMinutes: isValidClassDurationMinutes,
    normalizeClassDurationMinutes: normalizeClassDurationMinutes,
    validateClassScheduleInput: validateClassScheduleInput,
    validateClassCompleteInput: validateClassCompleteInput
  };
}
