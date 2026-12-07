import React from 'react';
import {
  SUPPORTED_TIMEZONES,
  SUPPORTED_CURRENCIES,
} from '../../lib/userPreferences';
import { PageCard } from '../../components/layout/PageCard';
import formStyles from '../../components/forms/forms.module.css';
import styles from './settingsPage.module.css';

export interface RegionalPreferencesCardProps {
  timezone: string;
  onTimezoneChange: (tz: string) => void;
  currency: string;
  onCurrencyChange: (cur: string) => void;
}

export const RegionalPreferencesCard: React.FC<RegionalPreferencesCardProps> = ({
  timezone,
  onTimezoneChange,
  currency,
  onCurrencyChange,
}) => {
  return (
    <PageCard padding="lg" className={styles.card}>
      <h3 className={styles.cardTitle}>
        Regional Defaults & Preferences
      </h3>

      <div className={styles.prefsBody}>
        <div className={`${formStyles.field} ${styles.prefField}`}>
          <label htmlFor="timezoneSelect" className={`${formStyles.label} ${styles.prefLabel}`}>
            Application Timezone
          </label>
          <select
            id="timezoneSelect"
            value={timezone}
            onChange={(e) => onTimezoneChange(e.target.value)}
            className={`${formStyles.select} ${styles.prefSelect}`}
          >
            {SUPPORTED_TIMEZONES.map((tz) => (
              <option key={tz.value} value={tz.value}>
                {tz.label}
              </option>
            ))}
          </select>
        </div>

        <div className={`${formStyles.field} ${styles.prefField}`}>
          <label htmlFor="currencySelect" className={`${formStyles.label} ${styles.prefLabel}`}>
            Display Currency Preference
          </label>
          <select
            id="currencySelect"
            value={currency}
            onChange={(e) => onCurrencyChange(e.target.value)}
            className={`${formStyles.select} ${styles.prefSelect}`}
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </PageCard>
  );
};
