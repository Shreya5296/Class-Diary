import React, { useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { isSessionOnlyAuth } from '../../auth/identityToken';
import { PasswordField } from '../../auth/PasswordField';
import { Button } from '../../components/buttons/Button';
import { FormField } from '../../components/forms/FormField';
import { InlineNotice } from '../../components/feedback/InlineNotice';
import { changeStudentPassword } from './studentPortalApi';
import styles from './studentPortal.module.css';

export const StudentChangePasswordCard: React.FC = () => {
  const { user, token, signInWithToken } = useAuth();
  const [expanded, setExpanded] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const clearFeedback = () => {
    if (error) setError(null);
    if (success) setSuccess(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!currentPassword) {
      setError('Current password is required.');
      return;
    }
    if (newPassword.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await changeStudentPassword(currentPassword, newPassword, token);
      if (res.token && user) {
        signInWithToken(res.token, user, { persist: !isSessionOnlyAuth() });
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess('Password updated. Other sessions have been signed out.');
    } catch (err: unknown) {
      setError((err as Error)?.message || 'Unable to update password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className={styles.card} aria-label="Change Password" data-doodle-avoid="true">
      <h2 className={styles.cardTitle}>Change Password</h2>
      {!expanded ? (
        <div className={styles.pwCollapsed}>
          {success && <InlineNotice type="success" message={success} />}
          <div>
            <Button type="button" variant="outline" size="sm" onClick={() => { setExpanded(true); clearFeedback(); }}>
              Change password
            </Button>
          </div>
        </div>
      ) : (
        <form className={styles.pwForm} onSubmit={(e) => void handleSubmit(e)}>
          <div className={styles.pwGrid}>
            <FormField label="Current Password">
              <PasswordField
                value={currentPassword}
                onChange={(v) => { setCurrentPassword(v); clearFeedback(); }}
                disabled={submitting}
                placeholder="Current password"
                focusOnMount={false}
                showLabel="Show password"
                hideLabel="Hide password"
              />
            </FormField>
            <FormField label="New Password">
              <PasswordField
                value={newPassword}
                onChange={(v) => { setNewPassword(v); clearFeedback(); }}
                disabled={submitting}
                placeholder="At least 4 characters"
                focusOnMount={false}
                showLabel="Show password"
                hideLabel="Hide password"
              />
            </FormField>
            <FormField label="Confirm New Password">
              <PasswordField
                value={confirmPassword}
                onChange={(v) => { setConfirmPassword(v); clearFeedback(); }}
                disabled={submitting}
                placeholder="Confirm new password"
                focusOnMount={false}
                showLabel="Show password"
                hideLabel="Hide password"
              />
            </FormField>
          </div>
          {error && <InlineNotice type="danger" message={error} />}
          {success && <InlineNotice type="success" message={success} />}
          <div className={styles.pwActions}>
            <Button type="submit" variant="primary" size="sm" disabled={submitting}>
              {submitting ? 'Updating...' : 'Update Password'}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
};
