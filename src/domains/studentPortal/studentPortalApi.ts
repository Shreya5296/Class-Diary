import { sendApiRequest } from '../../api/apiClient';
import { StudentPortalData } from './studentPortalTypes';

export async function fetchStudentPortalData(token?: string | null): Promise<StudentPortalData> {
  const res = await sendApiRequest<StudentPortalData>('student.portal.get', {}, { token });
  if (!res?.ok || !res.data) {
    throw new Error(res?.error?.message || 'Failed to load student portal data');
  }
  return res.data;
}
