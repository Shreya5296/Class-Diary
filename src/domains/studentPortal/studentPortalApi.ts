import { sendApiRequest } from '../../api/apiClient';
import { StudentPortalData } from './studentPortalTypes';

export async function fetchStudentPortalData(token?: string | null): Promise<StudentPortalData> {
  const res = await sendApiRequest<StudentPortalData>('student.portal.get', {}, { token });
  if (!res?.ok || !res.data) {
    throw new Error(res?.error?.message || 'Failed to load student portal data');
  }
  return res.data;
}

export interface ChangeStudentPasswordResult {
  student_id: string;
  token: string;
  updated_at: string;
}

export async function changeStudentPassword(
  currentPassword: string,
  newPassword: string,
  token?: string | null
): Promise<ChangeStudentPasswordResult> {
  const res = await sendApiRequest<ChangeStudentPasswordResult>(
    'student.portal.changePassword',
    { currentPassword, newPassword },
    { token }
  );
  if (!res?.ok || !res.data) {
    throw new Error(res?.error?.message || 'Failed to update password');
  }
  return res.data;
}
