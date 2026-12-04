/**
 * ClassValidation: Validates schedule times, statuses, and credit effects for 8-column schema.
 */

function validateClassScheduleInput(data) {
  var errors = {};

  if (!data || !data.student_id || !String(data.student_id).trim()) {
    errors.student_id = 'Student ID is required';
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
  var validAttendance = [
    'PRESENT', 'ATTENDED', 'ABSENT', 'EXCUSED', 'NO_SHOW',
    'ABSENT_UNEXCUSED', 'ABSENT_EXCUSED', 'CANCELLED', 'NOT_MARKED'
  ];
  if (att && validAttendance.indexOf(att) === -1) {
    errors.attendance_status = 'Invalid attendance status: ' + att;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors: errors
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    validateClassScheduleInput: validateClassScheduleInput,
    validateClassCompleteInput: validateClassCompleteInput
  };
}
