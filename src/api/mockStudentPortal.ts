import { ApiResponse } from './apiResponse';
import { MOCK_STUDENTS, MOCK_PACKAGES, MOCK_CLASSES, MOCK_PAYMENTS } from './mockDataInitial';
import { getStoredToken } from '../auth/identityToken';

export function handleMockStudentPortalOp<T>(
  operation: string,
  payload: Record<string, unknown>,
  meta: { requestId: string; timestamp: string }
): ApiResponse<T> | null {
  if (operation === 'auth.studentLogin') {
    const raw = String(payload.identifier || payload.studentId || payload.student_id || '').trim();
    const upper = raw.toUpperCase();
    const lower = raw.toLowerCase();
    const digits = raw.replace(/\D/g, '');
    const stu = MOCK_STUDENTS.find((s) => {
      if (s.student_id.toUpperCase() === upper) return true;
      if (lower && (String(s.student_email || '').toLowerCase() === lower || String(s.parent_email || '').toLowerCase() === lower)) return true;
      if (digits.length >= 7) {
        const sp = String(s.student_phone || '').replace(/\D/g, '');
        const pp = String(s.parent_phone || '').replace(/\D/g, '');
        if ((sp && sp.endsWith(digits.slice(-10))) || (pp && pp.endsWith(digits.slice(-10)))) return true;
      }
      return false;
    }) || MOCK_STUDENTS[0];
    return {
      ok: true,
      data: {
        token: `mock_student_token_${stu.student_id}`,
        user: { email: '', studentId: stu.student_id, name: stu.student_name, role: 'student', isAdmin: false },
      } as T,
      meta,
    };
  }
  if (operation === 'students.setPassword') {
    const sid = String(payload.studentId || '').trim().toUpperCase();
    return { ok: true, data: { student_id: sid, updated_at: new Date().toISOString() } as T, meta };
  }
  if (operation === 'student.portal.changePassword') {
    const tok = getStoredToken() || 'mock_student_token_STU_001';
    const sid = tok.startsWith('mock_student_token_') ? tok.replace('mock_student_token_', '') : MOCK_STUDENTS[0].student_id;
    return { ok: true, data: { student_id: sid, token: tok, updated_at: new Date().toISOString() } as T, meta };
  }
  if (operation === 'student.portal.get') {
    const tok = getStoredToken() || '';
    const sid = tok.startsWith('mock_student_token_') ? tok.replace('mock_student_token_', '') : MOCK_STUDENTS[0].student_id;
    const stu = MOCK_STUDENTS.find((s) => s.student_id === sid) || MOCK_STUDENTS[0];
    const pkgs = MOCK_PACKAGES.filter((p) => p.student_id === stu.student_id);
    const cls = MOCK_CLASSES.filter((c) => c.student_id === stu.student_id);
    const pays = MOCK_PAYMENTS.filter((p) => p.student_id === stu.student_id);
    const totalPurchased = pkgs.reduce((a, p) => a + (Number(p.classes_purchased) || 0), 0);
    const totalConsumed = cls.filter((c) => Boolean((c as Record<string, unknown>).deduct_class) || c.status === 'COMPLETED').length;
    const totalPayable = pkgs.reduce((a, p) => a + (Number(p.package_price) || 0), 0);
    const totalPaid = pays.reduce((a, p) => a + (Number(p.amount) || 0), 0);
    const pkgPrice = Number(pkgs[0]?.package_price) || 0;
    const pkgPurchased = Number(pkgs[0]?.classes_purchased) || 0;
    const perClassRate = pkgPrice > 0 && pkgPurchased > 0 ? Math.round((pkgPrice / pkgPurchased) * 10000) / 10000 : 0;
    return {
      ok: true,
      data: {
        student: {
          student_id: stu.student_id,
          student_name: stu.student_name,
          student_email: stu.student_email || '',
          student_phone: stu.student_phone || '',
          parent_name: stu.parent_name || '',
          parent_phone: stu.parent_phone || '',
          subject: stu.subject,
          status: stu.status,
          primary_meeting_link: stu.primary_meeting_link || '',
          class_schedule: pkgs[0]?.class_schedule || '',
          slots_per_week: 2,
        },
        summary: {
          total_purchased: totalPurchased,
          total_consumed: totalConsumed,
          classes_remaining: Math.max(0, totalPurchased - totalConsumed),
          package_start_date: pkgs[0]?.start_date || '',
          package_end_date: pkgs[0]?.end_date || '',
          next_due_date: pkgs[0]?.next_due_date || '',
          plan_type: pkgs[0]?.plan_type || '',
          class_duration: Number(pkgs[0]?.class_duration) || 60,
          per_class_rate: perClassRate,
          classes_booked: cls.filter((c) => c.session_status === 'SCHEDULED').length,
          credits_from_not_attended: 0,
          make_up_pending: 0,
        },
        packages: pkgs.map((p) => {
          const pPur = Number(p.classes_purchased) || 0;
          const pPri = Number(p.package_price) || 0;
          return {
            package_id: p.package_id,
            plan_type: p.plan_type || '',
            package_name: p.plan_type || '',
            currency: p.currency || 'INR',
            package_price: pPri,
            classes_purchased: pPur,
            classes_consumed: 0,
            classes_remaining: pPur,
            per_class_rate: pPri > 0 && pPur > 0 ? Math.round((pPri / pPur) * 10000) / 10000 : 0,
            start_date: p.start_date || '',
            end_date: p.end_date || '',
            next_due_date: p.next_due_date || '',
            class_duration: Number(p.class_duration) || 60,
            status: p.status || 'ACTIVE',
          };
        }),
        upcomingClasses: cls.filter((c) => c.session_status === 'SCHEDULED'),
        pastClasses: cls.filter((c) => c.session_status !== 'SCHEDULED'),
        payments: pays.map((p) => ({ payment_id: p.payment_id, payment_date: p.payment_date, amount: p.amount, currency: p.currency, status: 'RECORDED' })),
        balances: [{ currency: pkgs[0]?.currency || 'INR', totalPayable, total_payable: totalPayable, totalPaid, outstanding: Math.max(0, totalPayable - totalPaid), availableCredit: 0, isReliable: true }],
      } as T,
      meta,
    };
  }
  return null;
}
