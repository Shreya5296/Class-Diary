import React from 'react';
import { StudentDetails } from './registrationTypes';
import { FormField } from '../../components/forms/FormField';
import formStyles from '../../components/forms/forms.module.css';
import { SubjectMultiSelect, parseSubjectList } from './SubjectMultiSelect';
import modalStyles from './studentForms.module.css';

export interface StudentDetailsSectionProps {
  values: StudentDetails;
  errors?: Partial<Record<keyof StudentDetails, string>>;
  onChange: (field: keyof StudentDetails, value: string) => void;
  disabled?: boolean;
}

export const StudentDetailsSection: React.FC<StudentDetailsSectionProps> = ({
  values,
  errors,
  onChange,
  disabled = false,
}) => {
  const selectedSubjects = parseSubjectList(values.subject);

  return (
    <div className={modalStyles.sectionCol}>
      <h4 className={modalStyles.sectionHeadingDivider}>
        1. Student Details
      </h4>

      <div className={modalStyles.grid240}>
        <FormField label="Student Name" required error={errors?.student_name}>
          <input
            type="text"
            className={`${formStyles.input} ${errors?.student_name ? formStyles.inputError : ''}`}
            placeholder="e.g. Rehaan Sharma"
            value={values.student_name}
            onChange={(e) => onChange('student_name', e.target.value)}
            disabled={disabled}
          />
        </FormField>
        <FormField label="Subjects" error={errors?.subject}>
          <SubjectMultiSelect
            selectedSubjects={selectedSubjects}
            onChange={(subjs) => onChange('subject', subjs.join(', '))}
            disabled={disabled}
            error={errors?.subject}
          />
        </FormField>
      </div>

      <div className={modalStyles.grid240}>
        <FormField label="Student Phone" error={errors?.student_phone}>
          <input
            type="tel"
            className={`${formStyles.input} ${errors?.student_phone ? formStyles.inputError : ''}`}
            placeholder="e.g. +91 98765 43211"
            value={values.student_phone || ''}
            onChange={(e) => onChange('student_phone', e.target.value)}
            disabled={disabled}
          />
        </FormField>
        <FormField label="Student Email" error={errors?.student_email}>
          <input
            type="email"
            className={`${formStyles.input} ${errors?.student_email ? formStyles.inputError : ''}`}
            placeholder="e.g. student@example.com"
            value={values.student_email || ''}
            onChange={(e) => onChange('student_email', e.target.value)}
            disabled={disabled}
          />
        </FormField>
      </div>

      <FormField label="Primary Meeting Link" error={errors?.primary_meeting_link}>
        <input
          type="url"
          className={`${formStyles.input} ${errors?.primary_meeting_link ? formStyles.inputError : ''}`}
          placeholder="https://meet.google.com/..."
          value={values.primary_meeting_link || ''}
          onChange={(e) => onChange('primary_meeting_link', e.target.value)}
          disabled={disabled}
        />
      </FormField>
    </div>
  );
};
