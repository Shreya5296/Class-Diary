export function formatStudentSubjects(subject?: string | null): string {
  const raw = subject ? subject.split(',').map((s) => s.trim()).filter(Boolean) : [];
  return raw.length > 0 ? raw.join(', ') : 'General';
}
