export function isOptimisticStudentId(id?: string | null): boolean {
  return /^opt_/i.test(String(id || '').trim());
}

/**
 * Never display internal optimistic keys (e.g. opt_stu_...) in the UI.
 * Shows the assigned STU_ ID, or a neutral placeholder until the server ID arrives.
 */
export function formatDisplayStudentId(id?: string | null, placeholder = 'Pending'): string {
  const s = String(id || '').trim();
  if (!s || isOptimisticStudentId(s)) return placeholder;
  return s;
}
