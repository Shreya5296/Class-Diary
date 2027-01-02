export interface StudentPortalStudent {
  student_id: string;
  student_name: string;
  subject: string;
  status: string;
  primary_meeting_link: string;
  student_email?: string;
  email?: string;
  student_phone?: string;
  phone?: string;
  parent_name?: string;
  parent_phone?: string;
  class_schedule?: string;
  schedule?: string;
  schedule_summary?: string;
}

export interface StudentPortalSummary {
  total_purchased: number;
  total_consumed: number;
  classes_remaining: number;
  package_start_date: string;
  package_end_date: string;
  plan_type: string;
  class_duration: number;
}

export interface StudentPortalClass {
  session_id: string;
  schedule_date: string;
  schedule_time: string;
  duration_minutes: number;
  topic?: string;
  attendance_status: string;
  session_status: string;
  deduct_class: boolean;
  cancellation_reason: string;
  session_notes: string;
  is_makeup: boolean;
}

export interface StudentPortalPayment {
  payment_id: string;
  payment_date: string;
  amount: number;
  currency: string;
  in_inr?: number;
  status: string;
}

export interface StudentPortalBalance {
  currency: string;
  totalPayable: number;
  totalPaid: number;
  outstanding: number;
  availableCredit: number;
  isReliable: boolean;
}

export interface StudentPortalData {
  student: StudentPortalStudent;
  summary: StudentPortalSummary;
  upcomingClasses: StudentPortalClass[];
  pastClasses: StudentPortalClass[];
  payments: StudentPortalPayment[];
  balances: StudentPortalBalance[];
}
