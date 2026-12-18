import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { usePageTitle } from '../../hooks/usePageTitle';
import { PageHeader } from '../../layout/PageHeader';
import { Button } from '../../components/buttons/Button';
import { InlineNotice } from '../../components/feedback/InlineNotice';
import { PageDoodles } from '../../components/decor/PageDoodles';
import { AdminProfileCard } from './AdminProfileCard';
import { RegionalPreferencesCard } from './RegionalPreferencesCard';
import { useProfileImage } from '../dashboard/useProfileImage';
import { saveStoredProfileImage, deleteStoredProfileImage } from '../dashboard/profileImageStorage';
import { ProfilePictureModal } from '../dashboard/ProfilePictureModal';
import { getSavedTimezone, saveTimezone, getSavedCurrency, saveCurrency } from '../../lib/userPreferences';
import { getUserProfileIdentity, extractInitials } from '../../auth/userProfileStorage';
import styles from './settingsPage.module.css';

export const SettingsPage: React.FC = () => {
  usePageTitle('Profile & Preferences');
  const { user, updateDisplayName } = useAuth();
  const profileImage = useProfileImage();
  const { displayName } = getUserProfileIdentity(user?.name, user?.email);

  const [nameInput, setNameInput] = useState(displayName);
  const [timezone, setTimezone] = useState(getSavedTimezone());
  const [currency, setCurrency] = useState(getSavedCurrency());
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);

  useEffect(() => {
    setNameInput(displayName);
  }, [displayName]);

  const initialName = displayName;
  const initialTz = getSavedTimezone();
  const initialCur = getSavedCurrency();
  const isUnchanged = nameInput.trim() === initialName && timezone === initialTz && currency === initialCur;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setErrorMessage('Display name cannot be empty.');
      return;
    }
    setErrorMessage(null);
    let updated = false;
    if (trimmed !== initialName) {
      updateDisplayName(trimmed);
      updated = true;
    }
    if (timezone !== initialTz || currency !== initialCur) {
      saveTimezone(timezone);
      saveCurrency(currency);
      updated = true;
    }
    if (updated) {
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
    }
  };

  const handleSaveImage = useCallback(async (dataUrl: string) => {
    await saveStoredProfileImage(dataUrl);
  }, []);

  const handleRemoveImage = useCallback(async () => {
    await deleteStoredProfileImage();
  }, []);

  const initials = extractInitials(nameInput.trim() || displayName);

  return (
    <div className={styles.pageRoot}>
      <div className={styles.foreground}>
        <PageHeader title="Profile & Preferences" />

        {saveSuccess && (
          <InlineNotice type="success" message="Settings saved successfully." onDismiss={() => setSaveSuccess(false)} />
        )}
        {errorMessage && (
          <InlineNotice type="danger" message={errorMessage} onDismiss={() => setErrorMessage(null)} />
        )}

        <form onSubmit={handleSave} className={styles.form}>
          <div className={styles.grid}>
            <AdminProfileCard
              name={nameInput}
              onNameChange={(val) => { setNameInput(val); setSaveSuccess(false); setErrorMessage(null); }}
              email={user?.email || 'ashreya0502@gmail.com'}
              profileImage={profileImage}
              initials={initials}
              onOpenPhotoModal={() => setIsPhotoModalOpen(true)}
              onRemovePhoto={handleRemoveImage}
            />
            <RegionalPreferencesCard
              timezone={timezone}
              onTimezoneChange={(val) => { setTimezone(val); setSaveSuccess(false); setErrorMessage(null); }}
              currency={currency}
              onCurrencyChange={(val) => { setCurrency(val); setSaveSuccess(false); setErrorMessage(null); }}
            />
          </div>

          <div className={styles.saveRow} data-doodle-avoid="true">
            <Button type="submit" variant="primary" disabled={isUnchanged || !nameInput.trim()} className={styles.saveBtn}>
              Save Changes
            </Button>
          </div>
        </form>
      </div>

      <PageDoodles />

      <ProfilePictureModal
        isOpen={isPhotoModalOpen}
        onClose={() => setIsPhotoModalOpen(false)}
        currentImage={profileImage}
        initials={initials}
        onSave={handleSaveImage}
        onRemove={handleRemoveImage}
      />
    </div>
  );
};
