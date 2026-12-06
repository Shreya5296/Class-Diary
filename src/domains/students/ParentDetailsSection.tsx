import React from 'react';
import { ParentDetails } from './registrationTypes';
import { FormField } from '../../components/forms/FormField';
import formStyles from '../../components/forms/forms.module.css';
import modalStyles from './studentForms.module.css';

export interface ParentDetailsSectionProps {
  values: ParentDetails;
  errors?: Partial<Record<keyof ParentDetails, string>>;
  onChange: (field: keyof ParentDetails, value: string) => void;
  disabled?: boolean;
}

export const ParentDetailsSection: React.FC<ParentDetailsSectionProps> = ({
  values,
  errors,
  onChange,
  disabled = false,
}) => {
  return (
    <div className={modalStyles.sectionCol}>
      <h4 className={modalStyles.sectionHeadingDivider}>
        2. Parent Details
      </h4>

      <div className={modalStyles.grid240}>
        <FormField label="Parent Name" required error={errors?.parent_name}>
          <input
            type="text"
            className={`${formStyles.input} ${errors?.parent_name ? formStyles.inputError : ''}`}
            placeholder="e.g. Rajiv Sharma"
            value={values.parent_name}
            onChange={(e) => onChange('parent_name', e.target.value)}
            disabled={disabled}
          />
        </FormField>
        <FormField label="Parent Phone" required error={errors?.parent_phone}>
          <input
            type="tel"
            className={`${formStyles.input} ${errors?.parent_phone ? formStyles.inputError : ''}`}
            placeholder="+91 98765 43210"
            value={values.parent_phone}
            onChange={(e) => onChange('parent_phone', e.target.value)}
            disabled={disabled}
          />
        </FormField>
      </div>

      <div className={modalStyles.grid240}>
        <FormField label="Parent Email" error={errors?.parent_email}>
          <input
            type="email"
            className={`${formStyles.input} ${errors?.parent_email ? formStyles.inputError : ''}`}
            placeholder="parent@example.com (Optional)"
            value={values.parent_email}
            onChange={(e) => onChange('parent_email', e.target.value)}
            disabled={disabled}
          />
        </FormField>
      </div>
    </div>
  );
};
