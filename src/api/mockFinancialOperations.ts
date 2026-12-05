import { MOCK_STUDENTS, MOCK_PACKAGES, MOCK_PAYMENTS } from './mockDataInitial';
import { ApiClientError } from './apiErrors';

export function handleMockCreatePackage(payload: Record<string, unknown>) {
  const rawQty = payload.classes_purchased !== undefined ? payload.classes_purchased : payload.total_classes;
  const qty = Number(rawQty);
  if (rawQty === undefined || rawQty === null || rawQty === '' || isNaN(qty) || qty <= 0 || !Number.isInteger(qty)) {
    throw new ApiClientError({
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: { purchased_classes: 'Purchased classes must be a positive integer' },
    });
  }
  const newPkg = {
    package_id: `pkg_${Date.now()}`,
    student_id: String(payload.student_id || ''),
    student_name: String(payload.student_name || ''),
    package_name: String(payload.package_name || payload.plan_type || 'PACKAGE'),
    plan_type: String(payload.plan_type || 'PACKAGE'),
    currency: String(payload.currency || 'INR').toUpperCase(),
    package_price: Number(payload.package_price || payload.price || 0),
    per_class: Number(payload.per_class || 0),
    classes_purchased: qty,
    total_classes: qty,
    class_duration: payload.class_duration ? Number(payload.class_duration) : undefined,
    class_schedule: payload.class_schedule ? String(payload.class_schedule) : '',
    start_date: payload.start_date ? String(payload.start_date) : '',
    end_date: payload.end_date ? String(payload.end_date) : '',
    next_due_date: payload.next_due_date ? String(payload.next_due_date) : '',
    status: 'ACTIVE'
  };
  MOCK_PACKAGES.unshift(newPkg);
  return newPkg;
}

export function handleMockRecordPayment(payload: Record<string, unknown>) {
  const sid = String(payload.student_id || '');
  const stu = MOCK_STUDENTS.find((s) => s.student_id === sid);
  const sname = stu ? stu.student_name : String(payload.student_name || sid);
  const cur = String(payload.currency || 'INR').toUpperCase();
  const amt = Number(payload.amount) || 0;
  const inInr = payload.in_inr !== undefined && payload.in_inr !== null ? Number(payload.in_inr) : (cur === 'INR' ? amt : 0);
  const newPay = {
    payment_id: `pay_${Date.now()}`,
    student_id: sid,
    student_name: sname,
    amount: amt,
    currency: cur,
    in_inr: inInr,
    payment_date: String(payload.payment_date || new Date().toISOString().slice(0, 10)),
    status: 'RECORDED',
    payment_status: 'RECORDED'
  };
  MOCK_PAYMENTS.push(newPay);
  return newPay;
}
