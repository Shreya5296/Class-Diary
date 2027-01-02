export interface Student {
  student_id: string;
  student_name: string;
  parent_name: string;
  parent_phone: string;
  student_phone?: string;
  parent_email?: string;
  student_email?: string;
  subject?: string;
  subjects?: string[];
  status: 'ACTIVE' | 'HOLD' | 'PAUSED' | 'INACTIVE' | 'ARCHIVED' | string;
  notes?: string;
  primary_meeting_link?: string;
  has_password?: boolean;
  pending_makeups_count?: number;
  created_at?: string;
  updated_at?: string;
  archived_at?: string;
  // Convenience aliases for UI components
  full_name?: string;
  email?: string;
  phone?: string;
}

export interface StudentInput {
  student_name: string;
  parent_name: string;
  parent_phone: string;
  student_phone?: string;
  parent_email?: string;
  student_email?: string;
  subject?: string | string[];
  subjects?: string[];
  status?: string;
  notes?: string;
  primary_meeting_link?: string;
  // Convenience aliases for UI components
  full_name?: string;
  email?: string;
  phone?: string;
}

export interface StudentFilter {
  query?: string;
  status?: string;
}

export function isBookableStudent(s?: { status?: string } | null): boolean {
  if (!s) return false;
  const stat = String(s.status || '').trim().toUpperCase();
  if (stat === 'ARCHIVED' || stat === 'INACTIVE') return false;
  return true;
}
