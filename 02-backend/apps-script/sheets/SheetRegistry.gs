/**
 * Canonical Sheet Registry
 * Defines the canonical business and operational spreadsheet tabs and their exact column headers.
 * Exactly FOUR canonical tables: Students (10 cols), Packages (12 cols), Payments (6 cols), ClassSessions (10 cols).
 * MeetingLinks and StudentNotes are permanently removed.
 */

var SHEET_NAMES = {
  STUDENTS: 'Students',
  PACKAGES: 'Packages',
  PAYMENTS: 'Payments',
  CLASS_SESSIONS: 'ClassSessions',
  // Preserved for legacy reference only
  FEE_OBLIGATIONS: 'FeeObligations'
};

var SHEET_SCHEMAS = {};

// Table 1: Students (10 columns)
SHEET_SCHEMAS[SHEET_NAMES.STUDENTS] = [
  'student_id', 'student_name', 'parent_name', 'parent_phone', 'parent_email',
  'student_phone', 'student_email', 'subject', 'status', 'primary_meeting_link'
];

// Table 2: Packages (12 columns)
SHEET_SCHEMAS[SHEET_NAMES.PACKAGES] = [
  'student_id', 'student_name', 'plan_type', 'currency', 'package_price',
  'per_class', 'classes_purchased', 'start_date', 'end_date', 'next_due_date',
  'class_duration', 'class_schedule'
];

// Preserved for legacy transition fallback; superseded by Payment Details
SHEET_SCHEMAS[SHEET_NAMES.FEE_OBLIGATIONS] = [
  'fee_obligation_id', 'student_id', 'student_name', 'package_id',
  'obligation_description', 'amount_due', 'credit_applied', 'currency',
  'issue_date', 'due_date', 'obligation_status', 'notes',
  'created_at', 'updated_at', 'voided_at', 'void_reason'
];

// Table 3: Payment Details (7 columns)
SHEET_SCHEMAS[SHEET_NAMES.PAYMENTS] = [
  'student_id', 'student_name', 'payment_date', 'amount', 'currency', 'in_inr', 'payment_id'
];

// Table 4: Class Sessions (10 columns)
SHEET_SCHEMAS[SHEET_NAMES.CLASS_SESSIONS] = [
  'student_id', 'student_name', 'schedule_date', 'schedule_time',
  'attendance_status', 'session_status', 'deduct_class', 'cancellation_reason', 'session_notes', 'duration_minutes'
];

function getCanonicalSheetNames() {
  return [
    SHEET_NAMES.STUDENTS,
    SHEET_NAMES.PACKAGES,
    SHEET_NAMES.PAYMENTS,
    SHEET_NAMES.CLASS_SESSIONS
  ];
}

function getExpectedHeaders(sheetName) {
  return SHEET_SCHEMAS[sheetName] || null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SHEET_NAMES: SHEET_NAMES,
    SHEET_SCHEMAS: SHEET_SCHEMAS,
    getCanonicalSheetNames: getCanonicalSheetNames,
    getExpectedHeaders: getExpectedHeaders
  };
}
