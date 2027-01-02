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
  slots_per_week?: number;
}

export interface StudentPortalSummary {
  total_purchased: number;
  total_consumed: number;
  classes_remaining: number;
  package_start_date: string;
  package_end_date: string;
  next_due_date?: string;
  plan_type: string;
  class_duration: number;
  per_class_rate?: number;
  classes_booked?: number;
  credits_from_not_attended?: number;
  make_up_pending?: number;
}

export interface StudentPortalPackage {
  package_id: string;
  plan_type: string;
  package_name?: string;
  currency: string;
  package_price: number;
  classes_purchased: number;
  classes_consumed: number;
  classes_remaining: number;
  per_class_rate?: number;
  start_date: string;
  end_date: string;
  next_due_date?: string;
  class_duration: number;
  class_schedule?: string;
  status?: string;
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
  total_payable?: number;
  totalPaid: number;
  outstanding: number;
  availableCredit: number;
  isReliable: boolean;
}

export interface StudentPortalData {
  student: StudentPortalStudent;
  summary: StudentPortalSummary;
  packages?: StudentPortalPackage[];
  upcomingClasses: StudentPortalClass[];
  pastClasses: StudentPortalClass[];
  payments: StudentPortalPayment[];
  balances: StudentPortalBalance[];
}
