import { sendApiRequest } from './apiClient';
import { ApiClientError } from './apiErrors';
import { Package } from '../domains/packages/packageTypes';
import { ClassSession } from '../domains/classes/classTypes';
import { Payment } from '../domains/payments/paymentTypes';
import { fetchPackages } from '../domains/packages/packageApi';
import { fetchClasses } from '../domains/classes/classApi';
import { fetchPayments } from '../domains/payments/paymentApi';

export interface StudentProfileCombinedData {
  packages: Package[];
  classes: ClassSession[];
  payments: Payment[];
}

async function fetchStudentProfileFallback(
  studentId: string,
  token?: string | null
): Promise<StudentProfileCombinedData> {
  const [packages, classes, payments] = await Promise.all([
    fetchPackages(studentId, token).catch(() => []),
    fetchClasses(studentId, token).catch(() => []),
    fetchPayments(studentId, undefined, token).catch(() => []),
  ]);
  return { packages, classes, payments };
}

export async function fetchStudentProfileCombined(
  studentId: string,
  token?: string | null
): Promise<StudentProfileCombinedData> {
  try {
    const res = await sendApiRequest<StudentProfileCombinedData>(
      'studentProfile.combined',
      { student_id: studentId },
      { token }
    );
    if (res.ok && res.data) {
      return {
        packages: res.data.packages || [],
        classes: res.data.classes || [],
        payments: res.data.payments || [],
      };
    }
  } catch (err: unknown) {
    if (err instanceof ApiClientError && (err.code === 'UNKNOWN_OPERATION' || err.message?.includes('Unknown operation'))) {
      return fetchStudentProfileFallback(studentId, token);
    }
    throw err;
  }
  throw new Error('Failed to fetch student profile data');
}
