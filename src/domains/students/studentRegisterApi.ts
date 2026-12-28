import { sendApiRequest } from '../../api/apiClient';
import { ApiClientError } from '../../api/apiErrors';
import { Student, StudentInput } from './studentTypes';
import { adaptStudentInput, enrichStudentData } from './studentApi';

interface StudentRegisterBundlePayload {
  student: StudentInput;
  package: Record<string, unknown> | null;
  schedules: Array<{ day_of_week: string; start_time: string; end_time: string }>;
  sessions: unknown[];
}

async function registerStudentBundle(
  payload: StudentRegisterBundlePayload,
  token?: string | null
): Promise<{ student: Student; package?: unknown; sessions?: unknown[] }> {
  const res = await sendApiRequest<{ student: Student; package?: unknown; sessions?: unknown[] }>(
    'students.register',
    {
      student: adaptStudentInput(payload.student),
      package: payload.package,
      schedules: payload.schedules,
      sessions: payload.sessions,
    },
    { token }
  );
  const data = res.data!;
  return { ...data, student: enrichStudentData(data.student) };
}

export async function tryFastRegisterBundle(
  payload: StudentRegisterBundlePayload,
  token: string | null,
  onStudentResolved?: (student: Student) => void,
  onBundleResolved?: (bundle: { student: Student; package?: unknown; schedules?: Array<{ day_of_week: string; start_time: string; end_time: string }>; sessions?: unknown[] }) => void
): Promise<Student | null> {
  try {
    const reg = await registerStudentBundle(payload, token);
    onStudentResolved?.(reg.student);
    onBundleResolved?.({ ...reg, schedules: payload.schedules });
    return reg.student;
  } catch (err: unknown) {
    const isUnsupported =
      (err instanceof ApiClientError && err.code === 'UNKNOWN_OPERATION') ||
      ((err as Error)?.message || '').includes('Unknown operation: students.register');
    if (!isUnsupported) {
      const detailsStu = (err as any)?.details?.student as Student | undefined;
      if (detailsStu) onStudentResolved?.(detailsStu);
      throw err;
    }
    return null;
  }
}
