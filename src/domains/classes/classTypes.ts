export type AttendanceStatus = 'Attended' | 'Not Attended' | 'NOT_MARKED';

export interface ClassSession {
  session_id: string;
  class_session_id?: string;
  student_id: string;
  student_name?: string;
  subject?: string;
  schedule_date?: string;
  schedule_time?: string;
  class_date?: string;
  package_id?: string;
  meeting_link_id?: string;
  topic?: string;
  class_title?: string;
  start_time: string;
  scheduled_start?: string;
  scheduled_end?: string;
  missing_time?: boolean;
  duration_minutes: number;
  status: AttendanceStatus | string;
  session_status?: string;
  attendance_status?: string;
  deduct_class?: boolean;
  counts_toward_package?: boolean;
  class_credit_effect?: 'CONSUME' | 'NO_CONSUME' | 'CREDIT_BACK' | 'PENDING';
  credit_restoration_for_session_id?: string;
  cancellation_reason?: string;
  is_makeup?: boolean;
  meeting_url?: string;
  notes?: string;
  session_notes?: string;
  created_at?: string;
  updated_at?: string;
  completed_at?: string;
  warning?: string;
  updated_package_end_date?: string;
  bumped_session?: Partial<ClassSession> & { deleted?: boolean };
}

export interface ClassSessionInput {
  student_id: string;
  student_name?: string;
  subject?: string;
  schedule_date?: string;
  schedule_time?: string;
  class_date?: string;
  package_id?: string;
  meeting_link_id?: string;
  topic?: string;
  class_title?: string;
  start_time: string;
  scheduled_start?: string;
  scheduled_end?: string;
  missing_time?: boolean;
  duration_minutes: number;
  attendance_status?: string;
  session_status?: string;
  deduct_class?: boolean;
  notes?: string;
  session_notes?: string;
  allow_bump_last_reserved?: boolean;
  bump_session_id?: string;
}

export interface MaterializeAttendanceFields {
  materialize: true;
  student_id: string;
  student_name?: string;
  schedule_date: string;
  schedule_time: string;
  scheduled_start?: string;
  scheduled_end?: string;
  duration_minutes?: number;
  topic?: string;
}
