import type { Student } from './studentTypes';

/**
 * Mirrors backend `Students_list` search semantics in memory so searching the
 * Students directory never fires a backend call.
 */
export function filterStudentsInMemory(list: Student[], query: string): Student[] {
  const q = query.toLowerCase().trim();
  if (!q) return list;
  return list.filter((s) => {
    const sName = String(s.student_name || s.full_name || '').toLowerCase();
    const pName = String(s.parent_name || '').toLowerCase();
    const phone = String(s.parent_phone || s.student_phone || s.phone || '').toLowerCase();
    const email = String(s.parent_email || s.student_email || s.email || '').toLowerCase();
    const subj = String(s.subject || '').toLowerCase();
    const notes = String(s.notes || '').toLowerCase();
    return sName.includes(q) || pName.includes(q) || phone.includes(q) || email.includes(q) || subj.includes(q) || notes.includes(q);
  });
}
